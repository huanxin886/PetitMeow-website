/**
 * PetitMeow 官网 Cloudflare Worker 入口（零外部依赖单文件 ESM）。
 * 特性：
 * 1. www.petitmeow.cn -> https://petitmeow.cn 301 永久重定向；
 * 2. /api/github-live.json（兼容别名 /api/latest-release.json、/api/releases）：
 *    - Repo API（Star/Fork/Issues）与 Releases API（per_page=30 + /releases/latest 兜底）独立 try/catch 降级；
 *    - 支持可选 env.GITHUB_TOKEN 提升 GitHub API 限额，防止 Cloudflare 共享出口 IP 403 限流；
 *    - 双通道输出 latest / latestStable 与 latestPrerelease，完整解析 arm64-v8a / x86_64 / universal、资源包与校验文件；
 *    - 模块级 in-flight Promise 并发合并，防止冷缓存雪崩；失败设 20s 退避且绝不覆盖有效快照；
 *    - 保留 stars: null 语义，不在 Repo API 失败时伪造 0；绝不缓存 apk: null 的 200 响应，静态降级响应强制 no-store；
 * 3. /sync-state.json 强制 Cache-Control: no-store，保证 CI 每小时检测即时读取线上最新部署指纹；
 * 4. 其余请求转交 env.ASSETS.fetch(request)，附加安全响应头与精确分级缓存控制。
 */

const REPO_SLUG = "huanxin886/PetitMeow";
const REPO_API = `https://api.github.com/repos/${REPO_SLUG}`;
const RELEASES_API = `https://api.github.com/repos/${REPO_SLUG}/releases?per_page=30`;
const RELEASE_LATEST_API = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const RELEASES_URL = `https://github.com/${REPO_SLUG}/releases`;
const SIGNING_FINGERPRINT =
  "38:87:D9:63:02:D8:7B:F1:8D:48:71:39:CD:4B:4B:33:7B:51:86:01:41:D1:31:B1:65:AB:8F:AD:14:5D:46:67";
