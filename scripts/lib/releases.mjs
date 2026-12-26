/**
 * 构建期 GitHub 仓库统计（Star/Fork/Issues）与 Releases 双通道规范化模块（零第三方依赖）。
 * 复用 src/shared/release-core.mjs，与 src/worker.mjs 保持 100% 一致的选版与 SHA-256 抽取逻辑：
 * 1. 分页拉取 per_page=30（最多 3 页，并在全为预发布时兜底查询 /releases/latest），防止高频预览版挤出正式版；
 * 2. 同时追踪最新稳定版（latest / latestStable）与最新预发布版（latestPrerelease）及其 arm64-v8a / universal / x86_64 产物；
 * 3. 并行拉取缺失的单文件 .sha256 并按需回退 SHA256SUMS.txt；
 * 4. 导出 computeReleasesFingerprint(release)：仅对版本与产物摘要求 SHA-256，剔除 stars/forks/fetchedAt 噪声。
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  GITHUB_API_REPO,
  fetchPaginatedReleases,
  normalizeReleases,
  parseSha256SumsForFile,
  pickReleaseAssets,
  resolveReleaseHashes,
} from "../../src/shared/release-core.mjs";

export { fetchPaginatedReleases, normalizeReleases, parseSha256SumsForFile, pickReleaseAssets };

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
              hashMap[tag] = await resolveReleaseHashes(assets, {
                headers: rawHeaders,
                timeoutMs: 5000,
              });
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
