/**
 * PetitMeow 官网高性能主构建脚本（C1 森系治愈 × L2 排版 × 固定 7 WOFF2 零浪费字体）。
 * 职责：
 * 1. 自托管固定「元气甜圆」7 个 WOFF2 字体（ZCOOL KuaiLe 2 层 CJK + Fredoka + Nunito + Geist Mono latin），
 *    直接内联 @font-face 至 base.<hash>.css（零多余字体文件、零 latin-ext、零额外字体样式表请求）；
 * 2. 仅输出内容哈希版插画（art/*.<8hex>.webp）、真机截图（screens/*.<8hex>.webp）、
 *    1200×630 OG 封面图（og-cover.<8hex>.png）与轻量多尺寸品牌图标（icon-64.webp + favicon-32.png + apple-touch-icon.png/icon.png）；
 * 3. 输出单一内容哈希外置描边 SVG Sprite `/assets/icons.<hash>.svg`（HTML 零内联冗余）；
 * 4. CSS 按路由精准分包（base + home / download / guide / docs）+ 词法安全压缩 + 内容哈希，JS 词法安全压缩 + 内容哈希；
 * 5. 同步最新 GitHub Releases 快照、编译双语上游 Markdown 文档、生成搜索索引、sitemap.xml、robots.txt 与单通配符 `_headers`；
 * 6. 基于 cloudflare.config.ts 单一真源产出 Cloudflare Workers Static Assets 预构建产物（`.cloudflare/output/v1/`，含 shared 模块）。
 */

import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync } from "node:zlib";
import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from "@cloudflare/build-output-utils";
import { loadAndParseConfig } from "@cloudflare/config";
import { ART_ASSETS, REPO_SLUG, SCREEN_ASSETS, SITE_ORIGIN, getDocCatalog } from "../src/data/site-data.mjs";
import { injectPageIconSprite, loadIconSymbols } from "../src/data/icons.mjs";
import { localizeContributorAvatars } from "./lib/avatars.mjs";
import { compileMarkdown, escapeHtml, renderContributorsArticle } from "./lib/markdown.mjs";
import {
  buildDownloadSearchEntries,
  buildGuideSearchEntries,
  buildReferenceSearchEntries,
  buildTroubleshootingSearchEntries,
} from "./lib/search-index.mjs";
import { computeReleasesFingerprint, loadReleaseSnapshot } from "./lib/releases.mjs";
import {
  computeDocsFingerprint,
  loadUpstreamMeta,
  readGitHeadCommit,
  resolveUpstreamSourceDir,
} from "./lib/upstream-meta.mjs";
import { renderHomePage } from "../src/templates/home.mjs";
import { renderDownloadPage } from "../src/templates/download.mjs";
import { renderGuidePage } from "../src/templates/guide.mjs";
import {
  renderDocArticlePage,
  renderDocsIndexPage,
  renderNotFoundPage,
} from "../src/templates/docs.mjs";
import { compileChangelogArticle, renderChangelogPage } from "../src/templates/changelog.mjs";
import {
  FALLBACK_SYMPTOM_CARDS,
  renderReferencePage,
  renderTroubleshootingPage,
} from "../src/templates/reference.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

