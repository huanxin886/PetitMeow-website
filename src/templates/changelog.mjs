/**
 * 独立更新日志模板（`/docs/changelog/` & `/en/docs/changelog/`）：
 * - 独立解析版本号 H2（如 `## [0.4.13] - 2027-01-01`）生成清洁唯一锚点（`#v0-4-13`），
 *   绝不修改 markdown.mjs 通用 slugify，100% 保护 GFM 锚点兼容断言；
 * - 默认仅展开最近 5 个版本，更早版本按次版本序列（v0.4.x 早期 / v0.3.x / v0.2.x / v0.1.x）
 *   自动收进原生 `<details class="doc-details">` 折叠组；
 * - 右侧 Sticky TOC 仅列最新 5 个版本号与历史次版本折叠组（<= 15 项），零 `-1/-2` 碰撞后缀。
 */

import { REPO_URL, getDocCatalog, getUiText, resolveMeta } from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { compileMarkdown, escapeHtml, stripToPlainText } from "../../scripts/lib/markdown.mjs";
import { createSearchEntry } from "../../scripts/lib/search-index.mjs";
import { renderPage } from "./layout.mjs";
import {
  getSidebarSections,
  renderDocPager,
  renderDocsSidebar,
  renderMobileTocDrawer,
} from "./docs.mjs";

export const DEFAULT_EXPANDED_RELEASES = 5;

const BRACKET_VERSION_RE = /^##\s+\[v?([^\]]+)\](?:\s*(?:[-–—]|·)\s*(.+?))?\s*$/;
const PLAIN_VERSION_RE = /^##\s+v?(\S+)(?:\s+(?:[-–—]|·)\s*(.+?))?\s*$/;

/**
 * 为更新日志版本号生成清洁唯一的 HTML 锚点 ID（如 `0.4.13` -> `v0-4-13`）。
 */
export function makeChangelogVersionId(rawVersion, usedIds) {
  const cleaned = String(rawVersion ?? "")
    .trim()
    .replace(/^\[|\]$/g, "")
    .replace(/^v/i, "")
    .trim();
  let base;
  if (/^unreleased$/i.test(cleaned)) {
    base = "unreleased";
  } else {
    const norm = cleaned
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    base = norm ? `v${norm}` : "release";
  }

  let candidate = base;
  let n = 2;
  while (usedIds.has(candidate)) {
    candidate = `${base}-r${n}`;
    n++;
  }
  usedIds.add(candidate);
  return candidate;
}

/**
 * 提取次版本序列键（如 `0.4.8` -> `0.4`，无法解析时归为 `other`）。
 */
function extractMinorSeries(version) {
  const m = String(version ?? "")
    .replace(/^v/i, "")
    .match(/^(\d+)\.(\d+)/);
  return m ? `${m[1]}.${m[2]}` : "other";
}

/**
 * 将原始 CHANGELOG Markdown 按 H2 版本节拆分为前言 + 结构化版本数组。
 */
export function parseChangelogMarkdown(rawMarkdown) {
  const lines = String(rawMarkdown ?? "").replace(/\r\n/g, "\n").split("\n");
  const preambleLines = [];
  const releases = [];
  const usedIds = new Set();

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    const fm = trimmed.match(/^(`{3,}|~{3,})/);
    if (fm) {
      if (!inFence) {
        inFence = true;
        fenceChar = fm[1][0];
        fenceLen = fm[1].length;
      } else if (fm[1][0] === fenceChar && fm[1].length >= fenceLen && /^(`+|~+)\s*$/.test(trimmed)) {
        inFence = false;
      }
      if (current) current.lines.push(line);
      else preambleLines.push(line);
      continue;
    }

    if (!inFence && /^##\s+/.test(trimmed)) {
      const m = trimmed.match(BRACKET_VERSION_RE) || trimmed.match(PLAIN_VERSION_RE);
      const rawVersion = m ? m[1].trim() : trimmed.replace(/^##\s+/, "").trim();
      const dateStr = m && m[2] ? m[2].trim() : "";
      const normVer = rawVersion.replace(/^v/i, "");
      const displayVersion = /^unreleased$/i.test(normVer) ? rawVersion : `v${normVer}`;
      const id = makeChangelogVersionId(normVer, usedIds);
      const isPrerelease = /-(?:alpha|beta|rc|preview)/i.test(normVer);

      current = {
        id,
        version: normVer,
        displayVersion,
        date: dateStr,
        series: extractMinorSeries(normVer),
        isPrerelease,
        lines: [],
      };
      releases.push(current);
      continue;
    }

    if (current) {
      current.lines.push(line);
    } else {
      preambleLines.push(line);
    }
  }

  return {
    preambleMd: preambleLines.join("\n").trim(),
    releases: releases.map((r) => ({
      id: r.id,
      version: r.version,
      displayVersion: r.displayVersion,
      date: r.date,
      series: r.series,
      isPrerelease: r.isPrerelease,
      bodyMd: r.lines.join("\n").trim(),
    })),
  };
}

