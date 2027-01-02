/**
 * 构建期贡献者头像本地化引擎（彻底消除全站 avatars.githubusercontent.com 外链图片请求）：
 * 1. 按 login（小写去重）并发拉取 GitHub 头像，复用仓库已安装的 sharp 转为 96×96 WebP，
 *    本地缓存至 `src/assets/avatars-cache/`（已加入 `.gitignore`）加速重复构建；
 * 2. 产物以内容哈希输出至 `dist/assets/avatars/<login>.<8hex>.webp`，走 Cloudflare `/assets/avatars/*` 1 年强缓存；
 * 3. 当处于离线环境、单条网络超时/失败或 sharp 不可用时，构建期确定性生成精美轻量本地 SVG 首字母头像
 *    `dist/assets/avatars/<login>.<8hex>.svg`（绝不缓存覆盖成功 WebP，下次在线构建自动升级为真头像），
 *    确保 100% 离线可构建且全站零外链 `<img>`。
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const AVATAR_SIZE = 96;
const DEFAULT_CONCURRENCY = 8;
const DEFAULT_TIMEOUT_MS = 4500;
const MAX_DOWNLOAD_BYTES = 2 * 1024 * 1024;

// 与 C1 暖燕麦 / 苔藓绿体系协调的 6 组高对比度低饱和首字母头像配色（均满足 >= 5.5:1）
const INITIALS_PALETTES = [
  { bg: "#EBF4E4", ink: "#2B5226", ring: "#C4DFB6" },
  { bg: "#FCF1D5", ink: "#7F4E00", ring: "#ECD49A" },
  { bg: "#FDEEF3", ink: "#942A52", ring: "#F2C6D6" },
  { bg: "#E4F1F6", ink: "#1F546E", ring: "#B9D9E6" },
  { bg: "#EFEAF8", ink: "#4E3A7A", ring: "#D2C4EB" },
  { bg: "#F4EDE2", ink: "#594836", ring: "#DBCAB3" },
];

let cachedSharpLoader = undefined;

async function loadSharp() {
  if (cachedSharpLoader !== undefined) return cachedSharpLoader;
  try {
    const mod = await import("sharp");
    cachedSharpLoader = typeof mod.default === "function" ? mod.default : null;
  } catch {
    cachedSharpLoader = null;
  }
  return cachedSharpLoader;
}

function shortHash(bufOrStr) {
  return createHash("sha256").update(bufOrStr).digest("hex").slice(0, 8);
}

function sanitizeFileSlug(login) {
  const cleaned = String(login ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return cleaned || "user";
}

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractInitials(login) {
  const raw = String(login ?? "").trim();
  if (!raw) return "?";
  const segments = raw.split(/[-_.\s]+/).filter(Boolean);
  if (segments.length >= 2) {
    return `${segments[0][0]}${segments[1][0]}`.toUpperCase();
  }
  const alnum = raw.replace(/[^A-Za-z0-9]/g, "");
  if (alnum.length >= 2) return alnum.slice(0, 2).toUpperCase();
  return (alnum[0] || raw[0] || "?").toUpperCase();
}

/**
 * 确定性生成轻量化 C1 风格 SVG 首字母头像（约 340 B，零外部字体依赖）。
 */
export function generateInitialsAvatarSvg(login) {
  const digest = createHash("sha256").update(String(login ?? "").toLowerCase()).digest();
  const pal = INITIALS_PALETTES[digest[0] % INITIALS_PALETTES.length];
  const initials = escapeXml(extractInitials(login));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96" role="img" aria-label="${escapeXml(login)}"><rect width="96" height="96" rx="48" fill="${pal.bg}"/><rect x="2" y="2" width="92" height="92" rx="46" fill="none" stroke="${pal.ring}" stroke-width="2"/><text x="48" y="57" text-anchor="middle" fill="${pal.ink}" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="34" font-weight="700" letter-spacing="0.02em">${initials}</text></svg>`;
}

async function readNonEmptyFile(filePath) {
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size === 0) return null;
    return await readFile(filePath);
  } catch {
    return null;
  }
}

async function fetchAvatarBytes(url, { fetchImpl, timeoutMs }) {
  let parsed;
  try {
    parsed = new URL(String(url ?? ""));
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "avatars.githubusercontent.com") {
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(parsed.toString(), {
      redirect: "error",
      signal: controller.signal,
      headers: {
        Accept: "image/webp,image/png,image/jpeg,image/*;q=0.8",
        "User-Agent": "petitmeow-website-build/2.0",
      },
    });
    if (!res.ok) return null;
    const contentLen = Number(res.headers?.get?.("content-length") || 0);
    if (contentLen > MAX_DOWNLOAD_BYTES) return null;
    const arrBuf = await res.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength === 0 || arrBuf.byteLength > MAX_DOWNLOAD_BYTES) return null;
    return Buffer.from(arrBuf);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function runWithConcurrency(items, limit, worker) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, Math.max(1, queue.length)) }, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (next !== undefined) await worker(next);
    }
  });
  await Promise.all(workers);
}

