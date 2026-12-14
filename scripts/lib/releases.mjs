/**
 * 构建期 GitHub 仓库统计（Star/Fork/Issues）与 Releases 双通道规范化模块（零第三方依赖）。
 * 与 src/worker.mjs 共享一致的选版与 SHA-256 抽取优先级：
 * 1. 分页拉取 per_page=30（最多 3 页，并在全为预发布时兜底查询 /releases/latest），防止高频预览版挤出正式版；
 * 2. 同时追踪最新稳定版（latest / latestStable）与最新预发布版（latestPrerelease）及其 arm64-v8a / universal / x86_64 产物；
 * 3. 所有 URL 仅放行 https://github.com/huanxin886/PetitMeow/...，严格校验 tag 与文件名防 XSS；
 * 4. 导出 computeReleasesFingerprint(release)：仅对版本与产物摘要求 SHA-256，剔除 stars/forks/fetchedAt 噪声。
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { REPO_SLUG, RELEASES_URL, SIGNING_FINGERPRINT_COLON } from "../../src/data/site-data.mjs";

const GITHUB_API_REPO = `https://api.github.com/repos/${REPO_SLUG}`;
const GITHUB_API_RELEASES_BASE = `https://api.github.com/repos/${REPO_SLUG}/releases`;
const GITHUB_API_RELEASE_LATEST = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const RELEASES_PER_PAGE = 30;
const MAX_RELEASE_PAGES = 3;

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

function getTagHashes(resolvedHashes, tag, isPrimary) {
  if (!resolvedHashes || typeof resolvedHashes !== "object") return {};
  if (resolvedHashes[tag] && typeof resolvedHashes[tag] === "object") {
    return resolvedHashes[tag];
  }
  // 兼容旧单测直接传入扁平 { apkSha256, resourceFullSha256, resourceLiteSha256 }
  if (isPrimary) return resolvedHashes;
  return {};
}

function buildReleaseRecord(entry, hashes = {}) {
  const { raw, assets } = entry;
  const safeHtmlUrl = (u) => (isAllowedRepoUrl(u) ? u : RELEASES_URL);
  const safeName = (n, fallback) =>
    typeof n === "string" && n.trim().length > 0 ? n.trim().slice(0, 120) : fallback;

  const mergeAsset = (asset, overrideSha) =>
    asset ? { ...asset, sha256: overrideSha || asset.sha256 || null } : null;

  return {
    tag: raw.tag_name,
    name: safeName(raw.name, raw.tag_name),
    prerelease: Boolean(raw.prerelease),
    publishedAt: typeof raw.published_at === "string" ? raw.published_at : "",
    htmlUrl: safeHtmlUrl(raw.html_url),
    apk: mergeAsset(assets.apk, hashes.apkSha256),
    apkUniversal: mergeAsset(assets.apkUniversal, hashes.apkUniversalSha256),
    apkX86_64: mergeAsset(assets.apkX86_64, hashes.apkX86_64Sha256),
    resourceFull: mergeAsset(assets.resourceFull, hashes.resourceFullSha256),
    resourceLite: mergeAsset(assets.resourceLite, hashes.resourceLiteSha256),
    shaSumsUrl: assets.shaSumsUrl,
  };
}

function isNewerOrEarlierInList(preEntry, stableEntry, preIndex, stableIndex) {
  if (!stableEntry) return true;
  const preTime = Date.parse(preEntry.raw.published_at || "");
  const stableTime = Date.parse(stableEntry.raw.published_at || "");
  if (Number.isFinite(preTime) && Number.isFinite(stableTime)) {
    return preTime >= stableTime;
  }
  return preIndex < stableIndex;
}

/**
 * 将 GitHub API 数据规整为受信任且安全校验过的双通道 release.json 结构。
 * 找不到带合法 APK 的发行版时返回 null，绝不产生 apk: null 的主发行记录。
 */
