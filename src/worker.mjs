/**
 * PetitMeow 官网 Cloudflare Worker 入口（零外部依赖 ESM，复用 ./shared/release-core.mjs）。
 * 特性：
 * 1. www.petitmeow.cn -> https://petitmeow.cn 301 永久重定向；*.workers.dev 自动附加 X-Robots-Tag: noindex, nofollow；
 * 2. /api/github-live.json（兼容别名 /api/latest-release.json、/api/releases）：
 *    - Repo API（Star/Fork/Issues）与 Releases API（分页最多 3 页 + /releases/latest 兜底）独立 try/catch 降级；
 *    - 支持可选 env.GITHUB_TOKEN 提升 GitHub API 限额，防止 Cloudflare 共享出口 IP 403 限流；
 *    - 双通道输出 latest / latestStable 与 latestPrerelease，与构建期共用同一套选版与 SHA-256 校验逻辑；
 *    - 模块级 in-flight Promise 并发合并（解耦首并发请求对象）；仅完整实时数据写入 caches.default；
 *      partial-live 与静态降级均记录退避时间戳、禁止写入边缘缓存并强制 Cache-Control: no-store；
 * 3. /sync-state.json 强制 Cache-Control: no-store，保证 CI 每小时检测即时读取线上最新部署指纹；
 * 4. 静态 /assets/* 由 Cloudflare Static Assets（runWorkerFirst: ["/*", "!/assets/*"]）与 dist/_headers 直出，
 *    其余路由经 env.ASSETS.fetch(request) 返回并统一附加安全响应头。
 */

import {
  GITHUB_API_REPO,
  RELEASES_URL,
  REPO_SLUG,
  SIGNING_FINGERPRINT_COLON,
  buildHistoryRecords,
  buildReleaseRecord,
  fetchPaginatedReleases,
  parseRepoStats,
  resolveReleaseHashes,
  selectReleaseCandidates,
} from "./shared/release-core.mjs";

const LIVE_CACHE_TTL_SEC = 300;
const FAIL_BACKOFF_MS = 20_000;
const STATIC_RELEASE_URL = "https://petitmeow.cn/release.json";
const LIVE_CACHE_KEY_URL = "https://petitmeow.cn/api/github-live.json";

// 模块级并发合并与失败退避状态（Isolate 生命周期内有效）
let inflightRefresh = null;
let lastFailureAt = 0;

async function fetchRepoStatsSafe(headers) {
  try {
    const res = await fetch(GITHUB_API_REPO, { headers, signal: AbortSignal.timeout(4500) });
    if (!res.ok) return null;
    const json = await res.json();
    return parseRepoStats(json);
  } catch {
    return null;
  }
}

async function fetchReleasesSafe(headers) {
  try {
    const rawList = await fetchPaginatedReleases(headers, fetch, {
      timeoutMs: 5000,
      latestTimeoutMs: 3500,
    });
    if (!rawList) return null;

    const selected = selectReleaseCandidates(rawList);
    if (!selected) return null;

    const { withApk, stableEntry, primaryEntry, prereleaseEntry } = selected;
    const needSeparatePre =
      Boolean(prereleaseEntry) && prereleaseEntry.raw.tag_name !== primaryEntry.raw.tag_name;

    const [primaryHashes, preHashes] = await Promise.all([
      resolveReleaseHashes(primaryEntry.assets, { timeoutMs: 3000 }),
      needSeparatePre
        ? resolveReleaseHashes(prereleaseEntry.assets, { timeoutMs: 3000 })
        : Promise.resolve(null),
    ]);

    const latest = buildReleaseRecord(primaryEntry, primaryHashes);
    const latestStable = stableEntry ? latest : null;
    const latestPrerelease = prereleaseEntry
      ? needSeparatePre
        ? buildReleaseRecord(prereleaseEntry, preHashes)
        : latest
      : null;

    return {
      latest,
      latestStable,
      latestPrerelease,
      history: buildHistoryRecords(withApk, 8),
    };
  } catch {
    return null;
  }
}

async function readStaticSnapshot(env) {
  try {
    const fallbackReq = new Request(STATIC_RELEASE_URL, { method: "GET" });
    const res = await env.ASSETS.fetch(fallbackReq);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchCombinedLivePayload(env) {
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
  const staticSnap = !releaseData ? await readStaticSnapshot(env) : null;
  const effectiveLatest = releaseData?.latest || staticSnap?.latest || null;
  if (!effectiveLatest?.apk?.url) return null;

  return {
    source: releaseData ? "worker-github-live" : "worker-partial-live",
    fetchedAt: new Date().toISOString(),
    repo: REPO_SLUG,
    releasesUrl: RELEASES_URL,
    signingFingerprint: SIGNING_FINGERPRINT_COLON,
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

function withSecurityHeaders(response, url) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "DENY");

  if (url.hostname.toLowerCase().endsWith(".workers.dev")) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  if (response.status >= 400) {
    headers.set("Cache-Control", "no-store");
  } else if (response.status === 200 && url.pathname === "/sync-state.json") {
    headers.set("Cache-Control", "no-store");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleGithubLive(env, ctx, url) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(LIVE_CACHE_KEY_URL, { method: "GET" });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return withSecurityHeaders(cached, url);
    }
  }

  const now = Date.now();
  const inBackoff = lastFailureAt > 0 && now - lastFailureAt < FAIL_BACKOFF_MS;

  if (!inBackoff) {
    if (!inflightRefresh) {
      inflightRefresh = (async () => {
        const payload = await fetchCombinedLivePayload(env);
        if (payload?.source === "worker-github-live" && payload?.latest?.apk?.url) {
          lastFailureAt = 0;
          return { kind: "live", body: JSON.stringify(payload), cacheWritten: false };
        }
        // worker-partial-live 或全上游失败：记录退避时间且绝不污染 caches.default
        lastFailureAt = Date.now();
        if (payload?.source === "worker-partial-live" && payload?.latest?.apk?.url) {
          return { kind: "partial", body: JSON.stringify(payload) };
        }
        return { kind: "fail", body: null };
      })().finally(() => {
        inflightRefresh = null;
      });
    }

    const result = await inflightRefresh;
    if (result.kind === "live" && result.body) {
      const liveHeaders = {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${LIVE_CACHE_TTL_SEC}, stale-while-revalidate=3600`,
      };
      if (cache && !result.cacheWritten) {
        result.cacheWritten = true;
        const toCache = new Response(result.body, { status: 200, headers: liveHeaders });
        const putTask = Promise.resolve()
          .then(() => cache.put(cacheKey, toCache))
          .catch(() => {});
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(putTask);
        else await putTask;
      }
      return withSecurityHeaders(
        new Response(result.body, { status: 200, headers: liveHeaders }),
        url,
      );
    }

    if (result.kind === "partial" && result.body) {
      return withSecurityHeaders(
        new Response(result.body, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-PetitMeow-Release-Source": "partial-live",
          },
        }),
        url,
      );
    }
  }

  // 退避或全部上游失败时回退固定静态快照：禁止写入边缘缓存并剥离 ETag，避免限流恢复后继续命中陈旧快照
  const fallbackReq = new Request(STATIC_RELEASE_URL, { method: "GET" });
  const fallbackRes = await env.ASSETS.fetch(fallbackReq);
  const headers = new Headers(fallbackRes.headers);
  headers.delete("ETag");
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-PetitMeow-Release-Source", "static-fallback");
  return withSecurityHeaders(
    new Response(fallbackRes.body, { status: fallbackRes.status, headers }),
    url,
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
      return handleGithubLive(env, ctx, url);
    }

    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes, url);
  },
};