/**
 * 并发拉取并本地化贡献者列表中的全部 GitHub 头像，返回本地静态路径映射表与统计信息。
 */
export async function localizeContributorAvatars(
  contributorsData,
  {
    projectRoot,
    distDir,
    cacheDir = null,
    offline = process.env.PM_AVATARS_OFFLINE === "1",
    fetchImpl = globalThis.fetch,
    concurrency = DEFAULT_CONCURRENCY,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {},
) {
  const rawList = Array.isArray(contributorsData?.list) ? contributorsData.list : [];
  const dedup = new Map();
  for (const item of rawList) {
    if (!item || typeof item.login !== "string" || !item.login.trim()) continue;
    const key = item.login.trim().toLowerCase();
    if (!dedup.has(key)) {
      dedup.set(key, {
        login: item.login.trim(),
        loginKey: key,
        avatarUrl: typeof item.avatarUrl === "string" ? item.avatarUrl.trim() : "",
      });
    }
  }

  const outDir = path.join(distDir, "assets", "avatars");
  const resolvedCacheDir = cacheDir || path.join(projectRoot, "src", "assets", "avatars-cache");
  await mkdir(outDir, { recursive: true });
  await mkdir(resolvedCacheDir, { recursive: true });

  const sharp = offline ? null : await loadSharp();
  const byLogin = new Map();
  const byUrl = new Map();
  const stats = {
    total: dedup.size,
    webpCount: 0,
    svgFallbackCount: 0,
    cacheHits: 0,
    fetched: 0,
    totalBytes: 0,
  };

  await runWithConcurrency([...dedup.values()], concurrency, async (entry) => {
    const slug = sanitizeFileSlug(entry.login);
    const urlTag = shortHash(entry.avatarUrl || entry.loginKey);
    const cacheFile = path.join(resolvedCacheDir, `${slug}.${urlTag}.webp`);

    let webpBuf = await readNonEmptyFile(cacheFile);
    if (webpBuf) {
      stats.cacheHits++;
    } else if (!offline && entry.avatarUrl && typeof fetchImpl === "function" && sharp) {
      let downloaded = await fetchAvatarBytes(entry.avatarUrl, { fetchImpl, timeoutMs });
      // 单次瞬态抖动自动重试 1 次
      if (!downloaded) {
        downloaded = await fetchAvatarBytes(entry.avatarUrl, { fetchImpl, timeoutMs });
      }
      if (downloaded) {
        try {
          webpBuf = await sharp(downloaded)
            .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover" })
            .webp({ quality: 76, effort: 4 })
            .toBuffer();
          if (webpBuf && webpBuf.length > 0) {
            stats.fetched++;
            // 写入本地缓存目录以加速后续构建（缓存写入失败仅打警告，不阻断产物写出）
            await writeFile(cacheFile, webpBuf).catch((err) => {
              console.warn(`[avatars] Failed to write cache ${cacheFile}: ${err.message}`);
            });
          }
        } catch {
          webpBuf = null;
        }
      }
    }

    if (webpBuf && webpBuf.length > 0) {
      const contentHash = shortHash(webpBuf);
      const fileName = `${slug}.${contentHash}.webp`;
      await writeFile(path.join(outDir, fileName), webpBuf);
      const publicUrl = `/assets/avatars/${fileName}`;
      byLogin.set(entry.loginKey, publicUrl);
      if (entry.avatarUrl) byUrl.set(entry.avatarUrl, publicUrl);
      stats.webpCount++;
      stats.totalBytes += webpBuf.length;
      return;
    }

    // 离线 / 单条超时失败 / sharp 不可用：确定性生成本地轻量 SVG 首字母头像
    const svgText = generateInitialsAvatarSvg(entry.login);
    const svgBuf = Buffer.from(svgText, "utf8");
    const contentHash = shortHash(svgBuf);
    const fileName = `${slug}.${contentHash}.svg`;
    await writeFile(path.join(outDir, fileName), svgBuf);
    const publicUrl = `/assets/avatars/${fileName}`;
    byLogin.set(entry.loginKey, publicUrl);
    if (entry.avatarUrl) byUrl.set(entry.avatarUrl, publicUrl);
    stats.svgFallbackCount++;
    stats.totalBytes += svgBuf.length;
  });

  return { byLogin, byUrl, stats };
}