function shortHash(content) {
  return createHash("sha256").update(content).digest("hex").slice(0, 8);
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * 零依赖词法感知 CSS 压缩器：
 * - 完整保护字符串字面量与 url(...)，将注释与换行统一归一为空格后再按上下文收敛空白；
 * - 仅在声明体内部（且不在圆括号内）去除冒号前空格，严格保留选择器中后代伪类冒号前空格（如 `.a :not(.b)`、`.a ::before`）；
 * - 不触碰 `+` / `-` 运算符两侧空白与 `(` 前空格，天然兼容任意多层嵌套括号 `calc(100dvh - var(--h) - env(...))` 与 `@media ... and (...)`。
 */
function minifyCss(css) {
  const src = String(css ?? "").replace(/\r\n?/g, "\n");
  const len = src.length;
  const out = [];
  // 块类型栈："group"（@media/@supports/@keyframes 等含子规则块）| "decl"（声明属性块）
  const blockStack = [];
  let parenDepth = 0;
  let stmtPrefix = "";
  let pendingSpace = false;

  const lastChar = () => (out.length > 0 ? out[out.length - 1] : "");
  const popTrailingSpace = () => {
    while (out.length > 0 && out[out.length - 1] === " ") out.pop();
    pendingSpace = false;
  };
  const flushSpace = () => {
    if (pendingSpace && out.length > 0 && lastChar() !== " ") {
      out.push(" ");
    }
    pendingSpace = false;
  };

  let i = 0;
  while (i < len) {
    const ch = src[i];

    // 1. 剥离块注释 /* ... */，视作空白分隔防词法粘连
    if (ch === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end === -1 ? len : end + 2;
      pendingSpace = true;
      continue;
    }

    // 2. 保护双引号 / 单引号字符串字面量
    if (ch === '"' || ch === "'") {
      flushSpace();
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (src[j] === "\\") {
          j += 2;
          continue;
        }
        if (src[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      out.push(src.slice(i, j));
      i = j;
      continue;
    }

    // 3. 空白字符（含 \n）统一归一为待输出单空格
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\f") {
      pendingSpace = true;
      i++;
      continue;
    }

    // 4. 保护未加引号的 url(...) 参数原样输出（跳过外围首尾空白）
    if (
      (ch === "u" || ch === "U") &&
      /^url\(/i.test(src.slice(i, i + 4)) &&
      !/[a-zA-Z0-9_-]/.test(src[i - 1] || "")
    ) {
      let k = i + 4;
      while (k < len && /\s/.test(src[k])) k++;
      if (src[k] !== '"' && src[k] !== "'") {
        let end = k;
        while (end < len) {
          if (src[end] === "\\") {
            end += 2;
            continue;
          }
          if (src[end] === ")") break;
          end++;
        }
        if (end < len) {
          flushSpace();
          out.push(`url(${src.slice(k, end).trim()})`);
          i = end + 1;
          continue;
        }
      }
    }

    const inDecl = blockStack.length > 0 && blockStack[blockStack.length - 1] === "decl";

    // 5. 标点符号上下文压缩
    if (ch === "{") {
      popTrailingSpace();
      const head = stmtPrefix.trim().toLowerCase();
      const isGroupAtRule =
        head.startsWith("@") && !/^@(?:font-face|page|property|counter-style)\b/.test(head);
      blockStack.push(isGroupAtRule ? "group" : "decl");
      stmtPrefix = "";
      out.push("{");
      i++;
      continue;
    }

    if (ch === "}") {
      popTrailingSpace();
      // 去掉声明块末尾多余分号 ;} -> }
      if (out.length > 0 && out[out.length - 1] === ";") {
        out.pop();
      }
      blockStack.pop();
      stmtPrefix = "";
      out.push("}");
      i++;
      continue;
    }

    if (ch === ";" || ch === "," || ch === ">" || ch === "~") {
      popTrailingSpace();
      out.push(ch);
      if (ch === ";" && !inDecl) {
        stmtPrefix = "";
      }
      i++;
      continue;
    }

    if (ch === ":") {
      if (inDecl && parenDepth === 0) {
        // 声明体属性分隔冒号：去除前后空格
        popTrailingSpace();
        out.push(":");
      } else {
        // 选择器（如 `.a :not(.b)`、`.a ::before`）或括号内：严格保留冒号前空格，不破坏后代组合器
        flushSpace();
        out.push(":");
      }
      // 仅在声明体或括号条件（如 `@media (max-width: 768px)`）中吞掉冒号后空格
      if (inDecl || parenDepth > 0) {
        let k = i + 1;
        while (k < len && /\s/.test(src[k])) k++;
        i = k;
      } else {
        i++;
      }
      continue;
    }

    if (ch === "(") {
      // 保留 `(` 前空格（保护 `@media screen and (max-width:768px)` 等关键字空格），仅跳过 `(` 后冗余空白
      flushSpace();
      out.push("(");
      parenDepth++;
      let k = i + 1;
      while (k < len && /\s/.test(src[k])) k++;
      i = k;
      continue;
    }

    if (ch === ")") {
      popTrailingSpace();
      out.push(")");
      if (parenDepth > 0) parenDepth--;
      i++;
      continue;
    }

    // 普通字符
    const prev = lastChar();
    const suppressSpace =
      prev === "{" ||
      prev === "}" ||
      prev === ";" ||
      prev === "," ||
      prev === ">" ||
      prev === "~" ||
      prev === "(" ||
      (prev === ":" && (inDecl || parenDepth > 0));
    if (suppressSpace) {
      pendingSpace = false;
    } else {
      flushSpace();
    }

    if (!inDecl && parenDepth === 0 && stmtPrefix.length < 32) {
      stmtPrefix += ch;
    }
    out.push(ch);
    i++;
  }

  return out.join("").trim();
}

const JS_REGEX_PREFIX_KEYWORDS = new Set([
  "return",
  "case",
  "throw",
  "in",
  "of",
  "instanceof",
  "typeof",
  "void",
  "delete",
  "new",
  "else",
  "do",
  "yield",
  "await",
]);

/**
 * 零依赖词法感知保守 JS 压缩器：
 * - 完整识别单/双引号字符串、嵌套 `${...}` 模板字面量与正则字面量，严禁误删模板字面量内的 `//` 或 `/*` 行；
 * - 块注释按是否换行替换为 `\n` 或单空格，绝不误删同行后续代码（如 `/* note *\/ code();`）；
 * - 仅修剪普通代码行的前导/尾随缩进与纯空行，保持行级错误栈可读性。
 */
function minifyJsConservative(js) {
  const src = String(js ?? "").replace(/\r\n?/g, "\n");
  const len = src.length;
  const out = [];

  // 模板字面量嵌套栈：每层记录 `${ ... }` 内普通代码的大括号深度
  const tplBraceStack = [];
  let inTemplateText = false;
  let atLineStart = true;
  let regexAllowed = true;

  const trimLineTrailingSpaces = () => {
    while (out.length > 0 && (out[out.length - 1] === " " || out[out.length - 1] === "\t")) {
      out.pop();
    }
  };

  let i = 0;
  while (i < len) {
    const ch = src[i];

    // 1. 模板字面量文本态：逐字符原样保留（含换行、缩进、`//` 与 `/*`）
    if (inTemplateText) {
      if (ch === "\\") {
        out.push(src.slice(i, i + 2));
        i += 2;
        continue;
      }
      if (ch === "`") {
        out.push("`");
        inTemplateText = false;
        atLineStart = false;
        regexAllowed = false;
        i++;
        continue;
      }
      if (ch === "$" && src[i + 1] === "{") {
        out.push("${");
        tplBraceStack.push(0);
        inTemplateText = false;
        atLineStart = false;
        regexAllowed = true;
        i += 2;
        continue;
      }
      out.push(ch);
      i++;
      continue;
    }

    // 2. 普通代码态：处理换行与行首缩进
    if (ch === "\n") {
      trimLineTrailingSpaces();
      if (!atLineStart) {
        out.push("\n");
        atLineStart = true;
      }
      i++;
      continue;
    }

    if (ch === " " || ch === "\t") {
      if (!atLineStart) {
        out.push(ch);
      }
      i++;
      continue;
    }

    // 3. 单行注释 // ...
    if (ch === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      i = nl === -1 ? len : nl;
      continue;
    }

    // 4. 块注释 /* ... */（保留换行语义或替换为单空格，不误删同行后续代码）
    if (ch === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const commentBody = end === -1 ? src.slice(i + 2) : src.slice(i + 2, end);
      i = end === -1 ? len : end + 2;
      if (commentBody.includes("\n")) {
        trimLineTrailingSpaces();
        if (!atLineStart) {
          out.push("\n");
          atLineStart = true;
        }
      } else if (
        !atLineStart &&
        out.length > 0 &&
        out[out.length - 1] !== " " &&
        src[i] !== " " &&
        src[i] !== "\t" &&
        src[i] !== "\n"
      ) {
        out.push(" ");
      }
      continue;
    }

    // 5. 字符串字面量 '...' / "..."
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (src[j] === "\\") {
          j += 2;
          continue;
        }
        if (src[j] === quote || src[j] === "\n") {
          j++;
          break;
        }
        j++;
      }
      out.push(src.slice(i, j));
      atLineStart = false;
      regexAllowed = false;
      i = j;
      continue;
    }

    // 6. 模板字面量起点 `
    if (ch === "`") {
      out.push("`");
      inTemplateText = true;
      atLineStart = false;
      i++;
      continue;
    }

    // 7. 正则字面量 /.../flags 与除号区分
    if (ch === "/") {
      if (regexAllowed) {
        let j = i + 1;
        let inCharClass = false;
        while (j < len) {
          const rc = src[j];
          if (rc === "\\") {
            j += 2;
            continue;
          }
          if (rc === "[") {
            inCharClass = true;
          } else if (rc === "]") {
            inCharClass = false;
          } else if (rc === "/" && !inCharClass) {
            j++;
            while (j < len && /[a-z]/i.test(src[j])) j++;
            break;
          } else if (rc === "\n") {
            break;
          }
          j++;
        }
        out.push(src.slice(i, j));
        atLineStart = false;
        regexAllowed = false;
        i = j;
        continue;
      }
      out.push("/");
      atLineStart = false;
      regexAllowed = true;
      i++;
      continue;
    }

    // 8. 标识符 / 关键字（用于精准维护 regexAllowed）
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[\w$]/.test(src[j])) j++;
      const ident = src.slice(i, j);
      out.push(ident);
      atLineStart = false;
      regexAllowed = JS_REGEX_PREFIX_KEYWORDS.has(ident);
      i = j;
      continue;
    }

    // 9. 数字字面量
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[0-9A-Fa-fxXoObBn._eE]/.test(src[j])) j++;
      out.push(src.slice(i, j));
      atLineStart = false;
      regexAllowed = false;
      i = j;
      continue;
    }

    // 10. 花括号（维护模板表达式 `${ ... }` 闭合）与普通标点
    if (ch === "{") {
      if (tplBraceStack.length > 0) {
        tplBraceStack[tplBraceStack.length - 1]++;
      }
      out.push("{");
      atLineStart = false;
      regexAllowed = true;
      i++;
      continue;
    }

    if (ch === "}") {
      if (tplBraceStack.length > 0) {
        if (tplBraceStack[tplBraceStack.length - 1] === 0) {
          tplBraceStack.pop();
          out.push("}");
          inTemplateText = true;
          atLineStart = false;
          i++;
          continue;
        }
        tplBraceStack[tplBraceStack.length - 1]--;
      }
      out.push("}");
      atLineStart = false;
      regexAllowed = true;
      i++;
      continue;
    }

    out.push(ch);
    atLineStart = false;
    if (ch === ")" || ch === "]") {
      regexAllowed = false;
    } else if ("([,;:?=!&|^~+-*%<>".includes(ch)) {
      regexAllowed = true;
    }
    i++;
  }

  trimLineTrailingSpaces();
  const result = out.join("").replace(/\n+$/, "");
  return result ? `${result}\n` : "";
}

