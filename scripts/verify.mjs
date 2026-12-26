/**
 * PetitMeow 官网全量自动化验收与 Shift-Left 质量门禁脚本（npm test · v4）。
 * 覆盖：
 * 1. 新版高性能静态资产完整性（4 张透明底缇卡 WebP、5 张真机实拍截图、多尺寸轻量图标预算、
 *    9 个自托管 OFL 字体子集 + 精简 Geist Latin 零 latin-ext + 4 套按需字体 CSS）；
 * 2. 门禁 1：外置描边 SVG Sprite（/assets/icons.<8hex>.svg <= 16 KiB、0 内联 sr-sprite、0 悬空 #icon-*、符号 100% 存在）；
 * 3. 全站 HTML 0 死链、0 失效 #anchor、0 原始 GFM Alert、0 &amp; 锚点漏洞、0 空白复制钮；
 * 4. 门禁 2：首页中英文 raw HTML 体积预算（<= 95 KiB）与 dist/_headers 强缓存 / no-store 校验；
 * 5. 门禁 3：内置路由页按实际加载 CSS 集合校验零未定义/错配样式类（精准拦截模板错写或分包遗漏）；
 * 6. 门禁 4：dist/assets/*.css 全量 4px 间距网格严格审计（兼容压缩无尾分号）、首页任务总数守恒、src/templates 零硬编码 v0.3.11；
 * 7. 门禁 5：首屏 LCP（app-home.webp / tika-hero.webp）零 lazy + head preload、灯箱 data-lb-img 零静态 src 偷跑；
 * 8. 门禁 6：C1 Light / Dark 颜色 token 数学 WCAG AA（>= 4.5:1）对比度硬门禁；
 * 9. 首页专项红线、下载页 3-ABI 完整引导、Markdown XSS / 锚点防碰撞、Release 选版与 XSS 转义、
 *    单源同步防残留、deploy.yml 安全语法、Cloudflare Build Output v1（runWorkerFirst）与 Worker 单测。
 */

import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ART_ASSETS, DOC_CATALOG, SCREEN_ASSETS } from "../src/data/site-data.mjs";
import { compileMarkdown } from "./lib/markdown.mjs";
import { normalizeReleases, parseSha256SumsForFile } from "./lib/releases.mjs";
import { loadUpstreamMeta, resolveUpstreamSourceDir } from "./lib/upstream-meta.mjs";
import { renderHomePage } from "../src/templates/home.mjs";
import workerModule from "../src/worker.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const KIB = 1024;
const REQUIRED_CUSTOM_OFL_FONTS = [
  "fredoka-600.woff2",
  "nunito-500.woff2",
  "nunito-700.woff2",
  "zcool-kuaile-core.woff2",
  "zcool-kuaile-ext.woff2",
  "lxgw-marker-core.woff2",
  "lxgw-marker-ext.woff2",
  "lxgw-wenkai-core.woff2",
  "lxgw-wenkai-ext.woff2",
];
const REQUIRED_GEIST_LATIN_FONTS = [
  "geist-latin-400-normal.woff2",
  "geist-latin-600-normal.woff2",
  "geist-latin-700-normal.woff2",
  "geist-mono-latin-400-normal.woff2",
  "geist-mono-latin-600-normal.woff2",
];
const REQUIRED_FONT_CSS_PRESETS = ["kuaile", "marker", "wenkai", "modern"];

// 门禁 3 极简白名单：仅放行纯 JS 钩子、状态前缀、路由体标记、代码语言标记与少量纯布局容器/默认变体类
const ALLOWED_CLASS_PREFIXES = ["is-", "js-", "page-", "language-"];
const ALLOWED_UNSTYLED_CLASSES = new Set([
  "tnum",
  "copy-label",
  "font-trigger__label",
  "star-pill__count",
  "theme-btn",
  "footer-brand",
  "footer-col",
  "hero-l2__copy",
  "page-hero__copy",
  "release-band",
  "release-row__actions",
  "wizard",
  "wizard-body",
  "docs-toc__inner",
  "toc-item",
  "toc-item--h2",
  "callout--note",
]);

const failures = [];
let passedChecks = 0;

function check(label, fn) {
  try {
    fn();
    passedChecks++;
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
  }
}

async function checkAsync(label, fn) {
  try {
    await fn();
    passedChecks++;
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
  }
}

async function fileStat(p) {
  try {
    const info = await stat(p);
    return info.isFile() ? info : null;
  } catch {
    return null;
  }
}

async function fileExistsNonEmpty(p) {
  const info = await fileStat(p);
  return Boolean(info && info.size > 0);
}

async function walkHtmlFiles(dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walkHtmlFiles(full)));
    else if (ent.isFile() && ent.name.endsWith(".html")) out.push(full);
  }
  return out;
}

function resolveDistTarget(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  if (clean === "/") return path.join(DIST, "index.html");
  const rel = clean.replace(/^\/+/, "");
  if (clean.endsWith("/")) return path.join(DIST, rel, "index.html");
  return path.join(DIST, rel);
}

/**
 * 解析 Cloudflare `_headers` 文件为路由规则映射表（路径 -> 响应头行数组）。
 */
function parseHeadersFile(text) {
  const rules = new Map();
  let currentPath = null;
  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (/^\s+/.test(rawLine)) {
      if (currentPath) rules.get(currentPath).push(trimmed);
    } else {
      currentPath = trimmed;
      if (!rules.has(currentPath)) rules.set(currentPath, []);
    }
  }
  return rules;
}

/**
 * 括号感知 CSS 选择器类名提取器：
 * 仅从规则选择器区间提取 `.class-name`，彻底排除注释、字符串、url()、声明体与 @keyframes 帧名。
 */
function extractCssSelectorClasses(cssText) {
  const noComments = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  const noStrings = noComments.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)/g,
    " ",
  );
  const classes = new Set();
  const stack = [];
  let buf = "";

  for (let i = 0; i < noStrings.length; i++) {
    const ch = noStrings[i];
    if (ch === "{") {
      const sel = buf.trim();
      buf = "";
      if (sel.startsWith("@")) {
        if (/^@(?:-webkit-)?keyframes\b/i.test(sel)) {
          stack.push("keyframes");
        } else if (/^@(?:font-face|page)\b/i.test(sel)) {
          stack.push("decl");
        } else {
          stack.push("at");
        }
      } else {
        const parent = stack[stack.length - 1];
        stack.push("decl");
        if (parent !== "keyframes" && parent !== "decl") {
          for (const m of sel.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)) {
            classes.add(m[1]);
          }
        }
      }
    } else if (ch === "}") {
      buf = "";
      stack.pop();
    } else if (ch === ";") {
      const parent = stack[stack.length - 1];
      if (!parent || parent === "decl" || buf.trim().startsWith("@")) {
        buf = "";
      } else {
        buf += ch;
      }
    } else {
      buf += ch;
    }
  }
  return classes;
}

