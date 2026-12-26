/**
 * 全站公共 HTML 壳模板（C1 缇卡同源治愈森系 × L2 排版 × 固定自托管「元气甜圆」字体）：
 * - 默认午后暖燕麦浅色 (#FDFBF5) + 可选暖松星夜深色 (#151814)，首帧防闪烁初始化并同步 theme-color；
 * - 固定自托管 7 份 WOFF2（ZCOOL KuaiLe 2 层 CJK + Fredoka + Nunito + Geist Mono）直接内联于 base.css；
 * - 唯一 64px 吸顶顶栏（含 1.7 KiB 迷你 WebP 品牌图标、实时 Star、安全三角形双栏文档菜单）；
 * - 外置强缓存描边 SVG Sprite、按需输出真机截图灯箱（仅首页）、搜索弹窗与返回顶部进度环。
 */

import {
  DOC_GROUPS,
  ISSUES_URL,
  MIRRORCHYAN_EN_URL,
  MIRRORCHYAN_ZH_URL,
  QQ_COMMUNITY_GROUP,
  QQ_DEV_GROUP,
  RELEASES_URL,
  REPO_URL,
  SITE_ORIGIN,
  getDocCatalog,
  getUiText,
} from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";

export function resolveArtUrl(filename, assets = null) {
  return assets?.art?.[filename] || `/assets/art/${filename}`;
}

export function renderArtFigure(filename, alt, modifierClass = "", { eager = false, assets = null } = {}) {
  const cls = modifierClass ? `art-figure ${modifierClass}` : "art-figure";
  const loadAttrs = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  const src = resolveArtUrl(filename, assets);
  return `<figure class="${cls}"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="480" height="480" decoding="async" ${loadAttrs}></figure>`;
}

export function renderBrand({ t, homeHref, showSub = true, lazy = false, ariaLabel = "" }) {
  const ariaAttr = ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : "";
  const lazyAttr = lazy ? ' loading="lazy"' : "";
  const subHtml = showSub
    ? `<span class="brand__sep" aria-hidden="true">·</span><span class="brand__sub">${escapeHtml(t.brandSub)}</span>`
    : "";
  return `<a class="brand" href="${homeHref}"${ariaAttr}>
    <img class="brand__icon" src="/assets/icon-64.webp" alt="" width="28" height="28"${lazyAttr} decoding="async">
    <span class="brand__name">${escapeHtml(t.brandName)}</span>${subHtml}
  </a>`;
}

export function renderFaqAccordion(items, idPrefix) {
  return items
    .map(
      (item, idx) => `<div class="faq-item" data-faq-item>
        <button type="button" class="faq-trigger" aria-expanded="${idx === 0 ? "true" : "false"}" aria-controls="${idPrefix}-${idx}" data-faq-trigger>
          <span>${escapeHtml(item.q)}</span>
          ${icon("chevron-down", "faq-trigger__chev")}
        </button>
        <div class="faq-panel" id="${idPrefix}-${idx}" data-faq-panel${idx === 0 ? "" : " hidden"}>
          <div class="faq-panel__inner"><p>${escapeHtml(item.a)}</p></div>
        </div>
      </div>`,
    )
    .join("");
}

function getAltLangPath(currentPath, lang) {
  if (currentPath === "/404.html") {
    return lang === "zh" ? "/en/" : "/";
  }
  if (lang === "zh") {
    return currentPath === "/" ? "/en/" : `/en${currentPath}`;
  }
  const stripped = currentPath.replace(/^\/en(\/|$)/, "/");
  return stripped || "/";
}

