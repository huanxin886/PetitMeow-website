/**
 * PetitMeow Release 解析与校验核心模块（零 Node 依赖纯 ESM）。
 * 同时供构建期（scripts/lib/releases.mjs）与 Cloudflare Worker 边缘运行时（src/worker.mjs）共享，
 * 保证双端在分页拉取、资产选型、SHA-256 抽取、URL/Tag 白名单与预发布比较上 100% 一致。
 */

export const REPO_SLUG = "huanxin886/PetitMeow";
export const RELEASES_URL = `https://github.com/${REPO_SLUG}/releases`;
export const GITHUB_API_REPO = `https://api.github.com/repos/${REPO_SLUG}`;
export const GITHUB_API_RELEASES_BASE = `https://api.github.com/repos/${REPO_SLUG}/releases`;
export const GITHUB_API_RELEASE_LATEST = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
export const SIGNING_FINGERPRINT_COLON =
  "38:87:D9:63:02:D8:7B:F1:8D:48:71:39:CD:4B:4B:33:7B:51:86:01:41:D1:31:B1:65:AB:8F:AD:14:5D:46:67";

export const RELEASES_PER_PAGE = 30;
export const DEFAULT_MAX_RELEASE_PAGES = 3;

const ALLOWED_URL_RE = /^https:\/\/github\.com\/huanxin886\/PetitMeow\/[^\s"'<>]+$/;
export const SAFE_TAG_RE = /^[A-Za-z0-9._+-]{1,80}$/;
const SAFE_ASSET_NAME_RE = /^[A-Za-z0-9._-]{1,120}$/;
const RAW_DOWNLOAD_HEADERS = { "User-Agent": "PetitMeow-Website" };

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
  const resourceFull =
    list.find(
      (a) =>
        /^petitmeow-resource-v[^/]*\.zip$/i.test(a.name) &&
        !/-(?:lite|nomodels)\.zip$/i.test(a.name),
    ) ||
    list.find((a) => /^(?:.*-)?pi\.zip$/i.test(a.name)) ||
    null;
  const resourceLite =
    list.find((a) => /^petitmeow-resource-v[^/]*-(?:lite|nomodels)\.zip$/i.test(a.name)) ||
    list.find((a) => /^(?:.*-)?pi-nomodels\.zip$/i.test(a.name)) ||
    null;
  const shaSums = list.find((a) => /^(?:SHA256SUMS|checksums?)(?:\.txt)?$/i.test(a.name)) || null;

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
    apkShaUrl: findShaUrl(apk),
    apkUniversal: packAsset(apkUniversal),
    apkUniversalShaUrl: findShaUrl(apkUniversal),
    apkX86_64: packAsset(apkX86_64),
    apkX86_64ShaUrl: findShaUrl(apkX86_64),
    resourceFull: packAsset(resourceFull),
    resourceLite: packAsset(resourceLite),
    shaSumsUrl: shaSums ? shaSums.browser_download_url : null,
  };
}

function getReleaseTimestamp(raw) {
  if (typeof raw?.published_at === "string" && raw.published_at.trim()) {
    return raw.published_at.trim();
  }
  if (typeof raw?.created_at === "string" && raw.created_at.trim()) {
    return raw.created_at.trim();
  }
  return "";
}

function safeReleaseName(name, fallback) {
  return typeof name === "string" && name.trim().length > 0 ? name.trim().slice(0, 120) : fallback;
}

function safeHtmlUrl(url) {
  return isAllowedRepoUrl(url) ? url : RELEASES_URL;
}

function isNewerOrEarlierInList(preEntry, stableEntry, preIndex, stableIndex) {
  if (!stableEntry) return true;
  const preTime = Date.parse(getReleaseTimestamp(preEntry.raw));
  const stableTime = Date.parse(getReleaseTimestamp(stableEntry.raw));
  if (Number.isFinite(preTime) && Number.isFinite(stableTime)) {
    return preTime >= stableTime;
  }
  return preIndex < stableIndex;
}