/**
 * 拷贝自托管固定「元气甜圆」字体集（ZCOOL KuaiLe 2 层 CJK + Fredoka + Nunito + Geist Mono latin，共 7 个 WOFF2），
 * 直接产出内联至 base.<hash>.css 的 @font-face 声明，省掉额外字体样式表请求。
 */
async function buildSelfHostedFonts() {
  const outFonts = path.join(DIST, "assets", "fonts");
  await mkdir(outFonts, { recursive: true });

  const customFontsDir = path.join(ROOT, "src", "assets", "fonts");
  const ranges = JSON.parse(await readFile(path.join(customFontsDir, "font-ranges.json"), "utf8"));

  // 1. 仅拷贝元气甜圆所需的 5 个 SIL OFL 1.1 子集字体
  const customFiles = [
    "zcool-kuaile-core.woff2",
    "zcool-kuaile-ext.woff2",
    "fredoka-600.woff2",
    "nunito-500.woff2",
    "nunito-700.woff2",
  ];
  for (const file of customFiles) {
    await cp(path.join(customFontsDir, file), path.join(outFonts, file));
  }

  // 2. 仅拷贝等宽代码命中的 Geist Mono latin（400/600），彻底零多余字体
  const monoDir = path.join(ROOT, "node_modules", "@fontsource", "geist-mono", "files");
  const monoFiles = [
    [monoDir, "geist-mono-latin-400-normal.woff2"],
    [monoDir, "geist-mono-latin-600-normal.woff2"],
  ];
  for (const [dir, file] of monoFiles) {
    await cp(path.join(dir, file), path.join(outFonts, file));
  }

  const latinRange = ranges.latinRange;
  const coreRange = ranges.coreRange;
  const extRange = ranges.extRange;

  const fontFacesCss = `
    @font-face{font-family:"PM-KuaiLe";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/zcool-kuaile-core.woff2") format("woff2");unicode-range:${coreRange};}
    @font-face{font-family:"PM-KuaiLe";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/zcool-kuaile-ext.woff2") format("woff2");unicode-range:${extRange};}
    @font-face{font-family:"PM-Fredoka";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/fredoka-600.woff2") format("woff2");unicode-range:${latinRange};}
    @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:400 600;font-display:swap;src:url("/assets/fonts/nunito-500.woff2") format("woff2");unicode-range:${latinRange};}
    @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:700;font-display:swap;src:url("/assets/fonts/nunito-700.woff2") format("woff2");unicode-range:${latinRange};}
  `;

  return {
    fontCount: customFiles.length + monoFiles.length,
    fontFacesCss,
  };
}

