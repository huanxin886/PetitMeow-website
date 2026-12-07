/**
 * PetitMeow 官网 Cloudflare Worker 入口（零外部依赖单文件 ESM）。
 * 特性：
 * 1. www.petitmeow.cn -> https://petitmeow.cn 301 永久重定向；
 * 2. /api/github-live.json（兼容别名 /api/latest-release.json）：
 *    - Repo API（Star/Fork/Issues）与 Releases API（per_page=10）独立 try/catch 降级，一方失败不影响另一方；
 *    - 模块级 in-flight Promise 并发合并，防止冷缓存雪崩；失败设 20s 退避且绝不覆盖有效快照；
 *    - 保留 stars: null 语义，不在 Repo API 失败时伪造 0；绝不缓存 apk: null 的 200 响应；
 * 3. 其余请求转交 env.ASSETS.fetch(request)，附加安全响应头与精确分级缓存控制。
 */

const REPO_SLUG = "huanxin886/PetitMeow";
const REPO_API = `https://api.github.com/repos/${REPO_SLUG}`;
const RELEASES_API = `https://api.github.com/repos/${REPO_SLUG}/releases?per_page=10`;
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

  const apk = list.find((a) => /^PetitMeow-.*-arm64-v8a\.apk$/i.test(a.name)) || null;
  const apkSha = apk
    ? list.find((a) => a.name.toLowerCase() === `${apk.name.toLowerCase()}.sha256`) || null
    : null;
  const resFull =
    list.find(
      (a) => /^petitmeow-resource-v[^/]*\.zip$/i.test(a.name) && !/-lite\.zip$/i.test(a.name),
    ) || null;
  const resLite = list.find((a) => /^petitmeow-resource-v[^/]*-lite\.zip$/i.test(a.name)) || null;
  const shaSums = list.find((a) => /^SHA256SUMS\.txt$/i.test(a.name)) || null;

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
    apkShaUrl: apkSha ? apkSha.browser_download_url : null,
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
    const list = await res.json();
    const valid = (Array.isArray(list) ? list : []).filter(
      (r) => r && !r.draft && typeof r.tag_name === "string" && SAFE_TAG_RE.test(r.tag_name),
    );
    const withApk = valid
      .map((r) => ({ raw: r, assets: pickAssets(r.assets) }))
      .filter((entry) => entry.assets.apk);
    if (withApk.length === 0) return null;

    const primaryEntry = withApk.find((e) => !e.raw.prerelease) || withApk[0];
    const primary = primaryEntry.raw;
    const pa = primaryEntry.assets;

    let apkSha256 = pa.apk.sha256 || null;
    let fullSha = pa.resourceFull?.sha256 || null;
    let liteSha = pa.resourceLite?.sha256 || null;

    if (!apkSha256 && pa.apkShaUrl) {
      const txt = await fetchText(pa.apkShaUrl);
      const m = txt && txt.match(/\b([a-f0-9]{64})\b/i);
      if (m) apkSha256 = m[1].toLowerCase();
    }
    if (
      pa.shaSumsUrl &&
      (!apkSha256 || (pa.resourceFull && !fullSha) || (pa.resourceLite && !liteSha))
    ) {
      const sums = await fetchText(pa.shaSumsUrl);
      if (sums) {
        if (!apkSha256) apkSha256 = parseSha256SumsForFile(sums, pa.apk.name);
        if (!fullSha && pa.resourceFull) fullSha = parseSha256SumsForFile(sums, pa.resourceFull.name);
        if (!liteSha && pa.resourceLite) liteSha = parseSha256SumsForFile(sums, pa.resourceLite.name);
      }
    }

    return {
      latest: {
        tag: primary.tag_name,
        name: primary.name || primary.tag_name,
        prerelease: Boolean(primary.prerelease),
        publishedAt: primary.published_at || primary.created_at || "",
        htmlUrl: isAllowedUrl(primary.html_url) ? primary.html_url : RELEASES_URL,
        apk: { ...pa.apk, sha256: apkSha256 },
        resourceFull: pa.resourceFull ? { ...pa.resourceFull, sha256: fullSha } : null,
        resourceLite: pa.resourceLite ? { ...pa.resourceLite, sha256: liteSha } : null,
        shaSumsUrl: pa.shaSumsUrl,
      },
      history: withApk.slice(0, 8).map(({ raw: r, assets: a }) => ({
        tag: r.tag_name,
        name: r.name || r.tag_name,
        prerelease: Boolean(r.prerelease),
        publishedAt: r.published_at || r.created_at || "",
        htmlUrl: isAllowedUrl(r.html_url) ? r.html_url : RELEASES_URL,
        apk: a.apk ? { name: a.apk.name, url: a.apk.url, size: a.apk.size } : null,
        resourceFull: a.resourceFull
          ? { name: a.resourceFull.name, url: a.resourceFull.url, size: a.resourceFull.size }
          : null,
        resourceLite: a.resourceLite
          ? { name: a.resourceLite.name, url: a.resourceLite.url, size: a.resourceLite.size }
          : null,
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
    if (pathname.startsWith("/assets/fonts/")) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else if (pathname.startsWith("/assets/art/") || pathname.startsWith("/assets/screens/")) {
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
                "Cache-Control": `public, max-age=${LIVE_CACHE_TTL_SEC}`,
              },
            });
            try {
              await cache.put(cacheKey, toCache);
            } catch {}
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
          "Cache-Control": `public, max-age=${LIVE_CACHE_TTL_SEC}`,
        },
      });
      return withSecurityHeaders(fresh, "/api/github-live.json");
    }
  }

  // 退避或全部上游失败时回退静态快照（不写入长期边缘缓存，不覆盖有效缓存）
  const fallbackReq = new Request(new URL("/release.json", request.url), { method: "GET" });
  const fallbackRes = await env.ASSETS.fetch(fallbackReq);
  const headers = new Headers(fallbackRes.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", fallbackRes.status === 200 ? "public, max-age=60" : "no-store");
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

    if (url.pathname === "/api/github-live.json" || url.pathname === "/api/latest-release.json") {
      return handleGithubLive(request, env, ctx);
    }

    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes, url.pathname);
  },
};