function getTagHashes(resolvedHashes, tag, isPrimary) {
  if (!resolvedHashes || typeof resolvedHashes !== "object") return {};
  if (resolvedHashes[tag] && typeof resolvedHashes[tag] === "object") {
    return resolvedHashes[tag];
  }
  // 兼容旧单测直接传入扁平 { apkSha256, resourceFullSha256, resourceLiteSha256 }
  if (isPrimary) return resolvedHashes;
  return {};
}

export function buildReleaseRecord(entry, hashes = {}) {
  const { raw, assets } = entry;
  const mergeAsset = (asset, overrideSha) =>
    asset ? { ...asset, sha256: overrideSha || asset.sha256 || null } : null;

  return {
    tag: raw.tag_name,
    name: safeReleaseName(raw.name, raw.tag_name),
    prerelease: Boolean(raw.prerelease),
    publishedAt: getReleaseTimestamp(raw),
    htmlUrl: safeHtmlUrl(raw.html_url),
    apk: mergeAsset(assets.apk, hashes.apkSha256),
    apkUniversal: mergeAsset(assets.apkUniversal, hashes.apkUniversalSha256),
    apkX86_64: mergeAsset(assets.apkX86_64, hashes.apkX86_64Sha256),
    resourceFull: mergeAsset(assets.resourceFull, hashes.resourceFullSha256),
    resourceLite: mergeAsset(assets.resourceLite, hashes.resourceLiteSha256),
    shaSumsUrl: assets.shaSumsUrl,
  };
}

export function selectReleaseCandidates(rawList = []) {
  const seenTags = new Set();
  const valid = (Array.isArray(rawList) ? rawList : []).filter((r) => {
    if (!r || r.draft || typeof r.tag_name !== "string" || !SAFE_TAG_RE.test(r.tag_name)) {
      return false;
    }
    if (seenTags.has(r.tag_name)) return false;
    seenTags.add(r.tag_name);
    return true;
  });
  if (valid.length === 0) return null;

  const withApk = valid
    .map((r) => ({ raw: r, assets: pickReleaseAssets(r.assets) }))
    .filter((entry) => entry.assets.apk);
  if (withApk.length === 0) return null;

  const stableIndex = withApk.findIndex((e) => !e.raw.prerelease);
  const stableEntry = stableIndex >= 0 ? withApk[stableIndex] : null;
  const primaryEntry = stableEntry || withApk[0];

  const preIndex = withApk.findIndex((e) => Boolean(e.raw.prerelease));
  const candidatePre = preIndex >= 0 ? withApk[preIndex] : null;
  const prereleaseEntry =
    candidatePre && isNewerOrEarlierInList(candidatePre, stableEntry, preIndex, stableIndex)
      ? candidatePre
      : null;

  return { withApk, stableEntry, primaryEntry, prereleaseEntry };
}

export function buildHistoryRecords(withApk, limit = 8) {
  const compactAsset = (a) => (a ? { name: a.name, url: a.url, size: a.size } : null);
  return withApk.slice(0, limit).map(({ raw: r, assets: a }) => ({
    tag: r.tag_name,
    name: safeReleaseName(r.name, r.tag_name),
    prerelease: Boolean(r.prerelease),
    publishedAt: getReleaseTimestamp(r),
    htmlUrl: safeHtmlUrl(r.html_url),
    apk: compactAsset(a.apk),
    apkUniversal: compactAsset(a.apkUniversal),
    apkX86_64: compactAsset(a.apkX86_64),
    resourceFull: compactAsset(a.resourceFull),
    resourceLite: compactAsset(a.resourceLite),
  }));
}