function renderDocsMegaMenu(lang, release, meta, activeNav = "") {
  const t = getUiText(lang, release, meta);
  const catalog = getDocCatalog(meta);
  const groups = DOC_GROUPS[lang];
  const prefix = lang === "en" ? "/en" : "";

  const userDocs = catalog.filter((d) => d.group === "user");
  const devDocs = catalog.filter((d) => d.group === "dev");

  const renderDocItems = (docs) =>
    docs
      .map((d) => {
        const title = lang === "en" ? d.enTitle : d.zhTitle;
        const desc = lang === "en" ? d.enDesc : d.zhDesc;
        return `<a class="mega-item" role="menuitem" href="${prefix}/docs/${d.slug}/">${icon(d.icon, "mega-item__ico")}<span class="mega-item__body"><span class="mega-item__title">${escapeHtml(title)}</span><span class="mega-item__desc">${escapeHtml(desc)}</span></span></a>`;
      })
      .join("");

  const quickItems = t.quickLinks
    .map((q) => {
      const ext = q.external ? ' target="_blank" rel="noopener noreferrer"' : "";
      const extIcon = q.external ? icon("arrow-up-right", "mega-item__ext") : "";
      return `<a class="mega-item" role="menuitem" href="${escapeHtml(q.href)}"${ext}>${icon(q.icon, "mega-item__ico")}<span class="mega-item__body"><span class="mega-item__title">${escapeHtml(q.title)}${extIcon}</span><span class="mega-item__desc">${escapeHtml(q.desc)}</span></span></a>`;
    })
    .join("");

  const panes = {
    user: renderDocItems(userDocs),
    dev: renderDocItems(devDocs),
    quick: quickItems,
  };

  const navButtons = groups
    .map(
      (g, idx) =>
        `<button type="button" class="mega-cat${idx === 0 ? " is-active" : ""}" role="menuitem" data-mega-cat="${g.id}" aria-controls="mega-pane-${g.id}" aria-expanded="${idx === 0 ? "true" : "false"}"><span class="mega-cat__body"><span class="mega-cat__title">${escapeHtml(g.title)}</span><span class="mega-cat__desc">${escapeHtml(g.desc)}</span></span>${icon("chevron-right", "mega-cat__arrow")}</button>`,
    )
    .join("");

  const paneHtml = groups
    .map(
      (g, idx) =>
        `<div class="mega-pane${idx === 0 ? " is-active" : ""}" id="mega-pane-${g.id}" data-mega-pane="${g.id}" role="menu" aria-label="${escapeHtml(g.title)}">${panes[g.id]}</div>`,
    )
    .join("");

  const allDocsLabel = lang === "en" ? "Browse all documentation" : "浏览全部文档目录";

  return `<div class="nav-mega" data-mega-root>
    <a class="nav-link nav-mega__trigger${activeNav === "docs" ? " is-current" : ""}" href="${prefix}/docs/" data-mega-trigger aria-haspopup="true" aria-expanded="false" aria-controls="docs-mega-panel">
      <span>${escapeHtml(t.navDocs)}</span>${icon("chevron-down", "nav-mega__chev")}
    </a>
    <div class="mega-panel" id="docs-mega-panel" data-mega-panel hidden>
      <div class="mega-panel__left" data-mega-left role="menu">${navButtons}</div>
      <div class="mega-panel__right" data-mega-right>
        ${paneHtml}
        <div class="mega-panel__foot">
          <a class="text-link" href="${prefix}/docs/">${escapeHtml(allDocsLabel)}${icon("arrow-right")}</a>
        </div>
      </div>
    </div>
  </div>`;
}