/**
 * 编译更新日志正文、精简 TOC 与降权搜索条目（不渲染外壳，便于构建期先收集全站搜索索引）。
 */
export function compileChangelogArticle(
  rawMarkdown,
  {
    sourceRelPath = "CHANGELOG.md",
    lang = "zh",
    pageUrl = "/docs/changelog/",
    pageTitle = "",
    expandedCount = DEFAULT_EXPANDED_RELEASES,
  } = {},
) {
  const isEn = lang === "en";
  const parsed = parseChangelogMarkdown(rawMarkdown);
  const anchorLabel = isEn ? "Copy release link" : "复制本版本链接";
  const resolvedPageTitle = pageTitle || (isEn ? "Changelog" : "更新日志");

  // 编译前言说明块（自动剥除顶部仓库 H1 与语言切换导航行）
  let preambleHtml = "";
  if (parsed.preambleMd) {
    const preCompiled = compileMarkdown(parsed.preambleMd, {
      sourceRelPath,
      lang,
      pageUrl,
      pageTitle: resolvedPageTitle,
      emitHeadingIds: false,
    });
    if (preCompiled.html.trim()) {
      preambleHtml = `<div class="cl-preamble">${preCompiled.html}</div>`;
    }
  }

  const expandedReleases = parsed.releases.slice(0, expandedCount);
  const archivedReleases = parsed.releases.slice(expandedCount);
  const expandedSeriesSet = new Set(expandedReleases.map((r) => r.series));

  const toc = [];
  const searchEntries = [];

  const compileReleaseBody = (rel) => {
    const compiled = compileMarkdown(rel.bodyMd, {
      sourceRelPath,
      lang,
      pageUrl: `${pageUrl}#${rel.id}`,
      pageTitle: resolvedPageTitle,
      searchKind: "changelog",
      searchGroup: "release",
      emitHeadingIds: false,
    });
    const plainBody = stripToPlainText(compiled.html);
    searchEntries.push(
      createSearchEntry({
        id: rel.displayVersion,
        title: rel.date ? `${rel.displayVersion} (${rel.date})` : rel.displayVersion,
        pageTitle: resolvedPageTitle,
        url: `${pageUrl}#${rel.id}`,
        kind: "changelog",
        group: "release",
        body: plainBody,
        extraKeywords: `${rel.version} ${rel.displayVersion} ${rel.date}`,
        lang,
      }),
    );
    return compiled.html;
  };

  // 1. 最近 5 个版本默认展开
  const expandedHtml = expandedReleases
    .map((rel, idx) => {
      toc.push({ depth: 2, id: rel.id, text: rel.displayVersion });
      const bodyHtml = compileReleaseBody(rel);
      const badgeHtml =
        idx === 0
          ? `<span class="pastel-tag pastel-tag--sky">${isEn ? "Latest" : "最新"}</span>`
          : rel.isPrerelease
            ? `<span class="pastel-tag pastel-tag--butter">${isEn ? "Preview" : "预览"}</span>`
            : "";
      return `<section class="cl-version" id="${escapeHtml(rel.id)}">
        <div class="cl-version__head">
          <h2 class="doc-heading cl-version__tag">
            <span class="tnum">${escapeHtml(rel.displayVersion)}</span>
            ${badgeHtml}
            <button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(rel.id)}" aria-label="${escapeHtml(anchorLabel)}" title="${escapeHtml(anchorLabel)}">${icon("hashtag")}</button>
          </h2>
          ${rel.date ? `<time class="cl-version__date tnum">${escapeHtml(rel.date)}</time>` : ""}
        </div>
        <div class="cl-version__body">${bodyHtml}</div>
      </section>`;
    })
    .join("\n");

  // 2. 更早版本按次版本序列（v0.4.x / v0.3.x / v0.2.x / v0.1.x）归入原生 <details> 折叠组
  const archiveGroups = [];
  const groupBySeries = new Map();
  for (const rel of archivedReleases) {
    if (!groupBySeries.has(rel.series)) {
      const grp = { series: rel.series, items: [] };
      groupBySeries.set(rel.series, grp);
      archiveGroups.push(grp);
    }
    groupBySeries.get(rel.series).items.push(rel);
  }

  const archiveHtml =
    archiveGroups.length > 0
      ? `<section class="cl-archive-section">
          <h2 class="cl-archive-title">${isEn ? "Earlier Releases" : "历史版本归档"}</h2>
          ${archiveGroups
            .map((grp) => {
              const isPartial = expandedSeriesSet.has(grp.series);
              const seriesLabel = grp.series === "other" ? (isEn ? "Other" : "其他") : `v${grp.series}.x`;
              const groupId =
                grp.series === "other"
                  ? "series-other"
                  : `series-v${grp.series.replace(/\./g, "-")}-x`;
              const tocText = isPartial
                ? isEn
                  ? `Earlier ${seriesLabel}`
                  : `${seriesLabel} 早期`
                : seriesLabel;
              const summaryTitle = isPartial
                ? isEn
                  ? `Earlier ${seriesLabel} (${grp.items.length} releases)`
                  : `${seriesLabel} 早期版本（${grp.items.length} 个版本）`
                : isEn
                  ? `${seriesLabel} Releases (${grp.items.length} releases)`
                  : `${seriesLabel} 历史版本（${grp.items.length} 个版本）`;
              const firstDate = grp.items[grp.items.length - 1]?.date || "";
              const lastDate = grp.items[0]?.date || "";
              const rangeNote =
                firstDate && lastDate && firstDate !== lastDate
                  ? ` · ${firstDate} ~ ${lastDate}`
                  : lastDate
                    ? ` · ${lastDate}`
                    : "";

              toc.push({ depth: 2, id: groupId, text: tocText });

              const itemsHtml = grp.items
                .map((rel) => {
                  const bodyHtml = compileReleaseBody(rel);
                  const preBadge = rel.isPrerelease
                    ? `<span class="pastel-tag pastel-tag--muted">${isEn ? "Preview" : "预览"}</span>`
                    : "";
                  return `<article class="cl-archive-item" id="${escapeHtml(rel.id)}">
                    <div class="cl-archive-item__head">
                      <h3 class="doc-heading cl-archive-item__title">
                        <span class="tnum">${escapeHtml(rel.displayVersion)}</span>
                        ${preBadge}
                        <button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(rel.id)}" aria-label="${escapeHtml(anchorLabel)}" title="${escapeHtml(anchorLabel)}">${icon("hashtag")}</button>
                      </h3>
                      ${rel.date ? `<time class="cl-archive-item__date tnum">${escapeHtml(rel.date)}</time>` : ""}
                    </div>
                    <div class="cl-archive-item__body">${bodyHtml}</div>
                  </article>`;
                })
                .join("\n");

              return `<details class="doc-details cl-archive-group" id="${escapeHtml(groupId)}">
                <summary class="doc-details__summary">
                  <span class="tnum">${escapeHtml(summaryTitle + rangeNote)}</span>
                  ${icon("chevron-down", "doc-details__chev")}
                </summary>
                <div class="doc-details__body cl-archive-list">
                  ${itemsHtml}
                </div>
              </details>`;
            })
            .join("\n")}
        </section>`
      : "";

  const totalCount = parsed.releases.length;
  const latestTag = parsed.releases[0]?.displayVersion || "";
  const summaryBarHtml = `<div class="cl-summary-bar">
    <span class="cl-summary-bar__stat tnum">${
      isEn
        ? `${totalCount} releases total · Latest ${expandedReleases.length} expanded (${latestTag})`
        : `共 ${totalCount} 个版本 · 默认展开最近 ${expandedReleases.length} 版（最新 ${latestTag}）`
    }</span>
    <span class="cl-summary-bar__stat">${
      isEn
        ? "Earlier minor series stay collapsed until opened or linked."
        : "更早版本按次版本分组折叠，点击或搜索直达时自动展开。"
    }</span>
  </div>`;

  const html = [summaryBarHtml, preambleHtml, `<div class="cl-releases">${expandedHtml}</div>`, archiveHtml]
    .filter(Boolean)
    .join("\n");

  return {
    html,
    toc,
    searchEntries,
    releaseCount: totalCount,
    expandedCount: expandedReleases.length,
    archiveGroupCount: archiveGroups.length,
  };
}