export function parseRepoStats(repoJson) {
  if (!repoJson || typeof repoJson !== "object") return null;
  const parseCount = (val) =>
    typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : null;
  return {
    stars: parseCount(repoJson.stargazers_count ?? repoJson.stars),
    forks: parseCount(repoJson.forks_count ?? repoJson.forks),
    openIssues: parseCount(repoJson.open_issues_count ?? repoJson.openIssues),
  };
}

/**
 * 将 GitHub API 数据规整为受信任且安全校验过的双通道 release.json 结构。
 * 找不到带合法 APK 的发行版时返回 null，绝不产生 apk: null 的主发行记录。
 */
export function normalizeReleases(rawList = [], repoStats = null, resolvedHashes = {}, options = {}) {
  const selected = selectReleaseCandidates(rawList);
  if (!selected) return null;

  const { withApk, stableEntry, primaryEntry, prereleaseEntry } = selected;
  const latest = buildReleaseRecord(
    primaryEntry,
    getTagHashes(resolvedHashes, primaryEntry.raw.tag_name, true),
  );
  const latestStable = stableEntry
    ? buildReleaseRecord(stableEntry, getTagHashes(resolvedHashes, stableEntry.raw.tag_name, true))
    : null;
  const latestPrerelease = prereleaseEntry
    ? buildReleaseRecord(
        prereleaseEntry,
        getTagHashes(
          resolvedHashes,
          prereleaseEntry.raw.tag_name,
          prereleaseEntry.raw.tag_name === primaryEntry.raw.tag_name,
        ),
      )
    : null;

  const stats = parseRepoStats(repoStats);
  return {
    source: options.source || "github-api",
    fetchedAt: new Date().toISOString(),
    repo: REPO_SLUG,
    releasesUrl: RELEASES_URL,
    signingFingerprint: SIGNING_FINGERPRINT_COLON,
    // 严格保留 null 语义：Repo API 失败时不把未知 Star 错写成 0
    stars: stats ? stats.stars : null,
    forks: stats ? stats.forks : null,
    openIssues: stats ? stats.openIssues : null,
    latest,
    latestStable,
    latestPrerelease,
    history: buildHistoryRecords(withApk, 8),
  };
}