export function renderPage({
  lang = "zh",
  title,
  description,
  canonicalPath = "/",
  activeNav = "",
  bodyHtml = "",
  pageClass = "",
  pageCssKey = "home",
  release = null,
  meta = null,
  assets = null,
  extraHead = "",
  noIndex = false,
  hasLightbox = false,
}) {
  const t = getUiText(lang, release, meta);
  const catalog = getDocCatalog(meta);
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const homeHref = isEn ? "/en/" : "/";
  const downloadHref = `${prefix}/download/`;
  const guideHref = `${prefix}/guide/`;
  const docsHref = `${prefix}/docs/`;
  const changelogHref = `${prefix}/docs/changelog/`;
  const contributorsHref = `${prefix}/docs/contributors/`;
  const altPath = getAltLangPath(canonicalPath, lang);
  const zhUrl = `${SITE_ORIGIN}${lang === "zh" ? canonicalPath : altPath}`;
  const enUrl = `${SITE_ORIGIN}${lang === "en" ? canonicalPath : altPath}`;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const ogImageUrl = `${SITE_ORIGIN}${assets?.ogCover || "/assets/og-cover.png"}`;

  const starsDisplay =
    typeof release?.stars === "number" && Number.isFinite(release.stars)
      ? String(release.stars)
      : "—";

  const baseCssHref = assets?.baseCss || "/styles.css";
  const pageCssHref = assets?.pageCss?.[pageCssKey] || "";
  const appJsHref = assets?.appJs || "/app.js";
  const iconSpriteUrl = assets?.iconSprite || "";

  // 防闪烁主题初始化脚本（首帧同步 theme-color 消除暗色状态栏闪白）
  const safeSpriteJson = JSON.stringify(iconSpriteUrl).replace(/</g, "\\u003c");
  const initScript = `<script>(function(){var d=document.documentElement;window.__PM_ASSETS__={sprite:${safeSpriteJson}};try{var th=localStorage.getItem('pm_theme');d.dataset.theme=th==='dark'?'dark':'light';}catch(e){d.dataset.theme='light';}if(d.dataset.theme==='dark'){var mc=document.querySelector('meta[name="theme-color"]');if(mc)mc.content='#151814';}})();</script>`;

  const seoIndexMeta = noIndex
    ? `<meta name="robots" content="noindex, nofollow">`
    : [
        `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`,
        `<link rel="alternate" hreflang="zh-CN" href="${escapeHtml(zhUrl)}">`,
        `<link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}">`,
        `<link rel="alternate" hreflang="x-default" href="${escapeHtml(zhUrl)}">`,
      ].join("\n  ");

  const mobileDocsLinks = catalog
    .map((d) => {
      const label = isEn ? d.enTitle : d.zhTitle;
      return `<a class="drawer-sublink" href="${prefix}/docs/${d.slug}/">${escapeHtml(label)}</a>`;
    })
    .join("");

  const quickSearchTopics = isEn
    ? ["Shizuku", "Fishing", "Woodcutting", "Calibration", "MCP"]
    : ["Shizuku", "自动钓鱼", "白线砍树", "实机校准", "MCP"];
  const quickSearchChipsHtml = quickSearchTopics
    .map(
      (kw) =>
        `<button type="button" class="search-chip" data-search-chip="${escapeHtml(kw)}">${escapeHtml(kw)}</button>`,
    )
    .join("");

  const footerDocLinks = catalog
    .slice(0, 6)
    .map((d) => {
      const label = isEn ? d.enTitle : d.zhTitle;
      return `<li><a href="${prefix}/docs/${d.slug}/">${escapeHtml(label)}</a></li>`;
    })
    .join("");

  const lightboxHtml = hasLightbox
    ? `
  <div class="lightbox" id="screen-lightbox" data-lightbox hidden>
    <div class="lightbox__backdrop" data-lb-close></div>
    <div class="lightbox__dialog" role="dialog" aria-modal="true" aria-label="${isEn ? "Screenshot viewer" : "真机截图放大浏览"}">
      <div class="lightbox__bar">
        <div class="lightbox__meta">
          <strong data-lb-title></strong>
          <span class="tnum" data-lb-count></span>
        </div>
        <button type="button" class="icon-btn" data-lb-close aria-label="${escapeHtml(t.closeModalLabel)}">${icon("xmark")}</button>
      </div>
      <div class="lightbox__stage" data-lb-stage>
        <button type="button" class="lightbox__nav lightbox__nav--prev" data-lb-prev aria-label="${isEn ? "Previous" : "上一张"}">${icon("chevron-left")}</button>
        <img class="lightbox__img" data-lb-img alt="" draggable="false">
        <button type="button" class="lightbox__nav lightbox__nav--next" data-lb-next aria-label="${isEn ? "Next" : "下一张"}">${icon("chevron-right")}</button>
      </div>
      <p class="lightbox__caption" data-lb-caption></p>
    </div>
  </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="${t.langCode}" data-theme="light" data-lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="theme-color" content="#FDFBF5">
  ${seoIndexMeta}
  <link rel="icon" type="image/png" href="/assets/favicon-32.png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="PetitMeow">
  <meta property="og:locale" content="${isEn ? "en_US" : "zh_CN"}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  ${noIndex ? "" : `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">`}
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}">
  ${initScript}
  <link rel="stylesheet" href="${escapeHtml(baseCssHref)}">
  ${pageCssHref ? `<link rel="stylesheet" href="${escapeHtml(pageCssHref)}">` : ""}
  ${extraHead}
