/**
 * 专属交互式使用引导页模板（`/guide/` & `/en/guide/`）。
 * 包含：交互式三后端配置向导、localStorage 持久化首次启动核对清单（带进度条）、
 * 6 套预设场景选择指南、进阶指南（四角校准 / 岛屿小地图 / 硬件急停）与平滑折叠 FAQ 手风琴。
 */

import {
  BACKENDS,
  DEFAULT_UPSTREAM_META,
  buildPresets,
  getChecklistItems,
  getFaqItems,
} from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";
import { renderArtFigure, renderPage } from "./layout.mjs";

export function renderGuidePage({ lang, release, meta = null, spriteSvg = "", assets = null }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = meta && typeof meta === "object" ? { ...DEFAULT_UPSTREAM_META, ...meta } : DEFAULT_UPSTREAM_META;
  const presets = buildPresets(m);
  const checklistItems = getChecklistItems(m);
  const faqItems = getFaqItems(m);

  const backendTabs = BACKENDS.map((b, idx) => {
    const name = isEn ? b.enName : b.zhName;
    const tag = isEn ? b.enTag : b.zhTag;
    return `<button type="button" class="wizard-tab${idx === 0 ? " is-active" : ""}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" data-wizard-tab="${b.id}">
      <span class="wizard-tab__name">${escapeHtml(name)}</span>
      <span class="wizard-tab__tag">${escapeHtml(tag)}</span>
    </button>`;
  }).join("");

  const backendPanels = BACKENDS.map((b, idx) => {
    const steps = (isEn ? b.enSteps : b.zhSteps)
      .map((s, sIdx) => `<li><span class="step-idx tnum">${sIdx + 1}</span><span>${escapeHtml(s)}</span></li>`)
      .join("");
    const pitfalls = (isEn ? b.enPitfalls : b.zhPitfalls)
      .map((p) => `<li>${escapeHtml(p)}</li>`)
      .join("");
    return `<div class="wizard-panel" role="tabpanel" data-wizard-panel="${b.id}"${idx === 0 ? "" : " hidden"}>
      <div class="wizard-specs">
        <div>
          <div class="detail-label">${isEn ? "Display Capability" : "显示与挂机能力"}</div>
          <p class="detail-text">${escapeHtml(isEn ? b.enDisplay : b.zhDisplay)}</p>
        </div>
        <div>
          <div class="detail-label">${isEn ? "Touch & Reel Degradation" : "触控并发与脉冲参数"}</div>
          <p class="detail-text tnum">${escapeHtml(isEn ? b.enTouch : b.zhTouch)}</p>
        </div>
        <div>
          <div class="detail-label">${isEn ? "FloatingX Minimap Guard" : "悬浮小地图守卫"}</div>
          <p class="detail-text">${escapeHtml(isEn ? b.enMinimap : b.zhMinimap)}</p>
        </div>
      </div>

      <div class="wizard-steps">
        <div class="detail-label">${isEn ? "Step-by-Step Setup" : "精确配置步骤"}</div>
        <ol class="numbered-steps">${steps}</ol>
      </div>

      <aside class="callout callout--warning">
        <div class="callout__title">${icon("alert-triangle")}<span>${isEn ? "Key Pitfalls & Guardrails" : "关键避坑点与系统差异"}</span></div>
        <div class="callout__body"><ul>${pitfalls}</ul></div>
      </aside>
    </div>`;
  }).join("");

  const checklistHtml = checklistItems.map(
    (item) => `<label class="check-row" data-check-item="${item.id}">
      <input type="checkbox" class="check-row__input" data-check-input="${item.id}">
      <span class="check-row__box" aria-hidden="true">${icon("check")}</span>
      <span class="check-row__content">
        <span class="check-row__title">${escapeHtml(isEn ? item.enTitle : item.zhTitle)}</span>
        <span class="check-row__detail">${escapeHtml(isEn ? item.enDetail : item.zhDetail)}</span>
      </span>
    </label>`,
  ).join("");

  const presetGuideRows = presets.map((p) => {
    const name = isEn ? p.enName : p.zhName;
    const summary = isEn ? p.enSummary : p.zhSummary;
    const params = isEn ? p.enParams : p.zhParams;
    return `<tr>
      <td class="col-key"><strong>${escapeHtml(name)}</strong><div class="table-sub tnum">${escapeHtml(p.id)}</div></td>
      <td>${escapeHtml(summary)}</td>
      <td class="tnum">${escapeHtml(params)}</td>
    </tr>`;
  }).join("");

  const advancedItems = isEn
    ? [
        {
          icon: "sliders",
          tint: "sky",
          title: "1-Frame 4-Corner Auto Calibration",
          desc: `Non-16:9 foreground screens can run AutoCornerCalibrator in Calibration Mode from a single captured frame to derive ${m.pointCount} points and ${m.roiCount} ROIs, stored safely in overrides/ across upgrades.`,
          href: `${prefix}/docs/calibration-guide/`,
          link: "Read Calibration Guide",
        },
        {
          icon: "map",
          tint: "butter",
          title: "Island Panorama & Dual-Mode Minimap",
          desc: "PetitIslandMapInit stitches a top-down H_rect island panorama. Drag include_zones ('chop boxed area only') or exclude_zones in IslandMapEditorScreen or via Display #0 FloatingX with live hot-reload.",
          href: `${prefix}/docs/mobile-asset-and-nav-index/`,
          link: "Read Vision & Navigation Docs",
        },
        {
          icon: "package",
          tint: "blush",
          title: "Offline Workbenches & Full .zip Backup",
          desc: "Plan hybrid flower layouts, browse cooking recipes & encyclopedia progress, track multi-account catches, and export/import one-tap full .zip user backups with transactional rollback.",
          href: `${prefix}/docs/manual/`,
          link: "Explore User Manual",
        },
        {
          icon: "message-circle",
          tint: "sky",
          title: "Remote Bot Control & 300ms Emergency Stop",
          desc: "Connect opt-in QQ Bot v2, Telegram, Discord, KOOK, or WeChat ClawBot for two-way commands, while RAII TouchGuard and 300ms dual-volume hardware stop protect every session.",
          href: `${prefix}/docs/qqbot-guide/`,
          link: "Read Bot & Remote Guide",
        },
      ]
    : [
        {
          icon: "sliders",
          tint: "sky",
          title: "实机 1 帧 4 角自动校准",
          desc: `前台非 16:9 屏幕如遇刘海/边距偏移，进入校准模式拍 1 帧并点击「四角自动校准」即可自动推导 ${m.pointCount} 点位 + ${m.roiCount} ROI，独立保存在 overrides/ 升级不丢失。`,
          href: `${prefix}/docs/calibration-guide/`,
          link: "阅读实机校准指南",
        },
        {
          icon: "map",
          tint: "butter",
          title: "岛屿全景建图与悬浮小地图",
          desc: "自动拼接全岛俯视全景缓存；在应用内地图编辑器或虚拟屏 Display #0 的 FloatingX 透明小地图中，可拖拽白名单框选采伐区域并运行期热重载。",
          href: `${prefix}/docs/mobile-asset-and-nav-index/`,
          link: "阅读视觉与寻路文档",
        },
        {
          icon: "package",
          tint: "blush",
          title: "离线规划工作台与全量 .zip 备份",
          desc: "内置杂交花求解工作台、料理食谱计算、万象图鉴进度与多账号统计账本；设置页支持一键导出/导入全量 .zip 备份（带事务回滚），换机零痛迁移。",
          href: `${prefix}/docs/manual/`,
          link: "查看用户手册详情",
        },
        {
          icon: "message-circle",
          tint: "sky",
          title: "多渠道 Bot 远控与双音量急停",
          desc: "按需开启 QQ 官方 Bot v2、Telegram、Discord、KOOK 或微信 ClawBot 双向远程控制；运行期间同时按住双音量键 300ms 即可立即硬件急停防卡键。",
          href: `${prefix}/docs/qqbot-guide/`,
          link: "阅读远程控制指南",
        },
      ];

  const advancedHtml = advancedItems
    .map(
      (a) => `<div class="adv-item">
        <div class="adv-item__head"><span class="pastel-icon pastel-icon--${a.tint}">${icon(a.icon)}</span><h3>${escapeHtml(a.title)}</h3></div>
        <p class="adv-item__desc">${escapeHtml(a.desc)}</p>
        <a class="text-link" href="${a.href}">${escapeHtml(a.link)}${icon("arrow-right")}</a>
      </div>`,
    )
    .join("");

  const faqHtml = faqItems.map(
    (f, idx) => `<div class="faq-item" data-faq-item>
      <button type="button" class="faq-trigger" aria-expanded="${idx === 0 ? "true" : "false"}" aria-controls="faq-panel-${idx}" data-faq-trigger>
        <span>${escapeHtml(isEn ? f.enQ : f.zhQ)}</span>
        ${icon("chevron-down", "faq-trigger__chev")}
      </button>
      <div class="faq-panel" id="faq-panel-${idx}" data-faq-panel${idx === 0 ? "" : " hidden"}>
        <div class="faq-panel__inner"><p>${escapeHtml(isEn ? f.enA : f.zhA)}</p></div>
      </div>
    </div>`,
  ).join("");

  const bodyHtml = `
    <section class="page-hero wrap">
      <div class="page-hero__grid">
        <div>
          <h1 class="page-title">${isEn ? "Interactive 3-Minute Setup Guide" : "3 分钟交互式使用引导"}</h1>
          <p class="page-lead">${isEn ? "Select your preferred Android control backend, check off the 5 first-launch prerequisites, and pick the right preset for your daily session." : "按你的设备环境切换运行后端，勾选 5 项首次启动核对项（自动保存在本地浏览器），再挑一套合适的预设即可稳妥起飞。"}</p>
          <div class="hero-cta-row">
            <a class="btn-primary" href="#backend-wizard">${icon("layers")}<span>${isEn ? "Start Backend Wizard" : "开始配置运行后端"}</span></a>
            <a class="btn-secondary" href="${prefix}/download/">${icon("download")}<span>${isEn ? "Download APK First" : "还没安装？先下载 APK"}</span></a>
          </div>
        </div>
        ${renderArtFigure("tika-guide.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika explaining the setup guide" : "手绘粗蜡笔风缇卡讲解使用引导插画", "art-figure--page", { eager: true, assets })}
      </div>
    </section>

    <section class="section wrap" id="backend-wizard" data-reveal>
      <div class="section-head">
        <div class="guide-step__num tnum">01</div>
        <h2 class="section-title">${isEn ? "Choose Your Control Backend" : "选择运行后端（交互式向导）"}</h2>
        <p class="section-desc">${isEn ? "Compare Shizuku wireless debugging, Root, and zero-privilege Accessibility + MediaProjection — including automatic degradation parameters." : "点击下方三种运行模式，查看精确操作步骤、Android 13/14–16 系统授权避坑点与脉冲/悬浮小地图差异。"}</p>
      </div>
      <div class="wizard" data-backend-wizard>
        <div class="wizard-tabs" role="tablist" data-pill-tabs aria-label="${isEn ? "Control Backends" : "运行后端选择"}">
          <span class="tab-pill-indicator" data-tab-indicator aria-hidden="true"></span>
          ${backendTabs}
        </div>
        <div class="wizard-body">${backendPanels}</div>
      </div>
    </section>

    <section class="section section--tinted" id="first-launch-checklist" data-reveal>
      <div class="wrap">
        <div class="checklist-head">
          <div class="section-head">
            <div class="guide-step__num tnum">02</div>
            <h2 class="section-title">${isEn ? "First-Launch Checklist" : "首次启动核对清单"}</h2>
            <p class="section-desc">${isEn ? "Your checkmarks persist locally in this browser so you can follow along on your phone." : "勾选状态自动持久化至本地浏览器，照着手机逐项核对即可避免 90% 的首跑异常。"}</p>
          </div>
          <div class="checklist-progress" data-checklist-progress>
            <div class="checklist-progress__meta">
              <span class="tnum" data-checklist-count>0 / ${checklistItems.length}</span>
              <button type="button" class="text-btn" data-checklist-reset>${isEn ? "Reset" : "重置"}</button>
            </div>
            <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="${checklistItems.length}" aria-valuenow="0" data-checklist-bar>
              <div class="progress-fill" data-checklist-fill style="transform:scaleX(0)"></div>
            </div>
          </div>
        </div>

        <div class="checklist-list" data-checklist>
          ${checklistHtml}
        </div>
      </div>
    </section>

    <section class="section wrap" id="presets-guide" data-reveal>
      <div class="section-head">
        <div class="guide-step__num tnum">03</div>
        <h2 class="section-title">${isEn ? `Choose a Built-In Preset (${m.presetCount})` : `${m.presetCount} 套一键预设场景选择指南`}</h2>
        <p class="section-desc">${isEn ? `All ${m.presetCount} presets ship ready inside PetitMeow. You can customize any of the ${m.optionCount} options or drag tasks to reorder.` : `${m.presetCount} 套预设已内置于任务页顶部，展开每项任务还可按需调整共 ${m.optionCount} 项细分参数与循环次数。`}</p>
      </div>
      <div class="table-scroll">
        <table class="spec-table">
          <thead>
            <tr>
              <th>${isEn ? "Preset" : "内置预设"}</th>
              <th>${isEn ? "Best For" : "适用场景"}</th>
              <th>${isEn ? "Defaults & Highlights" : "默认参数与关键行为"}</th>
            </tr>
          </thead>
          <tbody>${presetGuideRows}</tbody>
        </table>
      </div>
    </section>

    <section class="section section--tinted" id="advanced-guide" data-reveal>
      <div class="wrap">
        <div class="section-head">
          <div class="guide-step__num tnum">04</div>
          <h2 class="section-title">${isEn ? "Advanced Capabilities & Safeguards" : "进阶引导：校准、岛屿小地图与硬件急停"}</h2>
        </div>
        <div class="adv-grid">${advancedHtml}</div>
      </div>
    </section>

    <section class="section wrap" id="faq" data-reveal>
      <div class="section-head">
        <h2 class="section-title">${isEn ? "Frequently Asked Questions" : "常见问题（FAQ）"}</h2>
      </div>
      <div class="faq-list" data-faq-list>${faqHtml}</div>
    </section>
  `;

  return renderPage({
    lang,
    title: isEn ? "3-Minute Setup Guide · PetitMeow" : "3 分钟使用引导 · PetitMeow",
    description: isEn
      ? `Interactive setup wizard for Shizuku, Root, and Accessibility backends, persistent first-launch checklist, ${m.presetCount} presets guide, and FAQ.`
      : `PetitMeow 星布喵交互式使用引导：三后端配置向导、首次启动 5 项核对清单、${m.presetCount} 套预设选择、四角校准、悬浮小地图与 FAQ。`,
    canonicalPath: isEn ? "/en/guide/" : "/guide/",
    activeNav: "guide",
    bodyHtml,
    spriteSvg,
    pageClass: "page-guide",
    pageCssKey: "guide",
    release,
    meta: m,
    assets,
  });
}
