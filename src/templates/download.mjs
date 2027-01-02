/**
 * 专属下载引导页模板（`/download/` & `/en/download/`）。
 * 核心结构：
 * 1. Hero + 当前最新发行版本状态条与快捷下载入口；
 * 2. 步骤 01：arm64-v8a / x86_64 / universal 三架构深度说明、直达下载卡、32 位不支持说明、对比选型表、双通道与可选 SHA-256 校验；
 * 3. 步骤 02：运行环境、三权限模式前置准备与《星布谷地》四档硬件参考门槛；
 * 4. 步骤 03：APK 内置基线 vs 离线资源包（全量 / 轻量热更）与 App 内导入路径；
 * 5. 步骤 04：下载渠道对比（GitHub Releases 永久免费 vs Mirror酱高速镜像）与配套工具；
 * 6. 步骤 05：安装与升级排障 FAQ（含 ABI 报错、签名冲突、哈希核验、国产系统放行）；
 * 7. 历史发行列表（展示全部三架构 APK 下载链接，前后端全字段实时同步）。
 */

import {
  BACKENDS,
  MIRRORCHYAN_EN_URL,
  MIRRORCHYAN_ZH_URL,
  QQ_COMMUNITY_GROUP,
  QQ_DEV_GROUP,
  RELEASES_URL,
  SHIZUKU_URL,
  SIGNING_FINGERPRINT_COLON,
  SIGNING_FINGERPRINT_COMPACT,
  formatBytes,
  formatDate,
  formatModelSummary,
  getDefaultDownloadMirror,
  getOrderedDownloadMirrors,
  getUiText,
  resolveDownloadLink,
  resolveMeta,
} from "../data/site-data.mjs";
import {
  getAbiCards,
  getAbiDecisionMatrix,
  getChannelComparison,
  getDownloadFaqItems,
  getHardwareTiers,
} from "../data/download-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";
import { renderArtFigure, renderFaqAccordion, renderPage } from "./layout.mjs";

function renderHistoryAbiLinks(r, lang) {
  const entries = [
    { label: "arm64-v8a", asset: r.apk },
    { label: "x86_64", asset: r.apkX86_64 },
    { label: "universal", asset: r.apkUniversal },
  ].filter((item) => item.asset && item.asset.url);

  if (entries.length === 0) return "—";
  return `<div class="history-abi-links">${entries
    .map(({ label, asset }) => {
      const sz = asset.size ? ` (${formatBytes(asset.size)})` : "";
      const link = resolveDownloadLink(asset.url, lang);
      return `<a class="history-abi-pill tnum" href="${escapeHtml(link.href)}"${link.rawHref ? ` data-raw-href="${escapeHtml(link.rawHref)}"` : ""} title="${escapeHtml(asset.name)}">${escapeHtml(label)}${escapeHtml(sz)}${icon("download")}</a>`;
    })
    .join("")}</div>`;
}

