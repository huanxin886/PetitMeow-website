/**
 * 首页模板（L2 倾斜双机叠放卡组 + 12 列非对称治愈 Bento × C1 森系暖纸）：
 * - 极简通透 2 大区块（Hero 双机舞台 + 12 列治愈 Bento 功能拼图；三后端详表/安全细则移交 /guide/，贡献者墙专属 /docs/contributors/）；
 * - 全部插画与真机截图采用 8 位内容哈希 URL（immutable 强缓存，彻底根绝旧白底缓存）；
 * - 常驻可见的「预览 / 测试版通道」入口（固定双向水合契约：有更新预发布时直下 APK，无更新预发布时自动回退通道链接）。
 */

import {
  MIRRORCHYAN_EN_URL,
  MIRRORCHYAN_ZH_URL,
  QQ_COMMUNITY_GROUP,
  RELEASES_URL,
  countVisionModelPairs,
  formatBytes,
  getAppScreens,
  getDefaultDownloadMirror,
  getFeatureGroups,
  getOrderedDownloadMirrors,
  resolveDownloadLink,
  resolveMeta,
} from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";
import { renderArtFigure, renderPage, resolveArtUrl } from "./layout.mjs";

function resolveScreenUrl(file, assets) {
  return assets?.screens?.[file] || `/assets/screens/${file}`;
}

/**
 * 渲染 L2 右侧无框星轨悬浮手机舞台（主屏挺立 + 后屏 -5.5° 倾斜叠放 + 三层防抖透明底缇卡）。
 */
function renderL2PhoneStage(lang, screens, assets) {
  const isEn = lang === "en";
  const slots = ["center", "peek", "stack", "stack", "out"];

  const cardsHtml = screens
    .map((s, idx) => {
      const title = isEn ? s.enTitle : s.zhTitle;
      const caption = isEn ? s.enCaption : s.zhCaption;
      const isCenter = idx === 0;
      const isVisible = idx === 0 || idx === 1;
      const src = resolveScreenUrl(s.file, assets);
      const loadAttr = isCenter
        ? 'fetchpriority="high"'
        : isVisible
          ? ""
          : 'loading="lazy"';

      return `<article class="phone-card" id="phone-slide-${idx}" data-trip-card data-slot="${slots[idx]}" data-src="${escapeHtml(src)}" data-title="${escapeHtml(title)}" data-caption="${escapeHtml(caption)}" aria-hidden="${isVisible ? "false" : "true"}">
        <div class="phone-frame">
          <img class="phone-frame__img" src="${escapeHtml(src)}" alt="${escapeHtml(title)} — ${escapeHtml(caption)}" width="540" height="1102" decoding="async"${loadAttr ? ` ${loadAttr}` : ""}>
        </div>
      </article>`;
    })
    .join("");

  const tabsHtml = screens
    .map((s, idx) => {
      const title = isEn ? s.enTitle : s.zhTitle;
      const shortLabel = isEn ? s.enShort : s.zhShort;
      return `<button type="button" class="scene-tab${idx === 0 ? " is-active" : ""}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" aria-controls="phone-slide-${idx}" aria-label="${escapeHtml(title)}" data-trip-go="${idx}" tabindex="${idx === 0 ? "0" : "-1"}">${icon(s.icon)}<span class="scene-tab__label">${escapeHtml(shortLabel)}</span></button>`;
    })
    .join("");

  const phrases = isEn
    ? [
        "Leave today's chores to me~ ✨",
        "Fishing & woodcutting all lined up!",
        "Shizuku off-screen mode ready ✦",
        "Relax & enjoy the starlight~",
      ]
    : [
        "点我换一句鼓励话~ ✨",
        "今天份日常也交给我吧~ ✨",
        "钓鱼砍树赶海，我都记好啦！",
        "Shizuku 息屏挂机稳稳哒 ✦",
      ];

  return `<div class="l2-stage">
    <div class="triptych" data-triptych>
      <div class="triptych__world" data-trip-world>
        <div class="triptych__rig" data-trip-rig>
          ${cardsHtml}
        </div>
      </div>
      <button type="button" class="triptych__arrow triptych__arrow--prev" data-trip-prev aria-label="${isEn ? "Previous screenshot" : "上一张截图"}">${icon("chevron-left")}</button>
      <button type="button" class="triptych__arrow triptych__arrow--next" data-trip-next aria-label="${isEn ? "Next screenshot" : "下一张截图"}">${icon("chevron-right")}</button>
    </div>

    <div class="stage-controls">
      <div class="scene-tabs" role="tablist" aria-label="${isEn ? "Real app screenshots" : "真机截图场景切换"}">
        <span class="scene-tabs__thumb" data-trip-thumb aria-hidden="true"></span>
        ${tabsHtml}
      </div>
    </div>

    <div class="tika-stage-anchor" data-tika-widget data-tika-phrases="${escapeHtml(JSON.stringify(phrases))}">
      <div class="tika-bubble" data-tika-bubble aria-live="polite">${escapeHtml(phrases[0])}</div>
      <button type="button" class="tika-mascot-btn" data-tika-btn aria-label="${isEn ? "Say hi to Tika" : "点点缇卡切换互动短句"}">
        <span class="tika-hover">
          ${renderArtFigure("tika-hero.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika welcoming you to PetitMeow" : "粗蜡笔手绘缇卡托腮欢迎插画", "art-figure--stage-tika", { eager: true, assets })}
        </span>
      </button>
    </div>
  </div>`;
}

