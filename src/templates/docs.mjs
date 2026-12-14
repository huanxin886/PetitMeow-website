/**
 * 文档中心模板：
 * - 文档详情页（`/docs/<slug>/` & `/en/docs/<slug>/`）：左分组导航 + 中央阅读栏 + 右侧 Sticky TOC + 移动端底部目录抽屉
 * - 文档总览页（`/docs/` & `/en/docs/`）
 * - 404 页面（`/404.html`）
 */

import { REPO_URL, getDocCatalog, getUiText } from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";
import { renderArtFigure, renderPage } from "./layout.mjs";

const SIDEBAR_SECTIONS = {
  zh: [
    { key: "user", title: "用户指南" },
    { key: "dev", title: "开发与架构" },
    { key: "release", title: "版本与社区" },
  ],
  en: [
    { key: "user", title: "User Guides" },
    { key: "dev", title: "Architecture & Dev" },
    { key: "release", title: "Releases & Community" },
  ],
};

function renderDocsSidebar(lang, activeSlug, catalog) {
  const prefix = lang === "en" ? "/en" : "";
  const sections = SIDEBAR_SECTIONS[lang];

  return sections
    .map((sec) => {
      const items = catalog
        .filter((d) => d.group === sec.key)
        .map((d) => {
          const title = lang === "en" ? d.enTitle : d.zhTitle;
          const isCurrent = d.slug === activeSlug;
          return `<li><a class="docs-nav-link${isCurrent ? " is-current" : ""}" href="${prefix}/docs/${d.slug}/"${isCurrent ? ' aria-current="page"' : ""}>${escapeHtml(title)}</a></li>`;
        })
        .join("");
      return `<div class="docs-nav-group"><div class="docs-nav-group__title">${escapeHtml(sec.title)}</div><ul>${items}</ul></div>`;
    })
    .join("");
}

/**
 * 渲染单篇文档阅读页。
 */
export function renderDocArticlePage({
  lang,
  doc,
  articleHtml,
  toc = [],
  prevDoc = null,
  nextDoc = null,
  release = null,
  meta = null,
  sourceFileOverride = null,
  spriteSvg,
}) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const t = getUiText(lang, release, meta);
  const catalog = getDocCatalog(meta);
  const title = isEn ? doc.enTitle : doc.zhTitle;
  const desc = isEn ? doc.enDesc : doc.zhDesc;
  const sourceFile = sourceFileOverride || (isEn ? doc.enFile : doc.zhFile);
  const editUrl = `${REPO_URL}/blob/main/${sourceFile}`;
  const groupLabel =
    SIDEBAR_SECTIONS[lang].find((s) => s.key === doc.group)?.title || (isEn ? "Docs" : "文档");

  const tocLinks = toc
    .map(
      (item) =>
        `<li class="toc-item toc-item--h${item.depth}"><a class="toc-link" href="#${escapeHtml(item.id)}" data-toc-link="${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`,
    )
    .join("");

  const pagerHtml =
    prevDoc || nextDoc
      ? `<nav class="doc-pager" aria-label="${isEn ? "Pagination" : "翻页导航"}">
          ${
            prevDoc
              ? `<a class="doc-pager__link" href="${prefix}/docs/${prevDoc.slug}/"><span class="doc-pager__dir">${icon("chevron-left")}<span>${escapeHtml(t.prevDoc)}</span></span><span class="doc-pager__title">${escapeHtml(isEn ? prevDoc.enTitle : prevDoc.zhTitle)}</span></a>`
              : `<span></span>`
          }
          ${
            nextDoc
              ? `<a class="doc-pager__link doc-pager__link--next" href="${prefix}/docs/${nextDoc.slug}/"><span class="doc-pager__dir"><span>${escapeHtml(t.nextDoc)}</span>${icon("chevron-right")}</span><span class="doc-pager__title">${escapeHtml(isEn ? nextDoc.enTitle : nextDoc.zhTitle)}</span></a>`
              : `<span></span>`
          }
        </nav>`
      : "";

  const bodyHtml = `
    <div class="docs-shell wrap">
      <aside class="docs-sidebar" aria-label="${isEn ? "Documentation navigation" : "文档侧栏导航"}">
        ${renderDocsSidebar(lang, doc.slug, catalog)}
      </aside>

      <article class="docs-main">
        <div class="docs-crumb">
          <a href="${prefix}/docs/">${escapeHtml(t.navDocs)}</a>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(groupLabel)}</span>
        </div>

        <header class="docs-header">
          <h1 class="docs-title">${escapeHtml(title)}</h1>
          <p class="docs-desc">${escapeHtml(desc)}</p>
        </header>

        <div class="prose" data-doc-prose>
          ${articleHtml}
        </div>

        <div class="docs-source-bar">
          <a class="text-link" href="${escapeHtml(editUrl)}" target="_blank" rel="noopener noreferrer">${icon("github")}<span>${isEn ? "View source on GitHub" : "在 GitHub 查看本文源文件"}</span>${icon("arrow-up-right")}</a>
        </div>

        ${pagerHtml}
      </article>

      <aside class="docs-toc" aria-label="${escapeHtml(t.tocTitle)}"${toc.length === 0 ? " hidden" : ""}>
        <div class="docs-toc__inner">
          <div class="docs-toc__title">${escapeHtml(t.tocTitle)}</div>
          <ul class="toc-list" data-toc-list>${tocLinks}</ul>
        </div>
      </aside>
    </div>

    ${
      toc.length > 0
        ? `<div class="mobile-toc-bar">
            <button type="button" class="mobile-toc-trigger" data-mobile-toc-open aria-expanded="false" aria-controls="mobile-toc-sheet">
              ${icon("list")}<span>${escapeHtml(t.tocOpen)}</span>
            </button>
          </div>
          <div class="mobile-toc-sheet" id="mobile-toc-sheet" data-mobile-toc hidden>
            <div class="mobile-toc-sheet__backdrop" data-mobile-toc-close></div>
            <div class="mobile-toc-sheet__panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.tocTitle)}">
              <div class="mobile-toc-sheet__head">
                <span>${escapeHtml(t.tocTitle)}</span>
                <button type="button" class="icon-btn" data-mobile-toc-close aria-label="${escapeHtml(t.menuCloseLabel)}">${icon("xmark")}</button>
              </div>
              <ul class="toc-list" data-mobile-toc-list>${tocLinks}</ul>
            </div>
          </div>`
        : ""
    }
  `;

  return renderPage({
    lang,
    title: `${title} · PetitMeow ${isEn ? "Docs" : "文档"}`,
    description: desc,
    canonicalPath: `${prefix}/docs/${doc.slug}/`,
    activeNav: doc.slug === "changelog" ? "changelog" : "docs",
    bodyHtml,
    spriteSvg,
    pageClass: "page-doc",
    release,
    meta,
  });
}