</head>
<body class="${escapeHtml(pageClass)}">
  <a class="skip-link" href="#main">${escapeHtml(t.skipToContent)}</a>

  <header class="site-header" data-site-header>
    <div class="site-header__inner wrap">
      ${renderBrand({ t, homeHref, showSub: true, lazy: false, ariaLabel: t.brandName })}

      <nav class="site-nav" aria-label="${isEn ? "Main navigation" : "主导航"}">
        <a class="nav-link${activeNav === "download" ? " is-current" : ""}" href="${downloadHref}">${escapeHtml(t.navDownload)}</a>
        <a class="nav-link${activeNav === "guide" ? " is-current" : ""}" href="${guideHref}">${escapeHtml(t.navGuide)}</a>
        ${renderDocsMegaMenu(lang, release, meta, activeNav)}
        <a class="nav-link${activeNav === "changelog" ? " is-current" : ""}" href="${changelogHref}">${escapeHtml(t.navChangelog)}</a>
      </nav>

      <div class="header-actions">
        <button type="button" class="search-trigger" data-search-open aria-label="${escapeHtml(t.searchLabel)}">
          ${icon("search")}
          <span class="search-trigger__label">${escapeHtml(t.searchLabel)}</span>
          <kbd class="search-trigger__kbd">/</kbd>
        </button>
        <a class="star-pill" href="${REPO_URL}" target="_blank" rel="noopener noreferrer" aria-label="GitHub Stars" title="GitHub">
          ${icon("github")}
          <span class="star-pill__count tnum" data-gh-stars-prefix="★ ">★ ${starsDisplay}</span>
        </a>
        <a class="lang-btn" href="${escapeHtml(altPath)}" aria-label="${escapeHtml(t.switchLangLabel)}" title="${escapeHtml(t.switchLangLabel)}">
          ${escapeHtml(t.switchLang)}
        </a>
        <button type="button" class="icon-btn theme-btn" data-theme-toggle aria-label="${escapeHtml(t.themeToggleLabel)}" title="${escapeHtml(t.themeToggleLabel)}">
          <span class="theme-btn__sun">${icon("sun")}</span>
          <span class="theme-btn__moon">${icon("moon")}</span>
        </button>
        <button type="button" class="icon-btn mobile-menu-btn" data-drawer-open aria-label="${escapeHtml(t.menuOpenLabel)}" aria-expanded="false" aria-controls="mobile-drawer">
          ${icon("menu")}
        </button>
      </div>
    </div>
  </header>

  <div class="mobile-drawer" id="mobile-drawer" data-drawer hidden>
    <div class="mobile-drawer__backdrop" data-drawer-close></div>
    <div class="mobile-drawer__panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.navMenuLabel)}">
      <div class="mobile-drawer__head">
        ${renderBrand({ t, homeHref, showSub: false, lazy: true })}
        <button type="button" class="icon-btn" data-drawer-close aria-label="${escapeHtml(t.menuCloseLabel)}">
          ${icon("xmark")}
        </button>
      </div>
      <div class="mobile-drawer__body">
        <a class="drawer-link" href="${downloadHref}">${escapeHtml(t.navDownload)}</a>
        <a class="drawer-link" href="${guideHref}">${escapeHtml(t.navGuide)}</a>
        <a class="drawer-link" href="${docsHref}">${escapeHtml(t.navDocs)}</a>
        <div class="drawer-group">${mobileDocsLinks}</div>
        <div class="drawer-foot">
          <a class="btn-secondary" href="${escapeHtml(altPath)}">${icon("globe")}<span>${escapeHtml(t.switchLangLabel)}</span></a>
          <a class="btn-secondary" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${icon("github")}<span class="tnum" data-gh-stars-prefix="GitHub · ★ ">GitHub · ★ ${starsDisplay}</span></a>
        </div>
      </div>
    </div>
  </div>

  <main id="main">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div class="footer-brand">
          ${renderBrand({ t, homeHref, showSub: true, lazy: true })}
          <p class="footer-notice">${escapeHtml(t.footerNotice)}</p>
          <p class="footer-disclaimer">${escapeHtml(t.footerDisclaimer)}</p>
        </div>

        <div class="footer-col">
          <h3 class="footer-col__title">${escapeHtml(t.footerNavTitle)}</h3>
          <ul>
            <li><a href="${downloadHref}">${escapeHtml(t.navDownload)}</a></li>
            <li><a href="${guideHref}">${escapeHtml(t.navGuide)}</a></li>
            <li><a href="${docsHref}">${escapeHtml(t.navDocs)}</a></li>
            <li><a href="${changelogHref}">${escapeHtml(t.navChangelog)}</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h3 class="footer-col__title">${escapeHtml(t.footerDocsTitle)}</h3>
          <ul>${footerDocLinks}</ul>
        </div>

        <div class="footer-col">
          <h3 class="footer-col__title">${escapeHtml(t.footerCommunityTitle)}</h3>
          <ul>
            <li><a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub · <span class="tnum" data-gh-stars-prefix="★ ">★ ${starsDisplay}</span></a></li>
            <li><a href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer">GitHub Releases</a></li>
            <li><a href="${isEn ? MIRRORCHYAN_EN_URL : MIRRORCHYAN_ZH_URL}" target="_blank" rel="noopener noreferrer">${isEn ? "MirrorChyan Fast Download" : "Mirror酱高速下载"}</a></li>
            <li><a href="${ISSUES_URL}" target="_blank" rel="noopener noreferrer">GitHub Issues</a></li>
            <li>
              <button
                type="button"
                class="footer-copy-link tnum"
                data-copy-text="${QQ_COMMUNITY_GROUP}"
                data-copy-toast="${isEn ? `Copied Community QQ group: ${QQ_COMMUNITY_GROUP}` : `已复制用户交流群号：${QQ_COMMUNITY_GROUP}`}"
              >${isEn ? `Community QQ: ${QQ_COMMUNITY_GROUP}` : `官方交流群：${QQ_COMMUNITY_GROUP}`}</button>
            </li>
            <li>
              <button
                type="button"
                class="footer-copy-link tnum"
                data-copy-text="${QQ_DEV_GROUP}"
                data-copy-toast="${isEn ? `Copied Developer QQ group: ${QQ_DEV_GROUP} (GitHub verification required)` : `已复制开发群号：${QQ_DEV_GROUP}（入群需 GitHub 验证）`}"
              >${isEn ? `Dev QQ: ${QQ_DEV_GROUP} (GitHub verify)` : `官方开发群：${QQ_DEV_GROUP}（需 GitHub 验证）`}</button>
            </li>
            <li><a href="${contributorsHref}">${isEn ? "Contributors" : "贡献者名单"}</a></li>
            <li><a href="${REPO_URL}/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">AGPL-3.0-only License</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <p class="footer-meta">
          <span class="footer-meta__label">${escapeHtml(t.footerThanksLabel)}:</span>
          <a href="https://github.com/MaaXYZ/MaaFramework" target="_blank" rel="noopener noreferrer">MaaFramework</a> ·
          <a href="https://github.com/Aliothmoon/MaaFwApp" target="_blank" rel="noopener noreferrer">MaaFwApp</a> ·
          <a href="https://github.com/architect9331/MaaPetit" target="_blank" rel="noopener noreferrer">MaaPetit</a> ·
          <a href="https://github.com/RikkaApps/Shizuku" target="_blank" rel="noopener noreferrer">Shizuku</a> ·
          <a href="https://github.com/PaddlePaddle/PaddleOCR" target="_blank" rel="noopener noreferrer">PaddleOCR</a>
        </p>
        <p class="footer-meta">
          <span class="footer-meta__label">${escapeHtml(t.footerLinksLabel)}:</span>
          <a href="https://maa.plus/" target="_blank" rel="noopener noreferrer">MAA</a> ·
          <a href="https://maapetit.com/" target="_blank" rel="noopener noreferrer">MaaPetit</a> ·
          <a href="https://github.com/MaaEnd/MaaEnd" target="_blank" rel="noopener noreferrer">MaaEnd</a> ·
          <a href="https://github.com/MaaXYZ/MaaFramework" target="_blank" rel="noopener noreferrer">MaaFramework</a>
        </p>
      </div>
    </div>
  </footer>

  <div class="search-modal" id="search-modal" data-search-modal hidden>
    <div class="search-modal__backdrop" data-search-close></div>
    <div class="search-modal__dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.searchLabel)}">
      <div class="search-modal__input-row">
        <span class="search-modal__ico" aria-hidden="true">${icon("search")}</span>
        <input type="search" class="search-modal__input" data-search-input aria-label="${escapeHtml(t.searchLabel)}" placeholder="${escapeHtml(t.searchPlaceholder)}" autocomplete="off" spellcheck="false">
        <button type="button" class="icon-btn" data-search-close aria-label="${escapeHtml(t.closeModalLabel)}">${icon("xmark")}</button>
      </div>
      <div class="search-modal__chips" data-search-chips>
        <span class="search-modal__chips-label">${isEn ? "Popular:" : "热门检索："}</span>
        ${quickSearchChipsHtml}
      </div>
      <p class="search-modal__empty" data-search-empty>${escapeHtml(t.searchEmpty)}</p>
      <div class="search-modal__results" data-search-results role="listbox" aria-label="${escapeHtml(t.searchLabel)}" data-empty-text="${escapeHtml(t.searchEmpty)}" data-noresult-text="${escapeHtml(t.searchNoResult)}"></div>
      <div class="search-modal__foot">${escapeHtml(t.searchHint)}</div>
    </div>
  </div>
${lightboxHtml}

  <div class="toast" data-toast role="status" aria-live="polite"></div>

  <button type="button" class="btt-btn" data-back-to-top aria-label="${escapeHtml(t.backToTop)}" title="${escapeHtml(t.backToTop)}">
    <svg class="btt-btn__ring" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
      <circle class="btt-btn__track" cx="22" cy="22" r="20" fill="none" stroke-width="1.5"/>
      <circle class="btt-btn__progress" cx="22" cy="22" r="20" fill="none" stroke-width="1.5" stroke-dasharray="125.66" stroke-dashoffset="125.66"/>
    </svg>
    ${icon("arrow-up", "btt-btn__ico")}
  </button>

  <script src="${escapeHtml(appJsHref)}" defer></script>
</body>
</html>`;
}