/**
 * 拷贝静态媒体资源：
 * - art / screens 仅输出带 8 位内容哈希的 WebP（杜绝未哈希双写膨胀与 _headers 缓存规则冲突）；
 * - 1200×630 OG 封面图 src/assets/og-cover.png 计算 8 位内容哈希写出 /assets/og-cover.<8hex>.png；
 * - 品牌图标统一使用本地精简文件，apple-touch-icon.png 同步写出兼容 README 转写的 /assets/icon.png。
 */
async function copyStaticMedia() {
  const outAssets = path.join(DIST, "assets");
  const outArt = path.join(outAssets, "art");
  const outScreens = path.join(outAssets, "screens");
  await Promise.all([mkdir(outArt, { recursive: true }), mkdir(outScreens, { recursive: true })]);

  const artUrls = {};
  for (const file of ART_ASSETS) {
    const src = path.join(ROOT, "src", "assets", "art", file);
    if (!(await exists(src))) throw new Error(`Required character illustration missing: ${src}`);
    const buf = await readFile(src);
    const ext = path.extname(file);
    const stem = path.basename(file, ext);
    const hashedName = `${stem}.${shortHash(buf)}${ext}`;
    await writeFile(path.join(outArt, hashedName), buf);
    artUrls[file] = `/assets/art/${hashedName}`;
  }

  const screenUrls = {};
  for (const file of SCREEN_ASSETS) {
    const src = path.join(ROOT, "src", "assets", "screens", file);
    if (!(await exists(src))) throw new Error(`Required real Android screenshot missing: ${src}`);
    const buf = await readFile(src);
    const ext = path.extname(file);
    const stem = path.basename(file, ext);
    const hashedName = `${stem}.${shortHash(buf)}${ext}`;
    await writeFile(path.join(outScreens, hashedName), buf);
    screenUrls[file] = `/assets/screens/${hashedName}`;
  }

  // 1200×630 暖燕麦实底 OG 分享封面图（支持构建前暂未落盘时的容错判空）
  let ogCover = null;
  const ogCoverSrc = path.join(ROOT, "src", "assets", "og-cover.png");
  if (await exists(ogCoverSrc)) {
    const ogBuf = await readFile(ogCoverSrc);
    const ogHashedName = `og-cover.${shortHash(ogBuf)}.png`;
    await writeFile(path.join(outAssets, ogHashedName), ogBuf);
    ogCover = `/assets/${ogHashedName}`;
  }

  // 超轻量多尺寸品牌图标：1.7 KiB 顶栏 WebP + 2.6 KiB Favicon + 10 KiB 兼容 icon.png
  const icon64 = path.join(ROOT, "src", "assets", "icon-64.webp");
  const fav32 = path.join(ROOT, "src", "assets", "favicon-32.png");
  const apple180 = path.join(ROOT, "src", "assets", "apple-touch-icon.png");

  if (await exists(icon64)) await cp(icon64, path.join(outAssets, "icon-64.webp"));
  if (await exists(fav32)) await cp(fav32, path.join(outAssets, "favicon-32.png"));
  if (!(await exists(apple180))) {
    throw new Error(`Required brand icon missing: ${apple180}`);
  }
  await Promise.all([
    cp(apple180, path.join(outAssets, "apple-touch-icon.png")),
    // 兼容 README Markdown 转写后的 /assets/icon.png，始终使用 10 KiB 精简版
    cp(apple180, path.join(outAssets, "icon.png")),
  ]);

  return { art: artUrls, screens: screenUrls, ogCover };
}

