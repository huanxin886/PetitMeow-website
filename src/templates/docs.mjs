/**
 * 文档中心模板：
 * - 文档详情页（`/docs/<slug>/` & `/en/docs/<slug>/`）：左分组导航 + 中央阅读栏 + 右侧 Sticky TOC + 移动端懒克隆目录抽屉
 * - 文档总览页（`/docs/` & `/en/docs/`）
 * - 404 页面（`/404.html`，强制 noindex/nofollow）
 */

import { DOC_GROUPS, REPO_URL, getDocCatalog, getUiText, resolveMeta } from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";
import { renderArtFigure, renderPage } from "./layout.mjs";

export function getSidebarSections(lang) {
  const groups = DOC_GROUPS[lang];
  const byId = Object.fromEntries(groups.map((g) => [g.id, g.title]));
  return [
    { key: "user", title: byId.user },
    { key: "dev", title: byId.dev },
    { key: "release", title: lang === "en" ? "Releases & Community" : "版本与社区" },
  ];
}

const STARTER_STEPS = [
  {
    num: "01",
    tint: "sky",
    path: "/download/",
    zh: () => ({
      title: "先选对 64 位安装包",
      desc: "手机选 arm64-v8a、电脑模拟器选 x86_64、不确定选 universal（不支持 32 位）。",
      cta: "查看下载与选包",
    }),
    en: () => ({
      title: "Pick the Right 64-Bit APK",
      desc: "arm64-v8a for Android phones, x86_64 for PC emulators, or universal if unsure (no 32-bit).",
      cta: "Open Download Guide",
    }),
  },
  {
    num: "02",
    tint: "butter",
    path: "/guide/",
    zh: () => ({
      title: "3 分钟配好运行后端",
      desc: "按步骤配好 Shizuku 无线调试后台虚拟屏，或按需切换 Root / 免提权无障碍模式。",
      cta: "打开 3 分钟引导",
    }),
    en: () => ({
      title: "Configure Your Backend in 3 Min",
      desc: "Follow the interactive wizard for Shizuku off-screen virtual display, Root, or Accessibility.",
      cta: "Start Setup Wizard",
    }),
  },
  {
    num: "03",
    tint: "blush",
    path: "/docs/manual/",
    zh: (m) => ({
      title: "挑一套预设直接开跑",
      desc: `将游戏内 UI 缩进设为 0.0，勾选 ${m.presetCount} 套内置预设之一，随时在用户手册查细节参数。`,
      cta: "阅读用户手册",
    }),
    en: (m) => ({
      title: "Run Presets & Customize Tasks",
      desc: `Set UI Indent to 0.0, launch one of the ${m.presetCount} built-in presets, and check the User Manual anytime.`,
      cta: "Read User Manual",
    }),
  },
];

const SCENARIO_LINKS = [
  {
    icon: "mobile",
    path: "/download/#install-faq",
    zh: () => "安装报错 / 模拟器提示缺少 x86_64 怎么办？",
    en: () => "Install error / emulator ABI mismatch?",
  },
  {
    icon: "layers",
    path: "/docs/setup-backends/",
    zh: () => "怎么免电脑开启 Shizuku 720P 息屏挂机？",
    en: () => "How to run off-screen with Shizuku?",
  },
  {
    icon: "message-circle",
    path: "/docs/qqbot-guide/",
    zh: () => "怎么配置 QQ / Telegram / Discord 双向远程控制？",
    en: () => "Set up QQ / Telegram / Discord Bot remote control",
  },
  {
    icon: "sliders",
    path: "/docs/calibration-guide/",
    zh: () => "非 16:9 屏幕或刘海屏按钮偏移怎么 1 帧校准？",
    en: () => "Buttons misaligned on non-16:9 screens?",
  },
  {
    icon: "terminal-square",
    path: "/docs/mcp-guide/",
    zh: (m) => `如何接入本地 MCP（${m.mcpToolCount} 工具）或自有 BYOK AI？`,
    en: (m) => `Connect Local MCP (${m.mcpToolCount} tools) or BYOK AI`,
  },
  {
    icon: "code",
    path: "/docs/architecture/",
    zh: () => "查看四层架构设计或从源码自行编译 APK",
    en: () => "Build from source or inspect 4-layer architecture",
  },
];

