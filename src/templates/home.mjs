/**
 * 首页模板（L2 左文右机双栏 + 非对称治愈 Bento 拼图 × C1 缇卡森系暖纸）：
 * - 首屏黄金 55:45 双栏：左侧温暖承诺 + Split Pill 架构下拉主钮 + 3 分钟上手 + 轻辅助行 + 4 项统一量词 KPI；
 * - 右侧暖燕麦点阵画板舞台：5 张真机实拍竖屏交互切屏（默认 app-home 零黑框，点击放大高清灯箱）+ 透明底「缇卡」可点击互动对话气泡；
 * - 下屏 `#features`：12 列非对称治愈 Bento 拼图 + 8 大分组完整 48 项任务守恒卡 + 4 条架构亮点；
 * - 精简展示前 24 位活跃贡献者头像（完整 74 位直达 /docs/contributors/），降低首页 HTML 与外部请求开销。
 */

import {
  BACKENDS,
  DEFAULT_UPSTREAM_META,
  MIRRORCHYAN_EN_URL,
  MIRRORCHYAN_ZH_URL,
  QQ_COMMUNITY_GROUP,
  QQ_DEV_GROUP,
  RELEASES_URL,
  buildPresets,
  countVisionModelPairs,
  formatBytes,
  formatDate,
  getAppScreens,
  getFeatureGroups,
} from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml, renderContributorsWallHtml } from "../../scripts/lib/markdown.mjs";
import { renderArtFigure, renderPage } from "./layout.mjs";

/**
 * 渲染 L2 右侧暖燕麦点阵手机舞台（5 张真机交互切屏 + 透明底可点击互动缇卡）。
 */
