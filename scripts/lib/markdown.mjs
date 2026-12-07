/**
 * 安全 Markdown 编译器（基于 marked v17）：
 * - 严格转义所有原始 HTML，防 XSS；
 * - 使用 URL("https://petitmeow.cn") 解析并拦截协议相对 //、反斜杠及危险协议；
 * - 安全防护 String.fromCodePoint 越界码点；
 * - 全局 usedIds Set 彻底消除 Intro / Intro / Intro-1 锚点冲突；
 * - 渲染 GFM Alerts，重写站内相对 .md 与源码链接，表格统一包入 .table-scroll；
 * - 代码块与标题 # 锚点复制钮均内置真实 Reicon 图标与可读文案，绝不空白。
 */

import path from "node:path";
import { Marked } from "marked";
import { DOC_CATALOG, REPO_URL, SITE_ORIGIN } from "../../src/data/site-data.mjs";
import { icon } from "../../src/data/icons.mjs";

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
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*_~]/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 与 GitHub 标题锚点对齐且零冲突的 Slugger：
 * 用全局 usedIds Set 确保 Intro / Intro / Intro-1 依次分配 intro / intro-1 / intro-1-1（或递增不撞车）。
 */
export function createSlugger() {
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

export function preprocessUpstreamMarkdown(rawMarkdown) {
  const lines = String(rawMarkdown ?? "").replace(/\r\n/g, "\n").split("\n");
  let idx = 0;

  while (idx < lines.length && lines[idx].trim() === "") idx++;
  if (idx < lines.length && /^#\s+/.test(lines[idx])) idx++;

  const scanLimit = Math.min(lines.length, idx + 12);
  while (idx < scanLimit) {
    const trimmed = lines[idx].trim();
    if (trimmed === "") {
      idx++;
      continue;
    }
    const isRepoNavLine =
      /(\*\*简体中文\*\*|\*\*English\*\*|\[简体中文\]|\[English\])/.test(trimmed) ||
      /(\[返回首页\]|\[Home\]).*(\[用户手册\]|\[User Manual\]|\[更新日志\]|\[Changelog\]|\[构建指南\]|\[Build Guide\])/.test(
        trimmed,
      );
    if (isRepoNavLine) {
      idx++;
      continue;
    }
    break;
  }

  const bodyLines = lines.slice(idx);
  const out = [];
  for (let i = 0; i < bodyLines.length; i++) {
    const line = bodyLines[i];
    if (/^##\s+(目录|Table of Contents)\s*$/i.test(line.trim())) {
      i++;
      while (i < bodyLines.length) {
        const cur = bodyLines[i].trim();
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
    out.push(line);
  }

  return out.join("\n").trim();
}

const REPO_FILE_TO_ROUTE = new Map([
  ["README.md", "/"],
  ["README.en.md", "/en/"],
]);

for (const doc of DOC_CATALOG) {
  REPO_FILE_TO_ROUTE.set(doc.zhFile, `/docs/${doc.slug}/`);
  REPO_FILE_TO_ROUTE.set(doc.enFile, `/en/docs/${doc.slug}/`);
}

/**
 * 安全解析链接：
 * - 拒绝控制字符绕过、javascript:/data:/vbscript: 协议、协议相对 // 及反斜杠绕过；
 * - 使用 SITE_ORIGIN 解析 URL 精确判断是否为外链。
 */
export function rewriteDocHref(rawHref, sourceRelPath, lang) {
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

  if (resolved === "docs/README.md") {
    return `${lang === "en" ? "/en/docs/" : "/docs/"}${hashPart}`;
  }

  const mappedRoute = REPO_FILE_TO_ROUTE.get(resolved);
  if (mappedRoute) {
    return `${mappedRoute}${hashPart}`;
  }

  const cleanRepoPath = resolved.replace(/^\/+/, "");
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
  } = {},
) {
  const cleaned = preprocessUpstreamMarkdown(rawMarkdown);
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
      const id = slugify(plain);

      if (depth === 2 || depth === 3) {
        toc.push({ depth, id, text: plain });
        if (currentSection.textParts.length > 0) {
          searchSections.push({ ...currentSection });
        }
        currentSection = { title: plain, anchor: id, textParts: [] };
      }

      const tag = `h${Math.min(6, Math.max(2, depth))}`;
      return `<${tag} id="${escapeHtml(id)}" class="doc-heading"><span>${renderedInline}</span><button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(id)}" aria-label="${escapeHtml(anchorLabel)}" title="${escapeHtml(anchorLabel)}">${icon("hashtag")}</button></${tag}>\n`;
    },

    paragraph(token) {
      const html = this.parser.parseInline(token.tokens);
      const plain = stripToPlainText(html);
      if (plain) currentSection.textParts.push(plain);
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
      const content = this.parser.parse(token.tokens);
      const plain = stripToPlainText(content);
      if (plain) currentSection.textParts.push(plain);
      return `<li>${content}</li>\n`;
    },

    code(token) {
      const langRaw = (token.lang || "").trim().split(/\s+/)[0] || "text";
      const langLabel = escapeHtml(langRaw);
      const escapedCode = escapeHtml(token.text);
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
        headCells += `<th${align}>${this.parser.parseInline(cell.tokens)}</th>`;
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
      const safeSrc = rewriteDocHref(token.href, sourceRelPath, lang);
      const alt = escapeHtml(token.text || "");
      return `<img src="${escapeHtml(safeSrc)}" alt="${alt}" loading="lazy">`;
    },
  };

  marked.use({ renderer });
  const html = marked.parse(cleaned);

  if (currentSection.textParts.length > 0) {
    searchSections.push({ ...currentSection });
  }

  const searchEntries = searchSections.map((sec) => {
    const joined = sec.textParts.join(" ").replace(/\s+/g, " ").trim();
    return {
      title: sec.title || pageTitle,
      pageTitle,
      url: sec.anchor ? `${pageUrl}#${sec.anchor}` : pageUrl,
      excerpt: joined.slice(0, 220),
    };
  });

  return { html, toc, searchEntries };
}