export function renderDocsSidebar(lang, activeSlug, catalog, sections) {
  const prefix = lang === "en" ? "/en" : "";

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

export function renderDocPager(lang, prevDoc, nextDoc, t) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  if (!prevDoc && !nextDoc) return "";
  return `<nav class="doc-pager" aria-label="${isEn ? "Pagination" : "翻页导航"}">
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
  </nav>`;
}

export function renderMobileTocDrawer(toc, t) {
  const hasToc = Array.isArray(toc) && toc.length > 0;
  return `<div class="mobile-toc-bar${hasToc ? "" : " mobile-toc-bar--nav-only"}" data-mobile-doc-bar>
      <button type="button" class="mobile-toc-trigger mobile-toc-trigger--nav" data-mobile-docs-nav-open aria-expanded="false" aria-controls="mobile-docs-nav-sheet">
        ${icon("book")}<span>${escapeHtml(t.docsNavOpen)}</span>
      </button>${
        hasToc
          ? `
      <button type="button" class="mobile-toc-trigger mobile-toc-trigger--toc" data-mobile-toc-open aria-expanded="false" aria-controls="mobile-toc-sheet">
        ${icon("list")}<span>${escapeHtml(t.tocOpen)}</span>
      </button>`
          : ""
      }
    </div>
    <div class="mobile-toc-sheet" id="mobile-docs-nav-sheet" data-mobile-docs-nav hidden>
      <div class="mobile-toc-sheet__backdrop" data-mobile-docs-nav-close></div>
      <div class="mobile-toc-sheet__panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.docsNavTitle)}">
        <div class="mobile-toc-sheet__head">
          <span>${escapeHtml(t.docsNavTitle)}</span>
          <button type="button" class="icon-btn" data-mobile-docs-nav-close aria-label="${escapeHtml(t.closeModalLabel)}">${icon("xmark")}</button>
        </div>
        <nav class="mobile-docs-nav-body" data-mobile-docs-nav-body aria-label="${escapeHtml(t.docsNavTitle)}"></nav>
      </div>
    </div>${
      hasToc
        ? `
    <div class="mobile-toc-sheet" id="mobile-toc-sheet" data-mobile-toc hidden>
      <div class="mobile-toc-sheet__backdrop" data-mobile-toc-close></div>
      <div class="mobile-toc-sheet__panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.tocTitle)}">
        <div class="mobile-toc-sheet__head">
          <span>${escapeHtml(t.tocTitle)}</span>
          <button type="button" class="icon-btn" data-mobile-toc-close aria-label="${escapeHtml(t.closeModalLabel)}">${icon("xmark")}</button>
        </div>
        <ul class="toc-list" data-mobile-toc-list></ul>
      </div>
    </div>`
        : ""
    }`;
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
  assets = null,
}) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const t = getUiText(lang, release, meta);
  const catalog = getDocCatalog(meta);
  const sections = getSidebarSections(lang);
  const title = isEn ? doc.enTitle : doc.zhTitle;
  const desc = isEn ? doc.enDesc : doc.zhDesc;
  const sourceFile = sourceFileOverride || (isEn ? doc.enFile : doc.zhFile);
  const editUrl = `${REPO_URL}/blob/main/${sourceFile}`;
  const groupLabel = sections.find((s) => s.key === doc.group)?.title || (isEn ? "Docs" : "文档");

  const tocLinks = toc
    .map(
      (item) =>
        `<li class="toc-item toc-item--h${item.depth}"><a class="toc-link" href="#${escapeHtml(item.id)}" data-toc-link="${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`,
    )
    .join("");

  const pagerHtml = renderDocPager(lang, prevDoc, nextDoc, t);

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

        ${
          doc.group === "user"
            ? `<div class="docs-quick-banner">
                ${icon("compass")}
                <span>${isEn ? "New to PetitMeow? Start with:" : "第一次使用星布喵？推荐先看："}</span>
                <a class="text-link" href="${prefix}/download/">${isEn ? "Download & ABI Guide" : "下载与三架构选包"}</a>
                <span aria-hidden="true">·</span>
                <a class="text-link" href="${prefix}/guide/">${isEn ? "3-Min Setup Wizard" : "3 分钟交互式引导"}</a>
              </div>`
            : ""
        }

        <div class="prose">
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

    ${renderMobileTocDrawer(toc, t)}
  `;

  return renderPage({
    lang,
    title: `${title} · PetitMeow ${isEn ? "Docs" : "文档"}`,
    description: desc,
    canonicalPath: `${prefix}/docs/${doc.slug}/`,
    activeNav: doc.slug === "changelog" ? "changelog" : "docs",
    bodyHtml,
    pageClass: "page-doc",
    pageCssKey: "docs",
    release,
    meta,
    assets,
  });
}

/**
 * 渲染文档总览索引页（`/docs/` & `/en/docs/`）。
 */
export function renderDocsIndexPage({ lang, release = null, meta = null, assets = null }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = resolveMeta(meta);
  const sections = getSidebarSections(lang);
  const catalog = getDocCatalog(m);

  const starterHtml = STARTER_STEPS.map((step) => {
    const copy = isEn ? step.en(m) : step.zh(m);
    return `<a class="doc-path-card" href="${prefix}${step.path}">
        <span class="step-badge step-badge--${step.tint} tnum">${step.num}</span>
        <h3>${escapeHtml(copy.title)}</h3>
        <p>${escapeHtml(copy.desc)}</p>
        <span class="text-link">${escapeHtml(copy.cta)}${icon("arrow-right")}</span>
      </a>`;
  }).join("");

  const scenarioHtml = SCENARIO_LINKS.map((item) => {
    const title = isEn ? item.en(m) : item.zh(m);
    return `<a class="doc-scenario-pill" href="${prefix}${item.path}">
        ${icon(item.icon)}
        <span>${escapeHtml(title)}</span>
        ${icon("arrow-right", "doc-scenario-pill__arrow")}
      </a>`;
  }).join("");

  const groupsHtml = sections
    .map((sec) => {
      const items = catalog
        .filter((d) => d.group === sec.key)
        .map((d) => {
          const title = isEn ? d.enTitle : d.zhTitle;
          const desc = isEn ? d.enDesc : d.zhDesc;
          const badge = d.isNew
            ? `<span class="pastel-tag pastel-tag--blush">${isEn ? "New" : "新增"}</span>`
            : d.slug === "manual"
              ? `<span class="pastel-tag pastel-tag--sky">${isEn ? "Start Here" : "必读"}</span>`
              : "";
          return `<a class="doc-index-item" href="${prefix}/docs/${d.slug}/">
            <div class="doc-index-item__head">${icon(d.icon)}<h3>${escapeHtml(title)}${badge}</h3>${icon("arrow-right", "doc-index-item__arrow")}</div>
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

  const errCount = m.helpIndex?.available ? m.helpIndex.errors.length : 0;
  const featuredToolsHtml = `<div class="docs-featured-grid">
      <a class="docs-featured-card" href="${prefix}/docs/reference/">
        <div class="docs-featured-card__head">
          <span class="pastel-icon pastel-icon--sky">${icon("sliders")}</span>
          <div>
            <h3>${isEn ? "Tasks & Options Reference" : "任务与参数速查"} <span class="pastel-tag pastel-tag--sky tnum">${m.taskCount} / ${m.optionCount}</span></h3>
            <p>${isEn ? `Filter all ${m.taskCount} tasks and ${m.optionCount} options across ${m.groupCount} groups by maturity or keyword, with stable deep links.` : `按 ${m.groupCount} 大分组、成熟度和关键词实时筛选全部 ${m.taskCount} 项任务与 ${m.optionCount} 项参数，支持锚点直达。`}</p>
          </div>
        </div>
        <span class="text-link">${isEn ? "Open Task Reference" : "进入任务与参数速查"}${icon("arrow-right")}</span>
      </a>
      <a class="docs-featured-card" href="${prefix}/docs/troubleshooting/">
        <div class="docs-featured-card__head">
          <span class="pastel-icon pastel-icon--blush">${icon("alert-triangle")}</span>
          <div>
            <h3>${isEn ? "Error Code Troubleshooting" : "错误码排障中心"} <span class="pastel-tag pastel-tag--blush tnum">${errCount > 0 ? (isEn ? `${errCount} codes` : `${errCount} 条`) : isEn ? "Quick Fix" : "高频排查"}</span></h3>
            <p>${
              errCount > 0
                ? isEn
                  ? `Search ${errCount} structured error codes with root causes, offline fix steps, and App diagnostic deep links.`
                  : `检索全部 ${errCount} 条结构化错误码、原因说明与离线处理步骤，承接 App 诊断页一键跳转。`
                : isEn
                  ? "Symptom-to-fix cards for ABI mismatch, restricted settings, screen capture, and calibration."
                  : "覆盖架构不匹配、受限设置、录屏黑屏与分辨率校准的高频排障步骤卡。"
            }</p>
          </div>
        </div>
        <span class="text-link">${isEn ? "Open Troubleshooting Center" : "进入错误码排障中心"}${icon("arrow-right")}</span>
      </a>
    </div>`;

  const bodyHtml = `
    <section class="page-hero wrap">
      <div class="page-hero__grid">
        <div class="page-hero__copy">
          <div class="section-kicker">${isEn ? "Bilingual Docs · Synced with PetitMeow" : "中英双语文档中心 · 与主仓实时同步"}</div>
          <h1 class="page-title">${isEn ? "Documentation & Beginner Paths" : "使用文档与速查中心"}</h1>
          <p class="page-lead">${isEn ? "Look up tasks, options, and error codes directly, follow the 3-step setup path, or press / to search full documentation text." : "先查任务参数与错误码，或按下方 3 步上手路线配置环境。随时按 / 全文搜索所有指南、参数与故障码。"}</p>
          <div class="hero-cta-row">
            <a class="btn-primary" href="${prefix}/docs/reference/">${icon("sliders")}<span>${isEn ? "Tasks & Options Reference" : "任务与参数速查"}</span></a>
            <a class="btn-secondary" href="${prefix}/docs/troubleshooting/">${icon("alert-triangle")}<span>${isEn ? "Error Troubleshooting" : "错误码排障中心"}</span></a>
            <a class="btn-secondary" href="${prefix}/docs/manual/">${icon("book")}<span>${isEn ? "User Manual" : "用户手册"}</span></a>
          </div>
        </div>
        ${renderArtFigure("tika-mascot.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika waving with an avocado" : "手绘粗蜡笔风缇卡抱牛油果挥手插画", "art-figure--page", { eager: true, assets })}
      </div>
    </section>

    <section class="section section--tinted">
      <div class="wrap">
        <div class="section-head">
          <h2 class="section-title">${isEn ? "Interactive Reference & Troubleshooting" : "高频工具入口：速查与排障"}</h2>
          <p class="section-desc">${isEn ? "Synced directly from upstream configuration and diagnostics metadata." : "直接同步自上游配置与诊断真源，按关键字即时筛选并支持锚点分享。"}</p>
        </div>
        ${featuredToolsHtml}

        <h3 class="dl-subhead">${isEn ? "Recommended Beginner Path (3 Steps)" : "新手 3 步上手路线"}</h3>
        <div class="doc-path-grid">${starterHtml}</div>

        <h3 class="dl-subhead">${isEn ? "Jump Straight to Common Questions" : "按常见需求直达"}</h3>
        <div class="doc-scenario-grid">${scenarioHtml}</div>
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
    pageClass: "page-docs-index",
    pageCssKey: "docs",
    release,
    meta: m,
    assets,
  });
}

/**
 * 渲染 404 页面（`/404.html`）。
 */
export function renderNotFoundPage({ release = null, meta = null, assets = null }) {
  const bodyHtml = `
    <section class="not-found wrap">
      <div class="not-found__grid">
        <div>
          <div class="not-found__code tnum">404</div>
          <h1 class="page-title">缇卡在这颗星球没找到该页面 · Page Not Found</h1>
          <p class="page-lead">链接可能已更新或拼写有误，你可以按 / 全文搜一下，或直接回到首页与文档目录。</p>
          <div class="hero-cta-row">
            <a class="btn-primary" href="/">${icon("arrow-left")}<span>返回首页 / Home</span></a>
            <a class="btn-secondary" href="/docs/">${icon("book")}<span>浏览文档 / Docs</span></a>
            <button type="button" class="btn-secondary" data-search-open>${icon("search")}<span>搜索全站（/）</span></button>
          </div>
        </div>
        ${renderArtFigure("tika-mascot.webp", "手绘粗蜡笔风缇卡抱牛油果挥手插画", "art-figure--page", { eager: true, assets })}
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
    pageClass: "page-404",
    pageCssKey: "docs",
    release,
    meta,
    assets,
    noIndex: true,
  });
}