/**
 * 提取 HTML 中实际标签上的全部 class 名称（忽略 script / style 文本）。
 */
function extractHtmlClasses(html) {
  const stripped = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "");
  const classes = new Set();
  for (const tagMatch of stripped.matchAll(/<[a-z][a-z0-9-]*\b[^>]*>/gi)) {
    const clsMatch = tagMatch[0].match(/\bclass="([^"]+)"/i);
    if (!clsMatch) continue;
    for (const token of clsMatch[1].split(/\s+/)) {
      if (token) classes.add(token);
    }
  }
  return classes;
}

/**
 * 提取页面 `<link rel="stylesheet">` 实际加载的站内路由 CSS（排除 noscript 与 fonts/@font-face CSS）。
 */
function extractLoadedRouteStylesheets(html) {
  const stripped = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, "");
  const hrefs = [];
  for (const linkMatch of stripped.matchAll(/<link\b[^>]*>/gi)) {
    const tag = linkMatch[0];
    if (!/\brel=["']stylesheet["']/i.test(tag)) continue;
    const hrefMatch = tag.match(/\bhref=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const href = hrefMatch[1];
    if (href.startsWith("/assets/") && !href.startsWith("/assets/fonts/") && href.endsWith(".css")) {
      hrefs.push(href);
    }
  }
  return hrefs;
}

function isAllowedUnstyledClass(cls) {
  if (ALLOWED_UNSTYLED_CLASSES.has(cls)) return true;
  return ALLOWED_CLASS_PREFIXES.some((prefix) => cls.startsWith(prefix));
}

/**
 * 标准 WCAG 2.1 sRGB 相对亮度与对比度计算。
 */
function parseHexRgb(hex) {
  const raw = String(hex ?? "").trim();
  const m = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  assert.ok(m, `Invalid hex color token: "${raw}"`);
  const body =
    m[1].length === 3
      ? m[1]
          .split("")
          .map((c) => c + c)
          .join("")
      : m[1];
  return [
    parseInt(body.slice(0, 2), 16),
    parseInt(body.slice(2, 4), 16),
    parseInt(body.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseCssCustomProperties(blockText) {
  const vars = Object.create(null);
  const cleaned = blockText.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of cleaned.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+)(?=[;}])/gi)) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

function extractGradientHexStops(value) {
  return [...String(value ?? "").matchAll(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((m) => m[0]);
}

async function run() {
  // 1. 静态插画（4 张）、真机截图（5 张）、多尺寸超轻量品牌图标与自托管多字体校验
  for (const art of ART_ASSETS) {
    await checkAsync(`Art asset exists: ${art}`, async () => {
      assert.equal(await fileExistsNonEmpty(path.join(DIST, "assets", "art", art)), true);
    });
  }

  for (const screen of SCREEN_ASSETS) {
    await checkAsync(`Real Android screenshot exists: ${screen}`, async () => {
      assert.equal(await fileExistsNonEmpty(path.join(DIST, "assets", "screens", screen)), true);
    });
  }

  await checkAsync("Optimized multi-size brand icons & strict byte budgets", async () => {
    const icon64 = await fileStat(path.join(DIST, "assets", "icon-64.webp"));
    const fav32 = await fileStat(path.join(DIST, "assets", "favicon-32.png"));
    const apple180 = await fileStat(path.join(DIST, "assets", "apple-touch-icon.png"));
    const iconPng = await fileStat(path.join(DIST, "assets", "icon.png"));

    assert.ok(icon64 && icon64.size > 0, "dist/assets/icon-64.webp must exist");
    assert.ok(
      icon64.size <= 6 * KIB,
      `icon-64.webp exceeds 6 KiB budget: ${icon64.size} bytes`,
    );

    assert.ok(fav32 && fav32.size > 0, "dist/assets/favicon-32.png must exist");
    assert.ok(
      fav32.size <= 6 * KIB,
      `favicon-32.png exceeds 6 KiB budget: ${fav32.size} bytes`,
    );

    assert.ok(apple180 && apple180.size > 0, "dist/assets/apple-touch-icon.png must exist");

    assert.ok(iconPng && iconPng.size > 0, "dist/assets/icon.png must exist");
    assert.ok(
      iconPng.size <= 16 * KIB,
      `icon.png exceeds 16 KiB budget: ${iconPng.size} bytes`,
    );
  });

  await checkAsync("Self-hosted multi-fonts (9 OFL subsets + trimmed Geist latin, 0 latin-ext, 4 font CSS)", async () => {
    const fontsDir = path.join(DIST, "assets", "fonts");
    const entries = await readdir(fontsDir);
    const woffFiles = entries.filter((f) => f.endsWith(".woff2"));
    const fontCssFiles = entries.filter((f) => /^font-[a-z]+\.[a-f0-9]{8}\.css$/i.test(f));

    for (const req of REQUIRED_CUSTOM_OFL_FONTS) {
      assert.ok(woffFiles.includes(req), `Missing custom OFL font subset: ${req}`);
      assert.equal(await fileExistsNonEmpty(path.join(fontsDir, req)), true, `Empty font: ${req}`);
    }
    for (const req of REQUIRED_GEIST_LATIN_FONTS) {
      assert.ok(woffFiles.includes(req), `Missing trimmed Geist latin font: ${req}`);
      assert.equal(await fileExistsNonEmpty(path.join(fontsDir, req)), true, `Empty font: ${req}`);
    }

    const latinExtFiles = entries.filter((f) => f.includes("latin-ext"));
    assert.deepEqual(
      latinExtFiles,
      [],
      `Forbidden latin-ext font files in dist/assets/fonts: ${latinExtFiles.join(", ")}`,
    );

    for (const preset of REQUIRED_FONT_CSS_PRESETS) {
      const matches = fontCssFiles.filter((f) =>
        new RegExp(`^font-${preset}\\.[a-f0-9]{8}\\.css$`).test(f),
      );
      assert.equal(
        matches.length,
        1,
        `Expected exactly 1 on-demand font CSS for "${preset}", got: ${matches.join(", ")}`,
      );
      const cssContent = await readFile(path.join(fontsDir, matches[0]), "utf8");
      assert.ok(cssContent.length > 0, `Empty font CSS: ${matches[0]}`);
      for (const m of cssContent.matchAll(/url\(["']?(\/assets\/fonts\/[^"')]+)["']?\)/g)) {
        assert.equal(
          await fileExistsNonEmpty(resolveDistTarget(m[1])),
          true,
          `${matches[0]} references missing font asset: ${m[1]}`,
        );
      }
    }

    // 同时核对 base.*.css 内联 @font-face（如 Geist Mono）引用的字体文件全部存在
    const assetEntries = await readdir(path.join(DIST, "assets"));
    const baseCssName = assetEntries.find((f) => /^base\.[a-f0-9]{8}\.css$/.test(f));
    assert.ok(baseCssName, "Missing hashed dist/assets/base.<8hex>.css");
    const baseCssContent = await readFile(path.join(DIST, "assets", baseCssName), "utf8");
    for (const m of baseCssContent.matchAll(/url\(["']?(\/assets\/fonts\/[^"')]+)["']?\)/g)) {
      assert.equal(
        await fileExistsNonEmpty(resolveDistTarget(m[1])),
        true,
        `${baseCssName} references missing font asset: ${m[1]}`,
      );
    }
  });

  // 2. 门禁 1：外置描边 SVG Sprite & 符号完整性校验
  let spriteFileName = "";
  let spritePublicUrl = "";
  let spriteSymbols = new Set();

  await checkAsync("Gate 1: External stroked SVG sprite exists & <= 16 KiB", async () => {
    const assetEntries = await readdir(path.join(DIST, "assets"));
    const spriteFiles = assetEntries.filter((f) => /^icons\.[a-f0-9]{8}\.svg$/.test(f));
    assert.equal(
      spriteFiles.length,
      1,
      `Expected exactly 1 external sprite /assets/icons.<8hex>.svg, got: ${spriteFiles.join(", ")}`,
    );
    spriteFileName = spriteFiles[0];
    spritePublicUrl = `/assets/${spriteFileName}`;
    const spritePath = path.join(DIST, "assets", spriteFileName);
    const info = await fileStat(spritePath);
    assert.ok(info && info.size > 0, `${spritePublicUrl} must be non-empty`);
    assert.ok(
      info.size <= 16 * KIB,
      `${spritePublicUrl} exceeds 16 KiB budget: ${info.size} bytes`,
    );

    const svgContent = await readFile(spritePath, "utf8");
    spriteSymbols = new Set([...svgContent.matchAll(/<symbol\s+id="([^"]+)"/g)].map((m) => m[1]));
    assert.ok(spriteSymbols.size >= 40, `Sprite contains too few symbols: ${spriteSymbols.size}`);
  });

  // 3. 全站 HTML 扫描（链接、锚点、Alert、外置 Sprite 引用、灯箱零偷跑、复制钮）
  const htmlFiles = await walkHtmlFiles(DIST);
  const expectedMinPages = 8 + DOC_CATALOG.length * 2 + 1;
  check(`HTML page count >= ${expectedMinPages}`, () => {
    assert.ok(htmlFiles.length >= expectedMinPages);
  });

  const pageMap = new Map();
  for (const file of htmlFiles) {
    const content = await readFile(file, "utf8");
    const ids = new Set([...content.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    pageMap.set(file, { content, ids });
  }

  const brokenLinks = [];
  const brokenAnchors = [];
  const rawAlerts = [];
  const badIds = [];
  const inlineSprites = [];
  const bareIconUses = [];
  const missingSymbols = [];
  const emptyCopyBtns = [];
  const lightboxStaticSrcs = [];

  for (const [file, { content, ids }] of pageMap.entries()) {
    const relFile = path.relative(DIST, file);

    const alertMatches = content.match(/\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/g);
    if (alertMatches) rawAlerts.push(`${relFile}: ${alertMatches.join(", ")}`);

    for (const id of ids) {
      if (id.includes("&amp;") || /(^|-)amp(-|$)/.test(id)) badIds.push(`${relFile}#${id}`);
    }

    // 门禁 1：严禁任何页面残存内联 <svg class="sr-sprite">
    if (/<svg\b[^>]*class="[^"]*\bsr-sprite\b/i.test(content)) {
      inlineSprites.push(relFile);
    }

    // 门禁 1：校验全部 <use href="..."> 指向当前外置 Sprite 且符号存在，严禁悬空裸 #icon-...
    for (const m of content.matchAll(/<use\b[^>]*\bhref="([^"]+)"/g)) {
      const href = m[1];
      if (href.startsWith("#icon-")) {
        bareIconUses.push(`${relFile}: bare ${href}`);
        continue;
      }
      const extMatch = href.match(/^(\/assets\/icons\.[a-f0-9]{8}\.svg)#(icon-[a-z0-9-]+)$/);
      if (!extMatch) {
        missingSymbols.push(`${relFile}: invalid sprite ref "${href}"`);
        continue;
      }
      const [, refUrl, symId] = extMatch;
      if (spritePublicUrl && refUrl !== spritePublicUrl) {
        missingSymbols.push(`${relFile}: stale sprite URL "${refUrl}" (expected "${spritePublicUrl}")`);
      } else if (!spriteSymbols.has(symId)) {
        missingSymbols.push(`${relFile}: missing symbol "${symId}" in ${spritePublicUrl}`);
      }
    }

    // 门禁 5（部分）：灯箱 #screen-lightbox 内 data-lb-img 不得含静态 src=
    if (content.includes('id="screen-lightbox"')) {
      const lbImgTags = [...content.matchAll(/<img\b[^>]*\bdata-lb-img\b[^>]*>/gi)];
      if (lbImgTags.length === 0) {
        lightboxStaticSrcs.push(`${relFile}: missing data-lb-img inside #screen-lightbox`);
      } else {
        for (const tagMatch of lbImgTags) {
          if (/\bsrc\s*=/i.test(tagMatch[0])) {
            lightboxStaticSrcs.push(`${relFile}: data-lb-img must not have static src attribute`);
          }
        }
      }
    }

    for (const m of content.matchAll(
      /<button\b[^>]*class="[^"]*\b(?:mini-copy|code-copy)\b[^"]*"[^>]*>([\s\S]*?)<\/button>/g,
    )) {
      const inner = m[1];
      const textOnly = inner.replace(/<[^>]+>/g, "").trim();
      if (!inner.includes("#icon-copy") || !textOnly) {
        emptyCopyBtns.push(`${relFile}: empty copy button`);
      }
    }

    for (const m of content.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const target = m[1];
      if (/^(https?:\/\/|mailto:|data:)/i.test(target)) continue;

      if (target.startsWith("#")) {
        const anchor = decodeURIComponent(target.slice(1));
        if (anchor && !ids.has(anchor)) brokenAnchors.push(`${relFile} -> ${target}`);
        continue;
      }

      const hashIdx = target.indexOf("#");
      const urlPath = hashIdx >= 0 ? target.slice(0, hashIdx) : target;
      const hashPart = hashIdx >= 0 ? decodeURIComponent(target.slice(hashIdx + 1)) : "";

      if (!urlPath.startsWith("/")) {
        brokenLinks.push(`${relFile} -> non-root relative "${target}"`);
        continue;
      }

      let diskPath = resolveDistTarget(urlPath);
      if (!(await fileExistsNonEmpty(diskPath))) {
        const altIndex = path.join(DIST, urlPath.replace(/^\/+/, ""), "index.html");
        if (await fileExistsNonEmpty(altIndex)) diskPath = altIndex;
        else {
          brokenLinks.push(`${relFile} -> ${target}`);
          continue;
        }
      }

      if (hashPart && diskPath.endsWith(".html")) {
        const targetPage = pageMap.get(diskPath);
        if (!targetPage || !targetPage.ids.has(hashPart)) {
          brokenAnchors.push(`${relFile} -> ${target}`);
        }
      }
    }
  }

  check("Zero broken internal links", () => assert.deepEqual(brokenLinks, []));
  check("Zero broken #anchors", () => assert.deepEqual(brokenAnchors, []));
  check("Zero unrendered GFM alerts", () => assert.deepEqual(rawAlerts, []));
  check("Zero &amp; anchor slug bugs", () => assert.deepEqual(badIds, []));
  check("Gate 1: Zero inline <svg class=\"sr-sprite\"> across site", () =>
    assert.deepEqual(inlineSprites, []),
  );
  check("Gate 1: Zero dangling bare #icon-* references", () =>
    assert.deepEqual(bareIconUses, []),
  );
  check("Gate 1: All external SVG sprite <use> symbols exist", () =>
    assert.deepEqual(missingSymbols, []),
  );
  check("All copy buttons contain icon & non-empty label", () =>
    assert.deepEqual(emptyCopyBtns, []),
  );
  check("Gate 5: Lightbox data-lb-img has zero static src attributes", () =>
    assert.deepEqual(lightboxStaticSrcs, []),
  );

  // 4. 门禁 2：首页体积硬预算（<= 95 KiB）与 _headers 强缓存策略审计
  await checkAsync("Gate 2: Homepage HTML byte budget (<= 95 KiB) & _headers cache policy", async () => {
    for (const homeRel of ["index.html", path.join("en", "index.html")]) {
      const info = await fileStat(path.join(DIST, homeRel));
      assert.ok(info && info.size > 0, `Missing ${homeRel}`);
      assert.ok(
        info.size <= 95 * KIB,
        `${homeRel} exceeds 95 KiB raw budget: ${(info.size / KIB).toFixed(2)} KiB (${info.size} bytes)`,
      );
    }

    const headersText = await readFile(path.join(DIST, "_headers"), "utf8");
    const rules = parseHeadersFile(headersText);

    const syncHeaders = rules.get("/sync-state.json") || [];
    assert.ok(
      syncHeaders.some((h) => /^Cache-Control:\s*no-store$/i.test(h)),
      "dist/_headers must set Cache-Control: no-store for /sync-state.json",
    );

    for (const immRoute of [
      "/assets/fonts/*",
      "/assets/*.css",
      "/assets/*.js",
      "/assets/icons.*.svg",
    ]) {
      const routeHeaders = rules.get(immRoute) || [];
      assert.ok(
        routeHeaders.some((h) => /^Cache-Control:/i.test(h) && /\bimmutable\b/i.test(h)),
        `dist/_headers must set immutable Cache-Control for ${immRoute}`,
      );
    }
  });

  // 5. 门禁 3：内置路由页零未定义/错配样式类（基于各页实际加载 CSS 集合）
  await checkAsync("Gate 3: Zero undefined or mismatched CSS classes per route", async () => {
    // 预先收集 src/styles/*.css 索引，便于缺失时精准指出是“拼写错”还是“路由分包漏打”
    const srcStyleDir = path.join(ROOT, "src", "styles");
    const srcStyleNames = (await readdir(srcStyleDir)).filter((f) => f.endsWith(".css"));
    const srcStyleClassIndex = new Map();
    for (const name of srcStyleNames) {
      const rawCss = await readFile(path.join(srcStyleDir, name), "utf8");
      srcStyleClassIndex.set(name, extractCssSelectorClasses(rawCss));
    }

    const routePages = [
      "index.html",
      path.join("en", "index.html"),
      path.join("download", "index.html"),
      path.join("en", "download", "index.html"),
      path.join("guide", "index.html"),
      path.join("en", "guide", "index.html"),
      path.join("docs", "index.html"),
      path.join("en", "docs", "index.html"),
      path.join("docs", "manual", "index.html"),
      path.join("en", "docs", "manual", "index.html"),
      path.join("docs", "contributors", "index.html"),
      "404.html",
    ];

    const loadedCssCache = new Map();
    const classViolations = [];

    for (const relPage of routePages) {
      const html = await readFile(path.join(DIST, relPage), "utf8");
      const cssHrefs = extractLoadedRouteStylesheets(html);
      assert.ok(cssHrefs.length >= 2, `${relPage} must load base + page CSS (got: ${cssHrefs.join(", ")})`);

      const loadedClasses = new Set();
      for (const href of cssHrefs) {
        if (!loadedCssCache.has(href)) {
          const cssText = await readFile(resolveDistTarget(href), "utf8");
          loadedCssCache.set(href, extractCssSelectorClasses(cssText));
        }
        for (const cls of loadedCssCache.get(href)) loadedClasses.add(cls);
      }

      const usedClasses = extractHtmlClasses(html);
      for (const cls of [...usedClasses].sort()) {
        if (loadedClasses.has(cls) || isAllowedUnstyledClass(cls)) continue;
        const definedElsewhere = [];
        for (const [srcName, srcSet] of srcStyleClassIndex.entries()) {
          if (srcSet.has(cls)) definedElsewhere.push(srcName);
        }
        const hint =
          definedElsewhere.length > 0
            ? `defined only in [${definedElsewhere.join(", ")}] but not loaded by [${cssHrefs.join(", ")}]`
            : "not defined in any src/styles/*.css";
        classViolations.push(`${relPage}: .${cls} (${hint})`);
      }
    }

    assert.deepEqual(
      classViolations,
      [],
      `Undefined/mismatched CSS classes:\n${classViolations.join("\n")}`,
    );
  });

  // 6. 首页专项验收红线 & 门禁 5（首屏 LCP 零 lazy + head preload）
  for (const homeRel of ["index.html", path.join("en", "index.html")]) {
    await checkAsync(`Homepage constraints & Gate 5 LCP preload/no-lazy: ${homeRel}`, async () => {
      const html = await readFile(path.join(DIST, homeRel), "utf8");
      assert.ok(html.includes('data-theme="light"'), `${homeRel} must default to light theme`);
      assert.ok(html.includes('data-font="kuaile"'), `${homeRel} must default to kuaile font`);
      assert.equal(html.includes("float-nav"), false, `${homeRel} must not contain .float-nav`);
      assert.equal(html.includes("data-clock-reset"), false, `${homeRel} must not contain reset clock`);
      assert.equal(html.includes("距 06:00 日切"), false, `${homeRel} must not contain hero reset countdown`);
      assert.equal(html.includes("06:00 Reset in"), false, `${homeRel} must not contain EN hero reset countdown`);
      assert.equal(html.includes("主题与风格"), false, `${homeRel} must not contain 主题与风格`);
      assert.equal(html.includes("Theme &amp; Style"), false, `${homeRel} must not contain Theme & Style`);
      assert.equal(html.includes("RSA-4096"), false, `${homeRel} must not contain RSA-4096`);
      assert.equal(html.includes("38:87:D9:63"), false, `${homeRel} must not expose cert hex`);
      for (const screen of SCREEN_ASSETS) {
        assert.ok(html.includes(`/assets/screens/${screen}`), `${homeRel} missing ${screen}`);
      }

      // 门禁 5：<head> 必须预加载首屏 LCP 关键图，且 <img> 标签严禁 loading="lazy"
      const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
      assert.ok(headMatch, `${homeRel} missing <head>`);
      const preloadLinks = [...headMatch[1].matchAll(/<link\b[^>]*\brel=["']preload["'][^>]*>/gi)].map(
        (m) => m[0],
      );

      for (const lcpAsset of ["app-home.webp", "tika-hero.webp"]) {
        assert.ok(
          preloadLinks.some((tag) => tag.includes(lcpAsset)),
          `${homeRel} <head> missing rel="preload" for ${lcpAsset}`,
        );
        const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)]
          .map((m) => m[0])
          .filter((tag) => tag.includes(lcpAsset));
        assert.ok(imgTags.length >= 1, `${homeRel} missing <img> for ${lcpAsset}`);
        for (const tag of imgTags) {
          assert.equal(
            /\bloading\s*=\s*["']?lazy["']?/i.test(tag),
            false,
            `${homeRel} LCP image ${lcpAsset} must not use loading="lazy": ${tag}`,
          );
        }
      }
    });
  }

  // 7. 中英文下载页三架构选型与完整引导专项审计
  for (const dlRel of [path.join("download", "index.html"), path.join("en", "download", "index.html")]) {
    await checkAsync(`Download page 3-ABI & full guide audit: ${dlRel}`, async () => {
      const html = await readFile(path.join(DIST, dlRel), "utf8");
      for (const marker of [
        'data-release-arch-link="arm64-v8a"',
        'data-release-arch-link="x86_64"',
        'data-release-arch-link="universal"',
        "armeabi-v7a",
        "INSTALL_FAILED_NO_MATCHING_ABIS",
        "missing x86_64",
        "pi.zip",
        "pi-nomodels.zip",
        "SHA256SUMS.txt",
        "38:87:D9:63",
        "Mirror酱",
        "GitHub Releases",
      ]) {
        assert.ok(html.includes(marker), `${dlRel} missing required download guide content: ${marker}`);
      }
    });
  }

  // 8. Markdown XSS、越界码点、协议相对 // & 反斜杠拦截、锚点碰撞单测
  check("Markdown XSS, slug collision & URL safety unit test", () => {
    const sample = [
      "## Main Interface & Task Queue",
      "",
      "## Intro",
      "",
      "## Intro",
      "",
      "## Intro-1",
      "",
      "Bad codepoint: &#99999999;",
      "",
      "<script>alert('xss')</script>",
      "",
      "<img src=x onerror=alert(1)>",
      "",
      "[JS](javascript:alert(2)) [ProtoRel](//evil.example/a) [Triple](///evil.example/b) [Backslash](/\\evil.example)",
      "",
      "> [!IMPORTANT]",
      "> Safe callout content.",
    ].join("\n");

    const { html, toc } = compileMarkdown(sample, {
      sourceRelPath: "docs/en/user/manual.md",
      lang: "en",
      pageUrl: "/en/docs/manual/",
      pageTitle: "Test",
    });

    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("<img src=x"), false);
    assert.equal(html.includes("javascript:"), false);
    assert.equal(html.includes("evil.example"), false);
    assert.equal(html.includes("callout--important"), true);
    assert.equal(toc[0]?.id, "main-interface--task-queue");
    const introIds = toc.slice(1, 4).map((x) => x.id);
    assert.equal(new Set(introIds).size, 3, `Slug collision detected: ${introIds.join(", ")}`);
  });

  // 9. Release 选版、SHA256SUMS 解析与构建期 XSS 防护单测
  check("Release normalization & build-time XSS escaping unit test", () => {
    const sums = "a".repeat(64) + "  PetitMeow-0.2.3-arm64-v8a.apk\n";
    assert.equal(parseSha256SumsForFile(sums, "PetitMeow-0.2.3-arm64-v8a.apk"), "a".repeat(64));

    const normalized = normalizeReleases(
      [
        { tag_name: '<script>alert(1)</script>', prerelease: false, assets: [] },
        {
          tag_name: "v0.2.3",
          prerelease: false,
          html_url: "https://evil.example/phish",
          assets: [
            {
              name: "PetitMeow-0.2.3-arm64-v8a.apk",
              browser_download_url:
                "https://github.com/huanxin886/PetitMeow/releases/download/v0.2.3/PetitMeow-0.2.3-arm64-v8a.apk",
              size: 123456,
              digest: `sha256:${"b".repeat(64)}`,
            },
          ],
        },
      ],
      { stargazers_count: 42 },
    );
    assert.equal(normalized.stars, 42);
    assert.equal(normalized.latest.tag, "v0.2.3");
    assert.equal(normalized.latest.htmlUrl, "https://github.com/huanxin886/PetitMeow/releases");
    assert.equal(normalized.latest.apk.sha256, "b".repeat(64));

    const rendered = renderHomePage({
      lang: "zh",
      spriteSvg: "",
      release: {
        stars: 1,
        latest: {
          tag: 'v1"><script>alert(1)</script>',
          publishedAt: "2026-12-08T00:00:00Z",
          apk: { name: "a.apk", url: "https://github.com/huanxin886/PetitMeow/releases", size: 10 },
        },
        history: [],
      },
    });
    assert.equal(rendered.includes("<script>alert(1)</script>"), false);
  });

  // 10. 门禁 4：全量 CSS 4px 间距网格审计（兼容压缩 CSS 无尾分号）、任务总数守恒 & 零硬编码 v0.3.11
  await checkAsync("Gate 4: Full 4px spacing grid audit (dist/assets/*.css)", async () => {
    const assetsDir = path.join(DIST, "assets");
    const cssFiles = (await readdir(assetsDir)).filter((f) => f.endsWith(".css"));
    assert.ok(
      cssFiles.length >= 5,
      `Expected >= 5 route CSS bundles in dist/assets/, got: ${cssFiles.join(", ")}`,
    );

    const violations = [];
    // 兼容压缩后块末无分号声明（如 padding:8px 16px}），并用负向前瞻避开 --*-gap 自定义变量
    const propRegex =
      /(?<![a-zA-Z0-9_-])(margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?|gap|row-gap|column-gap)\s*:\s*([^;{}]+)(?=[;}])/gi;

    for (const file of cssFiles) {
      const css = await readFile(path.join(assetsDir, file), "utf8");
      const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of stripped.matchAll(propRegex)) {
        const prop = m[1];
        const val = m[2].trim();
        for (const pxMatch of val.matchAll(/(-?\d+(?:\.\d+)?)px\b/g)) {
          const num = Number(pxMatch[1]);
          if (num % 4 !== 0) violations.push(`${file} -> ${prop}: ${val} (${num}px)`);
        }
      }
    }
    assert.deepEqual(violations, [], `4px grid violations:\n${violations.join("\n")}`);
  });

  await checkAsync("Gate 4: Task count conservation & zero hardcoded v0.3.11 in templates", async () => {
    const upstreamDir = await resolveUpstreamSourceDir(ROOT);
    const upstreamMeta = await loadUpstreamMeta(upstreamDir);
    assert.ok(upstreamMeta.taskCount > 0, "upstreamMeta.taskCount must be positive");

    for (const homeRel of ["index.html", path.join("en", "index.html")]) {
      const html = await readFile(path.join(DIST, homeRel), "utf8");
      const counts = [...html.matchAll(/\bdata-group-task-count="(\d+)"/g)].map((m) => Number(m[1]));
      assert.ok(counts.length > 0, `${homeRel} missing data-group-task-count attributes`);
      const sum = counts.reduce((acc, n) => acc + n, 0);
      assert.equal(
        sum,
        upstreamMeta.taskCount,
        `${homeRel} task group sum (${sum}) !== upstream meta.taskCount (${upstreamMeta.taskCount})`,
      );
    }

    const templatesDir = path.join(ROOT, "src", "templates");
    const templateFiles = (await readdir(templatesDir)).filter((f) => f.endsWith(".mjs"));
    const hardcoded = [];
    for (const tf of templateFiles) {
      const text = await readFile(path.join(templatesDir, tf), "utf8");
      if (text.includes("v0.3.11")) hardcoded.push(tf);
    }
    assert.deepEqual(hardcoded, [], `Hardcoded v0.3.11 found in src/templates/: ${hardcoded.join(", ")}`);
  });

  // 11. 门禁 6：C1 Light / Dark 核心配色数学 WCAG AA（>= 4.5:1）对比度校验
  await checkAsync("Gate 6: Mathematical WCAG AA (>= 4.5:1) contrast audit (C1 Light & Dark)", async () => {
    const tokensCss = await readFile(
      path.join(ROOT, "src", "styles", "fonts-and-tokens.css"),
      "utf8",
    );
    const lightBlockMatch = tokensCss.match(/:root,\s*:root\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
    const darkBlockMatch = tokensCss.match(/:root\[data-theme="dark"\]\s*\{([\s\S]*?)\}/);
    assert.ok(lightBlockMatch, "Failed to parse C1 Light token block in fonts-and-tokens.css");
    assert.ok(darkBlockMatch, "Failed to parse C1 Dark token block in fonts-and-tokens.css");

    const lightVars = parseCssCustomProperties(lightBlockMatch[1]);
    const darkVars = parseCssCustomProperties(darkBlockMatch[1]);
    const contrastFailures = [];

    const assertPair = (themeName, fgName, fgHex, bgName, bgHex) => {
      assert.ok(fgHex, `${themeName} missing token ${fgName}`);
      assert.ok(bgHex, `${themeName} missing token ${bgName}`);
      const ratio = contrastRatio(fgHex, bgHex);
      if (ratio < 4.5) {
        contrastFailures.push(
          `${themeName} ${fgName}(${fgHex}) on ${bgName}(${bgHex}) = ${ratio.toFixed(2)}:1 < 4.5:1`,
        );
      }
    };

    for (const [fg, bg] of [
      ["--text", "--bg"],
      ["--text-body", "--bg"],
      ["--text-muted", "--bg"],
      ["--text-muted", "--bg-subtle"],
      ["--accent", "--bg"],
      ["--accent-on", "--accent"],
      ["--pastel-sky-ink", "--pastel-sky"],
      ["--pastel-butter-ink", "--pastel-butter"],
      ["--pastel-blush-ink", "--pastel-blush"],
    ]) {
      assertPair("C1 Light", fg, lightVars[fg], bg, lightVars[bg]);
    }
    const lightMirrorStops = extractGradientHexStops(lightVars["--mirror-bg"]);
    assert.ok(
      lightMirrorStops.length >= 2,
      `C1 Light --mirror-bg must contain start & end hex stops: ${lightVars["--mirror-bg"]}`,
    );
    lightMirrorStops.forEach((stopHex, idx) => {
      assertPair("C1 Light", "--mirror-on", lightVars["--mirror-on"], `--mirror-bg[${idx}]`, stopHex);
    });

    for (const [fg, bg] of [
      ["--text", "--bg"],
      ["--text-body", "--bg"],
      ["--text-muted", "--bg"],
      ["--text-muted", "--bg-elev"],
      ["--accent", "--bg"],
      ["--accent-on", "--accent"],
    ]) {
      assertPair("C1 Dark", fg, darkVars[fg], bg, darkVars[bg]);
    }
    const darkMirrorStops = extractGradientHexStops(darkVars["--mirror-bg"]);
    assert.ok(
      darkMirrorStops.length >= 2,
      `C1 Dark --mirror-bg must contain start & end hex stops: ${darkVars["--mirror-bg"]}`,
    );
    darkMirrorStops.forEach((stopHex, idx) => {
      assertPair("C1 Dark", "--mirror-on", darkVars["--mirror-on"], `--mirror-bg[${idx}]`, stopHex);
    });

    assert.deepEqual(
      contrastFailures,
      [],
      `WCAG AA (< 4.5:1) contrast violations:\n${contrastFailures.join("\n")}`,
    );
  });

  // 12. JSON / XML / 单源无残留 / Workflow 合法性校验
  for (const name of ["search-zh.json", "search-en.json"]) {
    await checkAsync(`Valid search index: ${name}`, async () => {
      const data = JSON.parse(await readFile(path.join(DIST, name), "utf8"));
      assert.ok(Array.isArray(data) && data.length >= 20);
      for (const entry of data) {
        assert.ok(entry.title && entry.url && entry.url.startsWith("/"));
      }
    });
  }

  await checkAsync("Valid dist/release.json & dual-channel fields", async () => {
    const data = JSON.parse(await readFile(path.join(DIST, "release.json"), "utf8"));
    assert.ok(data.latest?.tag && data.latest?.apk?.url);
    assert.ok(data.stars === null || Number.isFinite(Number(data.stars)));
  });

  await checkAsync("Valid dist/sync-state.json schema & fingerprints", async () => {
    const state = JSON.parse(await readFile(path.join(DIST, "sync-state.json"), "utf8"));
    assert.equal(state.schemaVersion, 1);
    assert.match(state.docsFingerprint, /^[a-f0-9]{64}$/);
    assert.match(state.releasesFingerprint, /^[a-f0-9]{64}$/);
    assert.ok(state.trackedFileCount >= 10);
    assert.ok(state.trackedFiles && typeof state.trackedFiles === "object");
    assert.ok(state.latestStableTag || state.latestPrereleaseTag);
  });

  await checkAsync("Valid dist/sitemap.xml & robots.txt", async () => {
    const xml = await readFile(path.join(DIST, "sitemap.xml"), "utf8");
    assert.ok(xml.includes("<urlset") && xml.includes("https://petitmeow.cn/download/"));
    const robots = await readFile(path.join(DIST, "robots.txt"), "utf8");
    assert.ok(robots.includes("Sitemap: https://petitmeow.cn/sitemap.xml"));
  });

  await checkAsync("Single-source README/Contributors pages & zero stale hardcoding", async () => {
    for (const rel of [
      path.join("docs", "readme", "index.html"),
      path.join("en", "docs", "readme", "index.html"),
      path.join("docs", "contributors", "index.html"),
      path.join("en", "docs", "contributors", "index.html"),
    ]) {
      const html = await readFile(path.join(DIST, rel), "utf8");
      assert.equal(
        /&lt;(?:div\s+align|details|summary|table|tr|td|picture)\b/i.test(html),
        false,
        `${rel} leaked escaped raw HTML tag`,
      );
      if (rel.includes("readme")) {
        assert.ok(html.includes('<details class="doc-details"'), `${rel} missing safe <details>`);
      }
    }

    // 网站源码与模板本身必须零硬编码已移除模型名，所有模型清单严格派生自当前上游 manifest.json
    for (const srcRel of [
      path.join("src", "data", "site-data.mjs"),
      path.join("src", "data", "download-data.mjs"),
      path.join("src", "templates", "home.mjs"),
      path.join("src", "templates", "download.mjs"),
      path.join("src", "templates", "guide.mjs"),
    ]) {
      const srcText = await readFile(path.join(ROOT, srcRel), "utf8");
      assert.equal(srcText.includes("fish_n_640"), false, `${srcRel} must not hardcode fish_n_640`);
    }

    const upstreamDir = await resolveUpstreamSourceDir(ROOT);
    let upstreamManifestHasLegacyFish = false;
    try {
      const manifestText = await readFile(path.join(upstreamDir, "resource", "manifest.json"), "utf8");
      upstreamManifestHasLegacyFish = manifestText.includes("fish_n_640");
    } catch {
      upstreamManifestHasLegacyFish = false;
    }

    if (!upstreamManifestHasLegacyFish) {
      for (const ownedRel of [
        "index.html",
        path.join("en", "index.html"),
        path.join("download", "index.html"),
        path.join("en", "download", "index.html"),
        path.join("guide", "index.html"),
        path.join("en", "guide", "index.html"),
        path.join("docs", "index.html"),
        path.join("en", "docs", "index.html"),
      ]) {
        const html = await readFile(path.join(DIST, ownedRel), "utf8");
        assert.equal(html.includes("fish_n_640"), false, `${ownedRel} still contains stale fish_n_640`);
      }
    }
  });

  await checkAsync("GitHub Actions deploy.yml safety, schedule & dual-check audit", async () => {
    const yml = await readFile(path.join(ROOT, ".github", "workflows", "deploy.yml"), "utf8");
    const badIf = yml
      .split(/\r?\n/)
      .filter((line) => /^\s*if\s*:/.test(line) && line.includes("secrets."));
    assert.deepEqual(badIf, [], `Forbidden secrets.* in if:: ${badIf.join("; ")}`);
    assert.ok(yml.includes("environment: production"), "deploy.yml must isolate production environment");
    assert.ok(yml.includes("schedule:"), "deploy.yml must include hourly schedule trigger");
    assert.ok(yml.includes('cron: "17 * * * *"'), "deploy.yml must schedule hourly lightweight sync check (minute 17)");
    assert.ok(yml.includes("force_deploy:"), "deploy.yml must expose workflow_dispatch force_deploy input");
    assert.ok(yml.includes("check-upstream:"), "deploy.yml must include check-upstream job");
    assert.ok(yml.includes("build-and-verify:"), "deploy.yml must include build-and-verify job");
    assert.ok(yml.includes("persist-credentials: false"), "deploy.yml must disable credential persistence");
    for (const reqPath of [
      "README.md",
      "README.en.md",
      "CONTRIBUTORS.md",
      "app/src/main/assets/contributors.json",
      "resource/interface.json",
      "resource/manifest.json",
    ]) {
      assert.ok(yml.includes(reqPath), `deploy.yml sparse-checkout missing ${reqPath}`);
    }
  });

  // 13. Cloudflare Build Output v1（含静态绕过 Worker 边缘加速）与 Worker 单测
  await checkAsync("Cloudflare Build Output v1 structure & runWorkerFirst bypass", async () => {
    const outRoot = path.join(ROOT, ".cloudflare", "output", "v1");
    const workerCfg = JSON.parse(
      await readFile(path.join(outRoot, "workers", "default", "worker.config.json"), "utf8"),
    );
    assert.equal(workerCfg.name, "petitmeow-website");
    assert.deepEqual(workerCfg.domains, ["petitmeow.cn", "www.petitmeow.cn"]);
    assert.deepEqual(
      workerCfg.assets?.runWorkerFirst,
      ["/*", "!/assets/*"],
      "worker.config.json must bypass Worker for static /assets/*",
    );
    assert.equal(
      await fileExistsNonEmpty(path.join(outRoot, "workers", "default", "bundle", "worker.mjs")),
      true,
    );
  });

  await checkAsync("Worker /api/github-live.json, SWR, partial degradation & hashed immutable headers test", async () => {
    const mockEnv = {
      ASSETS: {
        async fetch(req) {
          const u = new URL(req.url);
          if (u.pathname === "/release.json") {
            return new Response(
              JSON.stringify({
                source: "static",
                stars: 7,
                latest: {
                  tag: "v0.2.3",
                  apk: {
                    name: "PetitMeow-0.2.3-arm64-v8a.apk",
                    url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.2.3/PetitMeow-0.2.3-arm64-v8a.apk",
                    size: 1000,
                  },
                },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }
          if (u.pathname === "/missing") return new Response("not found", { status: 404 });
          return new Response("ok", { status: 200 });
        },
      },
    };
    const mockCtx = { waitUntil() {} };

    const wwwRes = await workerModule.fetch(
      new Request("https://www.petitmeow.cn/guide/?a=1"),
      mockEnv,
      mockCtx,
    );
    assert.equal(wwwRes.status, 301);
    assert.equal(wwwRes.headers.get("location"), "https://petitmeow.cn/guide/?a=1");

    const screenRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/assets/screens/app-tasks.webp"),
      mockEnv,
      mockCtx,
    );
    assert.equal(screenRes.headers.get("cache-control"), "public, max-age=3600, must-revalidate");

    const fontRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/assets/fonts/geist-latin-400-normal.woff2"),
      mockEnv,
      mockCtx,
    );
    assert.equal(fontRes.headers.get("cache-control"), "public, max-age=31536000, immutable");

    // 校验带 8 位内容哈希的 CSS / JS / 外置 Sprite 全部下发 1 年 immutable 强缓存
    for (const hashedPath of [
      "/assets/base.a1b2c3d4.css",
      "/assets/app.a1b2c3d4.js",
      "/assets/icons.a1b2c3d4.svg",
    ]) {
      const hashedRes = await workerModule.fetch(
        new Request(`https://petitmeow.cn${hashedPath}`),
        mockEnv,
        mockCtx,
      );
      assert.equal(hashedRes.status, 200);
      assert.equal(
        hashedRes.headers.get("cache-control"),
        "public, max-age=31536000, immutable",
        `${hashedPath} must return immutable Cache-Control`,
      );
    }

    const syncStateRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/sync-state.json"),
      mockEnv,
      mockCtx,
    );
    assert.equal(syncStateRes.status, 200);
    assert.equal(syncStateRes.headers.get("cache-control"), "no-store");

    const missRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/missing"),
      mockEnv,
      mockCtx,
    );
    assert.equal(missRes.status, 404);
    assert.equal(missRes.headers.get("cache-control"), "no-store");

    // 独立降级测试：Repo API 失败但 Releases API 成功时，stars 应严格保留 null 而非误写成 0，且双通道返回 latestStable + latestPrerelease
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith("/repos/huanxin886/PetitMeow")) {
        return new Response("rate limited", { status: 403 });
      }
      if (u.includes("/releases?per_page=30")) {
        return new Response(
          JSON.stringify([
            {
              tag_name: "v0.3.5-beta.2",
              prerelease: true,
              published_at: "2026-12-13T05:59:39Z",
              html_url: "https://github.com/huanxin886/PetitMeow/releases/tag/v0.3.5-beta.2",
              assets: [
                {
                  name: "PetitMeow-0.3.5-beta.2-arm64-v8a.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5-beta.2/PetitMeow-0.3.5-beta.2-arm64-v8a.apk",
                  size: 87862170,
                  digest: `sha256:${"d".repeat(64)}`,
                },
              ],
            },
            {
              tag_name: "v0.3.4",
              prerelease: false,
              published_at: "2026-12-11T00:06:50Z",
              html_url: "https://github.com/huanxin886/PetitMeow/releases/tag/v0.3.4",
              assets: [
                {
                  name: "PetitMeow-0.3.4-arm64-v8a.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-arm64-v8a.apk",
                  size: 77125475,
                  digest: `sha256:${"c".repeat(64)}`,
                },
                {
                  name: "PetitMeow-0.3.4-x86_64.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-x86_64.apk",
                  size: 80519012,
                  digest: `sha256:${"e".repeat(64)}`,
                },
                {
                  name: "PetitMeow-0.3.4-universal.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-universal.apk",
                  size: 102580185,
                  digest: `sha256:${"f".repeat(64)}`,
                },
                {
                  name: "pi.zip",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/pi.zip",
                  size: 40000000,
                },
                {
                  name: "pi-nomodels.zip",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/pi-nomodels.zip",
                  size: 1200000,
                },
                {
                  name: "checksums.txt",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/checksums.txt",
                  size: 512,
                },
              ],
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (u.endsWith("/checksums.txt")) {
        return new Response(
          `${"1".repeat(64)}  pi.zip\n${"2".repeat(64)}  pi-nomodels.zip\n`,
          { status: 200 },
        );
      }
      throw new Error(`unexpected fetch: ${u}`);
    };
    try {
      let seenAuthHeader = "";
      const wrappedFetch = globalThis.fetch;
      globalThis.fetch = async (url, init) => {
        if (init?.headers?.Authorization) seenAuthHeader = init.headers.Authorization;
        return wrappedFetch(url, init);
      };
      const partialRes = await workerModule.fetch(
        new Request("https://petitmeow.cn/api/releases"),
        { ...mockEnv, GITHUB_TOKEN: "test-token-value" },
        mockCtx,
      );
      assert.equal(partialRes.status, 200);
      assert.equal(seenAuthHeader, "Bearer test-token-value", "Worker must forward optional GITHUB_TOKEN");
      assert.equal(
        partialRes.headers.get("cache-control"),
        "public, max-age=300, stale-while-revalidate=3600",
        "Worker live release API must include stale-while-revalidate=3600",
      );
      const body = await partialRes.json();
      assert.equal(body.stars, null, "stars must stay null when repo API fails");
      assert.equal(body.latest.tag, "v0.3.4");
      assert.equal(body.latestStable.tag, "v0.3.4");
      assert.equal(body.latestPrerelease.tag, "v0.3.5-beta.2");
      assert.equal(body.latest.apk.sha256, "c".repeat(64));
      assert.equal(body.latest.apkX86_64.sha256, "e".repeat(64));
      assert.equal(body.latest.apkUniversal.sha256, "f".repeat(64));
      assert.equal(body.latest.resourceFull.name, "pi.zip");
      assert.equal(body.latest.resourceFull.sha256, "1".repeat(64));
      assert.equal(body.latest.resourceLite.name, "pi-nomodels.zip");
      assert.equal(body.latest.resourceLite.sha256, "2".repeat(64));
      assert.equal(body.latestPrerelease.apk.sha256, "d".repeat(64));

      // 直接验证主入口 /api/github-live.json 成功时返回含 stale-while-revalidate=3600 缓存头
      const liveMainRes = await workerModule.fetch(
        new Request("https://petitmeow.cn/api/github-live.json"),
        { ...mockEnv, GITHUB_TOKEN: "test-token-value" },
        mockCtx,
      );
      assert.equal(liveMainRes.status, 200);
      assert.equal(
        liveMainRes.headers.get("cache-control"),
        "public, max-age=300, stale-while-revalidate=3600",
      );

      // 全上游 403 限流降级测试：回退静态快照时必须强制 no-store 且剥离 ETag，防止边缘节点缓存陈旧快照
      globalThis.fetch = async () => new Response("rate limited", { status: 403 });
      const fallbackRes = await workerModule.fetch(
        new Request("https://petitmeow.cn/api/github-live.json"),
        mockEnv,
        mockCtx,
      );
      assert.equal(fallbackRes.status, 200);
      assert.equal(fallbackRes.headers.get("cache-control"), "no-store");
      assert.equal(fallbackRes.headers.get("x-petitmeow-release-source"), "static-fallback");
      assert.equal(fallbackRes.headers.get("etag"), null);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  if (failures.length > 0) {
    console.error(`\n[verify] FAILED (${failures.length} errors, ${passedChecks} passed):`);
    for (const msg of failures) console.error(`  - ${msg}`);
    process.exit(1);
  }

  console.log(
    `[verify] ALL PASSED (${passedChecks} checks, ${htmlFiles.length} HTML pages audited, 6 Shift-Left gates green).`,
  );
}

run().catch((err) => {
  console.error("[verify] Fatal error:", err);
  process.exit(1);
});