/**
 * 按路由精准分包并安全压缩 CSS + 压缩 JS + 写入外置图标 Sprite，全部生成 8 位内容哈希文件名。
 */
async function assembleHashedBundles(symbolMap, fontFacesCss = "") {
  const outAssets = path.join(DIST, "assets");
  await mkdir(outAssets, { recursive: true });

  const readStyle = (name) => readFile(path.join(ROOT, "src", "styles", name), "utf8");
  const readJs = (name) => readFile(path.join(ROOT, "src", "js", name), "utf8");

  const [
    tokensCss,
    chromeCss,
    heroCss,
    homeGuideCss,
    downloadCss,
    docsCss,
    referenceCss,
    coreJs,
    stageJs,
    releaseJs,
    referenceJs,
  ] = await Promise.all([
    readStyle("fonts-and-tokens.css"),
    readStyle("chrome.css"),
    readStyle("hero-and-preview.css"),
    readStyle("home-and-guides.css"),
    readStyle("download.css"),
    readStyle("docs.css"),
    readStyle("reference.css"),
    readJs("core-ui.js"),
    readJs("stage-and-data.js"),
    readJs("release-sync.js"),
    readJs("reference.js"),
  ]);

  const emitCss = async (slug, raw) => {
    const min = minifyCss(raw);
    const h = shortHash(min);
    const name = `${slug}.${h}.css`;
    await writeFile(path.join(outAssets, name), min, "utf8");
    return `/assets/${name}`;
  };

  const emitJs = async (slug, raw) => {
    const min = minifyJsConservative(raw);
    const h = shortHash(min);
    const name = `${slug}.${h}.js`;
    await writeFile(path.join(outAssets, name), min, "utf8");
    return `/assets/${name}`;
  };

  const baseCss = await emitCss("base", `${fontFacesCss}\n${tokensCss}\n${chromeCss}`);
  const homeCss = await emitCss("home", heroCss);
  const downloadBundleCss = await emitCss("download", downloadCss);
  const guideCss = await emitCss("guide", homeGuideCss);
  const docsBundleCss = await emitCss("docs", docsCss);
  const referenceBundleCss = await emitCss("reference", referenceCss);

  const appJs = await emitJs("app", `${coreJs}\n\n${stageJs}\n\n${releaseJs}`);
  const referenceBundleJs = await emitJs("reference", referenceJs);

  // 输出单一外置描边 SVG Sprite
  const sprite = symbolMap.sprite;
  await writeFile(path.join(outAssets, sprite.fileName), sprite.svg, "utf8");

  return {
    baseCss,
    pageCss: {
      home: homeCss,
      download: downloadBundleCss,
      guide: guideCss,
      docs: docsBundleCss,
      reference: referenceBundleCss,
    },
    appJs,
    pageJs: {
      reference: referenceBundleJs,
    },
    iconSprite: sprite.publicUrl,
  };
}

async function writeHtmlPage(routePath, html, symbolMap, spriteUrl) {
  const rel = routePath === "/" ? "index.html" : `${routePath.replace(/^\/|\/$/g, "")}/index.html`;
  const target = path.join(DIST, rel);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, injectPageIconSprite(html, symbolMap, spriteUrl), "utf8");
}

