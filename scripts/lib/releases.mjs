/**
 * 构建期 GitHub 仓库统计（Star/Fork/Issues）与 Releases 同步规范化模块。
 * 与 src/worker.mjs 共享完全一致的选版与 SHA-256 抽取优先级：
 * 1. 拉取 per_page=10，优先首个含可用 arm64-v8a APK 的正式版，其次首个含 APK 的预发布版；
 * 2. 所有 URL 仅放行 https://github.com/huanxin886/PetitMeow/...，严格校验 tag 与文件名防 XSS；
 * 3. SHA-256 优先级：asset.digest -> .apk.sha256 -> SHA256SUMS.txt 精确文件名匹配。
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { REPO_SLUG, RELEASES_URL, SIGNING_FINGERPRINT_COLON } from "../../src/data/site-data.mjs";

const GITHUB_API_REPO = `https://api.github.com/repos/${REPO_SLUG}`;
const GITHUB_API_RELEASES = `https://api.github.com/repos/${REPO_SLUG}/releases?per_page=10`;
const ALLOWED_URL_RE = /^https:\/\/github\.com\/huanxin886\/PetitMeow\/[^\s"'<>]+$/;
const SAFE_TAG_RE = /^[A-Za-z0-9._+-]{1,80}$/;
const SAFE_ASSET_NAME_RE = /^[A-Za-z0-9._-]{1,120}$/;

export function isAllowedRepoUrl(url) {
  return typeof url === "string" && ALLOWED_URL_RE.test(url);
}

export function extractDigestSha256(digest) {
  if (typeof digest !== "string") return null;
  const cleaned = digest.trim().replace(/^sha256:/i, "");
  return /^[a-f0-9]{64}$/i.test(cleaned) ? cleaned.toLowerCase() : null;
}

export function parseSha256SumsForFile(text, filename) {
  if (typeof text !== "string" || !filename) return null;
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (const line of lines) {
    const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (!m) continue;
    const candidate = m[2].trim().replace(/^\.\//, "");
    if (candidate === filename) {
      return m[1].toLowerCase();
    }
  }
  return null;
}

export function pickReleaseAssets(assets = []) {
  const list = (Array.isArray(assets) ? assets : []).filter(
    (a) =>
      a &&
      typeof a.name === "string" &&
      SAFE_ASSET_NAME_RE.test(a.name) &&
      isAllowedRepoUrl(a.browser_download_url),
  );

  const apk = list.find((a) => /^PetitMeow-.*-arm64-v8a\.apk$/i.test(a.name)) || null;
  const apkSha = apk
    ? list.find((a) => a.name.toLowerCase() === `${apk.name.toLowerCase()}.sha256`) || null
    : null;
  const resourceFull =
    list.find(
      (a) => /^petitmeow-resource-v[^/]*\.zip$/i.test(a.name) && !/-lite\.zip$/i.test(a.name),
    ) || null;
  const resourceLite =
    list.find((a) => /^petitmeow-resource-v[^/]*-lite\.zip$/i.test(a.name)) || null;
  const shaSums = list.find((a) => /^SHA256SUMS\.txt$/i.test(a.name)) || null;

  const packAsset = (a) =>
    a
      ? {
          name: a.name,
          url: a.browser_download_url,
          size: Number(a.size) || 0,
          sha256: extractDigestSha256(a.digest),
        }
      : null;

  return {
    apk: packAsset(apk),
    apkShaUrl: apkSha ? apkSha.browser_download_url : null,
    resourceFull: packAsset(resourceFull),
    resourceLite: packAsset(resourceLite),
    shaSumsUrl: shaSums ? shaSums.browser_download_url : null,
  };
}

async function fetchTextSafe(url, headers, timeoutMs = 5000) {
  if (!isAllowedRepoUrl(url)) return null;
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * 将 GitHub API 数据规整为受信任且安全校验过的 release.json 结构。
 * 找不到带合法 APK 的发行版时返回 null，绝不产生 apk: null 的主发行记录。
 */