/**
 * 渲染文档总览索引页（`/docs/` & `/en/docs/`）。
 */
export function renderDocsIndexPage({ lang, release = null, meta = null, spriteSvg }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const sections = SIDEBAR_SECTIONS[lang];
  const catalog = getDocCatalog(meta);

  const groupsHtml = sections
    .map((sec) => {
      const items = catalog
        .filter((d) => d.group === sec.key)
        .map((d) => {
          const title = isEn ? d.enTitle : d.zhTitle;
          const desc = isEn ? d.enDesc : d.zhDesc;
          return `<a class="doc-index-item" href="${prefix}/docs/${d.slug}/">
            <div class="doc-index-item__head">${icon(d.icon)}<h3>${escapeHtml(title)}</h3>${icon("arrow-right", "doc-index-item__arrow")}</div>
            <p>${escapeHtml(desc)}</p>
          </a>`;
        })
        .join("");
      return `<section class="docs-index-section">
        <h2 class="section-title">${escapeHtml(sec.title)}</h2>
        <div class="doc-index-grid">${items}</div>
      </section>`;
    })
    .join("");

  const bodyHtml = `
    <section class="page-hero wrap">
      <div class="page-hero__grid">
        <div>
          <h1 class="page-title">${isEn ? "Documentation Center" : "PetitMeow 使用与开发文档"}</h1>
          <p class="page-lead">${isEn ? "Synced directly from huanxin886/PetitMeow. Press / or Ctrl+K anywhere to search across all guides, tasks, and architecture references." : "全量同步自 huanxin886/PetitMeow 上游仓库，涵盖用户手册、三后端配置、实机校准、本地 MCP 与系统架构。按 / 或 Ctrl+K 可即时全文检索。"}</p>
          <div class="hero-cta-row">
            <a class="btn-primary" href="${prefix}/docs/manual/">${icon("book")}<span>${isEn ? "Read User Manual" : "从用户手册开始"}</span></a>
            <button type="button" class="btn-secondary" data-search-open>${icon("search")}<span>${isEn ? "Search Documentation (/)" : "即时检索文档（/）"}</span></button>
          </div>
        </div>
        ${renderArtFigure("tika-guide.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika holding documentation" : "手绘粗蜡笔风缇卡翻阅文档插画", "art-figure--page")}
      </div>
    </section>

    <div class="section wrap">
      ${groupsHtml}
    </div>
  `;

  return renderPage({
    lang,
    title: isEn ? "Documentation · PetitMeow" : "使用文档 · PetitMeow",
    description: isEn
      ? "Complete bilingual documentation for PetitMeow: user manual, control backends, live calibration, local MCP, architecture, and source builds."
      : "PetitMeow 星布喵完整双语文档中心：用户手册、三后端与虚拟屏、实机校准、本地 MCP 与 AI、系统架构与源码构建指南。",
    canonicalPath: `${prefix}/docs/`,
    activeNav: "docs",
    bodyHtml,
    spriteSvg,
    pageClass: "page-docs-index",
    release,
    meta,
  });
}

/**
 * 渲染 404 页面（`/404.html`）。
 */
export function renderNotFoundPage({ release = null, meta = null, spriteSvg }) {
  const bodyHtml = `
    <section class="not-found wrap">
      <div class="not-found__grid">
        <div>
          <div class="not-found__code tnum">404</div>
          <h1 class="page-title">没有找到这个页面 · Page Not Found</h1>
          <p class="page-lead">链接可能已变更或输入有误，你可以返回首页、前往下载引导，或使用顶部搜索框查找对应文档。</p>
          <div class="hero-cta-row">
            <a class="btn-primary" href="/">${icon("arrow-left")}<span>返回首页 / Home</span></a>
            <a class="btn-secondary" href="/docs/">${icon("book")}<span>浏览文档 / Docs</span></a>
          </div>
        </div>
        ${renderArtFigure("tika-mascot.webp", "手绘粗蜡笔风缇卡抱牛油果挥手插画", "art-figure--page")}
      </div>
    </section>
  `;

  return renderPage({
    lang: "zh",
    title: "404 · PetitMeow",
    description: "页面未找到，返回 PetitMeow 首页或浏览使用文档。",
    canonicalPath: "/404.html",
    activeNav: "",
    bodyHtml,
    spriteSvg,
    pageClass: "page-404",
    release,
    meta,
  });
}