export function renderHomePage({ lang, release, meta = null, assets = null }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = resolveMeta(meta);
  const screens = getAppScreens(m);
  const latest = release?.latest;
  const pre =
    release?.latestPrerelease && release.latestPrerelease.tag !== latest?.tag
      ? release.latestPrerelease
      : null;
  const apk = latest?.apk;
  const apkX86 = latest?.apkX86_64;
  const apkUniversal = latest?.apkUniversal;
  const tag = latest?.tag || (m.version ? `v${m.version}` : "latest");
  const apkLink = resolveDownloadLink(apk?.url || RELEASES_URL, lang);
  const x86Link = resolveDownloadLink(apkX86?.url || `${prefix}/download/#abi-selection`, lang);
  const uniLink = resolveDownloadLink(apkUniversal?.url || `${prefix}/download/#abi-selection`, lang);
  const mirrorUrl = isEn ? MIRRORCHYAN_EN_URL : MIRRORCHYAN_ZH_URL;
  const apkSize = apk?.size ? formatBytes(apk.size) : "";
  const x86Size = apkX86?.size ? formatBytes(apkX86.size) : "";
  const uniSize = apkUniversal?.size ? formatBytes(apkUniversal.size) : "";
  const preApkLink = resolveDownloadLink(pre?.apk?.url || RELEASES_URL, lang);
  const preTag = pre?.tag || "";
  const preSize = pre?.apk?.size ? formatBytes(pre.apk.size) : "";
  const preMeta = preTag ? [preTag, preSize].filter(Boolean).join(" · ") : "";
  const previewFallbackHref = `${prefix}/download/#preview-channel`;
  const abiFallbackHref = `${prefix}/download/#abi-selection`;
  const previewLink = pre ? preApkLink : { href: previewFallbackHref, rawHref: "" };
  const preFallbackSize = isEn ? "Channel" : "查看";

  const defaultMirror = getDefaultDownloadMirror(lang);
  const mirrorPillsHtml = getOrderedDownloadMirrors(lang)
    .map((node) => {
      const active = node.id === defaultMirror;
      const label = isEn ? node.enLabel : node.zhLabel;
      return `<button type="button" class="dl-mirror-pill${active ? " is-active" : ""}" data-dl-mirror="${node.id}" aria-pressed="${active ? "true" : "false"}">${escapeHtml(label)}</button>`;
    })
    .join("");

  const pageTitle = isEn
    ? "PetitMeow — Cozy Open-Source Android Companion for Petit Planet"
    : "星布喵 PetitMeow — 《星布谷地》Android 开源纯视觉自动化客户端";
  const pageDesc = isEn
    ? `Cozy open-source pure-vision Android companion for Petit Planet: 720P Shizuku virtual display, ${m.taskCount} tasks, ${m.presetCount} presets, island mapping, and AGPL-3.0 freedom.`
    : `面向《星布谷地》的独立开源纯视觉 Android 助手：Shizuku 720P 后台虚拟屏、${m.taskCount} 项任务、${m.presetCount} 套一键预设、全岛建图与 AGPL-3.0 永久免费。`;

  const visionPairs = countVisionModelPairs(m);
  const featureGroups = getFeatureGroups(m, lang);

  // 4 项统一量词 KPI
  const kpiStats = isEn
    ? [
        { val: String(m.taskCount), label: "Automation Tasks" },
        { val: String(m.presetCount), label: "1-Tap Presets" },
        { val: `${visionPairs}×2`, label: "ONNX Models" },
        { val: String(m.mcpToolCount), label: "Local MCP Tools" },
      ]
    : [
        { val: `${m.taskCount} 项`, label: "自动化任务" },
        { val: `${m.presetCount} 套`, label: "一键预设" },
        { val: `${visionPairs} 组`, label: "双精度模型" },
        { val: `${m.mcpToolCount} 项`, label: "本地 MCP" },
      ];

  const kpiHtml = kpiStats
    .map(
      (item) =>
        `<div class="l2-stat"><div class="l2-stat__val tnum">${escapeHtml(item.val)}</div><div class="l2-stat__label">${escapeHtml(item.label)}</div></div>`,
    )
    .join("");

  const groupCountMap = Object.fromEntries(featureGroups.map((g) => [g.id, g.count]));

  const allGroupsHtml = featureGroups
    .map(
      (g) =>
        `<article class="cap-card">
          <div class="cap-card__head">
            <span class="pastel-icon pastel-icon--${g.tint}">${icon(g.icon)}</span>
            <div>
              <h3>${escapeHtml(g.title)}</h3>
              <span class="cap-card__count tnum" data-group-task-count="${g.count}">${isEn ? `${g.count} tasks` : `${g.count} 项任务`}</span>
            </div>
          </div>
          <p class="cap-card__desc">${escapeHtml(g.desc)}</p>
        </article>`,
    )
    .join("");

  const archSpecs = isEn
    ? [
        { k: "Engine Core", v: "MaaFramework v6.0.0 · In-Process Zero-TCP C++20 Agent" },
        { k: "1-Frame Calib", v: `${m.pointCount} anchor points + ${m.roiCount} ROIs · persistent overrides/` },
        { k: "Safeguards", v: "RAII TouchGuard · 300ms dual-volume stop · dual opt-in privacy" },
        { k: "Hot Updates", v: "Ed25519 + SHA-256 dual-layer resource & model hotfixes" },
      ]
    : [
        { k: "核心引擎", v: "MaaFramework v6.0.0 · 进程内零 TCP C++20 Agent" },
        { k: "单帧四角校准", v: `${m.pointCount} 点位 + ${m.roiCount} ROI · overrides/ 升级零丢失` },
        { k: "护机与隐私", v: "RAII 防卡键 · 双音量 300ms 急停 · 遥测默认双重关闭" },
        { k: "双层验签热更", v: "Ed25519 + SHA-256 校验，支持资源与模型增量热更" },
      ];

  const archSpecsHtml = archSpecs
    .map(
      (item) =>
        `<div class="arch-item"><strong>${escapeHtml(item.k)}</strong><span>${escapeHtml(item.v)}</span></div>`,
    )
    .join("");

  const preloadHomeScreen = resolveScreenUrl("app-home.webp", assets);
  const preloadTikaHero = resolveArtUrl("tika-hero.webp", assets);
  const settingsScreenUrl = resolveScreenUrl("app-settings.webp", assets);

  const extraHead = [
    `<link rel="preload" as="image" href="${escapeHtml(preloadHomeScreen)}" fetchpriority="high">`,
    `<link rel="preload" as="image" href="${escapeHtml(preloadTikaHero)}">`,
  ].join("\n  ");

  const bodyHtml = `
    <section class="hero-l2">
      <div class="wrap hero-l2__grid">
        <div class="hero-l2__copy">
          <div class="hero-kicker">
            ${icon("sparkle", "hero-kicker__star")}
            <span>${escapeHtml(isEn ? "Petit Planet · Open-Source Android Companion · " : "《星布谷地》Android 开源纯视觉助手 · ")}<span data-release-latest-tag>${escapeHtml(tag)}</span></span>
          </div>

          <h1 class="hero-title">
            <span>${isEn ? "PetitMeow" : "星布喵"}</span>
            <span class="hero-title__pill">${isEn ? "Cozy Vision" : "PetitMeow"}</span>
          </h1>

          <p class="hero-sub">${isEn ? "Leave daily chores to Tika and PetitMeow — off-screen Shizuku virtual display on Android, AGPL-3.0 free forever." : "把琐碎日常交给缇卡和星布喵，免电脑 Shizuku 息屏挂机，安心享受种田、钓鱼与星光。"}</p>

          <div class="hero-actions">
            <div class="split-dl" data-split-dl>
              <a class="split-dl__main" href="${escapeHtml(apkLink.href)}"${apkLink.rawHref ? ` data-raw-href="${escapeHtml(apkLink.rawHref)}"` : ""} data-release-apk-link data-release-arch-link="arm64-v8a">
                ${icon("download")}
                <span class="split-dl__label">${isEn ? "Download Android APK" : "下载 Android APK"}</span>
                <span class="split-dl__meta tnum" data-release-apk-size>${escapeHtml(apkSize || tag)}</span>
              </a>
              <button type="button" class="split-dl__caret" data-split-dl-trigger aria-haspopup="menu" aria-expanded="false" aria-controls="hero-abi-menu" aria-label="${isEn ? "More architectures & Preview channel" : "选择架构或预览版通道"}">
                ${icon("chevron-down")}
              </button>
              <div class="split-dl__menu" id="hero-abi-menu" data-split-dl-menu role="menu" hidden>
                <div class="dl-mirror-bar dl-mirror-bar--compact" data-dl-mirror-bar role="group" aria-label="${isEn ? "Download mirror" : "切换下载线路"}">
                  <span class="dl-mirror-bar__label">${isEn ? "Route" : "下载线路"}</span>
                  <div class="dl-mirror-bar__pills">${mirrorPillsHtml}</div>
                </div>
                <a class="split-dl__item" role="menuitem" href="${escapeHtml(apkLink.href)}"${apkLink.rawHref ? ` data-raw-href="${escapeHtml(apkLink.rawHref)}"` : ""} data-release-arch-link="arm64-v8a">
                  <span><strong>arm64-v8a</strong> <span class="pastel-tag pastel-tag--sky">${isEn ? "Phones" : "手机首选"}</span></span>
                  <span class="tnum split-dl__sz" data-release-arch-btn-meta="arm64-v8a">${escapeHtml(apkSize)}</span>
                </a>
                <a class="split-dl__item" role="menuitem" href="${escapeHtml(x86Link.href)}"${x86Link.rawHref ? ` data-raw-href="${escapeHtml(x86Link.rawHref)}"` : ""} data-release-arch-link="x86_64" data-fallback-href="${abiFallbackHref}">
                  <span><strong>x86_64</strong> <span class="pastel-tag pastel-tag--butter">${isEn ? "Emulators" : "模拟器"}</span></span>
                  <span class="tnum split-dl__sz" data-release-arch-btn-meta="x86_64">${escapeHtml(x86Size)}</span>
                </a>
                <a class="split-dl__item" role="menuitem" href="${escapeHtml(uniLink.href)}"${uniLink.rawHref ? ` data-raw-href="${escapeHtml(uniLink.rawHref)}"` : ""} data-release-arch-link="universal" data-fallback-href="${abiFallbackHref}">
                  <span><strong>universal</strong> <span class="pastel-tag pastel-tag--blush">${isEn ? "All-in-One" : "通用兼容"}</span></span>
                  <span class="tnum split-dl__sz" data-release-arch-btn-meta="universal">${escapeHtml(uniSize)}</span>
                </a>
                <a class="split-dl__item split-dl__pre" role="menuitem" href="${escapeHtml(previewLink.href)}"${previewLink.rawHref ? ` data-raw-href="${escapeHtml(previewLink.rawHref)}"` : ""} data-release-split-pre-link data-fallback-href="${previewFallbackHref}">
                  <span><strong>${isEn ? "Beta / Preview" : "预览 / 测试版通道"}</strong> <span class="pastel-tag pastel-tag--butter" data-release-split-pre-tag data-fallback-tag="Beta">${escapeHtml(preTag || "Beta")}</span></span>
                  <span class="tnum split-dl__sz" data-release-split-pre-size data-fallback-size="${preFallbackSize}">${escapeHtml(preSize || preFallbackSize)}</span>
                </a>
                <a class="split-dl__foot" role="menuitem" href="${prefix}/download/">
                  <span>${isEn ? "Compare 3-ABI & Checksums" : "查看 3-ABI 选包与校验指南"}</span>
                  ${icon("arrow-right")}
                </a>
              </div>
            </div>

            <a class="btn-secondary hero-guide-btn" href="${prefix}/guide/">
              ${icon("compass")}
              <span>${isEn ? "3-Min Quick Guide" : "3 分钟快速上手"}</span>
            </a>
          </div>

          <div class="hero-helper-row">
            <a class="helper-pill helper-pill--honey" href="${mirrorUrl}" target="_blank" rel="noopener noreferrer">
              ${icon("flash")}
              <span>${isEn ? "MirrorChyan CDN" : "国内高速 Mirror酱"}</span>
              ${icon("arrow-up-right")}
            </a>
            <a class="helper-link" href="${previewFallbackHref}">
              ${icon("flask")}
              <span>${isEn ? "Preview / Beta" : "预览版通道"}</span>
            </a>
            <button
              type="button"
              class="helper-link tnum"
              data-copy-text="${QQ_COMMUNITY_GROUP}"
              data-copy-toast="${isEn ? `Copied Community QQ group: ${QQ_COMMUNITY_GROUP}` : `已复制官方交流群号：${QQ_COMMUNITY_GROUP}`}"
            >
              ${icon("message-circle")}
              <span class="copy-label">${isEn ? `QQ ${QQ_COMMUNITY_GROUP}` : `交流群 ${QQ_COMMUNITY_GROUP}`}</span>
            </button>
            <span class="helper-muted">${isEn ? "AGPL-3.0 Free" : "AGPL-3.0 免费"}</span>
          </div>

          <div class="release-pre-note" data-release-pre-wrap${pre ? "" : " hidden"}>
            ${icon("flask")}
            <span>${isEn ? "Newer Beta:" : "测试通道最新："}</span>
            <a class="text-link tnum" href="${escapeHtml(preApkLink.href)}"${preApkLink.rawHref ? ` data-raw-href="${escapeHtml(preApkLink.rawHref)}"` : ""} data-release-pre-link>
              <span data-release-pre-meta>${escapeHtml(preMeta)}</span>
              ${icon("download")}
            </a>
            <span aria-hidden="true">·</span>
            <a class="text-link" href="${escapeHtml(pre?.htmlUrl || RELEASES_URL)}" target="_blank" rel="noopener noreferrer" data-release-pre-page>${isEn ? "Notes" : "说明"}${icon("arrow-up-right")}</a>
          </div>

          <div class="l2-stats">${kpiHtml}</div>
        </div>

        ${renderL2PhoneStage(lang, screens, assets)}
      </div>
      <a class="hero-scroll-cue" href="#features" data-scroll-cue>
        <span class="scroll-cue__dot" aria-hidden="true"></span>
        <span>${isEn ? "Explore features" : "向下探索功能拼图"}</span>
        <span class="scroll-cue__chevrons" aria-hidden="true">${icon("chevron-down")}${icon("chevron-down")}</span>
      </a>
      <div class="hero-waves" aria-hidden="true">
        <div class="hero-wave hero-wave--back">
          <svg class="hero-wave__svg" viewBox="0 0 2880 96" preserveAspectRatio="none">
            <path class="hero-wave__fill" d="M0 44 C180 12 540 12 720 44 C900 76 1260 76 1440 44 C1620 12 1980 12 2160 44 C2340 76 2700 76 2880 44 L2880 96 L0 96 Z"/>
          </svg>
        </div>
        <div class="hero-wave hero-wave--mid">
          <svg class="hero-wave__svg" viewBox="0 0 2880 96" preserveAspectRatio="none">
            <path class="hero-wave__fill" d="M0 52 C180 80 540 80 720 52 C900 24 1260 24 1440 52 C1620 80 1980 80 2160 52 C2340 24 2700 24 2880 52 L2880 96 L0 96 Z"/>
          </svg>
        </div>
        <div class="hero-wave hero-wave--front">
          <svg class="hero-wave__svg" viewBox="0 0 2880 96" preserveAspectRatio="none">
            <path class="hero-wave__fill" d="M0 58 C180 34 540 34 720 58 C900 82 1260 82 1440 58 C1620 34 1980 34 2160 58 C2340 82 2700 82 2880 58 L2880 96 L0 96 Z"/>
            <path class="hero-wave__crest" d="M0 58 C180 34 540 34 720 58 C900 82 1260 82 1440 58 C1620 34 1980 34 2160 58 C2340 82 2700 82 2880 58"/>
          </svg>
        </div>
      </div>
    </section>

    <section class="section section--tinted" id="features">
      <div class="wrap">
        <div class="bento-head" data-reveal>
          <div class="section-head">
            <div class="section-kicker">${isEn ? `Core Capabilities · ${m.groupCount} Groups / ${m.taskCount} Tasks` : `核心能力拼图 · ${m.groupCount} 大分组 ${m.taskCount} 项任务`}</div>
            <h2 class="section-title">${isEn ? "Cozy Automation Built Around Your Daily Play" : "一目了然的治愈功能拼图"}</h2>
          </div>
          <a class="text-link" href="${prefix}/docs/manual/">${isEn ? "Full User Manual" : "查阅完整用户手册"}${icon("arrow-right")}</a>
        </div>

        <div class="bento-grid">
          <article class="bento-card bento-span-7" data-reveal style="--stagger-i:0">
            <div class="bento-card__surface bento-card--leaf">
              <div class="bento-card__copy">
                <span class="pastel-tag pastel-tag--sky">${isEn ? `Flagship · ${groupCountMap.periodic || 5} Fishing Scenes` : `旗舰核心 · ${groupCountMap.periodic || 5} 场景钓鱼`}</span>
                <h3 class="bento-card__title">${isEn ? "5-Scene Auto Fishing & 30 Hz Bite Hook" : "全能自动钓鱼 & 30 Hz 极速提竿"}</h3>
                <p class="bento-card__desc">${isEn ? "Fixed, coastal, river, pond & bazaar bridge fishing with audio bite fusion, auto-cooking recovery & UID-masked catch album." : "覆盖定点、海岸、河道、鱼塘与星空街市绕桥；支持敲击音效混音提竿、缺体力自动做菜与炫彩自动截存。"}</p>
                <div class="bento-chips">
                  <span class="bento-chip">${isEn ? "5 Cast Strategies" : "5 套抛竿策略"}</span>
                  <span class="bento-chip tnum">${isEn ? `${visionPairs} ONNX Pairs` : `${visionPairs} 组双精度模型`}</span>
                  <span class="bento-chip">${isEn ? "UID Masking" : "UID 自动遮黑"}</span>
                </div>
              </div>
              <div class="bento-card__media">
                <div class="mini-phone">
                  <img src="${escapeHtml(settingsScreenUrl)}" alt="${isEn ? "Settings & model options preview" : "设置与视觉模型选项实机画面"}" width="540" height="1102" loading="lazy" decoding="async">
                </div>
              </div>
            </div>
          </article>

          <article class="bento-card bento-span-5" data-reveal style="--stagger-i:1">
            <div class="bento-card__surface bento-card--honey">
              <div class="bento-card__top">
                <span class="pastel-tag pastel-tag--butter">${isEn ? "Daily & Workbenches" : "日常 & 离线工作台"}</span>
                ${renderArtFigure("tika-mascot.webp", isEn ? "Tika waving with an avocado" : "粗蜡笔手绘缇卡抱牛油果挥手", "art-figure--bento", { assets })}
              </div>
              <h3 class="bento-card__title">${isEn ? "Daily Routine + Hybrid Flower & Recipe Tools" : "日常一条龙 + 杂交花 / 食谱工作台"}</h3>
              <p class="bento-card__desc">${isEn ? `${groupCountMap.routine || 13} daily tasks with zero paid-tap risk; built-in flower solver, recipe calculator & multi-account catch ledger.` : `${groupCountMap.routine || 13} 项日常领奖严防误触付费项；内置杂交花排布求解、菜谱售价试算与多账号渔获账本。`}</p>
              <div class="bento-chips">
                <span class="bento-chip">${isEn ? "17 Neighbors" : "17 位友邻对话"}</span>
                <span class="bento-chip">${isEn ? "ZIP Backup" : "全量 ZIP 备份"}</span>
                <span class="bento-chip">${isEn ? "24 Rhythm Charts" : "24 首节奏谱面"}</span>
              </div>
            </div>
          </article>

          <article class="bento-card bento-span-5" data-reveal style="--stagger-i:2">
            <div class="bento-card__surface bento-card--blush">
              <div class="bento-card__top">
                <span class="pastel-tag pastel-tag--blush">${isEn ? "Gathering & Minimap" : "采集与全岛建图"}</span>
                ${renderArtFigure("tika-guide.webp", isEn ? "Tika reading an island guide" : "粗蜡笔手绘缇卡翻阅地图引导", "art-figure--bento", { assets })}
              </div>
              <h3 class="bento-card__title">${isEn ? "White-Line Woodcutting, Beachcombing & Minimap" : "白线砍树、双道赶海与悬浮小地图"}</h3>
              <p class="bento-card__desc">${isEn ? "Low-angle orchard chopping & flower picking, snowball-safe beachcombing with tongs, plus interactive FloatingX island panorama editor." : "沿白线低视角摇果砍树与采花、防涉水屏蔽雪球赶海，支持全岛全景建图与透明悬浮小地图编辑。"}</p>
              <div class="bento-chips">
                <span class="bento-chip">${isEn ? "Low-Angle Chopping" : "低视角白线砍树"}</span>
                <span class="bento-chip">${isEn ? "Snowball-Safe" : "防涉水雪球"}</span>
                <span class="bento-chip">${isEn ? "Floating Minimap" : "悬浮小地图"}</span>
              </div>
            </div>
          </article>

          <article class="bento-card bento-span-7" data-reveal style="--stagger-i:3">
            <div class="bento-card__surface bento-card--split">
              <div class="bento-card__copy">
                <span class="pastel-tag pastel-tag--neutral">${isEn ? `3 Backends · 5 Remote Bots · ${m.mcpToolCount} MCP` : `三后端 · 5 端 Bot 远控 · ${m.mcpToolCount} 项 MCP`}</span>
                <h3 class="bento-card__title">${isEn ? "Off-Screen Virtual Display, Hardware Stop & Remote Bots" : "Shizuku 息屏挂机、硬件急停与多端远程控制"}</h3>
                <p class="bento-card__desc">${isEn ? "Run off-screen via Shizuku or Root (plus Accessibility fallback) with 1-frame calibration, 300ms dual-volume stop, dual opt-in privacy & opt-in QQ / Telegram / WeChat Bot commands." : "支持 Shizuku / Root 后台虚拟屏与无障碍模式；具备单帧四角校准、双音量 300ms 硬件急停、默认零遥测与 5 端 Bot 双向指令。"}</p>
                <a class="text-link bento-card__link" href="${prefix}/guide/#backend-wizard">${isEn ? "Compare 3 Backends & Setup Wizard" : "对比三后端与交互式配置向导"}${icon("arrow-right")}</a>
              </div>
              <dl class="bento-specs">
                <div class="bento-spec">
                  <dt>${isEn ? "Shizuku 720P Off-Screen" : "Shizuku 720P 息屏"}</dt>
                  <dd>${isEn ? "Wireless debugging virtual display, zero PC needed" : "本机无线调试独立虚拟屏，息屏切后台照常挂机"}</dd>
                </div>
                <div class="bento-spec">
                  <dt>${isEn ? "Root & Accessibility" : "Root 虚拟屏 + 无障碍兜底"}</dt>
                  <dd>${isEn ? "Root 720P/1080P or zero-privilege foreground fallback" : "支持 Root 高清虚拟屏，不便提权亦可无障碍直跑"}</dd>
                </div>
                <div class="bento-spec">
                  <dt>${isEn ? "300ms Stop & 5 Bots" : "双音量 300ms 急停 & 5 端 Bot"}</dt>
                  <dd>${isEn ? "RAII TouchGuard + opt-in QQ / TG / Discord / KOOK / WeChat" : "RAII 防卡键 + 可选 QQ / TG / Discord / KOOK / 微信远控"}</dd>
                </div>
              </dl>
            </div>
          </article>
        </div>

        <details class="bento-more-details" id="capabilities">
          <summary class="bento-more-details__summary">
            ${icon("layers")}
            <span>${escapeHtml(isEn ? `Inspect all ${m.groupCount} task groups (${m.taskCount} tasks) & 4-layer engine specs` : `展开查看全部 ${m.groupCount} 大分组（${m.taskCount} 项任务）与引擎安全规格`)}</span>
            ${icon("chevron-down", "bento-more-details__chev")}
          </summary>
          <div class="bento-more-details__body">
            <div class="cap-grid">${allGroupsHtml}</div>
            <div class="arch-strip">${archSpecsHtml}</div>
          </div>
        </details>
      </div>
    </section>
  `;

  return renderPage({
    lang,
    title: pageTitle,
    description: pageDesc,
    canonicalPath: isEn ? "/en/" : "/",
    activeNav: "home",
    bodyHtml,
    pageClass: "page-home",
    pageCssKey: "home",
    release,
    meta: m,
    assets,
    extraHead,
    hasLightbox: true,
  });
}