export function normalizeReleases(rawList = [], repoStats = null, resolvedHashes = {}) {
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

  const safeHtmlUrl = (u) => (isAllowedRepoUrl(u) ? u : RELEASES_URL);
  const safeName = (n, fallback) =>
    typeof n === "string" && n.trim().length > 0 ? n.trim().slice(0, 120) : fallback;
  const compactAsset = (a) => (a ? { name: a.name, url: a.url, size: a.size } : null);

  const history = withApk.slice(0, 8).map(({ raw: r, assets: a }) => ({
    tag: r.tag_name,
    name: safeName(r.name, r.tag_name),
    prerelease: Boolean(r.prerelease),
    publishedAt: typeof r.published_at === "string" ? r.published_at : "",
    htmlUrl: safeHtmlUrl(r.html_url),
    apk: compactAsset(a.apk),
    apkUniversal: compactAsset(a.apkUniversal),
    apkX86_64: compactAsset(a.apkX86_64),
    resourceFull: compactAsset(a.resourceFull),
    resourceLite: compactAsset(a.resourceLite),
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
    latest,
    latestStable,
    latestPrerelease,
    history,
  };
}

function canonicalizeAssetForFingerprint(asset) {
  if (!asset || typeof asset !== "object") return null;
  return {
    name: typeof asset.name === "string" ? asset.name : "",
    size: Number(asset.size) || 0,
    sha256: typeof asset.sha256 === "string" ? asset.sha256.toLowerCase() : null,
  };
}

function canonicalizeReleaseForFingerprint(rec) {
  if (!rec || typeof rec !== "object") return null;
  return {
    tag: typeof rec.tag === "string" ? rec.tag : "",
    prerelease: Boolean(rec.prerelease),
    publishedAt: typeof rec.publishedAt === "string" ? rec.publishedAt : "",
    htmlUrl: typeof rec.htmlUrl === "string" ? rec.htmlUrl : "",
    apk: canonicalizeAssetForFingerprint(rec.apk),
    apkUniversal: canonicalizeAssetForFingerprint(rec.apkUniversal),
    apkX86_64: canonicalizeAssetForFingerprint(rec.apkX86_64),
    resourceFull: canonicalizeAssetForFingerprint(rec.resourceFull),
    resourceLite: canonicalizeAssetForFingerprint(rec.resourceLite),
  };
}

/**
 * 计算确定性版本与发行产物指纹 releasesFingerprint：
 * 仅对 latest / latestStable / latestPrerelease / history 的版本与产物摘要求 SHA-256，
 * 刻意剔除 stars / forks / openIssues / fetchedAt / source，避免 Star 波动触发无意义重部署。
 */
export function computeReleasesFingerprint(release) {
  const payload = {
    latest: canonicalizeReleaseForFingerprint(release?.latest),
    latestStable: canonicalizeReleaseForFingerprint(release?.latestStable),
    latestPrerelease: canonicalizeReleaseForFingerprint(release?.latestPrerelease),
    history: (Array.isArray(release?.history) ? release.history : []).slice(0, 8).map((item) => ({
      tag: typeof item?.tag === "string" ? item.tag : "",
      prerelease: Boolean(item?.prerelease),
      publishedAt: typeof item?.publishedAt === "string" ? item.publishedAt : "",
      apk: item?.apk ? { name: item.apk.name || "", size: Number(item.apk.size) || 0 } : null,
      apkUniversal: item?.apkUniversal
        ? { name: item.apkUniversal.name || "", size: Number(item.apkUniversal.size) || 0 }
        : null,
      apkX86_64: item?.apkX86_64
        ? { name: item.apkX86_64.name || "", size: Number(item.apkX86_64.size) || 0 }
        : null,
      resourceFull: item?.resourceFull
        ? { name: item.resourceFull.name || "", size: Number(item.resourceFull.size) || 0 }
        : null,
      resourceLite: item?.resourceLite
        ? { name: item.resourceLite.name || "", size: Number(item.resourceLite.size) || 0 }
        : null,
    })),
  };

  return createHash("sha256").update(JSON.stringify(payload), "utf8").digest("hex");
}

/**
 * 解析并补齐单个发行版的 SHA-256（asset.digest -> .apk.sha256 -> SHA256SUMS.txt）。
 */
async function resolveReleaseHashes(assets, headers) {
  let apkSha256 = assets.apk?.sha256 || null;
  let apkUniversalSha256 = assets.apkUniversal?.sha256 || null;
  let apkX86_64Sha256 = assets.apkX86_64?.sha256 || null;
  let resourceFullSha256 = assets.resourceFull?.sha256 || null;
  let resourceLiteSha256 = assets.resourceLite?.sha256 || null;

  const tryReadSingleSha = async (shaUrl) => {
    if (!shaUrl) return null;
    const txt = await fetchTextSafe(shaUrl, headers);
    const m = txt && txt.match(/\b([a-f0-9]{64})\b/i);
    return m ? m[1].toLowerCase() : null;
  };

  if (!apkSha256 && assets.apkShaUrl) {
    apkSha256 = await tryReadSingleSha(assets.apkShaUrl);
  }
  if (!apkUniversalSha256 && assets.apkUniversalShaUrl) {
    apkUniversalSha256 = await tryReadSingleSha(assets.apkUniversalShaUrl);
  }
  if (!apkX86_64Sha256 && assets.apkX86_64ShaUrl) {
    apkX86_64Sha256 = await tryReadSingleSha(assets.apkX86_64ShaUrl);
  }

  const needsSums =
    !apkSha256 ||
    (assets.apkUniversal && !apkUniversalSha256) ||
    (assets.apkX86_64 && !apkX86_64Sha256) ||
    (assets.resourceFull && !resourceFullSha256) ||
    (assets.resourceLite && !resourceLiteSha256);

  if (assets.shaSumsUrl && needsSums) {
    const sums = await fetchTextSafe(assets.shaSumsUrl, headers);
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
 * 分页拉取 GitHub Releases（每页 30 条，最多 3 页），确保高频预览版不会挤掉最新正式版；
 * 若前 3 页均无正式版，额外请求 /releases/latest 兜底。
 */
export async function fetchPaginatedReleases(apiHeaders, fetchImpl = fetch) {
  const combined = [];
  let hasStableWithApk = false;

  for (let page = 1; page <= MAX_RELEASE_PAGES; page++) {
    const url = `${GITHUB_API_RELEASES_BASE}?per_page=${RELEASES_PER_PAGE}&page=${page}`;
    const res = await fetchImpl(url, { headers: apiHeaders, signal: AbortSignal.timeout(8000) });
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

    if (hasStableWithApk || pageList.length < RELEASES_PER_PAGE) break;
  }

  if (!hasStableWithApk && combined.length > 0) {
    try {
      const latestRes = await fetchImpl(GITHUB_API_RELEASE_LATEST, {
        headers: apiHeaders,
        signal: AbortSignal.timeout(6000),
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
      const [repoRes, relList] = await Promise.all([
        fetch(GITHUB_API_REPO, { headers: apiHeaders, signal: AbortSignal.timeout(8000) }).catch(
          () => null,
        ),
        fetchPaginatedReleases(apiHeaders),
      ]);
      if (relList) {
        const repoJson = repoRes?.ok ? await repoRes.json() : null;
        const pre = normalizeReleases(relList, repoJson);
        if (pre?.latest?.apk) {
          const targetTags = new Set([pre.latest.tag]);
          if (pre.latestPrerelease?.tag) targetTags.add(pre.latestPrerelease.tag);

          const hashMap = {};
          await Promise.all(
            [...targetTags].map(async (tag) => {
              const rawEntry = relList.find((r) => r?.tag_name === tag);
              if (!rawEntry) return;
              const assets = pickReleaseAssets(rawEntry.assets);
              hashMap[tag] = await resolveReleaseHashes(assets, rawHeaders);
            }),
          );
          return normalizeReleases(relList, repoJson, hashMap);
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