async function emitCloudflareBuildOutput() {
  const buildContext = { mode: "production", isPreview: false };
  const { config: cfConfig } = await loadAndParseConfig(
    path.join(ROOT, "cloudflare.config.ts"),
    buildContext,
  );
  if (!cfConfig.worker) {
    throw new Error("cloudflare.config.ts must define a default worker configuration.");
  }

  await cleanBuildOutputDir(ROOT);
  await writeRootConfig({
    root: ROOT,
    buildContext,
    producer: { name: "petitmeow-website-build", version: "2.0.0" },
  });

  const bundleDir = getWorkerBundleDir(ROOT);
  await mkdir(path.join(bundleDir, "shared"), { recursive: true });
  await Promise.all([
    cp(path.join(ROOT, "src", "worker.mjs"), path.join(bundleDir, "worker.mjs")),
    cp(
      path.join(ROOT, "src", "shared", "release-core.mjs"),
      path.join(bundleDir, "shared", "release-core.mjs"),
    ),
  ]);

  await writeAssets({
    root: ROOT,
    sourceDirectory: DIST,
  });

  await writeWorkerConfig({
    root: ROOT,
    config: cfConfig.worker,
    manifest: {
      type: "complete",
      mainModule: "worker.mjs",
      modules: {
        "worker.mjs": { type: "esm" },
        "shared/release-core.mjs": { type: "esm" },
      },
    },
  });
}