/**
 * 渲染完整的更新日志页面（`/docs/changelog/` & `/en/docs/changelog/`）。
 */
export function renderChangelogPage({
  lang,
  doc,
  compiled,
  prevDoc = null,
  nextDoc = null,
  release = null,
  meta = null,
  sourceFileOverride = null,
  assets = null,
}) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = resolveMeta(meta);
  const t = getUiText(lang, release, m);
  const catalog = getDocCatalog(m);
  const sections = getSidebarSections(lang);
  const title = isEn ? doc.enTitle : doc.zhTitle;
  const desc = isEn ? doc.enDesc : doc.zhDesc;
  const sourceFile = sourceFileOverride || (isEn ? doc.enFile : doc.zhFile);
  const editUrl = `${REPO_URL}/blob/main/${sourceFile}`;
  const groupLabel = sections.find((s) => s.key === doc.group)?.title || (isEn ? "Releases" : "版本与社区");
  const toc = compiled.toc || [];

  const tocLinks = toc
    .map(
      (item) =>
        `<li class="toc-item toc-item--h${item.depth}"><a class="toc-link" href="#${escapeHtml(item.id)}" data-toc-link="${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`,
    )
    .join("");

  const bodyHtml = `
    <div class="docs-shell wrap">
      <aside class="docs-sidebar" aria-label="${isEn ? "Documentation navigation" : "文档侧栏导航"}">
        ${renderDocsSidebar(lang, doc.slug, catalog, sections)}
      </aside>

      <article class="docs-main">
        <nav class="docs-crumb" aria-label="${isEn ? "Breadcrumb" : "面包屑导航"}">
          <a href="${prefix}/docs/">${escapeHtml(t.navDocs)}</a>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(groupLabel)}</span>
          <span aria-hidden="true">/</span>
          <span aria-current="page">${escapeHtml(title)}</span>
        </nav>

        <header class="docs-header">
          <h1 class="docs-title">${escapeHtml(title)}</h1>
          <p class="docs-desc">${escapeHtml(desc)}</p>
        </header>

        <div class="prose">
          ${compiled.html}
        </div>

        <div class="docs-source-bar">
          <a class="text-link" href="${escapeHtml(editUrl)}" target="_blank" rel="noopener noreferrer">${icon("github")}<span>${isEn ? "View source on GitHub" : "在 GitHub 查看更新日志源文件"}</span>${icon("arrow-up-right")}</a>
        </div>

        ${renderDocPager(lang, prevDoc, nextDoc, t)}
      </article>

      <aside class="docs-toc" aria-label="${escapeHtml(t.tocTitle)}"${toc.length === 0 ? " hidden" : ""}>
        <div class="docs-toc__inner">
          <div class="docs-toc__title">${escapeHtml(t.tocTitle)}</div>
          <ul class="toc-list" data-toc-list>${tocLinks}</ul>
        </div>
      </aside>
    </div>

    ${renderMobileTocDrawer(toc, t)}
  `;

  return renderPage({
    lang,
    title: `${title} · PetitMeow ${isEn ? "Docs" : "文档"}`,
    description: desc,
    canonicalPath: `${prefix}/docs/${doc.slug}/`,
    activeNav: "changelog",
    bodyHtml,
    pageClass: "page-doc",
    pageCssKey: "docs",
    release,
    meta: m,
    assets,
  });
}