export function renderDownloadPage({ lang, release, meta = null, assets = null }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = resolveMeta(meta);
  const t = getUiText(lang, release, m);
  const latest = release?.latest;
  const pre =
    release?.latestPrerelease && release.latestPrerelease.tag !== latest?.tag
      ? release.latestPrerelease
      : null;

  const apk = latest?.apk;
  const resFull = latest?.resourceFull;
  const resLite = latest?.resourceLite;

  const tag = latest?.tag || (m.version ? `v${m.version}` : "latest");
  const pubDate = formatDate(latest?.publishedAt);
  const fullModelsSummary = formatModelSummary(m, lang);
  const apkName = apk?.name || "PetitMeow-arm64-v8a.apk";
  const apkLink = resolveDownloadLink(apk?.url || RELEASES_URL, lang);
  const mirrorUrl = isEn ? MIRRORCHYAN_EN_URL : MIRRORCHYAN_ZH_URL;
  const apkSize = apk?.size ? formatBytes(apk.size) : "";
  const releasePageUrl = latest?.htmlUrl || RELEASES_URL;

  const preApk = pre?.apk;
  const preX86 = pre?.apkX86_64;
  const preUniversal = pre?.apkUniversal;
  const preSize = preApk?.size ? formatBytes(preApk.size) : "";
  const preApkLink = resolveDownloadLink(preApk?.url || RELEASES_URL, lang);
  const preX86Link = resolveDownloadLink(preX86?.url || RELEASES_URL, lang);
  const preUniLink = resolveDownloadLink(preUniversal?.url || RELEASES_URL, lang);
  const resFullLink = resolveDownloadLink(resFull?.url || RELEASES_URL, lang);
  const resLiteLink = resolveDownloadLink(resLite?.url || RELEASES_URL, lang);
  const shaSumsLink = resolveDownloadLink(latest?.shaSumsUrl || RELEASES_URL, lang);

  const defaultMirror = getDefaultDownloadMirror(lang);
  const mirrorPillsHtml = getOrderedDownloadMirrors(lang)
    .map((node) => {
      const active = node.id === defaultMirror;
      const label = isEn ? node.enLabel : node.zhLabel;
      return `<button type="button" class="dl-mirror-pill${active ? " is-active" : ""}" data-dl-mirror="${node.id}" aria-pressed="${active ? "true" : "false"}">${escapeHtml(label)}</button>`;
    })
    .join("");

  const psCmd = `Get-FileHash .\\${apkName} -Algorithm SHA256`;
  const macCmd = `shasum -a 256 ${apkName}`;
  const linuxCmd = `sha256sum ${apkName}`;
  const apkSignerCmd = `apksigner verify --print-certs ${apkName}`;

  const abiCards = getAbiCards(lang);
  const abiMatrix = getAbiDecisionMatrix(lang);
  const hardwareTiers = getHardwareTiers(lang);
  const channels = getChannelComparison(lang);
  const faqItems = getDownloadFaqItems(lang, m);

  const abiCardsHtml = abiCards
    .map((card) => {
      const asset = latest?.[card.assetField] || null;
      const sizeStr = asset?.size ? formatBytes(asset.size) : "";
      const metaLine = asset
        ? [tag, sizeStr, pubDate].filter(Boolean).join(" · ")
        : isEn
          ? "Not attached in current snapshot"
          : "当前版本快照暂未附带此架构包";
      const fileLabel = asset?.name || `PetitMeow-${card.key}.apk`;
      const btnCls = card.recommended ? "btn-primary abi-card__btn" : "btn-secondary abi-card__btn";

      const assetLink = resolveDownloadLink(asset?.url || RELEASES_URL, lang);

      return `<article class="abi-card${card.recommended ? " abi-card--recommended" : ""}">
        <div class="abi-card__head">
          <span class="pastel-icon pastel-icon--${card.tint}">${icon(card.icon)}</span>
          <div class="abi-card__titles">
            <div class="abi-card__title-row">
              <h3 class="abi-card__title tnum">${escapeHtml(card.title)}</h3>
              <span class="pastel-tag pastel-tag--${card.tint}">${escapeHtml(card.badge)}</span>
            </div>
            <p class="abi-card__sub">${escapeHtml(card.subtitle)}</p>
          </div>
        </div>

        <dl class="abi-card__facts">
          <div>
            <dt>${isEn ? "Architecture & Advantages" : "原理与优势"}</dt>
            <dd>${escapeHtml(card.principle)}</dd>
          </div>
          <div>
            <dt>${isEn ? "Supported Devices" : "适用设备"}</dt>
            <dd>${escapeHtml(card.devices)}</dd>
          </div>
          <div>
            <dt>${isEn ? "In-App Update Behavior" : "应用内更新规则"}</dt>
            <dd>${escapeHtml(card.updateNote)}</dd>
          </div>
        </dl>

        <div class="abi-card__footer">
          <div class="abi-card__asset">
            <div class="abi-card__filename tnum" data-release-arch-name="${card.key}">${escapeHtml(fileLabel)}</div>
            <div class="abi-card__meta tnum" data-release-arch-meta="${card.key}">${escapeHtml(metaLine)}</div>
          </div>
          <a class="${btnCls}" href="${escapeHtml(assetLink.href)}"${assetLink.rawHref ? ` data-raw-href="${escapeHtml(assetLink.rawHref)}"` : ""} data-release-arch-link="${card.key}"${card.key === "arm64-v8a" ? " data-release-apk-link" : ""}${asset ? "" : " hidden"}>
            ${icon("download")}
            <span>${escapeHtml(card.ctaLabel)}</span>
            <span class="abi-card__btn-size tnum" data-release-arch-btn-meta="${card.key}">${escapeHtml(sizeStr)}</span>
          </a>
          <a class="btn-secondary abi-card__btn" href="${escapeHtml(releasePageUrl)}" target="_blank" rel="noopener noreferrer" data-release-arch-fallback="${card.key}"${asset ? " hidden" : ""}>
            <span>${escapeHtml(card.unavailableLabel)}</span>
            ${icon("arrow-up-right")}
          </a>
        </div>
      </article>`;
    })
    .join("");

  const abiMatrixRows = abiMatrix
    .map(
      (row) => `<tr>
        <td class="col-key tnum"><strong>${escapeHtml(row.abi)}</strong> <span class="pastel-tag pastel-tag--${row.tint}">${escapeHtml(row.tag)}</span></td>
        <td>${escapeHtml(row.devices)}</td>
        <td>${escapeHtml(row.size)}</td>
        <td>${escapeHtml(row.perf)}</td>
        <td>${escapeHtml(row.pitfall)}</td>
      </tr>`,
    )
    .join("");

  const verifyShaRows = abiCards
    .map((card) => {
      const asset = latest?.[card.assetField] || null;
      const sha = asset?.sha256 || "";
      const keyLabel = isEn ? `${card.key} APK SHA-256` : `${card.key} 文件 SHA-256`;
      return `<div class="verify-line" data-release-arch-sha-row="${card.key}"${sha ? "" : " hidden"}>
        <span class="verify-line__key tnum">${escapeHtml(keyLabel)}</span>
        <code class="verify-line__val tnum" data-release-arch-sha-val="${card.key}">${escapeHtml(sha)}</code>
        <button type="button" class="mini-copy" data-copy-text="${escapeHtml(sha)}" data-release-arch-sha-copy="${card.key}" aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
      </div>`;
    })
    .join("");

  const verifyArchButtons = abiCards
    .map(
      (card, i) =>
        `<button type="button" class="verify-arch-pill${i === 0 ? " is-active" : ""} tnum" aria-pressed="${i === 0 ? "true" : "false"}" data-verify-arch-tab="${card.key}">${escapeHtml(card.key)}</button>`,
    )
    .join("");

  const backendModeCards = BACKENDS.map((b) => {
    const name = isEn ? b.enName : b.zhName;
    const tagText = isEn ? b.enTag : b.zhTag;
    const priv = isEn ? b.enPrivilege : b.zhPrivilege;
    const display = isEn ? b.enDisplay : b.zhDisplay;
    const touch = isEn ? b.enTouch : b.zhTouch;
    const tint = b.id === "shizuku" ? "sky" : b.id === "root" ? "butter" : "blush";
    return `<div class="dl-mode-item">
      <div class="dl-mode-item__head">
        <strong>${escapeHtml(name)}</strong>
        <span class="pastel-tag pastel-tag--${tint}">${escapeHtml(tagText)}</span>
      </div>
      <p class="dl-mode-item__line"><span>${isEn ? "Privilege:" : "权限来源："}</span>${escapeHtml(priv)}</p>
      <p class="dl-mode-item__line"><span>${isEn ? "Display:" : "显示模式："}</span>${escapeHtml(display)}</p>
      <p class="dl-mode-item__line tnum"><span>${isEn ? "Control:" : "触控策略："}</span>${escapeHtml(touch)}</p>
    </div>`;
  }).join("");

  const hardwareRows = hardwareTiers
    .map(
      (row) => `<tr>
        <td class="col-key"><strong>${escapeHtml(row.tier)}</strong></td>
        <td class="tnum">${escapeHtml(row.osAbi)}</td>
        <td class="tnum">${escapeHtml(row.cpuRam)}</td>
        <td class="tnum">${escapeHtml(row.env)}</td>
        <td>${escapeHtml(row.result)}</td>
      </tr>`,
    )
    .join("");

  const channelRows = channels
    .map(
      (ch) => `<tr>
        <td class="col-key"><strong>${escapeHtml(ch.name)}</strong><div class="table-sub"><span class="pastel-tag pastel-tag--${ch.tint}">${escapeHtml(ch.tag)}</span></div></td>
        <td>${escapeHtml(ch.builds)}</td>
        <td>${escapeHtml(ch.assets)}</td>
        <td>${escapeHtml(ch.inApp)}</td>
        <td class="tnum"><a class="text-link" href="${escapeHtml(ch.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ch.cta)}${icon("arrow-up-right")}</a></td>
      </tr>`,
    )
    .join("");

  const faqHtml = renderFaqAccordion(faqItems, "dl-faq-panel");

  const historyRows = (release?.history || [])
    .map((r) => {
      const badge = r.prerelease ? (isEn ? "Preview" : "预览版") : isEn ? "Release" : "正式版";
      return `<tr>
        <td class="col-key tnum"><a href="${escapeHtml(r.htmlUrl)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(r.tag)}</strong></a></td>
        <td>${escapeHtml(badge)}</td>
        <td class="tnum">${escapeHtml(formatDate(r.publishedAt))}</td>
        <td>${renderHistoryAbiLinks(r, lang)}</td>
      </tr>`;
    })
    .join("");

  const bodyHtml = `
    <section class="page-hero wrap">
      <div class="page-hero__grid">
        <div class="page-hero__copy">
          <div class="dl-release-pill">
            <span class="pastel-tag pastel-tag--sky">${isEn ? "Latest Stable" : "最新正式版"}</span>
            <strong class="tnum" data-release-latest-tag>${escapeHtml(tag)}</strong>
            <span aria-hidden="true">·</span>
            <span class="tnum" data-release-latest-date>${escapeHtml(pubDate)}</span>
            <span aria-hidden="true">·</span>
            <a class="text-link" href="${escapeHtml(releasePageUrl)}" target="_blank" rel="noopener noreferrer" data-release-latest-page>${isEn ? "Release Notes" : "版本说明"}${icon("arrow-up-right")}</a>
          </div>
          <h1 class="page-title">${isEn ? "Download, ABI Selection & Verification" : "下载引导、架构选型与校验"}</h1>
          <p class="page-lead">${isEn ? `Official 64-bit Android APKs (arm64-v8a for phones, x86_64 for PC emulators, universal for dual-ABI compatibility) are permanently free and open source on GitHub Releases, with optional MirrorChyan CN CDN acceleration (Community QQ ${QQ_COMMUNITY_GROUP} · Dev QQ ${QQ_DEV_GROUP}, GitHub verification required; no paid groups).` : `PetitMeow 官方提供 arm64-v8a（安卓手机）、x86_64（电脑模拟器）与 universal（双架构通用）三版 64 位安装包，永久开源免费发布于 GitHub Releases，并支持官方认证的 Mirror酱国内高速镜像（交流群 ${QQ_COMMUNITY_GROUP} · 开发群 ${QQ_DEV_GROUP}，无任何付费群）。`}</p>
          <div class="hero-cta-row">
            <a class="btn-primary" href="${escapeHtml(apkLink.href)}"${apkLink.rawHref ? ` data-raw-href="${escapeHtml(apkLink.rawHref)}"` : ""} data-release-apk-link>
              ${icon("download")}
              <span>${isEn ? "Phone APK (arm64-v8a)" : "下载手机版 (arm64-v8a)"}</span>
              <span class="btn-primary__meta tnum" data-release-apk-meta>${escapeHtml(tag)}${apkSize ? ` · ${escapeHtml(apkSize)}` : ""}</span>
            </a>
            <a class="btn-mirror" href="${mirrorUrl}" target="_blank" rel="noopener noreferrer">
              ${icon("flash")}
              <span>${isEn ? "MirrorChyan Fast Download" : "Mirror酱高速下载"}</span>
              ${icon("arrow-up-right")}
            </a>
            <a class="btn-secondary" href="#abi-selection">${icon("cpu")}<span>${isEn ? "Compare 3 ABIs" : "对比三种架构"}</span></a>
          </div>
        </div>
        ${renderArtFigure("tika-download.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika holding a smartphone" : "手绘粗蜡笔风缇卡举手机欢呼插画", "art-figure--page", { eager: true, assets })}
      </div>
    </section>

    <section class="section wrap">
      <div class="guide-step" id="abi-selection">
        <div class="guide-step__num tnum">01</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Choose Your CPU Architecture (arm64-v8a / x86_64 / universal)" : "步骤 1 · 三大架构版本深度选型与直达下载"}</h2>
          <p class="section-desc">${isEn ? "Every official release builds three 64-bit APKs signed by the same persistent Release Keystore for seamless in-place upgrades. Pick the architecture matching your device below to get peak stability and minimum download size:" : "每个官方发行版都会同步产出 3 个 64 位架构安装包，共用同一持久化 Release 证书签名（同通道支持直接覆盖升级）。按你的设备类型一眼选对版本："}</p>

          <div class="abi-quick-strip" role="note">
            <div class="abi-quick-strip__item">
              ${icon("mobile")}
              <span>${isEn ? "<strong>Android Phone / Tablet / ARM Cloud</strong> → <code>arm64-v8a</code>" : "<strong>安卓实体手机 / 平板 / ARM 云机</strong> → <code>arm64-v8a</code>"}</span>
            </div>
            <div class="abi-quick-strip__item">
              ${icon("monitor")}
              <span>${isEn ? "<strong>PC Android Emulator / x86 Cloud</strong> → <code>x86_64</code>" : "<strong>电脑模拟器（MuMu / 雷电 / 蓝叠）/ x86 云机</strong> → <code>x86_64</code>"}</span>
            </div>
            <div class="abi-quick-strip__item">
              ${icon("package")}
              <span>${isEn ? "<strong>Unsure of CPU / Multi-Device</strong> → <code>universal</code>" : "<strong>不确定设备芯片 / 一包多设备复用</strong> → <code>universal</code>"}</span>
            </div>
          </div>

          <div class="dl-mirror-bar" data-dl-mirror-bar role="group" aria-label="${isEn ? "Select download mirror route" : "切换 GitHub 资产下载线路"}">
            <span class="dl-mirror-bar__label">${icon("globe")}<span>${isEn ? "Download Route:" : "下载线路切换："}</span></span>
            <div class="dl-mirror-bar__pills">${mirrorPillsHtml}</div>
            <span class="dl-mirror-bar__hint">${isEn ? "Applies to all APK, resource pack, and history links on this site." : "中文站默认启用国内加速，遇到波动可一键切老牌备用、官网中转或 GitHub 直链。"}</span>
          </div>

          <div class="abi-grid">${abiCardsHtml}</div>

          <aside class="callout callout--warning">
            <div class="callout__title">${icon("alert-triangle")}<span>${isEn ? "32-bit Android (armeabi-v7a / x86) Is Not Supported" : "不支持 32 位安卓系统（armeabi-v7a / 32 位 x86）"}</span></div>
            <div class="callout__body">
              <p>${isEn ? "PetitMeow bundles 64-bit MaaFramework, ONNX Runtime vision models, and 16 KB (0x4000) page-aligned libpetit_agent.so. Legacy 32-bit phones or 32-bit emulator instances will reject installation with INSTALL_FAILED_NO_MATCHING_ABIS — even with the universal APK. Emulator users must create a 64-bit Android 9+ instance." : "PetitMeow 内置 64 位 MaaFramework、ONNX 视觉模型与 16 KB（0x4000）页对齐原生库 libpetit_agent.so，不再提供 32 位构建。老旧纯 32 位手机或 32 位模拟器实例即便下载 universal 通用版也会报 INSTALL_FAILED_NO_MATCHING_ABIS，模拟器用户请务必先新建 64 位 Android 9+ 实例。"}</p>
            </div>
          </aside>

          <h3 class="dl-subhead">${isEn ? "Quick Architecture Comparison Matrix" : "三步快速选型对照表"}</h3>
          <div class="table-scroll">
            <table class="spec-table">
              <thead>
                <tr>
                  <th>${isEn ? "Architecture" : "架构名称"}</th>
                  <th>${isEn ? "Target Devices" : "适用设备"}</th>
                  <th>${isEn ? "Package Size" : "包体大小特点"}</th>
                  <th>${isEn ? "Performance & Compatibility" : "性能与兼容性"}</th>
                  <th>${isEn ? "Common Install Pitfall" : "典型报错与避坑"}</th>
                </tr>
              </thead>
              <tbody>${abiMatrixRows}</tbody>
            </table>
          </div>

          <div class="dl-channel-note" id="preview-channel">
            <div class="dl-channel-note__copy">
              <strong>${isEn ? "Stable vs. Preview / Beta Channels" : "正式版（Stable）与预览 / 测试版（Beta / Preview）通道"}</strong>
              <p>${isEn ? "Above cards always track the latest Stable release. Newer Beta or nightly preview builds appear directly below when ahead of Stable; you can also browse all Preview / Beta releases anytime via GitHub Releases or MirrorChyan." : "上方三张卡片始终追踪最新正式版（Stable），适合日常稳定挂机；当有更新于正式版的 Beta 或每日预览版发布时，下方会自动出现直下条；即使正式版当前最新，也可随时从右侧通道浏览全部历史预览 / 测试版。"}</p>
            </div>
            <div class="dl-channel-note__side">
              <div class="dl-channel-note__status" data-release-pre-empty${pre ? " hidden" : ""}>
                <span class="pastel-tag pastel-tag--sky">${isEn ? "Stable is Latest" : "当前正式版即最新"}</span>
                <span>${isEn ? "No newer pre-release ahead of current Stable." : "当前正式版已包含最新改动。"}</span>
              </div>
              <div class="dl-channel-links">
                <a class="btn-secondary" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer">${icon("flask")}<span>${isEn ? "GitHub Preview / Beta Releases" : "GitHub 预览 / 测试版列表"}</span>${icon("arrow-up-right")}</a>
                <a class="btn-secondary" href="${mirrorUrl}" target="_blank" rel="noopener noreferrer">${icon("flash")}<span>${isEn ? "MirrorChyan Beta Channel" : "Mirror酱测试通道"}</span>${icon("arrow-up-right")}</a>
              </div>
            </div>
          </div>

          <div class="dl-pre-row" data-release-pre-wrap${pre ? "" : " hidden"}>
            <div class="dl-primary-row__info">
              <div class="dl-pre-row__head">
                <span class="pastel-tag pastel-tag--sky">${isEn ? "Newer Beta / Preview Channel" : "更新的测试 / 预览通道"}</span>
                <span class="dl-primary-row__name tnum" data-release-pre-name>${escapeHtml(preApk?.name || "")}</span>
              </div>
              <div class="dl-primary-row__meta tnum" data-release-pre-sub>${escapeHtml(pre ? [pre.tag, preSize, formatDate(pre.publishedAt)].filter(Boolean).join(" · ") : "")}</div>
              <div class="dl-variants" data-release-pre-variants${preX86 || preUniversal ? "" : " hidden"}>
                <span class="dl-variants__label">${isEn ? "Preview other ABIs:" : "预览版其他架构："}</span>
                <a class="text-link tnum" href="${escapeHtml(preX86Link.href)}"${preX86Link.rawHref ? ` data-raw-href="${escapeHtml(preX86Link.rawHref)}"` : ""} data-release-pre-x86_64-link${preX86 ? "" : " hidden"}><span data-release-pre-x86_64-label>${escapeHtml(preX86 ? `x86_64 (${formatBytes(preX86.size)})` : "")}</span>${icon("download")}</a>
                <a class="text-link tnum" href="${escapeHtml(preUniLink.href)}"${preUniLink.rawHref ? ` data-raw-href="${escapeHtml(preUniLink.rawHref)}"` : ""} data-release-pre-universal-link${preUniversal ? "" : " hidden"}><span data-release-pre-universal-label>${escapeHtml(preUniversal ? `universal (${formatBytes(preUniversal.size)})` : "")}</span>${icon("download")}</a>
              </div>
            </div>
            <div class="dl-primary-row__actions">
              <a class="btn-secondary" href="${escapeHtml(preApkLink.href)}"${preApkLink.rawHref ? ` data-raw-href="${escapeHtml(preApkLink.rawHref)}"` : ""} data-release-pre-link>${icon("flask")}<span>${isEn ? "Preview arm64-v8a" : "下载预览版 arm64"}</span></a>
              <a class="text-link" href="${escapeHtml(pre?.htmlUrl || RELEASES_URL)}" target="_blank" rel="noopener noreferrer" data-release-pre-page>${isEn ? "Release Notes" : "查看详情"}${icon("arrow-up-right")}</a>
            </div>
          </div>

          <p class="dl-mirror-note">${isEn ? "GitHub Releases is permanently free. If GitHub downloads are slow in mainland China and you have a MirrorChyan CDK, use MirrorChyan Fast Download above or configure your CDK in App Settings → Update Check." : "GitHub Releases 永久免费直下；如国内直连较慢且已有 Mirror酱 CDK，可点击顶部「Mirror酱高速下载」，或在 App「设置 → 更新检查」填入 CDK 一键加速更新。"}</p>

          <aside class="callout callout--important">
            <div class="callout__title">${icon("flash")}<span>${isEn ? "Migrating from Early Test-Signed Builds" : "早期临时签名包迁移说明"}</span></div>
            <div class="callout__body">
              <p>${isEn ? "If you currently run an early preview (≤ v0.2.3-preview.20261207.562), a local debug build, or a PR artifact, Android will block direct overwrite due to signature difference. First export your Calibration .zip and Island Map Overrides .zip inside the app, uninstall the old APK, then install the official signed APK." : "若你当前装的是更早期的临时测试签名预览版（≤ v0.2.3-preview.20261207.562）、本地 debug 包或 PR 试构建包，跨签名覆盖会被 Android 拦截。请先在「校准模式」导出校准包 .zip、在「岛屿地图编辑器」导出地图覆写 .zip 备份，卸载旧包后再装标注正式 Release 签名的官方构建。"}</p>
            </div>
          </aside>

          <details class="verify-details">
            <summary class="verify-details__summary">
              ${icon("shield-check")}
              <span>${isEn ? "Optional: Verify Signing Certificate SHA-256 & File Integrity (All 3 ABIs)" : "可选高级校验：核对官方签名证书 SHA-256 与三架构文件哈希"}</span>
              ${icon("chevron-down", "verify-details__chev")}
            </summary>
            <div class="verify-details__body">
              <div class="verify-block">
                <div class="verify-line">
                  <span class="verify-line__key">${isEn ? "Signing Cert SHA-256" : "签名证书 SHA-256"}</span>
                  <code class="verify-line__val tnum">${SIGNING_FINGERPRINT_COLON}</code>
                  <button type="button" class="mini-copy" data-copy-text="${SIGNING_FINGERPRINT_COLON}" aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
                </div>
                <div class="verify-line">
                  <span class="verify-line__key">${isEn ? "Compact Hex" : "紧凑格式"}</span>
                  <code class="verify-line__val tnum">${SIGNING_FINGERPRINT_COMPACT}</code>
                  <button type="button" class="mini-copy" data-copy-text="${SIGNING_FINGERPRINT_COMPACT}" aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
                </div>
                ${verifyShaRows}
              </div>

              <div class="verify-arch-bar" role="group" aria-label="${isEn ? "Select APK architecture for checksum commands" : "切换本地校验命令对应的 APK 架构"}">
                <span class="verify-arch-bar__label">${isEn ? "Command target APK:" : "校验命令目标包："}</span>
                ${verifyArchButtons}
              </div>

              <div class="code-grid">
                <div class="code-block">
                  <div class="code-block__head">
                    <span class="code-block__lang">Windows PowerShell</span>
                    <button type="button" class="code-copy" data-copy-code aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
                  </div>
                  <pre><code data-release-ps-cmd>${escapeHtml(psCmd)}</code></pre>
                </div>
                <div class="code-block">
                  <div class="code-block__head">
                    <span class="code-block__lang">macOS</span>
                    <button type="button" class="code-copy" data-copy-code aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
                  </div>
                  <pre><code data-release-mac-cmd>${escapeHtml(macCmd)}</code></pre>
                </div>
                <div class="code-block">
                  <div class="code-block__head">
                    <span class="code-block__lang">Linux</span>
                    <button type="button" class="code-copy" data-copy-code aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
                  </div>
                  <pre><code data-release-linux-cmd>${escapeHtml(linuxCmd)}</code></pre>
                </div>
                <div class="code-block">
                  <div class="code-block__head">
                    <span class="code-block__lang">Android SDK · apksigner</span>
                    <button type="button" class="code-copy" data-copy-code aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
                  </div>
                  <pre><code data-release-apksigner-cmd>${escapeHtml(apkSignerCmd)}</code></pre>
                </div>
              </div>
            </div>
          </details>
        </div>
      </div>

      <div class="guide-step" id="environment-hardware" data-reveal>
        <div class="guide-step__num tnum">02</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Runtime Environment, Permission Modes & Hardware Reference" : "步骤 2 · 权限模式前置准备与四档硬件参考门槛"}</h2>
          <p class="section-desc">${isEn ? "Verify your Android OS, game client package, control backend permission mode, and hardware tier before installing so background virtual display runs smoothly without OS eviction." : "安装前核对系统版本、运行权限模式与设备硬件参考线，避免出现后台被杀、无法建虚拟屏或仅前台受限等问题："}</p>

          <div class="table-scroll">
            <table class="spec-table">
              <thead>
                <tr>
                  <th>${isEn ? "Item" : "核对项"}</th>
                  <th>${isEn ? "Baseline" : "最低与推荐规格"}</th>
                  <th>${isEn ? "Notes" : "补充说明"}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="col-key"><strong>${isEn ? "Android OS" : "Android 系统"}</strong></td>
                  <td class="tnum">${isEn ? "Min Android 9 · Virtual Display 10+ · Best 12+" : "最低 Android 9 · 虚拟屏 10+ · 推荐 12+"}</td>
                  <td>${isEn ? "minSdk 28, targetSdk 36. Background 720P/1080P virtual display requires Android 10+ with Shizuku or Root; Android 12+ gives the best stability." : "minSdk 28，targetSdk 36。后台 720P / 1080P 虚拟屏需 Android 10+ 搭配 Shizuku 或 Root；Android 12+ 综合体验最佳。"}</td>
                </tr>
                <tr>
                  <td class="col-key"><strong>${isEn ? "CPU ABI" : "设备架构"}</strong></td>
                  <td class="tnum">arm64-v8a / x86_64 / universal (64-bit)</td>
                  <td>${isEn ? "16 KB page-aligned native libpetit_agent.so; 32-bit armeabi-v7a and 32-bit x86 are unsupported." : "内置 16 KB 页对齐原生引擎 libpetit_agent.so；仅支持 64 位设备或 64 位模拟器，不支持 32 位架构。"}</td>
                </tr>
                <tr>
                  <td class="col-key"><strong>${isEn ? "Target Game" : "目标游戏端"}</strong></td>
                  <td class="tnum">com.miHoYo.Planet</td>
                  <td>${isEn ? "Defaults to CN Official; globally switchable to Bilibili (com.miHoYo.Planet.bilibili), Global (com.HoYoverse.Planet), or custom package. Set in-game UI Indent = 0.0 (Simplified Chinese UI)." : "默认《星布谷地》官服，全局支持切换 B 服（com.miHoYo.Planet.bilibili）、国际服（com.HoYoverse.Planet）或自定义包名；游戏内须设 UI 缩进 0.0（简体中文界面）。"}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 class="dl-subhead">${isEn ? "Three Control Permission Modes (Pick Before First Run)" : "三种权限模式前置准备"}</h3>
          <div class="dl-mode-grid">${backendModeCards}</div>
          <p class="dl-mirror-note">${isEn ? "Need step-by-step wireless debugging or Android 14–16 MediaProjection setup?" : "需要 Shizuku 无线调试配对步骤或 Android 14–16 录屏授权避坑指南？"} <a class="text-link" href="${prefix}/guide/#backend-wizard">${isEn ? "Open Interactive Backend Wizard" : "打开交互式三后端配置向导"}${icon("arrow-right")}</a></p>

          <h3 class="dl-subhead">${isEn ? "Hardware Reference Thresholds (4 Tiers)" : "硬件参考门槛（结合《星布谷地》官方配置与后台挂机实测）"}</h3>
          <p class="dl-mirror-note">${isEn ? "Calibrated against Petit Planet's official Android baseline (Minimum: Snapdragon 855 / Dimensity 1000 / Kirin 990, 6 GB RAM, Android 9+, ≥ 12 GB storage; Recommended: Snapdragon 8 Gen 1 / Dimensity 9000 / Kirin 9010, 8 GB+ RAM, ≥ 12 GB storage) plus PetitMeow's background virtual display & local vision overhead (CPU inference capped at ≤ 50% cores). Recommend 8 GB+ (12 GB+ ideal) RAM with mainstream 8-core high-clock SoCs for long AFK sessions." : "参考《星布谷地》官方安卓要求（官方最低：骁龙 855 / 天玑 1000 / 麒麟 990、6 GB 内存、Android 9+、预留 ≥ 12 GB 存储；官方推荐：骁龙 8 Gen 1 / 天玑 9000 / 麒麟 9010、8 GB+ 内存、预留 ≥ 12 GB 存储），叠加本工具后台虚拟屏与本地多模型识别开销（线程上限 ≤ 50% 核数），建议 8 GB+（长期后台挂机推荐 12 GB+）内存与 8 核主流高频设备："}</p>
          <div class="table-scroll">
            <table class="spec-table">
              <thead>
                <tr>
                  <th>${isEn ? "Tier" : "分级"}</th>
                  <th>${isEn ? "OS & ABI" : "系统与架构"}</th>
                  <th>${isEn ? "CPU & RAM" : "处理器与内存"}</th>
                  <th>${isEn ? "Storage & Runtime" : "剩余存储与后端"}</th>
                  <th>${isEn ? "Expected Experience" : "运行体验参考"}</th>
                </tr>
              </thead>
              <tbody>${hardwareRows}</tbody>
            </table>
          </div>
          <p class="dl-mirror-note">${isEn ? "After installing, open Settings → Performance & Thermal Guard → Check Device Config inside PetitMeow to inspect all 8 live hardware metrics on your exact device." : "安装完成后可在 App「设置 → 性能与温控守卫 → 检查本机配置」一键查看本机 8 项实测硬件明细与所属档位。"}</p>
        </div>
      </div>

      <div class="guide-step" id="resource-packs" data-reveal>
        <div class="guide-step__num tnum">03</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "APK Bundled Baseline vs. Offline Resource Packs" : "步骤 3 · APK 本体内置资源 vs 离线资源包与导入路径"}</h2>
          <p class="section-desc">${isEn ? "All three APK architectures already embed the complete baseline vision resource pack (assets/pi.zip) — fresh installs do NOT need to download any ZIP. Only download a standalone pack when hot-updating pipelines/templates without reinstalling the APK or performing offline backups." : "三个架构的 APK 本体均已内置完整基线视觉资源（assets/pi.zip），首次安装无需另下任何资源包，装完即可直接运行。仅当你希望不重装 APK 就单独热更新规则/模板或离线备份时，再按需选型导入："}</p>

          <aside class="callout callout--note">
            <div class="callout__title">${icon("layers")}<span>${isEn ? "3-Layer Resource Resolution Priority" : "三层资源解析优先级（升级与热导入零丢失）"}</span></div>
            <div class="callout__body">
              <p>${isEn ? "1. <piRoot>/overrides/ (your live calibrations & map edits — NEVER cleared on APK upgrade or ZIP hot-import) > 2. Hot-imported offline resource ZIP > 3. APK built-in assets/pi.zip baseline." : "1. <piRoot>/overrides/（用户实机校准与岛屿地图覆写，升级 APK 或热导入资源包绝不清空） > 2. 设置页热导入的离线资源包 > 3. APK 内置 assets/pi.zip 默认基线。"}</p>
            </div>
          </aside>

          <div class="table-scroll">
            <table class="spec-table">
              <thead>
                <tr>
                  <th>${isEn ? "Package Type" : "资源包类型"}</th>
                  <th>${isEn ? "Included Contents" : "包含内容"}</th>
                  <th>${isEn ? "When to Use" : "适用场景"}</th>
                  <th>${isEn ? "Direct Download" : "当前版本直链"}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="col-key tnum"><strong>${isEn ? "Full Resource Pack" : "全量离线资源包"}</strong><div class="table-sub">petitmeow-resource-v*.zip / pi.zip</div></td>
                  <td>${escapeHtml(isEn ? `Full 720P/1080P pipelines, templates, redeem codes + ${fullModelsSummary}` : `完整 720P / 1080P 规则、模板、兑换码 + ${fullModelsSummary}`)}</td>
                  <td>${isEn ? "Offline full hot-update including ONNX fishing/coastal/inland neural detection models." : "需要离线热更新完整 ONNX 视觉检测模型与全部模板时选用。"}</td>
                  <td class="tnum">
                    <a class="text-link" href="${escapeHtml(resFullLink.href)}"${resFullLink.rawHref ? ` data-raw-href="${escapeHtml(resFullLink.rawHref)}"` : ""} data-release-resfull-link${resFull ? "" : " hidden"}><span data-release-resfull-label>${escapeHtml(resFull ? `${resFull.name}${resFull.size ? ` (${formatBytes(resFull.size)})` : ""}` : "")}</span>${icon("download")}</a>
                    <a class="text-link" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer" data-release-resfull-fallback${resFull ? " hidden" : ""}>GitHub Releases${icon("arrow-up-right")}</a>
                  </td>
                </tr>
                <tr>
                  <td class="col-key tnum"><strong>${isEn ? "Lite Hot-Update Pack" : "轻量热更资源包"}</strong><div class="table-sub">petitmeow-resource-v*-lite.zip / pi-nomodels.zip</div></td>
                  <td>${isEn ? "Full pipelines, templates, anchors & PP-OCRv6 dict (excludes .onnx vision models; auto-falls back to classical pure vision)" : "完整规则、模板、锚点与词典（不含 .onnx 视觉模型，缺模型自动纯视觉回退）"}</td>
                  <td>${isEn ? "Tiny download (~1–2 MB) when only updating JSON task rules, redeem codes, or templates." : "仅热更新任务配置、兑换码或模板、追求最小下载体积（约 1–2 MB）时选用。"}</td>
                  <td class="tnum">
                    <a class="text-link" href="${escapeHtml(resLiteLink.href)}"${resLiteLink.rawHref ? ` data-raw-href="${escapeHtml(resLiteLink.rawHref)}"` : ""} data-release-reslite-link${resLite ? "" : " hidden"}><span data-release-reslite-label>${escapeHtml(resLite ? `${resLite.name}${resLite.size ? ` (${formatBytes(resLite.size)})` : ""}` : "")}</span>${icon("download")}</a>
                    <a class="text-link" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer" data-release-reslite-fallback${resLite ? " hidden" : ""}>GitHub Releases${icon("arrow-up-right")}</a>
                  </td>
                </tr>
                <tr>
                  <td class="col-key tnum"><strong>${isEn ? "Ed25519 Hotfix & FP32 Models" : "热更包与高精度模型包"}</strong><div class="table-sub">petitmeow-hotfix-v*.zip · models-fp32</div></td>
                  <td>${isEn ? "Ed25519-signed incremental hotfixes, modular ONNX packs (all / fishing / woodcutting / explore / ocr) & FP32 high-precision expansion" : "Ed25519 验签增量热更包、分模块 ONNX 模型热更（all / fishing / woodcutting / explore / ocr）及 FP32 高精度扩展包"}</td>
                  <td>${isEn ? "On-demand only when hot-patching or switching specific vision models to FP32 in Settings." : "仅在热更新或需在设置页切换高精度 FP32 模型时按需下载。"}</td>
                  <td class="tnum">
                    <a class="text-link" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer">GitHub Releases${icon("arrow-up-right")}</a>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 class="dl-subhead">${isEn ? "In-App Offline Import Path" : "App 内离线热导入路径"}</h3>
          <ol class="numbered-steps dl-import-steps">
            <li><span class="step-idx tnum">1</span><span>${isEn ? "Save the downloaded resource .zip file anywhere on your phone's local storage (no manual unzipping required)." : "将下载好的离线资源包 .zip 保存到手机本地存储（无需手动解压）。"}</span></li>
            <li><span class="step-idx tnum">2</span><span>${isEn ? "Open PetitMeow → Settings → Resource Pack Management → Import Offline Resource Pack (Android SAF file picker)." : "打开 PetitMeow → 设置 → 资源包管理 → 导入离线资源包（通过系统文件选择器 SAF 选取该 .zip）。"}</span></li>
            <li><span class="step-idx tnum">3</span><span>${isEn ? "PetitMeow verifies zip-slip path safety and activates the new pipelines immediately while keeping your overrides/ intact." : "客户端自动完成 zip-slip 路径安全校验并热生效，全程保留 overrides/ 个人实机校准与地图覆写。"}</span></li>
          </ol>
        </div>
      </div>

      <div class="guide-step" id="channels-and-tools" data-reveal>
        <div class="guide-step__num tnum">04</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Download Channels Comparison & Companion Tools" : "步骤 4 · 下载渠道对比与配套工具"}</h2>
          <p class="section-desc">${isEn ? "PetitMeow is permanently free and open source (AGPL-3.0-only). Compare the two official download sources below, and grab Shizuku or the official SHA256SUMS.txt manifest if needed." : "PetitMeow 软件本体永久开源免费（AGPL-3.0-only），无任何付费群或本体授权码。下方对比两个官方下载渠道，并附 Shizuku 官网与当前发行版校验清单直链："}</p>

          <div class="table-scroll">
            <table class="spec-table">
              <thead>
                <tr>
                  <th>${isEn ? "Channel" : "下载渠道"}</th>
                  <th>${isEn ? "Covered Builds" : "收录版本"}</th>
                  <th>${isEn ? "Available Assets" : "提供内容"}</th>
                  <th>${isEn ? "In-App Updates" : "应用内更新支持"}</th>
                  <th>${isEn ? "Link" : "入口"}</th>
                </tr>
              </thead>
              <tbody>${channelRows}</tbody>
            </table>
          </div>

          <div class="companion-row">
            <a class="btn-secondary" href="${SHIZUKU_URL}" target="_blank" rel="noopener noreferrer">${icon("layers")}<span>${isEn ? "Official Shizuku Website (shizuku.rikka.app)" : "前往 Shizuku 官网（shizuku.rikka.app）"}</span>${icon("arrow-up-right")}</a>
            <a class="btn-secondary" href="${escapeHtml(shaSumsLink.href)}"${shaSumsLink.rawHref ? ` data-raw-href="${escapeHtml(shaSumsLink.rawHref)}"` : ""} data-release-shasums-link${latest?.shaSumsUrl ? "" : " hidden"}>${icon("shield-check")}<span>SHA256SUMS.txt</span></a>
            <a class="btn-secondary" href="${prefix}/guide/">${icon("compass")}<span>${isEn ? "Next: 3-Min Setup Guide" : "下一步：3 分钟使用引导"}</span></a>
            <a class="btn-secondary" href="${prefix}/docs/setup-backends/">${icon("book")}<span>${isEn ? "Backends Documentation" : "后端与虚拟屏文档"}</span></a>
          </div>
        </div>
      </div>

      <div class="guide-step" id="install-faq" data-reveal>
        <div class="guide-step__num tnum">05</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Installation & Upgrade Troubleshooting FAQ" : "步骤 5 · 安装与升级排障 FAQ"}</h2>
          <p class="section-desc">${isEn ? "Quick fixes for ABI mismatch errors, cross-signature upgrade conflicts, SHA-256 checksum verification, and Chinese OEM sideload prompts." : "高频安装报错一站式排障：架构不匹配、签名冲突备份迁移、SHA-256 校验及国产系统侧载/纯净模式放行："}</p>
          <div class="faq-list">${faqHtml}</div>
        </div>
      </div>
    </section>

    <section class="section section--tinted" id="release-history" data-reveal>
      <div class="wrap">
        <div class="release-band__head">
          <div>
            <h2 class="section-title">${isEn ? "Release History (All 3 ABI Assets)" : "历史发行列表（含三架构产物直链）"}</h2>
            <p class="section-desc">${isEn ? "Recent builds synced directly from huanxin886/PetitMeow on GitHub Releases." : "最近发布于 huanxin886/PetitMeow 的官方版本记录，自动实时同步。"}</p>
          </div>
          <a class="text-link" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer">${isEn ? "Open GitHub Releases" : "前往 GitHub Releases"}${icon("arrow-up-right")}</a>
        </div>
        <div class="table-scroll">
          <table class="spec-table">
            <thead>
              <tr>
                <th>${isEn ? "Version Tag" : "版本标签"}</th>
                <th>${isEn ? "Channel" : "通道"}</th>
                <th>${isEn ? "Published" : "发布日期"}</th>
                <th>${isEn ? "APK Assets (arm64-v8a / x86_64 / universal)" : "三架构 APK 产物"}</th>
              </tr>
            </thead>
            <tbody data-release-history-tbody>${historyRows}</tbody>
          </table>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    lang,
    title: isEn ? "Download & ABI Guide · PetitMeow" : "下载引导与三架构选型 · PetitMeow",
    description: isEn
      ? "Download official PetitMeow APKs (arm64-v8a for Android phones, x86_64 for emulators, universal dual-ABI), verify SHA-256 checksums, compare channels, and check hardware tiers."
      : "下载 PetitMeow 星布喵官方三架构 APK（arm64-v8a 手机版 / x86_64 模拟器版 / universal 通用版），详查选型对比、硬件门槛、离线资源包、SHA-256 校验与安装排障。",
    canonicalPath: isEn ? "/en/download/" : "/download/",
    activeNav: "download",
    bodyHtml,
    pageClass: "page-download",
    pageCssKey: "download",
    release,
    meta: m,
    assets,
  });
}