async function build() {
  const upstreamDir = await resolveUpstreamSourceDir(ROOT);
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const [fontResult, symbolMap, release, meta, docsState, websiteHead, mediaUrls] = await Promise.all([
    buildSelfHostedFonts(),
    loadIconSymbols(),
    loadReleaseSnapshot(ROOT),
    loadUpstreamMeta(upstreamDir),
    computeDocsFingerprint(upstreamDir),
    readGitHeadCommit(ROOT),
    copyStaticMedia(),
  ]);

  const [bundles, avatarMap] = await Promise.all([
    assembleHashedBundles(symbolMap, fontResult.fontFacesCss),
    localizeContributorAvatars(meta.contributors, {
      projectRoot: ROOT,
      distDir: DIST,
    }),
  ]);
  const assets = {
    ...bundles,
    art: mediaUrls.art,
    screens: mediaUrls.screens,
    ogCover: mediaUrls.ogCover,
  };
  const docCatalog = getDocCatalog(meta);

  const envSha = (process.env.GITHUB_SHA || "").trim();
  const websiteCommit = /^[a-f0-9]{40}$/i.test(envSha) ? envSha.toLowerCase() : websiteHead;
  const releasesFingerprint = computeReleasesFingerprint(release);

  const syncState = {
    schemaVersion: 1,
    upstreamRepo: REPO_SLUG,
    upstreamBranch: process.env.UPSTREAM_BRANCH || "main",
    upstreamCommit: docsState.upstreamCommit,
    docsFingerprint: docsState.docsFingerprint,
    trackedFileCount: docsState.fileCount,
    trackedFiles: docsState.trackedFiles,
    manifestVersion: meta.version,
    latestStableTag:
      release.latestStable?.tag || (!release.latest?.prerelease ? release.latest?.tag : null) || null,
    latestPrereleaseTag:
      release.latestPrerelease?.tag || (release.latest?.prerelease ? release.latest?.tag : null) || null,
    releasesFingerprint,
    websiteCommit,
    builtAt: new Date().toISOString(),
  };

  await Promise.all([
    writeFile(path.join(DIST, "release.json"), `${JSON.stringify(release, null, 2)}\n`, "utf8"),
    writeFile(path.join(DIST, "sync-state.json"), `${JSON.stringify(syncState, null, 2)}\n`, "utf8"),
  ]);

  const sitemapUrls = [];
  const searchIndex = { zh: [], en: [] };

  // 1. 先预编译全部双语上游文档、更新日志、速查与排障索引，确保在渲染 HTML 前计算出哈希搜索索引路径
  const docsByGroup = new Map();
  for (const doc of docCatalog) {
    if (!docsByGroup.has(doc.group)) docsByGroup.set(doc.group, []);
    docsByGroup.get(doc.group).push(doc);
  }

  const compiledDocs = { zh: [], en: [] };
  for (const lang of ["zh", "en"]) {
    const prefix = lang === "en" ? "/en" : "";

    // 写入 /download/、/guide/、/docs/reference/ 与 /docs/troubleshooting/ 的全量结构化搜索条目
    searchIndex[lang].push(
      ...buildDownloadSearchEntries(lang, meta),
      ...buildGuideSearchEntries(lang, meta),
      ...buildReferenceSearchEntries(lang, meta),
      ...buildTroubleshootingSearchEntries(lang, meta, FALLBACK_SYMPTOM_CARDS),
    );

    for (let i = 0; i < docCatalog.length; i++) {
      const doc = docCatalog[i];
      const pageUrl = `${prefix}/docs/${doc.slug}/`;
      const pageTitle = lang === "en" ? doc.enTitle : doc.zhTitle;
      const groupDocs = docsByGroup.get(doc.group) || [];
      const groupIdx = groupDocs.indexOf(doc);
      const prevDoc = groupIdx > 0 ? groupDocs[groupIdx - 1] : null;
      const nextDoc = groupIdx >= 0 && groupIdx < groupDocs.length - 1 ? groupDocs[groupIdx + 1] : null;

      if (doc.slug === "reference" || doc.slug === "troubleshooting") {
        compiledDocs[lang].push({
          doc,
          pageUrl,
          prevDoc,
          nextDoc,
          kind: doc.slug,
        });
        continue;
      }

      if (doc.slug === "contributors") {
        const compiled = renderContributorsArticle({
          contributors: meta.contributors,
          lang,
          pageUrl,
          pageTitle,
          avatarMap,
        });
        searchIndex[lang].push(...compiled.searchEntries);
        compiledDocs[lang].push({
          doc,
          pageUrl,
          prevDoc,
          nextDoc,
          kind: "article",
          compiled,
          resolvedSourceRel: lang === "en" ? doc.enFile : doc.zhFile,
        });
        continue;
      }

      let resolvedSourceRel = lang === "en" ? doc.enFile : doc.zhFile;
      let sourceAbs = path.join(upstreamDir, resolvedSourceRel);
      let usedFallbackLang = false;
      if (!(await exists(sourceAbs))) {
        const altRel = lang === "en" ? doc.zhFile : doc.enFile;
        const altAbs = path.join(upstreamDir, altRel);
        if (await exists(altAbs)) {
          resolvedSourceRel = altRel;
          sourceAbs = altAbs;
          usedFallbackLang = true;
          console.warn(
            `[build] Missing ${lang} translation for ${doc.slug}, falling back to ${altRel}`,
          );
        } else {
          throw new Error(`Missing upstream document for ${doc.slug}: ${sourceAbs}`);
        }
      }
      const rawMd = await readFile(sourceAbs, "utf8");

      if (doc.slug === "changelog") {
        let compiled = compileChangelogArticle(rawMd, {
          sourceRelPath: resolvedSourceRel,
          lang,
          pageUrl,
          pageTitle,
        });
        if (usedFallbackLang) {
          const fallbackNotice =
            lang === "en"
              ? `<aside class="callout callout--note"><div class="callout__title"><span>Translation Pending</span></div><div class="callout__body"><p>An English translation for this changelog is not yet available upstream; displaying the source Chinese changelog.</p></div></aside>\n`
              : `<aside class="callout callout--note"><div class="callout__title"><span>语言回退提示</span></div><div class="callout__body"><p>上游暂缺本文简体中文版本，当前回退展示可用源文档。</p></div></aside>\n`;
          compiled = { ...compiled, html: fallbackNotice + compiled.html };
        }
        searchIndex[lang].push(...compiled.searchEntries);
        compiledDocs[lang].push({
          doc,
          pageUrl,
          prevDoc,
          nextDoc,
          kind: "changelog",
          compiled,
          resolvedSourceRel,
        });
        continue;
      }

      let compiled = compileMarkdown(rawMd, {
        sourceRelPath: resolvedSourceRel,
        lang,
        pageUrl,
        pageTitle,
        contributors: meta.contributors,
        avatarMap,
        release,
        meta,
        searchKind: "doc",
        searchGroup: doc.group,
      });
      if (usedFallbackLang) {
        const fallbackNotice =
          lang === "en"
            ? `<aside class="callout callout--note"><div class="callout__title"><span>Translation Pending</span></div><div class="callout__body"><p>An English translation for this document is not yet available upstream; displaying the source Chinese document.</p></div></aside>\n`
            : `<aside class="callout callout--note"><div class="callout__title"><span>语言回退提示</span></div><div class="callout__body"><p>上游暂缺本文简体中文版本，当前回退展示可用源文档。</p></div></aside>\n`;
        compiled = { ...compiled, html: fallbackNotice + compiled.html };
      }
      searchIndex[lang].push(...compiled.searchEntries);
      compiledDocs[lang].push({
        doc,
        pageUrl,
        prevDoc,
        nextDoc,
        kind: "article",
        compiled,
        resolvedSourceRel,
      });
    }
  }

  // 2. 输出内容哈希版全文搜索索引到 /assets/search-{zh,en}.<8hex>.json（绕开 Worker 享 1 年 immutable 缓存）
  const outAssets = path.join(DIST, "assets");
  await mkdir(outAssets, { recursive: true });
  const searchZhRaw = JSON.stringify(searchIndex.zh);
  const searchEnRaw = JSON.stringify(searchIndex.en);
  const searchZhName = `search-zh.${shortHash(searchZhRaw)}.json`;
  const searchEnName = `search-en.${shortHash(searchEnRaw)}.json`;
  await Promise.all([
    writeFile(path.join(outAssets, searchZhName), searchZhRaw, "utf8"),
    writeFile(path.join(outAssets, searchEnName), searchEnRaw, "utf8"),
  ]);
  const searchZhBrBytes = brotliCompressSync(Buffer.from(searchZhRaw, "utf8")).length;
  const searchEnBrBytes = brotliCompressSync(Buffer.from(searchEnRaw, "utf8")).length;

  assets.searchIndex = {
    zh: `/assets/${searchZhName}`,
    en: `/assets/${searchEnName}`,
  };

  // 3. 写出全部中英双语页面（此时所有 HTML 均注入精确哈希版 window.__PM_ASSETS__.searchIndex）
  let docCount = 0;
  for (const lang of ["zh", "en"]) {
    const prefix = lang === "en" ? "/en" : "";

    const homeRoute = lang === "en" ? "/en/" : "/";
    await writeHtmlPage(
      homeRoute,
      renderHomePage({ lang, release, meta, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(homeRoute);

    const downloadRoute = `${prefix}/download/`;
    await writeHtmlPage(
      downloadRoute,
      renderDownloadPage({ lang, release, meta, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(downloadRoute);

    const guideRoute = `${prefix}/guide/`;
    await writeHtmlPage(
      guideRoute,
      renderGuidePage({ lang, release, meta, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(guideRoute);

    const docsIndexRoute = `${prefix}/docs/`;
    await writeHtmlPage(
      docsIndexRoute,
      renderDocsIndexPage({ lang, release, meta, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(docsIndexRoute);

    for (const item of compiledDocs[lang]) {
      let pageHtml = "";
      if (item.kind === "reference") {
        pageHtml = renderReferencePage({
          lang,
          doc: item.doc,
          meta,
          release,
          prevDoc: item.prevDoc,
          nextDoc: item.nextDoc,
          assets,
        });
      } else if (item.kind === "troubleshooting") {
        pageHtml = renderTroubleshootingPage({
          lang,
          doc: item.doc,
          meta,
          release,
          prevDoc: item.prevDoc,
          nextDoc: item.nextDoc,
          assets,
        });
      } else if (item.kind === "changelog") {
        pageHtml = renderChangelogPage({
          lang,
          doc: item.doc,
          compiled: item.compiled,
          prevDoc: item.prevDoc,
          nextDoc: item.nextDoc,
          release,
          meta,
          sourceFileOverride: item.resolvedSourceRel,
          assets,
        });
      } else {
        pageHtml = renderDocArticlePage({
          lang,
          doc: item.doc,
          articleHtml: item.compiled.html,
          toc: item.compiled.toc,
          prevDoc: item.prevDoc,
          nextDoc: item.nextDoc,
          release,
          meta,
          sourceFileOverride: item.resolvedSourceRel,
          assets,
        });
      }
      await writeHtmlPage(item.pageUrl, pageHtml, symbolMap, assets.iconSprite);
      sitemapUrls.push(item.pageUrl);
      docCount++;
    }
  }

  // 4. 404、robots.txt、sitemap.xml 与静态强缓存安全头
  await writeFile(
    path.join(DIST, "404.html"),
    injectPageIconSprite(
      renderNotFoundPage({ release, meta, assets }),
      symbolMap,
      assets.iconSprite,
    ),
    "utf8",
  );

  await writeFile(
    path.join(DIST, "robots.txt"),
    `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`,
    "utf8",
  );

  const sitemapBody = sitemapUrls
    .map((u) => `<url><loc>${escapeHtml(`${SITE_ORIGIN}${u}`)}</loc></url>`)
    .join("");
  await writeFile(
    path.join(DIST, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapBody}</urlset>\n`,
    "utf8",
  );

  // 每条规则严格满足 Cloudflare Workers Static Assets 单通配符约束（* <= 1）且无多重矛盾 Cache-Control
  await writeFile(
    path.join(DIST, "_headers"),
    [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "  Referrer-Policy: strict-origin-when-cross-origin",
      "  X-Frame-Options: DENY",
      "",
      "/sync-state.json",
      "  Cache-Control: no-store",
      "",
      "/assets/fonts/*",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/*.css",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/*.js",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/*.json",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/icons.*.svg",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/og-cover.*.png",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/art/*",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/screens/*",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/avatars/*",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/icon-64.webp",
      "  Cache-Control: public, max-age=86400, must-revalidate",
      "",
    ].join("\n"),
    "utf8",
  );

  // 5. 产出 Cloudflare Workers Static Assets Build Output Specification (.cloudflare/output/v1)
  await emitCloudflareBuildOutput();

  console.log(
    `[build] Built ${sitemapUrls.length} pages (${docCount} doc articles) + 404.html | tasks=${meta.taskCount} presets=${meta.presetCount} options=${meta.optionCount} errors=${meta.helpIndex?.errors?.length || 0} mcp=${meta.mcpToolCount}/${meta.mcpResourceCount} contributors=${meta.contributors?.stats?.total || 0} (avatars: ${avatarMap.stats.webpCount} webp, ${avatarMap.stats.svgFallbackCount} svg, ${(avatarMap.stats.totalBytes / 1024).toFixed(1)} KiB) | fonts=${fontResult.fontCount} | sprite=${assets.iconSprite} | ogCover=${assets.ogCover || "pending"} | release=${release.latest?.tag || "fallback"} (${release.source})`,
  );
  console.log(
    `[build] Search index: zh=${searchIndex.zh.length} (${searchZhName}, ${Buffer.byteLength(searchZhRaw)} B raw / ${searchZhBrBytes} B br), en=${searchIndex.en.length} (${searchEnName}, ${Buffer.byteLength(searchEnRaw)} B raw / ${searchEnBrBytes} B br)`,
  );
  console.log(`[build] Emitted dist/ and .cloudflare/output/v1/`);
}

build().catch((err) => {
  console.error("[build] Failed:", err);
  process.exit(1);
});