async function fetchTextSafe(url, { headers = RAW_DOWNLOAD_HEADERS, timeoutMs = 5000, fetchImpl = fetch } = {}) {
  if (!isAllowedRepoUrl(url)) return null;
  try {
    const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * 并行解析并补齐单个发行版的 SHA-256（asset.digest -> 并行 .apk.sha256 -> SHA256SUMS.txt）。
 * 下载附件默认仅发 User-Agent，不携带 Authorization，避免重定向到对象存储时泄露凭据或被拒。
 */
export async function resolveReleaseHashes(
  assets,
  { headers = RAW_DOWNLOAD_HEADERS, timeoutMs = 5000, fetchImpl = fetch } = {},
) {
  let apkSha256 = assets.apk?.sha256 || null;
  let apkUniversalSha256 = assets.apkUniversal?.sha256 || null;
  let apkX86_64Sha256 = assets.apkX86_64?.sha256 || null;
  let resourceFullSha256 = assets.resourceFull?.sha256 || null;
  let resourceLiteSha256 = assets.resourceLite?.sha256 || null;

  const readSingleSha = async (shaUrl) => {
    if (!shaUrl) return null;
    const txt = await fetchTextSafe(shaUrl, { headers, timeoutMs, fetchImpl });
    const m = txt && txt.match(/\b([a-f0-9]{64})\b/i);
    return m ? m[1].toLowerCase() : null;
  };

  // 并行拉取缺失的单文件 .sha256，消除串行往返延迟
  const [fApk, fUni, fX86] = await Promise.all([
    !apkSha256 && assets.apkShaUrl ? readSingleSha(assets.apkShaUrl) : Promise.resolve(null),
    !apkUniversalSha256 && assets.apkUniversalShaUrl
      ? readSingleSha(assets.apkUniversalShaUrl)
      : Promise.resolve(null),
    !apkX86_64Sha256 && assets.apkX86_64ShaUrl
      ? readSingleSha(assets.apkX86_64ShaUrl)
      : Promise.resolve(null),
  ]);
  if (fApk) apkSha256 = fApk;
  if (fUni) apkUniversalSha256 = fUni;
  if (fX86) apkX86_64Sha256 = fX86;

  const needsSums =
    !apkSha256 ||
    (assets.apkUniversal && !apkUniversalSha256) ||
    (assets.apkX86_64 && !apkX86_64Sha256) ||
    (assets.resourceFull && !resourceFullSha256) ||
    (assets.resourceLite && !resourceLiteSha256);

  if (assets.shaSumsUrl && needsSums) {
    const sums = await fetchTextSafe(assets.shaSumsUrl, { headers, timeoutMs, fetchImpl });
    if (sums) {
      if (!apkSha256 && assets.apk) apkSha256 = parseSha256SumsForFile(sums, assets.apk.name);
      if (!apkUniversalSha256 && assets.apkUniversal) {
        apkUniversalSha256 = parseSha256SumsForFile(sums, assets.apkUniversal.name);
      }
      if (!apkX86_64Sha256 && assets.apkX86_64) {
        apkX86_64Sha256 = parseSha256SumsForFile(sums, assets.apkX86_64.name);
      }
      if (!resourceFullSha256 && assets.resourceFull) {
        resourceFullSha256 = parseSha256SumsForFile(sums, assets.resourceFull.name);
      }
      if (!resourceLiteSha256 && assets.resourceLite) {
        resourceLiteSha256 = parseSha256SumsForFile(sums, assets.resourceLite.name);
      }
    }
  }

  return {
    apkSha256,
    apkUniversalSha256,
    apkX86_64Sha256,
    resourceFullSha256,
    resourceLiteSha256,
  };
}

/**
 * 分页拉取 GitHub Releases（每页 30 条，默认最多 3 页），确保高频预览版不会挤掉最新正式版；
 * 若分页结果均无正式版，额外请求 /releases/latest 兜底。
 */
export async function fetchPaginatedReleases(
  apiHeaders,
  fetchImpl = fetch,
  {
    maxPages = DEFAULT_MAX_RELEASE_PAGES,
    perPage = RELEASES_PER_PAGE,
    timeoutMs = 8000,
    latestTimeoutMs = 6000,
  } = {},
) {
  const combined = [];
  let hasStableWithApk = false;

  for (let page = 1; page <= maxPages; page++) {
    const url = `${GITHUB_API_RELEASES_BASE}?per_page=${perPage}&page=${page}`;
    const res = await fetchImpl(url, { headers: apiHeaders, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      if (page === 1) return null;
      break;
    }
    const pageList = await res.json();
    if (!Array.isArray(pageList) || pageList.length === 0) break;

    combined.push(...pageList);
    if (
      pageList.some(
        (r) =>
          r &&
          !r.draft &&
          !r.prerelease &&
          SAFE_TAG_RE.test(r.tag_name || "") &&
          pickReleaseAssets(r.assets).apk,
      )
    ) {
      hasStableWithApk = true;
    }

    if (hasStableWithApk || pageList.length < perPage) break;
  }

  if (!hasStableWithApk && combined.length > 0) {
    try {
      const latestRes = await fetchImpl(GITHUB_API_RELEASE_LATEST, {
        headers: apiHeaders,
        signal: AbortSignal.timeout(latestTimeoutMs),
      });
      if (latestRes.ok) {
        const latestStableRaw = await latestRes.json();
        if (latestStableRaw && typeof latestStableRaw.tag_name === "string") {
          combined.push(latestStableRaw);
        }
      }
    } catch {
      // 忽略 /releases/latest 404（仓库尚无正式版时）
    }
  }

  return combined.length > 0 ? combined : null;
}
