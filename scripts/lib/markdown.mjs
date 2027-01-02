/**
 * 安全 Markdown 编译器（基于 marked v17）：
 * - 严格保留 html(token) { return escapeHtml(token.text); } 拦截所有未受控原始 HTML，防 XSS；
 * - 预处理阶段通过每次调用独立的随机 Nonce 令牌受控转换上游 README 安全结构：
 *   1. 剥离顶部 <div align="center"> 包装并将 resource/resource/icon.png 转写为 /assets/icon.png；
 *   2. 仅转换无危险属性的成对 <details><summary>...</summary>...</details>（summary 强制 escapeHtml）；
 *   3. 识别 <!-- CONTRIBUTORS:START -->...<!-- CONTRIBUTORS:END --> 与旧版 contrib.rocks 块并注入白名单校验头像墙；
 *   4. 将 Star History <picture> 块转为标准安全 Markdown 图片链接；
 * - 使用 URL("https://petitmeow.cn") 解析并拦截协议相对 //、反斜杠及危险协议；
 * - 安全防护 String.fromCodePoint 越界码点与全局 usedIds 锚点零冲突。
 */

import { randomBytes } from "node:crypto";
import path from "node:path";
import { Marked } from "marked";
import { DOC_CATALOG, REPO_SLUG, REPO_URL, SITE_ORIGIN } from "../../src/data/site-data.mjs";
import { icon } from "../../src/data/icons.mjs";
import { sanitizeContributorEntry } from "./upstream-meta.mjs";
import { createSearchEntry } from "./search-index.mjs";
import { renderMermaidSvg } from "./mermaid-svg.mjs";

const RAW_REPO_BASE = `https://raw.githubusercontent.com/${REPO_SLUG}/main`;

const ENTITY_MAP = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&apos;": "'",
};

const ALERT_META = {
  NOTE: { cls: "note", icon: "info-circle", zh: "说明", en: "Note" },
  TIP: { cls: "tip", icon: "sparkles", zh: "提示", en: "Tip" },
  IMPORTANT: { cls: "important", icon: "flash", zh: "重要", en: "Important" },
  WARNING: { cls: "warning", icon: "alert-triangle", zh: "注意", en: "Warning" },
  CAUTION: { cls: "caution", icon: "danger", zh: "警告", en: "Caution" },
};

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 轻量零依赖代码词法着色器（<100 行，严格单遍扫描防回溯，逐片转义防 XSS，100% 保持纯文本与复制按钮一致）
const HIGHLIGHT_LANG_ALIAS = {
  bash: "sh", sh: "sh", shell: "sh", zsh: "sh",
  powershell: "pwsh", pwsh: "pwsh", ps1: "pwsh",
  json: "json", jsonc: "json",
  yaml: "yaml", yml: "yaml",
  kotlin: "kt", kt: "kt",
  cpp: "cpp", "c++": "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", h: "cpp", c: "cpp",
  js: "js", javascript: "js", mjs: "js", cjs: "js", ts: "js", typescript: "js", mts: "js",
  python: "py", py: "py",
};

const HIGHLIGHT_KEYWORDS = {
  sh: new Set(["if", "then", "else", "elif", "fi", "for", "in", "do", "done", "while", "until", "case", "esac", "function", "return", "exit", "export", "local", "readonly", "set", "unset", "echo", "printf", "cd", "mkdir", "rm", "cp", "mv", "chmod", "curl", "git", "adb", "gh", "npm", "npx", "node", "python", "true", "false"]),
  pwsh: new Set(["if", "elseif", "else", "switch", "for", "foreach", "while", "do", "until", "function", "param", "return", "try", "catch", "finally", "throw", "break", "continue", "exit", "in", "true", "false", "null"]),
  json: new Set(["true", "false", "null"]),
  yaml: new Set(["true", "false", "null", "yes", "no", "on", "off"]),
  kt: new Set(["package", "import", "class", "interface", "object", "data", "sealed", "enum", "fun", "val", "var", "override", "private", "public", "protected", "internal", "open", "abstract", "suspend", "inline", "return", "if", "else", "when", "for", "while", "do", "try", "catch", "finally", "throw", "is", "as", "in", "by", "companion", "lateinit", "const", "true", "false", "null", "this", "super"]),
  cpp: new Set(["include", "define", "ifdef", "ifndef", "endif", "pragma", "namespace", "using", "class", "struct", "enum", "union", "template", "typename", "public", "private", "protected", "virtual", "override", "final", "const", "constexpr", "static", "extern", "inline", "auto", "void", "bool", "char", "short", "int", "long", "float", "double", "unsigned", "signed", "size_t", "uint8_t", "uint32_t", "int32_t", "int64_t", "return", "if", "else", "switch", "case", "default", "for", "while", "do", "break", "continue", "try", "catch", "throw", "new", "delete", "nullptr", "true", "false", "this", "sizeof", "noexcept", "explicit", "typedef"]),
  js: new Set(["import", "export", "from", "default", "as", "const", "let", "var", "function", "async", "await", "return", "if", "else", "switch", "case", "for", "of", "in", "while", "do", "break", "continue", "try", "catch", "finally", "throw", "new", "class", "extends", "implements", "interface", "type", "enum", "public", "private", "protected", "readonly", "typeof", "instanceof", "void", "delete", "yield", "this", "super", "true", "false", "null", "undefined"]),
  py: new Set(["import", "from", "as", "def", "class", "return", "yield", "if", "elif", "else", "for", "in", "while", "break", "continue", "pass", "try", "except", "finally", "raise", "with", "lambda", "and", "or", "not", "is", "global", "nonlocal", "async", "await", "assert", "del", "True", "False", "None", "self"]),
};

const HASH_COMMENT_LANGS = new Set(["sh", "pwsh", "yaml", "py"]);
const SLASH_COMMENT_LANGS = new Set(["kt", "cpp", "js", "json"]);

