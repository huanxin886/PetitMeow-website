/**
 * 首页模板（v3 星布谷地可爱治愈大厂版）：
 * - 5 张真机实拍脱敏竖屏 Android 截图组成轻巧克制三台手机扇面舞台（点击中央手机全屏灯箱放大）；
 * - 纯白底粗蜡笔手绘「缇卡」大方陪伴在舞台侧旁（浅色融纸轻柔漂浮，绝零遮挡）；
 * - 精简 4 键圆润胶囊 Dock（移除「主题与风格」）；底部安静一行（移除「日切倒计时」）；首页零 RSA-4096；
 * - 下屏所有区块与子项均配置明显丝滑的 [data-reveal] + --stagger-i 滚屏舒展开场动效。
 */

import {
  BACKENDS,
  DEFAULT_UPSTREAM_META,
  ISSUES_URL,
  MIRRORCHYAN_EN_URL,
  MIRRORCHYAN_ZH_URL,
  QQ_COMMUNITY_GROUP,
  QQ_DEV_GROUP,
  RELEASES_URL,
  REPO_URL,
  SHIZUKU_URL,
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
 * 渲染真机实拍 5 屏竖屏手机展示舞台 + 伴随粗蜡笔手绘「缇卡」。
 */
function renderRealPhoneStage(lang, screens) {
  const isEn = lang === "en";
  const slots = ["center", "right", "far-right", "far-left", "left"];

  const cardsHtml = screens.map((s, idx) => {
    const title = isEn ? s.enTitle : s.zhTitle;
    const caption = isEn ? s.enCaption : s.zhCaption;
    const isCenter = idx === 0;
    const isVisible = idx === 0 || idx === 1 || idx === 4;
    const src = `/assets/screens/${s.file}`;

    return `<article class="phone-card" data-trip-card data-index="${idx}" data-slot="${slots[idx]}" data-src="${src}" data-title="${escapeHtml(title)}" data-caption="${escapeHtml(caption)}" aria-hidden="${isVisible ? "false" : "true"}">
      <div class="phone-frame">
        <img class="phone-frame__img" src="${src}" alt="${escapeHtml(title)} — ${escapeHtml(caption)}" width="540" height="1102" decoding="async"${isCenter ? ' fetchpriority="high"' : ' loading="lazy"'}>
        <button type="button" class="phone-zoom-btn" data-phone-zoom aria-label="${isEn ? `Zoom ${title}` : `放大查看：${title}`}" tabindex="${isCenter ? "0" : "-1"}">
          ${icon("maximize")}
        </button>
      </div>
    </article>`;
  }).join("");

  const dotsHtml = screens.map((s, idx) => {
    const title = isEn ? s.enTitle : s.zhTitle;
    return `<button type="button" class="trip-dot${idx === 0 ? " is-active" : ""}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" aria-label="${escapeHtml(title)}" data-trip-go="${idx}" tabindex="${idx === 0 ? "0" : "-1"}"></button>`;
  }).join("");

  const firstTitle = isEn ? screens[0].enTitle : screens[0].zhTitle;
  const firstCaption = isEn ? screens[0].enCaption : screens[0].zhCaption;

  return `<div class="hero-showcase">
    <div class="hero-showcase__spacer" aria-hidden="true"></div>
    <div class="stage-column">
      <div class="triptych" data-triptych>
        <div class="triptych__world" data-trip-world>
          <div class="triptych__rig" data-trip-rig>
            ${cardsHtml}
          </div>
        </div>
        <button type="button" class="triptych__arrow triptych__arrow--prev" data-trip-prev aria-label="${isEn ? "Previous screenshot" : "上一张截图"}">${icon("chevron-left")}</button>
        <button type="button" class="triptych__arrow triptych__arrow--next" data-trip-next aria-label="${isEn ? "Next screenshot" : "下一张截图"}">${icon("chevron-right")}</button>
      </div>

      <div class="trip-bar">
        <button type="button" class="trip-bar__nav" data-trip-prev aria-label="${isEn ? "Previous screenshot" : "上一张截图"}">${icon("chevron-left")}</button>
        <div class="trip-dots" role="tablist" aria-label="${isEn ? "Real app screenshots" : "真机截图切换"}">${dotsHtml}</div>
        <button type="button" class="trip-bar__nav" data-trip-next aria-label="${isEn ? "Next screenshot" : "下一张截图"}">${icon("chevron-right")}</button>
      </div>
      <div class="trip-meta">
        <strong data-trip-title>${escapeHtml(firstTitle)}</strong>
        <span class="tnum trip-meta__count" data-trip-count>1 / ${screens.length}</span>
        <span class="trip-meta__cap" data-trip-caption>${escapeHtml(firstCaption)}</span>
      </div>
    </div>

    <div class="hero-mascot">
      ${renderArtFigure("tika-hero.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika welcoming you to PetitMeow" : "粗蜡笔手绘缇卡托腮欢迎插画", "art-figure--hero-cozy")}
    </div>
  </div>`;
}

export function renderHomePage({ lang, release, meta = null, spriteSvg }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = meta && typeof meta === "object" ? { ...DEFAULT_UPSTREAM_META, ...meta } : DEFAULT_UPSTREAM_META;
  const screens = getAppScreens(m);
  const presets = buildPresets(m);
  const latest = release?.latest;
  const pre = release?.latestPrerelease && release.latestPrerelease.tag !== latest?.tag
    ? release.latestPrerelease
    : null;
  const apk = latest?.apk;
  const tag = latest?.tag || (m.version ? `v${m.version}` : "latest");
  const apkUrl = apk?.url || RELEASES_URL;
  const mirrorUrl = isEn ? MIRRORCHYAN_EN_URL : MIRRORCHYAN_ZH_URL;
  const apkSize = apk?.size ? formatBytes(apk.size) : "";
  const pubDate = formatDate(latest?.publishedAt);
  const preApkUrl = pre?.apk?.url || RELEASES_URL;
  const preTag = pre?.tag || "";
  const preSize = pre?.apk?.size ? formatBytes(pre.apk.size) : "";
  const preMeta = preTag ? [preTag, preSize].filter(Boolean).join(" · ") : "";
  const starsDisplay =
    typeof release?.stars === "number" && Number.isFinite(release.stars)
      ? String(release.stars)
      : "—";

  const visionPairs = countVisionModelPairs(m);
  const featureGroups = getFeatureGroups(m, lang);

  const pageTitle = isEn
    ? "PetitMeow — Cozy Open-Source Android Companion for Petit Planet"
    : "星布喵 PetitMeow — 《星布谷地》Android 开源纯视觉自动化客户端";
  const pageDesc = isEn
    ? `Cozy open-source pure-vision Android companion for Petit Planet: MaaFramework v6.0.0, 720P/1080P Shizuku virtual display, ${m.taskCount} tasks, ${m.presetCount} presets, ${m.optionCount} options, and AGPL-3.0 freedom.`
    : `《星布谷地》Android 开源纯视觉助手：MaaFramework v6.0.0 四层架构、免电脑 720P/1080P 后台虚拟屏、${m.taskCount} 项任务、${m.presetCount} 套预设与 ${m.optionCount} 项参数，AGPL-3.0 永久免费。`;

  const metrics = isEn
    ? [
        { val: String(m.taskCount), label: "Automation Tasks" },
        { val: `${m.groupCount} / ${m.optionCount}`, label: "Groups & Options" },
        { val: String(m.presetCount), label: "One-Tap Presets" },
        { val: `${visionPairs} × 2`, label: "Dual-Precision ONNX" },
        { val: String(m.mcpToolCount), label: "Local MCP Tools" },
      ]
    : [
        { val: String(m.taskCount), label: "自动化任务" },
        { val: `${m.groupCount} / ${m.optionCount}`, label: "任务分组 / 参数" },
        { val: String(m.presetCount), label: "一键预设" },
        { val: `${visionPairs} 组`, label: "双精度 ONNX 模型" },
        { val: String(m.mcpToolCount), label: "本地 MCP 工具" },
      ];

  const featureCardsHtml = featureGroups
    .map(
      (g, idx) =>
        `<article class="cap-item" data-reveal style="--stagger-i:${idx}">
          <div class="cap-item__head">
            <span class="pastel-icon pastel-icon--${g.tint}">${icon(g.icon)}</span>
            <div class="cap-item__titles">
              <h3 class="cap-item__title">${escapeHtml(g.title)}</h3>
              ${g.count > 0 ? `<span class="cap-item__count tnum">${isEn ? `${g.count} tasks` : `${g.count} 项任务`}</span>` : ""}
            </div>
          </div>
          <p class="cap-item__desc">${escapeHtml(g.desc)}</p>
        </article>`,
    )
    .join("");

  const archSpecs = isEn
    ? [
        { k: "Engine Core", v: "MaaFramework v6.0.0 · In-Process Zero-TCP C++20 Agent" },
        { k: "4-Layer Arch", v: "petit_common → perception → services → tasks (zero upward deps)" },
        { k: "Low-Heat Inference", v: "NEON SIMD + 90s Idle ORT Reaper + NNAPI auto-fallback" },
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
        `<div class="arch-pill"><span class="arch-pill__k">${escapeHtml(item.k)}</span><span class="arch-pill__v">${escapeHtml(item.v)}</span></div>`,
    )
    .join("");

  const metricsHtml = metrics
    .map(
      (m, idx) =>
        `<div class="metric-item" data-reveal style="--stagger-i:${idx}"><div class="metric-item__val tnum">${escapeHtml(m.val)}</div><div class="metric-item__label">${escapeHtml(m.label)}</div></div>`,
    )
    .join("");

  const backendRows = BACKENDS.map((b) => {
    const name = isEn ? b.enName : b.zhName;
    const tagText = isEn ? b.enTag : b.zhTag;
    return `<tr>
      <td class="col-key"><strong>${escapeHtml(name)}</strong>${b.recommended ? ` <span class="pastel-tag pastel-tag--sky">${escapeHtml(tagText)}</span>` : ""}</td>
      <td>${escapeHtml(isEn ? b.enPrivilege : b.zhPrivilege)}</td>
      <td>${escapeHtml(isEn ? b.enDisplay : b.zhDisplay)}</td>
      <td>${escapeHtml(isEn ? b.enTouch : b.zhTouch)}</td>
    </tr>`;
  }).join("");

  const presetTabs = presets.map((p, idx) => {
    const name = isEn ? p.enName : p.zhName;
    return `<button type="button" class="preset-tab${idx === 0 ? " is-active" : ""}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" data-preset-tab="${escapeHtml(p.id)}"><span class="preset-tab__id tnum">${escapeHtml(p.id)}</span><span class="preset-tab__name">${escapeHtml(name)}</span></button>`;
  }).join("");

  const presetPanels = presets.map((p, idx) => {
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
  }).join("");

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

  const bodyHtml = `
    <section class="hero-stage wrap">
      <div class="hero-header">
        <div class="hero-kicker">
          ${icon("sparkle", "hero-kicker__star")}
          <span>${isEn ? "Petit Planet · Android Open-Source Companion" : "《星布谷地》Android 纯视觉开源助手"}</span>
        </div>
        <h1 class="hero-title">${isEn ? "PetitMeow" : "星布喵 PetitMeow"}</h1>
        <p class="hero-sub">${isEn ? `Cozy, offline automation for your planet — MaaFramework v6.0.0, 720P/1080P Shizuku virtual display, ${m.taskCount} tasks & ${m.presetCount} presets, AGPL-3.0 free forever.` : `把繁琐日常交给星布喵：MaaFramework v6.0.0 四层架构、免电脑 720P/1080P 后台虚拟屏、${m.taskCount} 项任务与 ${m.presetCount} 套一键预设，AGPL-3.0 永久免费。`}</p>
      </div>

      ${renderRealPhoneStage(lang, screens)}

      <div class="cta-row">
        <a class="btn-hero-primary" href="${escapeHtml(apkUrl)}" data-release-apk-link>
          ${icon("download", "btn-hero-primary__ico")}
          <span class="btn-hero-primary__text">
            <strong>${isEn ? "Download Android APK" : "Android APK 下载"}</strong>
            <span class="tnum" data-release-apk-meta>${escapeHtml(tag)}${apkSize ? ` · ${escapeHtml(apkSize)}` : ""}</span>
          </span>
        </a>

        <a class="btn-hero-mirror" href="${mirrorUrl}" target="_blank" rel="noopener noreferrer">
          ${icon("flash", "btn-hero-mirror__ico")}
          <span class="btn-hero-mirror__text">
            <strong>${isEn ? "Mirror酱 Fast Download" : "Mirror酱高速下载"}</strong>
            <span>${isEn ? "CN CDN Mirror · CDK" : "国内 CDN 加速 · 需 CDK"}</span>
          </span>
          ${icon("arrow-up-right", "btn-hero-mirror__ext")}
        </a>

        <a class="cta-soft" href="${prefix}/download/">
          ${icon("shield-check")}
          <span class="cta-soft__text">
            <strong>${isEn ? "Download & ABI Guide" : "下载引导与架构选包"}</strong>
            <span>${isEn ? "arm64-v8a · x86_64 · universal" : "三架构选型 · 离线资源包"}</span>
          </span>
        </a>

        <a class="cta-soft" href="${prefix}/guide/">
          ${icon("compass")}
          <span class="cta-soft__text">
            <strong>${isEn ? "3-Min Setup Guide" : "3 分钟使用引导"}</strong>
            <span>${isEn ? "Shizuku · Root · Accessibility" : "Shizuku · Root · 无障碍"}</span>
          </span>
        </a>
      </div>

      <div class="release-pre-note" data-release-pre-wrap${pre ? "" : " hidden"}>
        ${icon("flask")}
        <span>${isEn ? "Latest Beta / Preview:" : "测试通道最新："}</span>
        <a class="text-link tnum" href="${escapeHtml(preApkUrl)}" data-release-pre-link>
          <span data-release-pre-meta>${escapeHtml(preMeta)}</span>
          ${icon("download")}
        </a>
        <span aria-hidden="true">·</span>
        <a class="text-link" href="${escapeHtml(pre?.htmlUrl || RELEASES_URL)}" target="_blank" rel="noopener noreferrer" data-release-pre-page>${isEn ? "Release Notes" : "版本说明"}${icon("arrow-up-right")}</a>
      </div>

      <div class="dock" data-dock>
        <a class="dock-pill dock-pill--accent" href="${prefix}/docs/">
          ${icon("book")}
          <span>${isEn ? "Docs" : "使用文档"}</span>
        </a>

        <div class="dock-pop-wrap">
          <button type="button" class="dock-pill" data-pop-trigger="qq-groups" aria-expanded="false" aria-controls="pop-qq-groups">
            ${icon("message-circle")}
            <span>${isEn ? "QQ Groups" : "QQ 群"}</span>
          </button>
          <div class="dock-popover dock-popover--qq" id="pop-qq-groups" data-pop-panel="qq-groups" hidden>
            <button
              type="button"
              class="pop-item"
              data-copy-text="${QQ_COMMUNITY_GROUP}"
              data-copy-toast="${isEn ? `Copied Community QQ group: ${QQ_COMMUNITY_GROUP}` : `已复制用户交流群号：${QQ_COMMUNITY_GROUP}`}"
            >
              <span class="pop-item__body">
                <strong>${isEn ? "Community Group" : "用户交流群"}</strong>
                <span class="pop-item__meta tnum">${QQ_COMMUNITY_GROUP} · ${isEn ? "Open" : "免费开放"}</span>
              </span>
              ${icon("copy")}
            </button>
            <button
              type="button"
              class="pop-item"
              data-copy-text="${QQ_DEV_GROUP}"
              data-copy-toast="${isEn ? `Copied Developer QQ group: ${QQ_DEV_GROUP} (GitHub verification required)` : `已复制开发群号：${QQ_DEV_GROUP}（入群需 GitHub 验证）`}"
            >
              <span class="pop-item__body">
                <strong>${isEn ? "Developer Group" : "开发者群"}</strong>
                <span class="pop-item__meta tnum">${QQ_DEV_GROUP} · ${isEn ? "GitHub verify" : "需 GitHub 验证"}</span>
              </span>
              ${icon("copy")}
            </button>
          </div>
        </div>

        <a class="dock-pill" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">
          ${icon("star")}
          <span class="tnum" data-gh-stars-prefix="GitHub · ★ ">GitHub · ★ ${starsDisplay}</span>
        </a>

        <a class="dock-pill" href="${ISSUES_URL}" target="_blank" rel="noopener noreferrer">
          ${icon("bug")}
          <span>${isEn ? "Issues" : "问题反馈"}</span>
        </a>

        <div class="dock-pop-wrap">
          <button type="button" class="dock-pill" data-pop-trigger="links" aria-expanded="false" aria-controls="pop-links">
            ${icon("link")}
            <span>${isEn ? "Ecosystem" : "友情链接"}</span>
          </button>
          <div class="dock-popover" id="pop-links" data-pop-panel="links" hidden>
            <a class="pop-link" href="https://maa.plus/" target="_blank" rel="noopener noreferrer"><span>MAA</span>${icon("arrow-up-right")}</a>
            <a class="pop-link" href="https://maapetit.com/" target="_blank" rel="noopener noreferrer"><span>MaaPetit</span>${icon("arrow-up-right")}</a>
            <a class="pop-link" href="https://github.com/MaaEnd/MaaEnd" target="_blank" rel="noopener noreferrer"><span>MaaEnd</span>${icon("arrow-up-right")}</a>
            <a class="pop-link" href="https://github.com/MaaXYZ/MaaFramework" target="_blank" rel="noopener noreferrer"><span>MaaFramework</span>${icon("arrow-up-right")}</a>
            <a class="pop-link" href="${SHIZUKU_URL}" target="_blank" rel="noopener noreferrer"><span>Shizuku</span>${icon("arrow-up-right")}</a>
          </div>
        </div>
      </div>

      <div class="hero-status">
        <span>${isEn ? "AGPL-3.0 Free & Open Source" : "AGPL-3.0 开源免费"}</span>
        <span aria-hidden="true">·</span>
        <a class="hero-scroll-link" href="#features">${isEn ? "Scroll down to explore PetitMeow" : "向下滑动探索星布喵"}${icon("arrow-down")}</a>
      </div>
    </section>

    <section class="metrics-band" id="features">
      <div class="wrap metrics-grid">${metricsHtml}</div>
    </section>

    <section class="section wrap" id="capabilities" data-reveal>
      <div class="section-head">
        <div class="section-kicker">${isEn ? "Full-Stack v0.3.11 Architecture" : "v0.3.11 全栈重构 · 核心能力全景"}</div>
        <h2 class="section-title">${isEn ? `${m.taskCount} Tasks Across ${m.groupCount} Groups, Built for Cozy Daily Play` : `覆盖 ${m.groupCount} 大分组 ${m.taskCount} 项任务，从日常领奖到离线工作台`}</h2>
        <p class="section-desc">${isEn ? `Powered by MaaFramework v6.0.0, ${m.templateCount} dual-resolution template sets, and ${visionPairs} dual-precision ONNX model pairs — runs smoothly across Official, Bilibili & Global clients.` : `底层升级 MaaFramework v6.0.0、${m.templateCount} 组双分辨率无损模板与 ${visionPairs} 组双精度 ONNX 视觉模型；支持官服、B 服与国际服一键切换。`}</p>
      </div>
      <div class="cap-grid">${featureCardsHtml}</div>
      <div class="arch-strip" data-reveal>${archSpecsHtml}</div>
    </section>

    <section class="section section--tinted" data-reveal>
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

    <section class="section section--sky" data-reveal>
      <div class="wrap">
        <div class="split-head">
          <div class="section-head">
            <h2 class="section-title">${isEn ? `${m.taskCount} Tasks × ${m.presetCount} Presets & Island Panorama Mapping` : `${m.taskCount} 项任务 × ${m.presetCount} 套预设与多场景巡逻`}</h2>
            <p class="section-desc">${isEn ? `From daily claims, ONNX coastal/fish/cast-ring detection, and inland pond fishing to white-line woodcutting & island panoramas — pick any of the ${m.presetCount} built-in presets to inspect its real task pipeline.` : `覆盖每日领奖、ONNX 海岸/鱼影/抛竿圈识别与内陆鱼塘钓鱼、双道赶海、白线砍树、11 级探索辅助与 H_rect 岛屿建图。切换下方 ${m.presetCount} 套真实内置预设查看任务链与护栏。`}</p>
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

    <section class="section wrap" data-reveal>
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

    <section class="section section--tinted" data-reveal>
      <div class="wrap">
        <div class="section-head">
          <h2 class="section-title">${isEn ? "Up and Running in Three Steps" : "三步完成首次上手"}</h2>
        </div>
        <div class="steps-grid">${stepsHtml}</div>
      </div>
    </section>

    <section class="section wrap" data-reveal>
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

    <section class="section section--tinted" id="contributors" data-reveal>
      <div class="wrap">
        <div class="release-band__head">
          <div>
            <h2 class="section-title">${isEn ? "Open-Source Contributors" : "开源贡献者"}</h2>
            <p class="section-desc">${escapeHtml(
              isEn
                ? `Built by ${m.contributors?.stats?.total || 0} community developers across PetitMeow and upstream MaaPetit — synced automatically from GitHub.`
                : `感谢来自 PetitMeow 本仓与上游源版 MaaPetit 的 ${m.contributors?.stats?.total || 0} 位开源贡献者，头像名单自动与上游仓库同步。`,
            )}</p>
          </div>
          <a class="text-link" href="${prefix}/docs/contributors/">${isEn ? "Contributors Details" : "查看贡献者明细"}${icon("arrow-right")}</a>
        </div>
        ${renderContributorsWallHtml(m.contributors, { lang, showDetailLink: false })}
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
    release,
    meta: m,
  });
}
