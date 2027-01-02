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

/**
 * 安全渲染贡献者圆形头像墙 HTML（供 /docs/readme/ 与 /docs/contributors/ 复用）。
 * 每个字段均强制校验 GitHub HTTPS 白名单与 escapeHtml，遵循 4px 网格与亮/暗双主题。
 */
export function renderContributorsWallHtml(contributorsData, { lang = "zh", showDetailLink = true } = {}) {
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
      return `<a class="contributor-card${isCore ? " contributor-card--core" : ""}" href="${escapeHtml(c.htmlUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(commitsTitle)}">
        <img class="contributor-card__avatar" src="${escapeHtml(c.avatarUrl)}" alt="${escapeHtml(c.login)}" width="56" height="56" loading="lazy" decoding="async">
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
        return `<tr>
          <td><div class="contributor-cell"><img class="contributor-cell__avatar" src="${escapeHtml(c.avatarUrl)}" alt="${escapeHtml(c.login)}" width="28" height="28" loading="lazy" decoding="async"><a href="${escapeHtml(c.htmlUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.login)}</a></div></td>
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
    renderContributorsWallHtml(contributors, { lang, showDetailLink: false }),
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

      // 识别 Star History <a ...><picture>...</picture></a> 块并转为标准 Markdown 图片链接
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
          out.push(
            "[![Star History](https://api.star-history.com/svg?repos=huanxin886/PetitMeow&type=Date)](https://www.star-history.com/#huanxin886/PetitMeow&Date)",
          );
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

export function compileMarkdown(
  rawMarkdown,
  {
    sourceRelPath = "docs/zh/user/manual.md",
    lang = "zh",
    pageUrl = "/docs/manual/",
    pageTitle = "",
    contributors = null,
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
        (/^PMDETAILS(OPEN|CLOSE)/.test(rawPlain) || rawPlain === `PMCONTRIBWALL${nonce}TOKEN`);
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
      const langLabel = escapeHtml(langRaw);
      const escapedCode = escapeHtml(token.text);
      // 完整索引围栏代码块内容，确保 gradlew / get_task_status / JSON 键名等 100% 可搜
      const codePlain = String(token.text ?? "").replace(/\s+/g, " ").trim();
      if (codePlain) currentSection.textParts.push(codePlain);
      return `<div class="code-block"><div class="code-block__head"><span class="code-block__lang">${langLabel}</span><button type="button" class="code-copy" data-copy-code aria-label="${escapeHtml(copyLabel)}">${icon("copy")}<span class="copy-label">${escapeHtml(copyLabel)}</span></button></div><pre><code class="language-${langLabel}">${escapedCode}</code></pre></div>\n`;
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
      return `<a href="${escapeHtml(safeHref)}"${titleAttr}${extAttrs}>${text}</a>`;
    },

    image(token) {
      const safeSrc = rewriteDocHref(token.href, sourceRelPath, lang, { isImage: true });
      const alt = escapeHtml(token.text || "");
      if (safeSrc === "/assets/icon.png") {
        return `<img src="/assets/icon.png" alt="${alt}" width="96" height="96" decoding="async">`;
      }
      return `<img src="${escapeHtml(safeSrc)}" alt="${alt}" loading="lazy" decoding="async">`;
    },
  };

  marked.use({ renderer });
  let html = marked.parse(cleaned);

  // 按当次调用的随机 Nonce 令牌安全恢复 <details>（summary 强制 escapeHtml）与贡献者头像墙；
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
    const wallHtml = renderContributorsWallHtml(contributors, { lang, showDetailLink: true });
    html = html.replaceAll(contribToken, () => wallHtml);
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