const LIVE_CACHE_TTL_SEC = 300;
const FAIL_BACKOFF_MS = 20_000;
const ALLOWED_URL_RE = /^https:\/\/github\.com\/huanxin886\/PetitMeow\/[^\s"'<>]+$/;
const SAFE_TAG_RE = /^[A-Za-z0-9._+-]{1,80}$/;
const SAFE_ASSET_NAME_RE = /^[A-Za-z0-9._-]{1,120}$/;

// 模块级并发合并与失败退避状态（Isolate 生命周期内有效）
let inflightRefresh = null;
let lastFailureAt = 0;

function isAllowedUrl(url) {
  return typeof url === "string" && ALLOWED_URL_RE.test(url);
}

function extractDigestSha256(digest) {
  if (typeof digest !== "string") return null;
  const cleaned = digest.trim().replace(/^sha256:/i, "");
  return /^[a-f0-9]{64}$/i.test(cleaned) ? cleaned.toLowerCase() : null;
}

function parseSha256SumsForFile(text, filename) {
  if (typeof text !== "string" || !filename) return null;
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (const line of lines) {
    const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (!m) continue;
    if (m[2].trim().replace(/^\.\//, "") === filename) return m[1].toLowerCase();
  }
  return null;
}

function pickAssets(assets = []) {
  const list = (Array.isArray(assets) ? assets : []).filter(
    (a) =>
      a &&
      typeof a.name === "string" &&
      SAFE_ASSET_NAME_RE.test(a.name) &&
      isAllowedUrl(a.browser_download_url),
  );

  const findShaUrl = (asset) => {
    if (!asset) return null;
    const target = `${asset.name.toLowerCase()}.sha256`;
    const match = list.find((a) => a.name.toLowerCase() === target);
    return match ? match.browser_download_url : null;
  };

  const apk = list.find((a) => /^PetitMeow-.*-arm64-v8a\.apk$/i.test(a.name)) || null;
  const apkX86_64 = list.find((a) => /^PetitMeow-.*-x86_64\.apk$/i.test(a.name)) || null;
  // 优先匹配显式 -universal.apk；兼容未来不含 ABI 标记的通用包文件名
  const apkUniversal =
    list.find((a) => /^PetitMeow-.*-universal\.apk$/i.test(a.name)) ||
    list.find(
      (a) =>
        /^PetitMeow-.*\.apk$/i.test(a.name) &&
        !/(?:arm64-v8a|armeabi-v7a|x86_64|x86)\.apk$/i.test(a.name),
    ) ||
    null;
  const resFull =
    list.find(
      (a) =>
        /^petitmeow-resource-v[^/]*\.zip$/i.test(a.name) &&
        !/-(?:lite|nomodels)\.zip$/i.test(a.name),
    ) ||
    list.find((a) => /^(?:.*-)?pi\.zip$/i.test(a.name)) ||
    null;
  const resLite =
    list.find((a) => /^petitmeow-resource-v[^/]*-(?:lite|nomodels)\.zip$/i.test(a.name)) ||
    list.find((a) => /^(?:.*-)?pi-nomodels\.zip$/i.test(a.name)) ||
    null;
  const shaSums = list.find((a) => /^(?:SHA256SUMS|checksums?)(?:\.txt)?$/i.test(a.name)) || null;

  const pack = (a) =>
    a
      ? {
          name: a.name,
          url: a.browser_download_url,
          size: Number(a.size) || 0,
          sha256: extractDigestSha256(a.digest),
        }
      : null;

  return {
    apk: pack(apk),
    apkShaUrl: findShaUrl(apk),
    apkUniversal: pack(apkUniversal),
    apkUniversalShaUrl: findShaUrl(apkUniversal),
    apkX86_64: pack(apkX86_64),
    apkX86_64ShaUrl: findShaUrl(apkX86_64),
    resourceFull: pack(resFull),
    resourceLite: pack(resLite),
    shaSumsUrl: shaSums ? shaSums.browser_download_url : null,
  };
}

async function fetchText(url) {
  if (!isAllowedUrl(url)) return null;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "PetitMeow-Website" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function hydrateReleaseRecord(entry) {
  const { raw, assets: pa } = entry;
  let apkSha256 = pa.apk.sha256 || null;
  let universalSha = pa.apkUniversal?.sha256 || null;
  let x86Sha = pa.apkX86_64?.sha256 || null;
  let fullSha = pa.resourceFull?.sha256 || null;
  let liteSha = pa.resourceLite?.sha256 || null;

  const readSingleSha = async (shaUrl) => {
    if (!shaUrl) return null;
    const txt = await fetchText(shaUrl);
    const m = txt && txt.match(/\b([a-f0-9]{64})\b/i);
    return m ? m[1].toLowerCase() : null;
  };

  // 并行拉取缺失的单文件 .sha256，消除串行往返瀑布延迟
  const [fApk, fUni, fX86] = await Promise.all([
    !apkSha256 && pa.apkShaUrl ? readSingleSha(pa.apkShaUrl) : Promise.resolve(null),
    !universalSha && pa.apkUniversalShaUrl ? readSingleSha(pa.apkUniversalShaUrl) : Promise.resolve(null),
    !x86Sha && pa.apkX86_64ShaUrl ? readSingleSha(pa.apkX86_64ShaUrl) : Promise.resolve(null),
  ]);
  if (fApk) apkSha256 = fApk;
  if (fUni) universalSha = fUni;
  if (fX86) x86Sha = fX86;
  const needsSums =
    !apkSha256 ||
    (pa.apkUniversal && !universalSha) ||
    (pa.apkX86_64 && !x86Sha) ||
    (pa.resourceFull && !fullSha) ||
    (pa.resourceLite && !liteSha);

  if (pa.shaSumsUrl && needsSums) {
    const sums = await fetchText(pa.shaSumsUrl);
    if (sums) {
      if (!apkSha256) apkSha256 = parseSha256SumsForFile(sums, pa.apk.name);
      if (!universalSha && pa.apkUniversal) {
        universalSha = parseSha256SumsForFile(sums, pa.apkUniversal.name);
      }
      if (!x86Sha && pa.apkX86_64) x86Sha = parseSha256SumsForFile(sums, pa.apkX86_64.name);
      if (!fullSha && pa.resourceFull) fullSha = parseSha256SumsForFile(sums, pa.resourceFull.name);
      if (!liteSha && pa.resourceLite) liteSha = parseSha256SumsForFile(sums, pa.resourceLite.name);
    }
  }

  return {
    tag: raw.tag_name,
    name: raw.name || raw.tag_name,
    prerelease: Boolean(raw.prerelease),
    publishedAt: raw.published_at || raw.created_at || "",
    htmlUrl: isAllowedUrl(raw.html_url) ? raw.html_url : RELEASES_URL,
    apk: { ...pa.apk, sha256: apkSha256 },
    apkUniversal: pa.apkUniversal ? { ...pa.apkUniversal, sha256: universalSha } : null,
    apkX86_64: pa.apkX86_64 ? { ...pa.apkX86_64, sha256: x86Sha } : null,
    resourceFull: pa.resourceFull ? { ...pa.resourceFull, sha256: fullSha } : null,
    resourceLite: pa.resourceLite ? { ...pa.resourceLite, sha256: liteSha } : null,
    shaSumsUrl: pa.shaSumsUrl,
  };
}

async function fetchRepoStatsSafe(headers) {
  try {
    const res = await fetch(REPO_API, { headers, signal: AbortSignal.timeout(4500) });
    if (!res.ok) return null;
    const json = await res.json();
    const parseCount = (val) =>
      typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : null;
    return {
      stars: parseCount(json?.stargazers_count),
      forks: parseCount(json?.forks_count),
      openIssues: parseCount(json?.open_issues_count),
    };
  } catch {
    return null;
  }
}

async function fetchReleasesSafe(headers) {
  try {
    const res = await fetch(RELEASES_API, { headers, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const rawList = await res.json();
    const combined = Array.isArray(rawList) ? [...rawList] : [];

    // 若前 30 条全为预发布版，额外查 /releases/latest 兜底拉回最新正式版
    const hasStable = combined.some(
      (r) => r && !r.draft && !r.prerelease && SAFE_TAG_RE.test(r.tag_name || "") && pickAssets(r.assets).apk,
    );
    if (!hasStable && combined.length > 0) {
      try {
        const stableRes = await fetch(RELEASE_LATEST_API, {
          headers,
          signal: AbortSignal.timeout(3500),
        });
        if (stableRes.ok) {
          const stableObj = await stableRes.json();
          if (stableObj && typeof stableObj.tag_name === "string") {
            combined.push(stableObj);
          }
        }
      } catch {}
    }

    const seen = new Set();
    const valid = combined.filter((r) => {
      if (!r || r.draft || typeof r.tag_name !== "string" || !SAFE_TAG_RE.test(r.tag_name)) {
        return false;
      }
      if (seen.has(r.tag_name)) return false;
      seen.add(r.tag_name);
      return true;
    });

    const withApk = valid
      .map((r) => ({ raw: r, assets: pickAssets(r.assets) }))
      .filter((entry) => entry.assets.apk);
    if (withApk.length === 0) return null;

    const stableIdx = withApk.findIndex((e) => !e.raw.prerelease);
    const stableEntry = stableIdx >= 0 ? withApk[stableIdx] : null;
    const primaryEntry = stableEntry || withApk[0];

    const preIdx = withApk.findIndex((e) => Boolean(e.raw.prerelease));
    const candidatePre = preIdx >= 0 ? withApk[preIdx] : null;
    let prereleaseEntry = null;
    if (candidatePre) {
      if (!stableEntry) {
        prereleaseEntry = candidatePre;
      } else {
        const preTime = Date.parse(candidatePre.raw.published_at || "");
        const stableTime = Date.parse(stableEntry.raw.published_at || "");
        const isNewer =
          Number.isFinite(preTime) && Number.isFinite(stableTime)
            ? preTime >= stableTime
            : preIdx < stableIdx;
        if (isNewer) prereleaseEntry = candidatePre;
      }
    }

    const latest = await hydrateReleaseRecord(primaryEntry);
    const latestStable = stableEntry ? latest : null;
    const latestPrerelease = prereleaseEntry
      ? prereleaseEntry.raw.tag_name === primaryEntry.raw.tag_name
        ? latest
        : await hydrateReleaseRecord(prereleaseEntry)
      : null;

    const compactAsset = (a) => (a ? { name: a.name, url: a.url, size: a.size } : null);

    return {
      latest,
      latestStable,
      latestPrerelease,
      history: withApk.slice(0, 8).map(({ raw: r, assets: a }) => ({
        tag: r.tag_name,
        name: r.name || r.tag_name,
        prerelease: Boolean(r.prerelease),
        publishedAt: r.published_at || r.created_at || "",
        htmlUrl: isAllowedUrl(r.html_url) ? r.html_url : RELEASES_URL,
        apk: compactAsset(a.apk),
        apkUniversal: compactAsset(a.apkUniversal),
        apkX86_64: compactAsset(a.apkX86_64),
        resourceFull: compactAsset(a.resourceFull),
        resourceLite: compactAsset(a.resourceLite),
      })),
    };
  } catch {
    return null;
  }
}

async function readStaticSnapshot(request, env) {
  try {
    const fallbackReq = new Request(new URL("/release.json", request.url), { method: "GET" });
    const res = await env.ASSETS.fetch(fallbackReq);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchCombinedLivePayload(request, env) {
  const apiHeaders = {
    "User-Agent": "PetitMeow-Website",
    Accept: "application/vnd.github+json",
  };
  const ghToken = typeof env?.GITHUB_TOKEN === "string" ? env.GITHUB_TOKEN.trim() : "";
  if (ghToken) {
    apiHeaders.Authorization = `Bearer ${ghToken}`;
  }

  // Repo（Star）与 Releases 独立容错，一方失败不拖垮另一方
  const [repoStats, releaseData] = await Promise.all([
    fetchRepoStatsSafe(apiHeaders),
    fetchReleasesSafe(apiHeaders),
  ]);

  if (!repoStats && !releaseData) {
    return null;
  }

  // 若 Releases 临时失败但 Repo 成功，从静态快照补齐 release 字段，同时保留实时 Star
  const staticSnap = !releaseData ? await readStaticSnapshot(request, env) : null;
  const effectiveLatest = releaseData?.latest || staticSnap?.latest || null;
  if (!effectiveLatest?.apk?.url) return null;

  return {
    source: releaseData ? "worker-github-live" : "worker-partial-live",
    fetchedAt: new Date().toISOString(),
    repo: REPO_SLUG,
    releasesUrl: RELEASES_URL,
    signingFingerprint: SIGNING_FINGERPRINT,
    // 严格保留 null 语义：Repo API 失败时不把未知 Star 错写成 0
    stars: repoStats ? repoStats.stars : null,
    forks: repoStats ? repoStats.forks : null,
    openIssues: repoStats ? repoStats.openIssues : null,
    latest: effectiveLatest,
    latestStable: releaseData ? releaseData.latestStable : staticSnap?.latestStable ?? null,
    latestPrerelease: releaseData
      ? releaseData.latestPrerelease
      : staticSnap?.latestPrerelease ?? null,
    history: releaseData?.history || staticSnap?.history || [],
  };
}

function withSecurityHeaders(response, pathname) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "DENY");

  if (response.status >= 400) {
    headers.set("Cache-Control", "no-store");
  } else if (response.status === 200) {
    if (pathname === "/sync-state.json") {
      headers.set("Cache-Control", "no-store");
    } else if (
      pathname.startsWith("/assets/fonts/") ||
      /^\/assets\/(?:[^/]+\/)?[^/]+\.[a-f0-9]{8}\.(?:css|js|svg|webp|png)$/i.test(pathname)
    ) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else if (pathname.startsWith("/assets/")) {
      headers.set("Cache-Control", "public, max-age=3600, must-revalidate");
    }
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleGithubLive(request, env, ctx) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request("https://petitmeow.cn/api/github-live.json", { method: "GET" });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return withSecurityHeaders(cached, "/api/github-live.json");
    }
  }

  const now = Date.now();
  const inBackoff = lastFailureAt > 0 && now - lastFailureAt < FAIL_BACKOFF_MS;

  if (!inBackoff) {
    if (!inflightRefresh) {
      inflightRefresh = (async () => {
        const payload = await fetchCombinedLivePayload(request, env);
        if (payload?.latest?.apk?.url) {
          lastFailureAt = 0;
          const body = JSON.stringify(payload);
          if (cache) {
            const toCache = new Response(body, {
              status: 200,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": `public, max-age=${LIVE_CACHE_TTL_SEC}, stale-while-revalidate=3600`,
              },
            });
            const putTask = Promise.resolve()
              .then(() => cache.put(cacheKey, toCache))
              .catch(() => {});
            if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(putTask);
            else await putTask;
          }
          return { ok: true, body };
        }
        lastFailureAt = Date.now();
        return { ok: false, body: null };
      })().finally(() => {
        inflightRefresh = null;
      });
    }
    const result = await inflightRefresh;
    if (result.ok && result.body) {
      const fresh = new Response(result.body, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": `public, max-age=${LIVE_CACHE_TTL_SEC}, stale-while-revalidate=3600`,
        },
      });
      return withSecurityHeaders(fresh, "/api/github-live.json");
    }
  }

  // 退避或全部上游失败时回退静态快照：禁止写入边缘缓存并剥离 ETag，避免限流恢复后继续命中陈旧快照
  const fallbackReq = new Request(new URL("/release.json", request.url), { method: "GET" });
  const fallbackRes = await env.ASSETS.fetch(fallbackReq);
  const headers = new Headers(fallbackRes.headers);
  headers.delete("ETag");
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-PetitMeow-Release-Source", "static-fallback");
  return withSecurityHeaders(
    new Response(fallbackRes.body, { status: fallbackRes.status, headers }),
    "/api/github-live.json",
  );
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.hostname === "www.petitmeow.cn") {
      const target = new URL(`https://petitmeow.cn${url.pathname}${url.search}`);
      return Response.redirect(target.toString(), 301);
    }

    if (
      url.pathname === "/api/github-live.json" ||
      url.pathname === "/api/latest-release.json" ||
      url.pathname === "/api/releases"
    ) {
      return handleGithubLive(request, env, ctx);
    }

    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes, url.pathname);
  },
};