export function highlightCode(rawCode, rawLang) {
  const code = String(rawCode ?? "");
  const lang = HIGHLIGHT_LANG_ALIAS[String(rawLang ?? "").trim().toLowerCase()];
  if (!lang || !code) return escapeHtml(code);

  const kwSet = HIGHLIGHT_KEYWORDS[lang];
  const isHash = HASH_COMMENT_LANGS.has(lang);
  const isSlash = SLASH_COMMENT_LANGS.has(lang);
  const tokenRe =
    /(<#[\s\S]*?#>|\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|(\$[A-Za-z_][\w:]*|\b[A-Za-z_][\w-]*)/g;

  let out = "";
  let cursor = 0;
  for (const m of code.matchAll(tokenRe)) {
    const idx = m.index ?? 0;
    if (idx > cursor) out += escapeHtml(code.slice(cursor, idx));
    const text = m[0];
    const [, cmt, str, num, ident] = m;
    let cls = "";

    if (cmt) {
      if ((cmt.startsWith("#") && isHash) || (cmt.startsWith("<#") && lang === "pwsh") || ((cmt.startsWith("//") || cmt.startsWith("/*")) && isSlash)) {
        cls = "tok-cmt";
      } else if (cmt.startsWith("#") && lang === "cpp" && /^#\s*(?:include|define|ifdef|ifndef|endif|pragma)\b/.test(cmt)) {
        cls = "tok-kw";
      }
    } else if (str) {
      const tail = code.slice(idx + text.length);
      cls = lang === "json" && text.startsWith('"') && /^\s*:/.test(tail) ? "tok-kw" : "tok-str";
    } else if (num) {
      cls = "tok-num";
    } else if (ident) {
      const tail = code.slice(idx + text.length);
      const key = lang === "pwsh" ? ident.toLowerCase() : ident;
      if (ident.startsWith("$") && (lang === "pwsh" || lang === "sh")) cls = "tok-kw";
      else if (lang === "yaml" && /^\s*:/.test(tail) && (idx === 0 || code[idx - 1] === "\n" || /^[ \t-]+$/.test(code.slice(code.lastIndexOf("\n", idx - 1) + 1, idx)))) cls = "tok-kw";
      else if (kwSet.has(key)) cls = "tok-kw";
      else if (lang === "pwsh" && /^[A-Z][a-z]+-[A-Za-z0-9]+$/.test(ident)) cls = "tok-fn";
      else if (/^\s*\(/.test(tail) && !ident.includes("-")) cls = "tok-fn";
    }

    out += cls ? `<span class="${cls}">${escapeHtml(text)}</span>` : escapeHtml(text);
    cursor = idx + text.length;
  }
  if (cursor < code.length) out += escapeHtml(code.slice(cursor));
  return out;
}

function safeFromCodePoint(num, original) {
  if (!Number.isInteger(num) || num < 0 || num > 0x10ffff) return original;
  try {
    return String.fromCodePoint(num);
  } catch {
    return original;
  }
}

export function decodeHtmlEntities(str) {
  return String(str ?? "")
    .replace(/&(amp|lt|gt|quot|apos);|&#39;|&#x27;/gi, (m) => ENTITY_MAP[m.toLowerCase()] || m)
    .replace(/&#(\d+);/g, (m, code) => safeFromCodePoint(Number(code), m))
    .replace(/&#x([0-9a-f]+);/gi, (m, hex) => safeFromCodePoint(parseInt(hex, 16), m));
}

export function stripToPlainText(htmlOrMd) {
  return decodeHtmlEntities(
    String(htmlOrMd ?? "")
      .replace(/<[^>]*>/g, "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 与 GitHub 标题锚点对齐且零冲突的 Slugger：
 * 用全局 usedIds Set 确保 Intro / Intro / Intro-1 依次分配不撞车。
 */
function createSlugger() {
  const usedIds = new Set();
  return function slugify(rawText) {
    const decoded = decodeHtmlEntities(String(rawText ?? "").replace(/<[^>]*>/g, ""))
      .trim()
      .toLowerCase();
    let base = decoded
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/ /g, "-")
      .replace(/^-+|-+$/g, "");
    if (!base) base = "section";

    let candidate = base;
    let suffix = 1;
    while (usedIds.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix++;
    }
    usedIds.add(candidate);
    return candidate;
  };
}

function resolveLocalAvatarUrl(login, fallbackUrl, avatarMap) {
  if (!avatarMap) return fallbackUrl;
  const loginKey = String(login ?? "").trim().toLowerCase();
  if (loginKey && avatarMap.byLogin?.has(loginKey)) {
    return avatarMap.byLogin.get(loginKey);
  }
  if (fallbackUrl && avatarMap.byUrl?.has(fallbackUrl)) {
    return avatarMap.byUrl.get(fallbackUrl);
  }
  return fallbackUrl;
}

/**
 * 安全渲染贡献者圆形头像墙 HTML（供 /docs/readme/ 与 /docs/contributors/ 复用）。
 * 每个字段均强制校验 GitHub HTTPS 白名单与 escapeHtml；传入 avatarMap 时替换为本地强缓存静态头像路径。
 */
export function renderContributorsWallHtml(
  contributorsData,
  { lang = "zh", showDetailLink = true, avatarMap = null } = {},
) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const safeList = (Array.isArray(contributorsData?.list) ? contributorsData.list : [])
    .map(sanitizeContributorEntry)
    .filter(Boolean);

  if (safeList.length === 0) {
    return `<p><a href="${REPO_URL}/graphs/contributors" target="_blank" rel="noopener noreferrer">${isEn ? "View contributors on GitHub" : "在 GitHub 查看项目贡献者"}</a></p>\n`;
  }

  const stats = contributorsData?.stats || {
    total: safeList.length,
    petitmeow: safeList.filter((c) => c.sources.includes("petitmeow")).length,
    upstream: safeList.filter((c) => c.sources.includes("upstream")).length,
    both: safeList.filter((c) => c.sources.includes("petitmeow") && c.sources.includes("upstream")).length,
  };

  const cards = safeList
    .map((c) => {
      const commitsTitle = isEn
        ? `${c.login} (${c.totalCommits} commit${c.totalCommits === 1 ? "" : "s"})`
        : `${c.login}（${c.totalCommits} 次提交）`;
      const isCore = c.sources.includes("petitmeow");
      const imgSrc = resolveLocalAvatarUrl(c.login, c.avatarUrl, avatarMap);
      return `<a class="contributor-card${isCore ? " contributor-card--core" : ""}" href="${escapeHtml(c.htmlUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(commitsTitle)}">
        <img class="contributor-card__avatar" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(c.login)}" width="56" height="56" loading="lazy" decoding="async">
        <span class="contributor-card__name">${escapeHtml(c.login)}</span>
      </a>`;
    })
    .join("");

  const summaryText = isEn
    ? `${stats.total} contributors (${stats.petitmeow} PetitMeow · ${stats.upstream} Upstream MaaPetit)`
    : `共 ${stats.total} 位贡献者（本项目 ${stats.petitmeow} 位 · 上游源版 ${stats.upstream} 位）`;

  const detailHtml = showDetailLink
    ? `<a class="text-link" href="${prefix}/docs/contributors/">${isEn ? "Full contributors breakdown" : "查看完整贡献者明细"}${icon("arrow-right")}</a>`
    : "";

  return `<div class="contributors-wall">
    <div class="contributors-wall__bar">
      <span class="contributors-wall__summary tnum">${escapeHtml(summaryText)}</span>
      ${detailHtml}
    </div>
    <div class="contributors-grid">${cards}</div>
  </div>\n`;
}

/**
 * 将结构化 contributors.json 渲染为完整的 /docs/contributors/ 文档正文、TOC 与搜索索引。
 */
export function renderContributorsArticle({
  contributors,
  lang = "zh",
  pageUrl = "/docs/contributors/",
  pageTitle = "",
  avatarMap = null,
} = {}) {
  const isEn = lang === "en";
  const slugify = createSlugger();
  const anchorLabel = isEn ? "Copy section link" : "复制本节链接";
  const safeList = (Array.isArray(contributors?.list) ? contributors.list : [])
    .map(sanitizeContributorEntry)
    .filter(Boolean);

  const stats = contributors?.stats || {
    total: safeList.length,
    petitmeow: safeList.filter((c) => c.sources.includes("petitmeow")).length,
    upstream: safeList.filter((c) => c.sources.includes("upstream")).length,
    both: safeList.filter((c) => c.sources.includes("petitmeow") && c.sources.includes("upstream")).length,
  };

  const toc = [];
  const heading = (title) => {
    const id = slugify(title);
    toc.push({ depth: 2, id, text: title });
    return `<h2 id="${escapeHtml(id)}" class="doc-heading"><span>${escapeHtml(title)}</span><button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(id)}" aria-label="${escapeHtml(anchorLabel)}" title="${escapeHtml(anchorLabel)}">${icon("hashtag")}</button></h2>\n`;
  };

  const petitmeowList = safeList.filter((c) => c.sources.includes("petitmeow"));
  const upstreamOnlyList = safeList.filter((c) => !c.sources.includes("petitmeow"));
  const updatedStr = contributors?.generatedAt ? String(contributors.generatedAt) : "";

  const statsHtml = `<div class="contributors-stats">
    <div class="contributors-stat"><strong class="tnum">${stats.total}</strong><span>${isEn ? "Total Contributors" : "贡献者总数"}</span></div>
    <div class="contributors-stat"><strong class="tnum">${stats.petitmeow}</strong><span>${isEn ? "PetitMeow Repo" : "本项目贡献者"}</span></div>
    <div class="contributors-stat"><strong class="tnum">${stats.upstream}</strong><span>${isEn ? "Upstream MaaPetit" : "上游源版贡献者"}</span></div>
    <div class="contributors-stat"><strong class="tnum">${stats.both}</strong><span>${isEn ? "Both Repos" : "双仓共同参与"}</span></div>
  </div>\n`;

  const metaNote = `<aside class="callout callout--note"><div class="callout__title">${icon("info-circle")}<span>${isEn ? "Single Source Sync" : "单源自动同步说明"}</span></div><div class="callout__body"><p>${escapeHtml(
    isEn
      ? `Synced automatically from huanxin886/PetitMeow (app/src/main/assets/contributors.json), excluding bot accounts.${updatedStr ? ` Data updated: ${updatedStr}.` : ""}`
      : `本页由上游 huanxin886/PetitMeow（app/src/main/assets/contributors.json）自动同步生成，已排除机器人账号。${updatedStr ? `数据更新时间：${updatedStr}。` : ""}`,
  )}</p></div></aside>\n`;

  const renderTableRows = (rows, includeSplit) =>
    rows
      .map((c) => {
        const sourceLabel =
          c.sources.includes("petitmeow") && c.sources.includes("upstream")
            ? isEn
              ? "PetitMeow + Upstream"
              : "本项目 + 上游源版"
            : c.sources.includes("petitmeow")
              ? isEn
                ? "PetitMeow"
                : "本项目"
              : isEn
                ? "Upstream"
                : "上游源版";
        const splitCols = includeSplit
          ? `<td class="tnum">${c.petitmeowCommits}</td><td class="tnum">${c.upstreamCommits}</td>`
          : `<td class="tnum">${c.upstreamCommits}</td>`;
        const imgSrc = resolveLocalAvatarUrl(c.login, c.avatarUrl, avatarMap);
        return `<tr>
          <td><div class="contributor-cell"><img class="contributor-cell__avatar" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(c.login)}" width="28" height="28" loading="lazy" decoding="async"><a href="${escapeHtml(c.htmlUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.login)}</a></div></td>
          ${splitCols}
          <td class="tnum">${c.totalCommits}</td>
          ${includeSplit ? `<td>${escapeHtml(sourceLabel)}</td>` : ""}
        </tr>`;
      })
      .join("");

  const wallTitle = isEn ? "Contributors Avatar Wall" : "贡献者头像墙";
  const coreTitle = isEn ? "PetitMeow Core & Contributors" : "本项目核心与贡献者";
  const upstreamTitle = isEn ? "Upstream Contributors (MaaPetit)" : "上游源版贡献者";

  const coreTable =
    petitmeowList.length > 0
      ? `<div class="table-scroll"><table><thead><tr><th>${isEn ? "Developer" : "开发者"}</th><th>${isEn ? "PetitMeow" : "本项目提交"}</th><th>${isEn ? "Upstream" : "上游源版提交"}</th><th>${isEn ? "Total" : "合计"}</th><th>${isEn ? "Source" : "参与来源"}</th></tr></thead><tbody>${renderTableRows(petitmeowList, true)}</tbody></table></div>\n`
      : "";

  const upstreamTable =
    upstreamOnlyList.length > 0
      ? `<div class="table-scroll"><table><thead><tr><th>${isEn ? "Developer" : "开发者"}</th><th>${isEn ? "Upstream Commits" : "上游源版提交"}</th><th>${isEn ? "Total" : "合计"}</th></tr></thead><tbody>${renderTableRows(upstreamOnlyList, false)}</tbody></table></div>\n`
      : "";

  const html = [
    statsHtml,
    metaNote,
    heading(wallTitle),
    renderContributorsWallHtml(contributors, { lang, showDetailLink: false, avatarMap }),
    petitmeowList.length > 0 ? heading(coreTitle) + coreTable : "",
    upstreamOnlyList.length > 0 ? heading(upstreamTitle) + upstreamTable : "",
  ].join("\n");

  const searchEntries = [
    createSearchEntry({
      title: pageTitle || (isEn ? "Contributors" : "贡献者名单"),
      pageTitle: pageTitle || (isEn ? "Contributors" : "贡献者名单"),
      url: pageUrl,
      kind: "doc",
      group: "release",
      body: isEn
        ? `${stats.total} open-source contributors for PetitMeow and upstream MaaPetit: ${safeList.map((c) => c.login).join(", ")}`
        : `共 ${stats.total} 位 PetitMeow 与上游 MaaPetit 开源贡献者：${safeList.map((c) => c.login).join("、")}`,
      lang,
    }),
  ];

  return { html, toc, searchEntries };
}

/**
 * 受控预处理上游 Markdown（严格区分代码围栏，支持嵌套 <details>，不放行任意原始 HTML）：
 * - 返回 { markdown, detailsBlocks, nonce }，后续在 marked.parse 之后仅还原经校验的安全节点。
 */
function preprocessUpstreamMarkdown(rawMarkdown, { returnMeta = false } = {}) {
  const nonce = randomBytes(6).toString("hex").toUpperCase();
  const rawLines = String(rawMarkdown ?? "").replace(/\r\n/g, "\n").split("\n");

  // 1. 先剔除仓库顶部居中 HTML 外壳、图标转写、重复 H1 与语言切换导航条
  const strippedTop = [];
  let inCenterBlock = false;
  let removedTopH1 = false;
  let topScanLines = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (i < 40 && /^<div\s+align=["']center["']\s*>$/i.test(trimmed)) {
      inCenterBlock = true;
      continue;
    }
    if (inCenterBlock && /^<\/div>$/i.test(trimmed)) {
      inCenterBlock = false;
      continue;
    }
    if (
      inCenterBlock &&
      /^<img\b[^>]*src=["']resource\/resource\/icon\.png["'][^>]*\/?>$/i.test(trimmed)
    ) {
      strippedTop.push("![PetitMeow](/assets/icon.png)");
      continue;
    }

    if (!removedTopH1 && topScanLines < 16) {
      if (trimmed === "") {
        strippedTop.push(line);
        continue;
      }
      topScanLines++;
      if (/^#\s+/.test(trimmed)) {
        removedTopH1 = true;
        continue;
      }
    }

    if (topScanLines < 20) {
      const isRepoNavLine =
        /(\*\*简体中文\*\*|\*\*English\*\*|\[简体中文\]|\[English\])/.test(trimmed) ||
        /(\[返回首页\]|\[Home\]).*(\[用户手册\]|\[User Manual\]|\[更新日志\]|\[Changelog\]|\[构建指南\]|\[Build Guide\])/.test(
          trimmed,
        );
      if (isRepoNavLine) {
        topScanLines++;
        continue;
      }
    }

    strippedTop.push(line);
  }

  // 2. 围栏感知递归扫描：移除重复目录节、转换受控 <details>（含嵌套）/ 贡献者占位块 / Star History <picture>
  const detailsBlocks = [];

  // 查找与第 openIdx 行 <details> 配对的 </details>（忽略代码围栏内部）
  const findMatchingDetailsClose = (lines, openIdx) => {
    let fIn = false;
    let fCh = "";
    let fLen = 0;
    let depth = 0;
    for (let j = openIdx; j < lines.length; j++) {
      const tr = lines[j].trim();
      const fm = tr.match(/^(`{3,}|~{3,})/);
      if (fm) {
        if (!fIn) {
          fIn = true;
          fCh = fm[1][0];
          fLen = fm[1].length;
        } else if (fm[1][0] === fCh && fm[1].length >= fLen && /^(`+|~+)\s*$/.test(tr)) {
          fIn = false;
        }
        continue;
      }
      if (fIn) continue;
      if (/^<details(?:\s+open)?\s*>$/i.test(tr)) {
        depth++;
      } else if (/^<\/details>$/i.test(tr)) {
        depth--;
        if (depth === 0) return j;
      }
    }
    return -1;
  };

  const scanLines = (lines) => {
    const out = [];
    let inFence = false;
    let fenceChar = "";
    let fenceLen = 0;

    const isFenceLine = (trimmed) => {
      const m = trimmed.match(/^(`{3,}|~{3,})/);
      if (!m) return false;
      if (!inFence) {
        inFence = true;
        fenceChar = m[1][0];
        fenceLen = m[1].length;
        return true;
      }
      if (m[1][0] === fenceChar && m[1].length >= fenceLen && /^(`+|~+)\s*$/.test(trimmed)) {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
        return true;
      }
      return false;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (isFenceLine(trimmed)) {
        out.push(line);
        continue;
      }
      if (inFence) {
        out.push(line);
        continue;
      }

      // 剥除仓库文档自带的 Markdown 目录节（站点右侧已有 Sticky TOC）
      if (/^##\s+(目录|Table of Contents)\s*$/i.test(trimmed)) {
        i++;
        while (i < lines.length) {
          const cur = lines[i].trim();
          if (/^##\s+/.test(cur)) {
            i--;
            break;
          }
          if (cur === "" || /^[-*]\s+\[/.test(cur) || /^---+$/.test(cur)) {
            i++;
            continue;
          }
          i--;
          break;
        }
        continue;
      }

      // 识别 <!-- CONTRIBUTORS:START --> ... <!-- CONTRIBUTORS:END --> 区块
      if (/^<!--\s*CONTRIBUTORS:START\s*-->$/i.test(trimmed)) {
        let endIdx = -1;
        for (let j = i + 1; j < lines.length; j++) {
          if (/^<!--\s*CONTRIBUTORS:END\s*-->$/i.test(lines[j].trim())) {
            endIdx = j;
            break;
          }
        }
        if (endIdx > i) {
          out.push("", `PMCONTRIBWALL${nonce}TOKEN`, "");
          i = endIdx;
          continue;
        }
      }

      // 兼容旧版 README 的 contrib.rocks 头像链接块
      if (/^<a\s+href=["']https:\/\/github\.com\/huanxin886\/PetitMeow\/graphs\/contributors["']\s*>$/i.test(trimmed)) {
        let endIdx = -1;
        let hasContribImg = false;
        for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
          if (/contrib\.rocks/i.test(lines[j])) hasContribImg = true;
          if (/^<\/a>$/i.test(lines[j].trim())) {
            endIdx = j;
            break;
          }
        }
        if (hasContribImg && endIdx > i) {
          out.push("", `PMCONTRIBWALL${nonce}TOKEN`, "");
          i = endIdx;
          continue;
        }
      }

      // 识别 Star History <a ...><picture>...</picture></a> 块并转为零外链原生 HTML 卡片占位
      if (/^<a\s+href=["']https:\/\/www\.star-history\.com\/#huanxin886\/PetitMeow[^"']*["']\s*>$/i.test(trimmed)) {
        let endIdx = -1;
        let hasStarSvg = false;
        for (let j = i + 1; j < Math.min(lines.length, i + 12); j++) {
          if (/api\.star-history\.com\/svg\?repos=huanxin886\/PetitMeow/i.test(lines[j])) {
            hasStarSvg = true;
          }
          if (/^<\/a>$/i.test(lines[j].trim())) {
            endIdx = j;
            break;
          }
        }
        if (hasStarSvg && endIdx > i) {
          out.push("", `PMSTARHISTORY${nonce}TOKEN`, "");
          i = endIdx;
          continue;
        }
      }

      // 仅转换严格无危险属性且存在闭合 </details> 的折叠块，并对正文递归扫描以支持嵌套 <details>
      if (/^<details(?:\s+open)?\s*>$/i.test(trimmed)) {
        const closeIdx = findMatchingDetailsClose(lines, i);
        if (closeIdx > i) {
          const isOpen = /\bopen\b/i.test(trimmed);
          let summaryText = "";
          let summaryEndLine = i;

          for (let k = i + 1; k < Math.min(closeIdx, i + 6); k++) {
            const t = lines[k].trim();
            if (t === "") continue;
            const singleLine = t.match(/^<summary>([\s\S]*?)<\/summary>$/i);
            if (singleLine) {
              summaryText = singleLine[1].trim();
              summaryEndLine = k;
              break;
            }
            if (/^<summary>/i.test(t)) {
              const parts = [t.replace(/^<summary>/i, "")];
              for (let m = k + 1; m < closeIdx; m++) {
                const cur = lines[m];
                if (/<\/summary>/i.test(cur)) {
                  parts.push(cur.replace(/<\/summary>[\s\S]*$/i, ""));
                  summaryEndLine = m;
                  break;
                }
                parts.push(cur);
              }
              summaryText = parts.join(" ").trim();
              break;
            }
            break;
          }

          const idx = detailsBlocks.length;
          detailsBlocks.push({
            idx,
            open: isOpen,
            summary: summaryText || "Details",
          });

          out.push("", `PMDETAILSOPEN${nonce}N${idx}TOKEN`, "");
          const innerLines = scanLines(lines.slice(summaryEndLine + 1, closeIdx));
          out.push(...innerLines);
          out.push("", `PMDETAILSCLOSE${nonce}N${idx}TOKEN`, "");
          i = closeIdx;
          continue;
        }
      }

      out.push(line);
    }

    return out;
  };

  const markdown = scanLines(strippedTop).join("\n").trim();
  if (returnMeta) {
    return { markdown, detailsBlocks, nonce };
  }
  return markdown;
}

const REPO_FILE_TO_ROUTE = new Map();
const BILINGUAL_SHARED_FILES = new Map();

for (const doc of DOC_CATALOG) {
  if (doc.synthetic || !doc.zhFile || !doc.enFile) continue;
  if (doc.zhFile === doc.enFile) {
    BILINGUAL_SHARED_FILES.set(doc.zhFile, doc.slug);
  } else {
    REPO_FILE_TO_ROUTE.set(doc.zhFile, `/docs/${doc.slug}/`);
    REPO_FILE_TO_ROUTE.set(doc.enFile, `/en/docs/${doc.slug}/`);
  }
}

/**
 * 安全解析链接与图片地址：
 * - 拒绝控制字符绕过、javascript:/data:/vbscript: 协议、协议相对 // 及反斜杠绕过；
 * - 使用 SITE_ORIGIN 解析 URL 精确判断是否为外链；
 * - 超链接将仓库内 README / CONTRIBUTORS / docs 相对路径映射为对应站内路由；
 * - 图片资源回退至上游仓库时改写为 raw.githubusercontent.com 原始字节流地址（避免 /blob/main/ HTML 裂图）。
 */
function rewriteDocHref(rawHref, sourceRelPath, lang, { isImage = false } = {}) {
  const href = String(rawHref ?? "").trim();
  if (!href) return "#";

  // 拒绝协议相对 URL（//evil.com）或含反斜杠路径（/\evil.com）
  if (href.startsWith("//") || href.includes("\\")) {
    return "#";
  }

  const normalizedScheme = href.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (
    normalizedScheme.startsWith("javascript:") ||
    normalizedScheme.startsWith("data:") ||
    normalizedScheme.startsWith("vbscript:")
  ) {
    return "#";
  }

  if (href.startsWith("#")) return href;

  if (/^mailto:/i.test(href)) return href;

  if (/^https?:\/\//i.test(href)) {
    try {
      const parsed = new URL(href);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      return "#";
    }
    return "#";
  }

  if (href.startsWith("/")) {
    try {
      const parsed = new URL(href, SITE_ORIGIN);
      // 拒绝任何非同源或规范化后仍以 // 开头的路径
      if (parsed.origin !== SITE_ORIGIN || parsed.pathname.startsWith("//")) return "#";
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return "#";
    }
  }

  const hashIdx = href.indexOf("#");
  const relTarget = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
  const hashPart = hashIdx >= 0 ? href.slice(hashIdx) : "";

  const sourceDir = path.posix.dirname(sourceRelPath.replace(/\\/g, "/"));
  const resolved = path.posix
    .normalize(path.posix.join(sourceDir === "." ? "" : sourceDir, relTarget))
    .replace(/^\.\//, "");

  if (resolved === ".." || resolved.startsWith("../")) {
    return "#";
  }

  if (resolved === "resource/resource/icon.png") {
    return "/assets/icon.png";
  }

  const cleanRepoPath = resolved.replace(/^\/+/, "");
  if (isImage) {
    return `${RAW_REPO_BASE}/${cleanRepoPath.replace(/\/$/, "")}${hashPart}`;
  }

  if (resolved === "docs/README.md") {
    return `${lang === "en" ? "/en/docs/" : "/docs/"}${hashPart}`;
  }

  const sharedSlug = BILINGUAL_SHARED_FILES.get(resolved);
  if (sharedSlug) {
    const prefix = lang === "en" ? "/en" : "";
    return `${prefix}/docs/${sharedSlug}/${hashPart}`;
  }

  const mappedRoute = REPO_FILE_TO_ROUTE.get(resolved);
  if (mappedRoute) {
    return `${mappedRoute}${hashPart}`;
  }

  const isDir = relTarget.endsWith("/");
  const kind = isDir ? "tree" : "blob";
  return `${REPO_URL}/${kind}/main/${cleanRepoPath.replace(/\/$/, "")}${hashPart}`;
}

function isExternalUrl(safeHref) {
  try {
    const parsed = new URL(safeHref, SITE_ORIGIN);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.origin !== SITE_ORIGIN
    );
  } catch {
    return false;
  }
}

function decodeShieldsPart(raw) {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return decoded.replace(/--/g, "-").replace(/__/g, "\u0000").replace(/_/g, " ").replace(/\u0000/g, "_").trim();
}

/**
 * 将 img.shields.io 外部徽章图解析为零外链原生 HTML/CSS 数据胶囊，动态反映当前版本与实时 Star。
 */
function renderNativeShieldsBadge(safeSrc, altText, { lang = "zh", release = null, meta = null } = {}) {
  const isEn = lang === "en";
  let parsed;
  try {
    parsed = new URL(safeSrc);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host === "api.star-history.com") {
    const starsNum = typeof release?.stars === "number" && Number.isFinite(release.stars) ? String(release.stars) : "—";
    return `<span class="readme-badge readme-badge--butter"><span class="readme-badge__label">Star History</span><span class="readme-badge__val tnum" data-gh-stars-prefix="★ ">★ ${escapeHtml(starsNum)}</span></span>`;
  }
  if (host !== "img.shields.io") return null;

  const p = parsed.pathname;
  const latestTag =
    release?.latest?.tag ||
    (meta?.version ? (meta.version.startsWith("v") ? meta.version : `v${meta.version}`) : "Latest");
  const starsNum =
    typeof release?.stars === "number" && Number.isFinite(release.stars) ? String(release.stars) : "—";

  let label = "";
  let value = "";
  let tone = "sky";
  let valueAttr = "";

  if (p.startsWith("/github/v/release/")) {
    label = isEn ? "Release" : "版本";
    value = latestTag;
    tone = "sky";
  } else if (p.startsWith("/github/stars/")) {
    label = "Stars";
    value = `★ ${starsNum}`;
    tone = "butter";
    valueAttr = ' data-gh-stars-prefix="★ "';
  } else if (p.startsWith("/github/actions/workflow/status/")) {
    label = "CI";
    value = "GitHub Actions";
    tone = "sky";
  } else if (p.startsWith("/github/downloads/")) {
    label = isEn ? "Downloads" : "下载";
    value = "GitHub Releases";
    tone = "sky";
  } else if (p.startsWith("/badge/")) {
    const spec = p.slice("/badge/".length).replace(/\.svg$/i, "");
    // 按 Shields.io 规范切分单连字符（保留 `--` 作为字面连字符）
    const parts = spec.split(/(?<!-)-(?!-)/);
    if (parts.length >= 3) {
      label = decodeShieldsPart(parts[0]);
      value = decodeShieldsPart(parts.slice(1, -1).join("-"));
    } else if (parts.length === 2) {
      label = decodeShieldsPart(parts[0]);
      value = decodeShieldsPart(parts[1]);
    }
    const lowLabel = label.toLowerCase();
    if (lowLabel.includes("mirror")) {
      tone = "butter";
    } else if (lowLabel === "license") {
      label = isEn ? "License" : "许可";
      tone = "muted";
    } else if (lowLabel === "platform") {
      label = isEn ? "Platform" : "平台";
      tone = "sky";
    }
  }

  if (!label && !value) {
    label = altText || "Info";
    value = "GitHub";
    tone = "muted";
  }

  return `<span class="readme-badge readme-badge--${tone}"><span class="readme-badge__label">${escapeHtml(label)}</span><span class="readme-badge__val tnum"${valueAttr}>${escapeHtml(value)}</span></span>`;
}

function renderStarHistoryCard({ lang = "zh", release = null } = {}) {
  const isEn = lang === "en";
  const starsNum =
    typeof release?.stars === "number" && Number.isFinite(release.stars) ? String(release.stars) : "—";
  const title = isEn ? "GitHub Star History" : "GitHub Star 增长趋势";
  const desc = isEn
    ? `Open the interactive star timeline for ${REPO_SLUG} on Star History.`
    : `在 Star History 查看 ${REPO_SLUG} 完整历史增长曲线。`;
  return `<a class="readme-star-card" href="https://www.star-history.com/#huanxin886/PetitMeow&amp;Date" target="_blank" rel="noopener noreferrer">
    <span class="pastel-icon pastel-icon--butter">${icon("sparkles")}</span>
    <span class="readme-star-card__copy">
      <strong class="readme-star-card__title">${escapeHtml(title)} <span class="pastel-tag pastel-tag--butter tnum" data-gh-stars-prefix="★ ">★ ${escapeHtml(starsNum)}</span></strong>
      <span class="readme-star-card__desc">${escapeHtml(desc)}</span>
    </span>
    ${icon("arrow-up-right", "readme-star-card__ext")}
  </a>\n`;
}

export function compileMarkdown(
  rawMarkdown,
  {
    sourceRelPath = "docs/zh/user/manual.md",
    lang = "zh",
    pageUrl = "/docs/manual/",
    pageTitle = "",
    contributors = null,
    avatarMap = null,
    release = null,
    meta = null,
    searchKind = "doc",
    searchGroup = "",
    emitHeadingIds = true,
  } = {},
) {
  const { markdown: cleaned, detailsBlocks, nonce } = preprocessUpstreamMarkdown(rawMarkdown, {
    returnMeta: true,
  });
  const slugify = createSlugger();
  const toc = [];
  const searchSections = [];
  let mermaidSeq = 0;
  let currentSection = {
    title: pageTitle || "",
    anchor: "",
    textParts: [],
  };

  const copyLabel = lang === "en" ? "Copy" : "复制";
  const anchorLabel = lang === "en" ? "Copy section link" : "复制本节链接";

  const marked = new Marked({ gfm: true, breaks: false });

  const renderer = {
    html(token) {
      return escapeHtml(token.text);
    },

    heading(token) {
      const depth = token.depth;
      const renderedInline = this.parser.parseInline(token.tokens);
      const plain = stripToPlainText(renderedInline);
      const tag = `h${Math.min(6, Math.max(2, depth))}`;

      if (!emitHeadingIds) {
        if (plain) currentSection.textParts.push(plain);
        return `<${tag} class="cl-subhead">${renderedInline}</${tag}>\n`;
      }

      const id = slugify(plain);

      if (depth === 2 || depth === 3) {
        toc.push({ depth, id, text: plain });
        if (currentSection.textParts.length > 0) {
          searchSections.push({ ...currentSection });
        }
        currentSection = { title: plain, anchor: id, textParts: [] };
      } else if (plain) {
        currentSection.textParts.push(plain);
      }

      return `<${tag} id="${escapeHtml(id)}" class="doc-heading"><span>${renderedInline}</span><button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(id)}" aria-label="${escapeHtml(anchorLabel)}" title="${escapeHtml(anchorLabel)}">${icon("hashtag")}</button></${tag}>\n`;
    },

    paragraph(token) {
      const html = this.parser.parseInline(token.tokens);
      const rawPlain = stripToPlainText(html);
      const isPlaceholder =
        rawPlain.includes(nonce) &&
        (/^PMDETAILS(OPEN|CLOSE)/.test(rawPlain) ||
          rawPlain === `PMCONTRIBWALL${nonce}TOKEN` ||
          rawPlain === `PMSTARHISTORY${nonce}TOKEN`);
      const plain = rawPlain.replace(/^\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i, "").trim();
      if (plain && !isPlaceholder) currentSection.textParts.push(plain);
      return `<p>${html}</p>\n`;
    },

    list(token) {
      const tag = token.ordered ? "ol" : "ul";
      const startAttr = token.ordered && token.start !== 1 ? ` start="${token.start}"` : "";
      let body = "";
      for (const item of token.items) {
        body += this.listitem(item);
      }
      return `<${tag}${startAttr}>${body}</${tag}>\n`;
    },

    listitem(token) {
      // 仅直接采集紧列表的 text 节点，松列表的 paragraph / 嵌套 list / code / blockquote 由各自钩子入库，避免重复入索引
      for (const child of token.tokens || []) {
        if (child.type === "text") {
          const rendered = child.tokens ? this.parser.parseInline(child.tokens) : child.text;
          const plain = stripToPlainText(rendered);
          if (plain) currentSection.textParts.push(plain);
        }
      }
      const content = this.parser.parse(token.tokens);
      return `<li>${content}</li>\n`;
    },

    code(token) {
      const langRaw = (token.lang || "").trim().split(/\s+/)[0] || "text";
      if (langRaw.toLowerCase() === "mermaid") {
        mermaidSeq++;
        const rendered = renderMermaidSvg(token.text, {
          diagramId: `mmd-${mermaidSeq}`,
          ariaLabel: lang === "en" ? "Architecture and workflow diagram" : "系统架构与流程拓扑图",
        });
        if (rendered) {
          if (rendered.plainText) currentSection.textParts.push(rendered.plainText);
          return rendered.svgHtml;
        }
      }
      const langLabel = escapeHtml(langRaw);
      const highlightedCode = highlightCode(token.text, langRaw);
      // 完整索引围栏代码块内容，确保 gradlew / get_task_status / JSON 键名等 100% 可搜
      const codePlain = String(token.text ?? "").replace(/\s+/g, " ").trim();
      if (codePlain) currentSection.textParts.push(codePlain);
      return `<div class="code-block"><div class="code-block__head"><span class="code-block__lang">${langLabel}</span><button type="button" class="code-copy" data-copy-code aria-label="${escapeHtml(copyLabel)}">${icon("copy")}<span class="copy-label">${escapeHtml(copyLabel)}</span></button></div><pre><code class="language-${langLabel}">${highlightedCode}</code></pre></div>\n`;
    },

    blockquote(token) {
      const innerHtml = this.parser.parse(token.tokens).trim();
      const alertMatch = innerHtml.match(
        /^<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>|\n)?([\s\S]*?)<\/p>([\s\S]*)$/i,
      );
      if (alertMatch) {
        const key = alertMatch[1].toUpperCase();
        const meta = ALERT_META[key] || ALERT_META.NOTE;
        const firstParaBody = alertMatch[2].trim();
        const restHtml = alertMatch[3].trim();
        const bodyHtml = `${firstParaBody ? `<p>${firstParaBody}</p>` : ""}${restHtml}`;
        const label = lang === "en" ? meta.en : meta.zh;
        return `<aside class="callout callout--${meta.cls}"><div class="callout__title">${icon(meta.icon)}<span>${escapeHtml(label)}</span></div><div class="callout__body">${bodyHtml}</div></aside>\n`;
      }
      return `<blockquote>${innerHtml}</blockquote>\n`;
    },

    table(token) {
      let headCells = "";
      for (const cell of token.header) {
        const align = cell.align ? ` style="text-align:${cell.align}"` : "";
        const renderedHead = this.parser.parseInline(cell.tokens);
        const plainHead = stripToPlainText(renderedHead);
        if (plainHead) currentSection.textParts.push(plainHead);
        headCells += `<th${align}>${renderedHead}</th>`;
      }
      let bodyRows = "";
      for (const row of token.rows) {
        let cells = "";
        for (const cell of row) {
          const align = cell.align ? ` style="text-align:${cell.align}"` : "";
          const rendered = this.parser.parseInline(cell.tokens);
          const plain = stripToPlainText(rendered);
          if (plain) currentSection.textParts.push(plain);
          cells += `<td${align}>${rendered}</td>`;
        }
        bodyRows += `<tr>${cells}</tr>`;
      }
      return `<div class="table-scroll"><table><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>\n`;
    },

    link(token) {
      const safeHref = rewriteDocHref(token.href, sourceRelPath, lang);
      const text = this.parser.parseInline(token.tokens);
      const extAttrs = isExternalUrl(safeHref) ? ' target="_blank" rel="noopener noreferrer"' : "";
      const titleAttr = token.title ? ` title="${escapeHtml(token.title)}"` : "";
      const clsAttr = text.trim().startsWith('<span class="readme-badge ') ? ' class="readme-badge-link"' : "";
      return `<a${clsAttr} href="${escapeHtml(safeHref)}"${titleAttr}${extAttrs}>${text}</a>`;
    },

    image(token) {
      const safeSrc = rewriteDocHref(token.href, sourceRelPath, lang, { isImage: true });
      const badgeHtml = renderNativeShieldsBadge(safeSrc, token.text || "", { lang, release, meta });
      if (badgeHtml) return badgeHtml;
      const alt = escapeHtml(token.text || "");
      if (safeSrc === "/assets/icon.png") {
        return `<img src="/assets/icon.png" alt="${alt}" width="96" height="96" decoding="async">`;
      }
      const localizedSrc = resolveLocalAvatarUrl(token.text || "", safeSrc, avatarMap);
      return `<img src="${escapeHtml(localizedSrc)}" alt="${alt}" loading="lazy" decoding="async">`;
    },
  };

  marked.use({ renderer });
  let html = marked.parse(cleaned);

  // 按当次调用的随机 Nonce 令牌安全恢复 <details>（summary 强制 escapeHtml）、贡献者头像墙与 Star History 卡片；
  // 使用函数回调彻底阻断替换字符串中的 $& / $` / $' 宏注入破坏 DOM
  for (const blk of detailsBlocks) {
    const openToken = `<p>PMDETAILSOPEN${nonce}N${blk.idx}TOKEN</p>`;
    const closeToken = `<p>PMDETAILSCLOSE${nonce}N${blk.idx}TOKEN</p>`;
    const openAttr = blk.open ? " open" : "";
    const safeSummary = escapeHtml(decodeHtmlEntities(blk.summary));
    const openHtml = `<details class="doc-details"${openAttr}><summary class="doc-details__summary"><span>${safeSummary}</span>${icon("chevron-down", "doc-details__chev")}</summary><div class="doc-details__body">`;
    html = html
      .replace(openToken, () => openHtml)
      .replace(closeToken, () => "</div></details>");
  }

  const contribToken = `<p>PMCONTRIBWALL${nonce}TOKEN</p>`;
  if (html.includes(contribToken)) {
    const wallHtml = renderContributorsWallHtml(contributors, { lang, showDetailLink: true, avatarMap });
    html = html.replaceAll(contribToken, () => wallHtml);
  }

  const starHistoryToken = `<p>PMSTARHISTORY${nonce}TOKEN</p>`;
  if (html.includes(starHistoryToken)) {
    const starCardHtml = renderStarHistoryCard({ lang, release });
    html = html.replaceAll(starHistoryToken, () => starCardHtml);
  }

  if (currentSection.textParts.length > 0) {
    searchSections.push({ ...currentSection });
  }

  const searchEntries = searchSections.map((sec) =>
    createSearchEntry({
      title: sec.title || pageTitle,
      pageTitle,
      url: sec.anchor ? `${pageUrl}#${sec.anchor}` : pageUrl,
      kind: searchKind,
      group: searchGroup,
      body: sec.textParts.join(" "),
      lang,
    }),
  );

  return { html, toc, searchEntries };
}