function renderL2PhoneStage(lang, screens) {
  const isEn = lang === "en";
  const slots = ["center", "peek", "stack", "stack", "out"];

  const cardsHtml = screens
    .map((s, idx) => {
      const title = isEn ? s.enTitle : s.zhTitle;
      const caption = isEn ? s.enCaption : s.zhCaption;
      const isCenter = idx === 0;
      const isVisible = idx === 0 || idx === 1;
      const src = `/assets/screens/${s.file}`;
      const loadAttr = isCenter
        ? 'fetchpriority="high"'
        : isVisible
          ? ""
          : 'loading="lazy"';

      return `<article class="phone-card" data-trip-card data-index="${idx}" data-slot="${slots[idx]}" data-src="${src}" data-title="${escapeHtml(title)}" data-caption="${escapeHtml(caption)}" aria-hidden="${isVisible ? "false" : "true"}">
        <div class="phone-frame">
          <img class="phone-frame__img" src="${src}" alt="${escapeHtml(title)} — ${escapeHtml(caption)}" width="540" height="1102" decoding="async"${loadAttr ? ` ${loadAttr}` : ""}>
        </div>
      </article>`;
    })
    .join("");

  const dotsHtml = screens
    .map((s, idx) => {
      const title = isEn ? s.enTitle : s.zhTitle;
      return `<button type="button" class="trip-dot${idx === 0 ? " is-active" : ""}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" aria-label="${escapeHtml(title)}" data-trip-go="${idx}" tabindex="${idx === 0 ? "0" : "-1"}"></button>`;
    })
    .join("");

  const firstTitle = isEn ? screens[0].enTitle : screens[0].zhTitle;
  const firstCaption = isEn ? screens[0].enCaption : screens[0].zhCaption;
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
    <span class="stage-sparkle stage-sparkle--tl" aria-hidden="true">${icon("sparkle")}</span>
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
      <div class="trip-bar">
        <button type="button" class="trip-bar__nav" data-trip-prev aria-label="${isEn ? "Previous screenshot" : "上一张截图"}">${icon("chevron-left")}</button>
        <div class="trip-dots" role="tablist" aria-label="${isEn ? "Real app screenshots" : "真机截图切换"}">${dotsHtml}</div>
        <button type="button" class="trip-bar__nav" data-trip-next aria-label="${isEn ? "Next screenshot" : "下一张截图"}">${icon("chevron-right")}</button>
        <button type="button" class="stage-zoom-pill" data-phone-zoom aria-label="${isEn ? "Zoom current screenshot" : "放大查看当前真机截图"}">
          ${icon("maximize")}
          <span>${isEn ? "Zoom" : "放大查看"}</span>
        </button>
      </div>
      <div class="trip-meta">
        <strong data-trip-title>${escapeHtml(firstTitle)}</strong>
        <span class="tnum trip-meta__count" data-trip-count>1 / ${screens.length}</span>
      </div>
      <span class="trip-meta__cap" data-trip-caption>${escapeHtml(firstCaption)}</span>
    </div>

    <div class="tika-stage-anchor" data-tika-widget data-tika-phrases="${escapeHtml(JSON.stringify(phrases))}">
      <div class="tika-bubble" data-tika-bubble aria-live="polite">${escapeHtml(phrases[0])}</div>
      <button type="button" class="tika-mascot-btn" data-tika-btn aria-label="${isEn ? "Say hi to Tika" : "点点缇卡切换互动短句"}">
        ${renderArtFigure("tika-hero.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika welcoming you to PetitMeow" : "粗蜡笔手绘缇卡托腮欢迎插画", "art-figure--stage-tika", { eager: true })}
      </button>
    </div>
  </div>`;
}

export function renderHomePage({ lang, release, meta = null, spriteSvg = "", assets = null }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = meta && typeof meta === "object" ? { ...DEFAULT_UPSTREAM_META, ...meta } : DEFAULT_UPSTREAM_META;
  const screens = getAppScreens(m);
  const presets = buildPresets(m);
  const latest = release?.latest;
  const pre =
    release?.latestPrerelease && release.latestPrerelease.tag !== latest?.tag
      ? release.latestPrerelease
      : null;
  const apk = latest?.apk;
  const apkX86 = latest?.apkX86_64;
  const apkUniversal = latest?.apkUniversal;
  const tag = latest?.tag || (m.version ? `v${m.version}` : "latest");
  const apkUrl = apk?.url || RELEASES_URL;
  const mirrorUrl = isEn ? MIRRORCHYAN_EN_URL : MIRRORCHYAN_ZH_URL;
  const apkSize = apk?.size ? formatBytes(apk.size) : "";
  const x86Size = apkX86?.size ? formatBytes(apkX86.size) : "";
  const uniSize = apkUniversal?.size ? formatBytes(apkUniversal.size) : "";
  const pubDate = formatDate(latest?.publishedAt);
  const preApkUrl = pre?.apk?.url || RELEASES_URL;
  const preTag = pre?.tag || "";
  const preSize = pre?.apk?.size ? formatBytes(pre.apk.size) : "";
  const preMeta = preTag ? [preTag, preSize].filter(Boolean).join(" · ") : "";

  const pageTitle = isEn
    ? "PetitMeow — Cozy Open-Source Android Companion for Petit Planet"
    : "星布喵 PetitMeow — 《星布谷地》Android 开源纯视觉自动化客户端";
  const pageDesc = isEn
    ? `Cozy open-source pure-vision Android companion for Petit Planet: 720P Shizuku virtual display, ${m.taskCount} tasks, ${m.presetCount} presets, island mapping, and AGPL-3.0 freedom.`
    : `面向《星布谷地》的独立开源纯视觉 Android 助手：Shizuku 720P 后台虚拟屏、${m.taskCount} 项任务、${m.presetCount} 套一键预设、全岛建图与 AGPL-3.0 永久免费。`;

  const visionPairs = countVisionModelPairs(m);
  const featureGroups = getFeatureGroups(m, lang);

  // 4 项统一量词 KPI（均带明确单位，消除量词视觉落差）
  const kpiStats = isEn
    ? [
        { val: String(m.taskCount), label: "Automation Tasks" },
        { val: String(m.presetCount), label: "1-Tap Presets" },
        { val: `${visionPairs}×2`, label: "ONNX Vision Models" },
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
      (g, idx) =>
        `<article class="cap-card" data-reveal style="--stagger-i:${idx}">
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
        { k: "4-Layer Arch", v: "petit_common → perception → services → tasks (zero upward deps)" },
        { k: "Low-Heat Inference", v: "ARM64 NEON + 90s Idle ORT Reaper + NNAPI auto-fallback" },
        { k: "Verified Updates", v: "Ed25519 + SHA-256 dual-layer resource & model hotfixes" },
      ]
    : [
        { k: "核心引擎", v: "MaaFramework v6.0.0 · 进程内零 TCP C++20 Native Agent" },
        { k: "四层正交架构", v: "petit_common → perception → services → tasks 单向零耦合" },
        { k: "低发热本地推理", v: "ARM64 NEON + 90 秒空闲 ORT 回收 + NNAPI 硬件加速自动熔断" },
        { k: "双层验签热更", v: "Ed25519 签名 + SHA-256 校验，支持资源与分模块模型热更新" },
      ];

  const archSpecsHtml = archSpecs
    .map(
      (item) =>
        `<div class="arch-item"><strong>${escapeHtml(item.k)}</strong><span>${escapeHtml(item.v)}</span></div>`,
    )
    .join("");

  const backendRows = BACKENDS.map((b) => {
    const name = isEn ? b.enName : b.zhName;
    const tagText = isEn ? b.enTag : b.zhTag;
    return `<tr>
      <td class="col-key"><strong>${escapeHtml(name)}</strong>${b.recommended ? ` <span class="pastel-tag pastel-tag--sky">${escapeHtml(tagText)}</span>` : ""}</td>
      <td>${escapeHtml(isEn ? b.enPrivilege : b.zhPrivilege)}</td>
      <td>${escapeHtml(isEn ? b.enDisplay : b.zhDisplay)}</td>
      <td class="tnum">${escapeHtml(isEn ? b.enTouch : b.zhTouch)}</td>
    </tr>`;
  }).join("");

  const presetTabs = presets
    .map((p, idx) => {
      const name = isEn ? p.enName : p.zhName;
      return `<button type="button" class="preset-tab${idx === 0 ? " is-active" : ""}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" data-preset-tab="${escapeHtml(p.id)}"><span class="preset-tab__id tnum">${escapeHtml(p.id)}</span><span class="preset-tab__name">${escapeHtml(name)}</span></button>`;
    })
    .join("");

  const presetPanels = presets
    .map((p, idx) => {
      const name = isEn ? p.enName : p.zhName;
      const summary = isEn ? p.enSummary : p.zhSummary;
      const params = isEn ? p.enParams : p.zhParams;
      const guardrail = isEn ? p.enGuardrail : p.zhGuardrail;
      const chain = p.tasks
        .map((task) => `<code class="task-token">${escapeHtml(task)}</code>`)
        .join('<span class="task-arrow" aria-hidden="true">→</span>');
      return `<div class="preset-detail" role="tabpanel" data-preset-panel="${escapeHtml(p.id)}"${idx === 0 ? "" : " hidden"}>
        <h3 class="preset-detail__title">${escapeHtml(name)}</h3>
        <p class="preset-detail__summary">${escapeHtml(summary)}</p>
        <div class="preset-detail__group">
          <div class="detail-label">${isEn ? "Task Pipeline" : "编排任务链"}</div>
          <div class="task-chain">${chain}</div>
        </div>
        <div class="preset-detail__cols">
          <div>
            <div class="detail-label">${isEn ? "Default Parameters" : "默认参数与能力"}</div>
            <p class="detail-text">${escapeHtml(params)}</p>
          </div>
          <div>
            <div class="detail-label">${isEn ? "Safety Guardrails" : "防呆与安全护栏"}</div>
            <p class="detail-text">${escapeHtml(guardrail)}</p>
          </div>
        </div>
      </div>`;
    })
    .join("");

  const safetyItems = isEn
    ? [
        { icon: "sliders", tint: "sky", title: "1-Frame 4-Corner Auto Calibration", desc: `${m.pointCount} anchor points + ${m.roiCount} ROIs with MatchHeight 9-slice anchoring. Custom tweaks persist in overrides/ across every APK upgrade.` },
        { icon: "volume-high", tint: "butter", title: "RAII TouchGuard, 300ms Emergency Stop & Pure Vision", desc: "Pure local vision with zero memory injection; RAII TouchGuard prevents stuck inputs on exit, and holding both volume keys for 300ms halts immediately." },
        { icon: "shield-lock", tint: "blush", title: "Dual Opt-In Zero-Default Privacy", desc: "Both crash telemetry and error snapshots default to OFF with zero outbound data. Even when explicitly enabled, bottom-right game UID is masked before JPEG ≤250 KiB." },
        { icon: "terminal-square", tint: "sky", title: `Local MCP (${m.mcpToolCount} Tools) & BYOK AI`, desc: `Both disabled by default and fully decoupled. Streamable HTTP MCP (${m.mcpToolCount} tools + ${m.mcpResourceCount} resources) runs locally on 127.0.0.1:18421; BYOK keys encrypt in AndroidKeyStore AES-GCM.` },
      ]
    : [
        { icon: "sliders", tint: "sky", title: "单帧 4 角自校准 + overrides/ 独立层", desc: `${m.pointCount} 点位 + ${m.roiCount} ROI 槽位配合 MatchHeight 九宫格安全区；非 16:9 机型拍 1 帧即可自动推导坐标，升级 APK 零丢失。` },
        { icon: "volume-high", tint: "butter", title: "RAII 防卡键、双音量硬件急停与纯视觉零注入", desc: "全程纯视觉本地运行、不读内存不改包体；RAII TouchGuard 退出必抬手防卡键；双音量键按住 300ms 立即硬件急停。" },
        { icon: "shield-lock", tint: "blush", title: "双重 Opt-in 零默认遥测与隐私保护", desc: "崩溃上报与失败截图均默认关闭、零数据出站；即便手动开启也会遮黑右下角游戏 UID 并限制 JPEG ≤250 KiB。" },
        { icon: "terminal-square", tint: "sky", title: `本地 MCP（${m.mcpToolCount} 工具）与独立 BYOK AI`, desc: `两项均默认关闭且零互相耦合：纯 JDK 本地 Streamable HTTP MCP（${m.mcpToolCount} 工具 + ${m.mcpResourceCount} 资源）供外部 Agent 控屏；BYOK 密钥存 AndroidKeyStore AES-GCM。` },
      ];

  const safetyHtml = safetyItems
    .map(
      (item, idx) =>
        `<div class="feature-row" data-reveal style="--stagger-i:${idx}"><span class="pastel-icon pastel-icon--${item.tint}">${icon(item.icon)}</span><div><h3 class="feature-row__title">${escapeHtml(item.title)}</h3><p class="feature-row__desc">${escapeHtml(item.desc)}</p></div></div>`,
    )
    .join("");

  const steps = isEn
    ? [
        { num: "01", tint: "sky", title: "Install Official APK", desc: "Download the right 64-bit APK free from GitHub Releases or Mirror酱 CDN (arm64-v8a for phones, x86_64 for emulators, or universal). Full baseline OCR and ONNX models are already bundled.", href: `${prefix}/download/`, link: "Download & ABI Guide" },
        { num: "02", tint: "butter", title: "Pick Control Backend", desc: "Enable Shizuku wireless debugging (no PC needed) for 720P background virtual display, or use Root / Accessibility.", href: `${prefix}/guide/`, link: "Backend Wizard" },
        { num: "03", tint: "blush", title: "Set UI Indent 0.0 & Run", desc: `Set in-game UI Indent to 0.0, select one of the ${m.presetCount} built-in presets, and enjoy cozy hands-free daily routines.`, href: `${prefix}/docs/manual/`, link: "User Manual" },
      ]
    : [
        { num: "01", tint: "sky", title: "安装官方 APK", desc: "从 GitHub Releases 免费下载或通过 Mirror酱高速下载（手机选 arm64-v8a、模拟器选 x86_64、不确定选 universal）；APK 已内置完整 OCR 与 ONNX 模型基线，开箱即用。", href: `${prefix}/download/`, link: "查看三架构下载引导" },
        { num: "02", tint: "butter", title: "配置运行后端", desc: "推荐使用 Shizuku 本机无线调试开启 720P 息屏后台虚拟屏，或按需选择 Root / 免提权无障碍模式。", href: `${prefix}/guide/`, link: "打开配置向导" },
        { num: "03", tint: "blush", title: "设 UI 缩进 0.0 并启动", desc: `在游戏画面设置中将「UI缩进」调为 0.0，勾选 ${m.presetCount} 套内置预设之一，点击开始即可托管运行。`, href: `${prefix}/docs/manual/`, link: "阅读用户手册" },
      ];

  const stepsHtml = steps
    .map(
      (s, idx) =>
        `<div class="step-item" data-reveal style="--stagger-i:${idx}"><span class="step-badge step-badge--${s.tint} tnum">${s.num}</span><h3 class="step-item__title">${escapeHtml(s.title)}</h3><p class="step-item__desc">${escapeHtml(s.desc)}</p><a class="text-link" href="${s.href}">${escapeHtml(s.link)}${icon("arrow-right")}</a></div>`,
    )
    .join("");

  const historyRows = (release?.history || [])
    .slice(0, 4)
    .map((r, idx) => {
      const sizeStr = r.apk?.size ? formatBytes(r.apk.size) : "";
      const badge = r.prerelease ? (isEn ? "Preview" : "预览版") : isEn ? "Release" : "正式版";
      return `<li class="release-row" data-reveal style="--stagger-i:${idx}">
        <div class="release-row__main">
          <a class="release-row__tag tnum" href="${escapeHtml(r.htmlUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.tag)}</a>
          <span class="release-row__kind">${escapeHtml(badge)}</span>
          <span class="release-row__date tnum">${escapeHtml(formatDate(r.publishedAt))}</span>
        </div>
        <div class="release-row__actions">
          ${r.apk ? `<a class="text-link tnum" href="${escapeHtml(r.apk.url)}">${isEn ? "APK" : "下载 APK"}${sizeStr ? ` (${escapeHtml(sizeStr)})` : ""}${icon("download")}</a>` : ""}
        </div>
      </li>`;
    })
    .join("");

  // 首页仅精简呈现前 24 位活跃贡献者（大幅缩减 HTML 体积与外部头像请求），完整名单直达 /docs/contributors/
  const totalContributors = m.contributors?.stats?.total || 0;
  const compactContributors = m.contributors
    ? { ...m.contributors, list: (m.contributors.list || []).slice(0, 24) }
    : null;

  const extraHead = [
    '<link rel="preload" as="image" href="/assets/screens/app-home.webp" fetchpriority="high">',
    '<link rel="preload" as="image" href="/assets/art/tika-hero.webp">',
  ].join("\n  ");

  const bodyHtml = `
    <section class="hero-l2">
      <div class="wrap hero-l2__grid">
        <div class="hero-l2__copy">
          <div class="hero-kicker">
            ${icon("sparkle", "hero-kicker__star")}
            <span>${escapeHtml(isEn ? `Petit Planet · Open-Source Android Companion · ${tag}` : `《星布谷地》Android 开源纯视觉助手 · ${tag}`)}</span>
          </div>

          <h1 class="hero-title">
            <span>${isEn ? "PetitMeow" : "星布喵"}</span>
            <span class="hero-title__pill">${isEn ? "Cozy Vision" : "PetitMeow"}</span>
          </h1>

          <p class="hero-sub">${isEn ? "Leave daily chores to Tika and PetitMeow — off-screen Shizuku virtual display on Android, AGPL-3.0 free forever." : "把琐碎日常交给缇卡和星布喵，免电脑 Shizuku 息屏挂机，安心享受种田、钓鱼与星光。"}</p>

          <div class="hero-actions">
            <div class="split-dl" data-split-dl>
              <a class="split-dl__main" href="${escapeHtml(apkUrl)}" data-release-apk-link data-release-arch-link="arm64-v8a">
                ${icon("download")}
                <span class="split-dl__label">${isEn ? "Download Android APK" : "下载 Android APK"}</span>
                <span class="split-dl__meta tnum" data-release-apk-meta>${escapeHtml(apkSize || tag)}</span>
              </a>
              <button type="button" class="split-dl__caret" data-split-dl-trigger aria-haspopup="menu" aria-expanded="false" aria-controls="hero-abi-menu" aria-label="${isEn ? "More APK architectures" : "选择其他架构安装包"}">
                ${icon("chevron-down")}
              </button>
              <div class="split-dl__menu" id="hero-abi-menu" data-split-dl-menu role="menu" hidden>
                <a class="split-dl__item" role="menuitem" href="${escapeHtml(apkUrl)}" data-release-arch-link="arm64-v8a">
                  <span><strong>arm64-v8a</strong> <span class="pastel-tag pastel-tag--sky">${isEn ? "Phones" : "手机首选"}</span></span>
                  <span class="tnum split-dl__sz" data-release-arch-btn-meta="arm64-v8a">${escapeHtml(apkSize)}</span>
                </a>
                <a class="split-dl__item" role="menuitem" href="${escapeHtml(apkX86?.url || `${prefix}/download/#abi-selection`)}" data-release-arch-link="x86_64">
                  <span><strong>x86_64</strong> <span class="pastel-tag pastel-tag--butter">${isEn ? "Emulators" : "模拟器"}</span></span>
                  <span class="tnum split-dl__sz" data-release-arch-btn-meta="x86_64">${escapeHtml(x86Size)}</span>
                </a>
                <a class="split-dl__item" role="menuitem" href="${escapeHtml(apkUniversal?.url || `${prefix}/download/#abi-selection`)}" data-release-arch-link="universal">
                  <span><strong>universal</strong> <span class="pastel-tag pastel-tag--blush">${isEn ? "All-in-One" : "通用兼容"}</span></span>
                  <span class="tnum split-dl__sz" data-release-arch-btn-meta="universal">${escapeHtml(uniSize)}</span>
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
              <span>${isEn ? "Mirror酱 Fast CDN" : "国内高速 Mirror酱"}</span>
              ${icon("arrow-up-right")}
            </a>
            <span class="helper-dot" aria-hidden="true">·</span>
            <button
              type="button"
              class="helper-link tnum"
              data-copy-text="${QQ_COMMUNITY_GROUP}"
              data-copy-toast="${isEn ? `Copied Community QQ group: ${QQ_COMMUNITY_GROUP}` : `已复制官方交流群号：${QQ_COMMUNITY_GROUP}`}"
            >
              ${icon("message-circle")}
              <span class="copy-label">${isEn ? `QQ ${QQ_COMMUNITY_GROUP}` : `官方交流群 ${QQ_COMMUNITY_GROUP}`}</span>
            </button>
            <span class="helper-dot" aria-hidden="true">·</span>
            <span class="helper-muted">${isEn ? "AGPL-3.0 Free Forever" : "AGPL-3.0 永久免费"}</span>
          </div>

          <div class="release-pre-note" data-release-pre-wrap${pre ? "" : " hidden"}>
            ${icon("flask")}
            <span>${isEn ? "Latest Beta:" : "测试通道最新："}</span>
            <a class="text-link tnum" href="${escapeHtml(preApkUrl)}" data-release-pre-link>
              <span data-release-pre-meta>${escapeHtml(preMeta)}</span>
              ${icon("download")}
            </a>
            <span aria-hidden="true">·</span>
            <a class="text-link" href="${escapeHtml(pre?.htmlUrl || RELEASES_URL)}" target="_blank" rel="noopener noreferrer" data-release-pre-page>${isEn ? "Notes" : "说明"}${icon("arrow-up-right")}</a>
          </div>

          <div class="l2-stats">${kpiHtml}</div>
        </div>

        ${renderL2PhoneStage(lang, screens)}
      </div>
    </section>

    <section class="section section--tinted" id="features" data-reveal>
      <div class="wrap">
        <div class="bento-head">
          <div class="section-head">
            <div class="section-kicker">${isEn ? `Core Feature Mosaic · ${m.groupCount} Groups / ${m.taskCount} Tasks` : `核心功能全景 · ${m.groupCount} 大分组 ${m.taskCount} 项任务`}</div>
            <h2 class="section-title">${isEn ? "Cozy Automation Built Around Your Daily Play" : "一目了然的治愈功能拼图"}</h2>
          </div>
          <a class="text-link" href="#capabilities">${isEn ? `Explore all ${m.taskCount} tasks` : `查看全部 ${m.taskCount} 项任务分组`}${icon("arrow-down")}</a>
        </div>

        <div class="bento-grid">
          <article class="bento-card bento-card--leaf bento-span-7" data-reveal style="--stagger-i:0">
            <div class="bento-card__copy">
              <span class="pastel-tag pastel-tag--sky">${isEn ? `Flagship · ${groupCountMap.periodic || 5} Fishing Scenes` : `旗舰核心 · ${groupCountMap.periodic || 5} 大钓鱼场景`}</span>
              <h3 class="bento-card__title">${isEn ? "5-Scene Auto Fishing & 30 Hz Bite Hook" : "全能自动钓鱼 & 30 Hz 极速提竿"}</h3>
              <p class="bento-card__desc">${isEn ? "Fixed, coastal, river, inland pond & bazaar bridge fishing with non-exclusive knock-audio detection, auto-cooking stamina recovery & UID-masked rare catch album." : "覆盖定点、海岸巡逻、河道、鱼塘沿线与星空街市绕桥；支持上钩音效非独占混音、缺体力自动做菜返海与炫彩渔获自动截存。"}</p>
              <div class="bento-chips">
                <span class="bento-chip">${isEn ? "4 Cast Strategies" : "4 套抛竿策略"}</span>
                <span class="bento-chip tnum">${isEn ? `${visionPairs} ONNX Pairs` : `${visionPairs} 组双精度 ONNX`}</span>
                <span class="bento-chip">${isEn ? "Auto UID Mask" : "UID 自动遮黑"}</span>
              </div>
            </div>
            <div class="bento-card__media">
              <div class="mini-phone">
                <img src="/assets/screens/app-settings.webp" alt="${isEn ? "Settings & model options preview" : "设置与视觉模型选项实机画面"}" width="540" height="1102" loading="lazy" decoding="async">
              </div>
            </div>
          </article>

          <article class="bento-card bento-card--honey bento-span-5" data-reveal style="--stagger-i:1">
            <div class="bento-card__top">
              <span class="pastel-tag pastel-tag--butter">${isEn ? "Daily Claims & Workbenches" : "日常 & 离线工作台"}</span>
              ${renderArtFigure("tika-mascot.webp", isEn ? "Tika waving with an avocado" : "粗蜡笔手绘缇卡抱牛油果挥手", "art-figure--bento")}
            </div>
            <h3 class="bento-card__title">${isEn ? "Daily Routine + Hybrid Flower & Recipe Workbenches" : "日常一条龙 + 杂交花 / 食谱工作台"}</h3>
            <p class="bento-card__desc">${isEn ? `${groupCountMap.routine || 13} daily claim tasks with zero paid-tap risk; built-in hybrid flower planner, recipe pricing calculator, encyclopedia sync & multi-account catch ledger.` : `${groupCountMap.routine || 13} 项日常领奖严防误触付费项；内置杂交花求解排布、菜谱售价试算、图鉴同步与多账号渔获账本。`}</p>
            <div class="bento-chips">
              <span class="bento-chip">${isEn ? "17 Neighbor Chats" : "17 位友邻对话"}</span>
              <span class="bento-chip">${isEn ? "Full ZIP Backup" : "全量 ZIP 备份"}</span>
              <span class="bento-chip">${isEn ? "24 Rhythm Charts" : "24 首节奏谱面"}</span>
            </div>
          </article>

          <article class="bento-card bento-card--blush bento-span-5" data-reveal style="--stagger-i:2">
            <span class="pastel-tag pastel-tag--blush">${isEn ? "Gathering & Island Panorama" : "采集与全岛建图"}</span>
            <h3 class="bento-card__title">${isEn ? "White-Line Woodcutting, Beachcombing & Minimap" : "白线砍树、双道赶海与悬浮小地图"}</h3>
            <p class="bento-card__desc">${isEn ? "Follow white guidance lines for low-angle orchard chopping & flower picking, snowball-safe beachcombing with tongs, plus interactive FloatingX island panorama editor." : "沿白线低视角摇果砍树与采花、防涉水屏蔽雪球赶海，支持全岛建图与悬浮透明小地图编辑。"}</p>
          </article>

          <article class="bento-card bento-span-7" data-reveal style="--stagger-i:3">
            <span class="pastel-tag pastel-tag--neutral">${isEn ? `3 Backends · 5 Remote Bots · ${m.mcpToolCount} MCP Tools` : `三后端 · 5 端 Bot 远控 · ${m.mcpToolCount} 项本地 MCP`}</span>
            <h3 class="bento-card__title">${isEn ? "Shizuku Off-Screen Mode & Remote Control via QQ / Telegram / WeChat" : "Shizuku 息屏挂机，QQ / Telegram / 微信随时查进度"}</h3>
            <p class="bento-card__desc">${isEn ? `Supports Shizuku & Root 720P/1080P virtual displays plus zero-privilege Accessibility; opt-in two-way remote commands over QQ Bot v2, Telegram, Discord, KOOK & WeChat ClawBot, and ${m.mcpToolCount} local MCP tools (all OFF by default).` : `支持 Shizuku、Root 后台虚拟屏与零提权无障碍模式；内置 QQ 官方 Bot v2、Telegram、Discord、KOOK 与微信 ClawBot 双向指令，${m.mcpToolCount} 项本地 MCP 工具默认关闭零静默联网。`}</p>
          </article>
        </div>
      </div>
    </section>

    <section class="section wrap section--deferred" id="capabilities" data-reveal>
      <div class="section-head">
        <div class="section-kicker">${escapeHtml(isEn ? `Synced Upstream · ${tag} Architecture` : `上游单源同步 · ${tag} 全栈能力`)}</div>
        <h2 class="section-title">${isEn ? `All ${m.groupCount} Groups (${m.taskCount} Tasks) at a Glance` : `完整 ${m.groupCount} 大分组 · ${m.taskCount} 项任务全景`}</h2>
        <p class="section-desc">${isEn ? `Powered by MaaFramework v6.0.0, ${m.templateCount} dual-resolution template sets, and ${visionPairs} dual-precision ONNX model pairs across Official, Bilibili & Global clients.` : `底层基于 MaaFramework v6.0.0、${m.templateCount} 组双分辨率无损模板与 ${visionPairs} 组双精度 ONNX 视觉模型；支持官服、B 服与国际服一键切换。`}</p>
      </div>
      <div class="cap-grid">${allGroupsHtml}</div>
      <div class="arch-strip" data-reveal>${archSpecsHtml}</div>
    </section>

    <section class="section section--tinted section--deferred" data-reveal>
      <div class="wrap">
        <div class="section-head">
          <h2 class="section-title">${isEn ? "Three Control Backends & Background Virtual Display" : "三后端架构与 720P / 1080P 后台虚拟屏"}</h2>
          <p class="section-desc">${isEn ? "Run off-screen via Shizuku wireless debugging with zero PC tethering, or fall back seamlessly to standard Accessibility when you prefer zero privileges." : "通过 Shizuku 无线调试免电脑开启独立虚拟屏，息屏或切回日常应用继续挂机；不便提权时亦可自动降级至无障碍前台运行。"}</p>
        </div>
        <div class="table-scroll">
          <table class="spec-table">
            <thead>
              <tr>
                <th>${isEn ? "Backend" : "运行后端"}</th>
                <th>${isEn ? "Privilege" : "权限要求"}</th>
                <th>${isEn ? "Display Mode" : "显示模式"}</th>
                <th>${isEn ? "Touch & Pulse Profile" : "触控与钓鱼脉冲策略"}</th>
              </tr>
            </thead>
            <tbody>${backendRows}</tbody>
          </table>
        </div>
        <div class="section-foot">
          <a class="text-link" href="${prefix}/guide/#backend-wizard">${isEn ? "Compare steps in the interactive backend wizard" : "前往交互式后端配置向导查看完整步骤与避坑点"}${icon("arrow-right")}</a>
        </div>
      </div>
    </section>

    <section class="section section--sky section--deferred" data-reveal>
      <div class="wrap">
        <div class="split-head">
          <div class="section-head">
            <h2 class="section-title">${isEn ? `${m.presetCount} One-Tap Presets & Task Pipelines` : `${m.presetCount} 套一键预设与真实任务编排`}</h2>
            <p class="section-desc">${isEn ? `Pick any of the ${m.presetCount} built-in presets below to inspect its live task pipeline, default parameters, and safety guardrails.` : `切换下方 ${m.presetCount} 套实时同步的内置预设，直接查看任务链、默认参数与防误触护栏。`}</p>
          </div>
          ${renderArtFigure("tika-mascot.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika waving with an avocado" : "粗蜡笔手绘缇卡抱牛油果挥手特写插画", "art-figure--aside")}
        </div>

        <div class="preset-explorer" data-preset-explorer>
          <div class="preset-tabs" role="tablist" data-pill-tabs aria-label="${isEn ? `${m.presetCount} Built-in Presets` : `${m.presetCount} 套一键预设`}">
            <span class="tab-pill-indicator" data-tab-indicator aria-hidden="true"></span>
            ${presetTabs}
          </div>
          <div class="preset-stage">${presetPanels}</div>
        </div>
      </div>
    </section>

    <section class="section wrap section--deferred" data-reveal>
      <div class="split-feature">
        <div class="split-feature__copy">
          <div class="section-head">
            <h2 class="section-title">${isEn ? "Self-Calibration, Hardware Safeguards & Open Ecosystem" : "实机自校准、硬件急停与开放生态"}</h2>
            <p class="section-desc">${isEn ? "Engineered for unattended reliability on real phones with 1-frame calibration, hardware emergency stop, and zero default telemetry." : "面向真实手机长时间挂机的工程级护栏：单帧推导坐标、RAII 防卡键与双音量硬件急停、零默认出站遥测，并开放本地 MCP 接口。"}</p>
          </div>
          <div class="feature-list">${safetyHtml}</div>
        </div>
        <div class="split-feature__art" data-reveal style="--stagger-i:1">
          ${renderArtFigure("tika-guide.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika reading a manual" : "粗蜡笔手绘缇卡扶镜翻阅手册插画", "art-figure--tall")}
        </div>
      </div>
    </section>

    <section class="section section--tinted section--deferred" data-reveal>
      <div class="wrap">
        <div class="section-head">
          <h2 class="section-title">${isEn ? "Up and Running in Three Steps" : "三步完成首次上手"}</h2>
        </div>
        <div class="steps-grid">${stepsHtml}</div>
      </div>
    </section>

    <section class="section wrap section--deferred" data-reveal>
      <div class="release-band">
        <div class="release-band__head">
          <div>
            <h2 class="section-title">${isEn ? "Latest Releases" : "最新版本动态"}</h2>
            <p class="section-desc tnum" data-release-summary>${escapeHtml(isEn ? `Current build ${tag}${pubDate ? ` · Published ${pubDate}` : ""} · Synced directly with GitHub Releases.` : `当前最新构建 ${tag}${pubDate ? ` · 发布于 ${pubDate}` : ""} · 自动同步自 GitHub Releases。`)}</p>
          </div>
          <a class="text-link" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer">${isEn ? "All GitHub Releases" : "查看全部发行版本"}${icon("arrow-up-right")}</a>
        </div>
        <ul class="release-list" data-release-list>${historyRows}</ul>
      </div>
    </section>

    <section class="section section--tinted section--deferred" id="contributors" data-reveal>
      <div class="wrap">
        <div class="release-band__head">
          <div>
            <h2 class="section-title">${isEn ? "Open-Source Contributors" : "开源贡献者"}</h2>
            <p class="section-desc">${escapeHtml(
              isEn
                ? `Built by ${totalContributors} community developers across PetitMeow and upstream MaaPetit — showing top contributors below.`
                : `感谢来自 PetitMeow 本仓与上游源版 MaaPetit 的 ${totalContributors} 位开源贡献者（首页展示前 24 位活跃贡献者）。`,
            )}</p>
          </div>
          <a class="text-link" href="${prefix}/docs/contributors/">${isEn ? `View All ${totalContributors} Contributors` : `查看全部 ${totalContributors} 位贡献者`}${icon("arrow-right")}</a>
        </div>
        ${renderContributorsWallHtml(compactContributors, { lang, showDetailLink: false })}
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
    spriteSvg,
    pageClass: "page-home",
    pageCssKey: "home",
    release,
    meta: m,
    assets,
    extraHead,
  });
}