export function normalizeReleases(rawList = [], repoStats = null, resolvedHashes = {}) {
  const valid = (Array.isArray(rawList) ? rawList : []).filter(
    (r) => r && !r.draft && typeof r.tag_name === "string" && SAFE_TAG_RE.test(r.tag_name),
  );
  if (valid.length === 0) return null;

  const withApk = valid
    .map((r) => ({ raw: r, assets: pickReleaseAssets(r.assets) }))
    .filter((entry) => entry.assets.apk);
  if (withApk.length === 0) return null;

  const primaryEntry = withApk.find((e) => !e.raw.prerelease) || withApk[0];
  const primary = primaryEntry.raw;
  const pa = primaryEntry.assets;

  const safeHtmlUrl = (u) => (isAllowedRepoUrl(u) ? u : RELEASES_URL);
  const safeName = (n, fallback) =>
    typeof n === "string" && n.trim().length > 0 ? n.trim().slice(0, 120) : fallback;

  const apkSha = resolvedHashes.apkSha256 || pa.apk.sha256 || null;
  const fullSha = resolvedHashes.resourceFullSha256 || pa.resourceFull?.sha256 || null;
  const liteSha = resolvedHashes.resourceLiteSha256 || pa.resourceLite?.sha256 || null;

  const history = withApk.slice(0, 8).map(({ raw: r, assets: a }) => ({
    tag: r.tag_name,
    name: safeName(r.name, r.tag_name),
    prerelease: Boolean(r.prerelease),
    publishedAt: typeof r.published_at === "string" ? r.published_at : "",
    htmlUrl: safeHtmlUrl(r.html_url),
    apk: a.apk ? { name: a.apk.name, url: a.apk.url, size: a.apk.size } : null,
    resourceFull: a.resourceFull
      ? { name: a.resourceFull.name, url: a.resourceFull.url, size: a.resourceFull.size }
      : null,
    resourceLite: a.resourceLite
      ? { name: a.resourceLite.name, url: a.resourceLite.url, size: a.resourceLite.size }
      : null,
  }));

  return {
    source: "github-api",
    fetchedAt: new Date().toISOString(),
    repo: REPO_SLUG,
    releasesUrl: RELEASES_URL,
    signingFingerprint: SIGNING_FINGERPRINT_COLON,
    stars:
      typeof repoStats?.stargazers_count === "number" && Number.isFinite(repoStats.stargazers_count)
        ? repoStats.stargazers_count
        : null,
    forks:
      typeof repoStats?.forks_count === "number" && Number.isFinite(repoStats.forks_count)
        ? repoStats.forks_count
        : null,
    openIssues:
      typeof repoStats?.open_issues_count === "number" && Number.isFinite(repoStats.open_issues_count)
        ? repoStats.open_issues_count
        : null,
    latest: {
      tag: primary.tag_name,
      name: safeName(primary.name, primary.tag_name),
      prerelease: Boolean(primary.prerelease),
      publishedAt: typeof primary.published_at === "string" ? primary.published_at : "",
      htmlUrl: safeHtmlUrl(primary.html_url),
      apk: { ...pa.apk, sha256: apkSha },
      resourceFull: pa.resourceFull ? { ...pa.resourceFull, sha256: fullSha } : null,
      resourceLite: pa.resourceLite ? { ...pa.resourceLite, sha256: liteSha } : null,
      shaSumsUrl: pa.shaSumsUrl,
    },
    history,
  };
}

/**
 * 解析并补齐最新发行版的 SHA-256（asset.digest -> .apk.sha256 -> SHA256SUMS.txt）。
 */
async function resolveLatestHashes(primaryAssets, headers) {
  let apkSha256 = primaryAssets.apk?.sha256 || null;
  let resourceFullSha256 = primaryAssets.resourceFull?.sha256 || null;
  let resourceLiteSha256 = primaryAssets.resourceLite?.sha256 || null;

  if (!apkSha256 && primaryAssets.apkShaUrl) {
    const txt = await fetchTextSafe(primaryAssets.apkShaUrl, headers);
    if (txt) {
      const m = txt.match(/\b([a-f0-9]{64})\b/i);
      if (m) apkSha256 = m[1].toLowerCase();
    }
  }

  if (
    primaryAssets.shaSumsUrl &&
    (!apkSha256 ||
      (primaryAssets.resourceFull && !resourceFullSha256) ||
      (primaryAssets.resourceLite && !resourceLiteSha256))
  ) {
    const sums = await fetchTextSafe(primaryAssets.shaSumsUrl, headers);
    if (sums) {
      if (!apkSha256 && primaryAssets.apk) {
        apkSha256 = parseSha256SumsForFile(sums, primaryAssets.apk.name);
      }
      if (!resourceFullSha256 && primaryAssets.resourceFull) {
        resourceFullSha256 = parseSha256SumsForFile(sums, primaryAssets.resourceFull.name);
      }
      if (!resourceLiteSha256 && primaryAssets.resourceLite) {
        resourceLiteSha256 = parseSha256SumsForFile(sums, primaryAssets.resourceLite.name);
      }
    }
  }

  return { apkSha256, resourceFullSha256, resourceLiteSha256 };
}

/**
 * 获取最新版本与仓库 Star 快照：GitHub API -> 本地兜底 release-fallback.json。
 */
export async function loadReleaseSnapshot(projectRoot) {
  const apiHeaders = {
    "User-Agent": "PetitMeow-Website",
    Accept: "application/vnd.github+json",
  };
  if (process.env.GITHUB_TOKEN) {
    apiHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const rawHeaders = { "User-Agent": "PetitMeow-Website" };

  if (process.env.PETITMEOW_OFFLINE !== "1") {
    try {
      const [repoRes, relRes] = await Promise.all([
        fetch(GITHUB_API_REPO, { headers: apiHeaders, signal: AbortSignal.timeout(8000) }),
        fetch(GITHUB_API_RELEASES, { headers: apiHeaders, signal: AbortSignal.timeout(8000) }),
      ]);
      if (relRes.ok) {
        const [repoJson, relList] = await Promise.all([
          repoRes.ok ? repoRes.json() : Promise.resolve(null),
          relRes.json(),
        ]);
        const pre = normalizeReleases(relList, repoJson);
        if (pre?.latest?.apk) {
          const rawPrimary = relList.find((r) => r.tag_name === pre.latest.tag);
          const primaryAssets = pickReleaseAssets(rawPrimary?.assets);
          const hashes = await resolveLatestHashes(primaryAssets, rawHeaders);
          return normalizeReleases(relList, repoJson, hashes);
        }
      }
    } catch {
      // 网络受限或限流时自动回退本地静态基线
    }
  }

  const fallbackPath = path.join(projectRoot, "src", "data", "release-fallback.json");
  const raw = await readFile(fallbackPath, "utf8");
  return JSON.parse(raw);
}
