/**
 * 专属下载引导页模板（`/download/` & `/en/download/`）。
 * - 可选证书指纹与哈希核验折叠收纳于 <details>；
 * - 统一使用「签名证书 SHA-256」并补充 apksigner verify --print-certs；
 * - 本地校验命令拆分为 Windows PowerShell / macOS / Linux 三块，静态与动态水合完全一致；
 * - 所有表格外包 .table-scroll 杜绝 390px 横向溢出。
 */

import {
  DEFAULT_UPSTREAM_META,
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
  getUiText,
} from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";
import { renderArtFigure, renderPage } from "./layout.mjs";

export function renderDownloadPage({ lang, release, meta = null, spriteSvg }) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const m = meta && typeof meta === "object" ? { ...DEFAULT_UPSTREAM_META, ...meta } : DEFAULT_UPSTREAM_META;
  const t = getUiText(lang, release, m);
  const latest = release?.latest;
  const pre =
    release?.latestPrerelease && release.latestPrerelease.tag !== latest?.tag
      ? release.latestPrerelease
      : null;
  const apk = latest?.apk;
  const apkUniversal = latest?.apkUniversal;
  const apkX86 = latest?.apkX86_64;
  const resFull = latest?.resourceFull;
  const resLite = latest?.resourceLite;
  const tag = latest?.tag || (m.version ? `v${m.version}` : "latest");
  const fullModelsSummary = formatModelSummary(m, lang);
  const apkName = apk?.name || "PetitMeow-arm64-v8a.apk";
  const apkUrl = apk?.url || RELEASES_URL;
  const mirrorUrl = isEn ? MIRRORCHYAN_EN_URL : MIRRORCHYAN_ZH_URL;
  const apkSize = apk?.size ? formatBytes(apk.size) : "";
  const apkSha = apk?.sha256 || "";
  const preApk = pre?.apk;
  const preSize = preApk?.size ? formatBytes(preApk.size) : "";

  const psCmd = `Get-FileHash .\\${apkName} -Algorithm SHA256`;
  const macCmd = `shasum -a 256 ${apkName}`;
  const linuxCmd = `sha256sum ${apkName}`;
  const apkSignerCmd = `apksigner verify --print-certs ${apkName}`;

  const historyRows = (release?.history || [])
    .map((r) => {
      const badge = r.prerelease ? (isEn ? "Preview" : "预览版") : isEn ? "Release" : "正式版";
      return `<tr>
        <td class="col-key tnum"><a href="${escapeHtml(r.htmlUrl)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(r.tag)}</strong></a></td>
        <td>${escapeHtml(badge)}</td>
        <td class="tnum">${escapeHtml(formatDate(r.publishedAt))}</td>
        <td class="tnum">${r.apk ? `<a class="text-link" href="${escapeHtml(r.apk.url)}">${escapeHtml(r.apk.name)}${r.apk.size ? ` (${escapeHtml(formatBytes(r.apk.size))})` : ""}${icon("download")}</a>` : "—"}</td>
      </tr>`;
    })
    .join("");

  const bodyHtml = `
    <section class="page-hero wrap">
      <div class="page-hero__grid">
        <div class="page-hero__copy">
          <h1 class="page-title">${isEn ? "Download & Verify PetitMeow" : "下载引导与校验"}</h1>
          <p class="page-lead">${isEn ? `Official Android arm64-v8a builds are permanently free and open source on GitHub Releases, with optional Mirror酱 fast CDN download for mainland China (Community QQ ${QQ_COMMUNITY_GROUP} · Dev QQ ${QQ_DEV_GROUP}, GitHub verification required; no paid groups).` : `PetitMeow 官方安装包永久开源免费发布于 GitHub Releases，同时支持官方认证的 Mirror酱高速下载源，无任何付费群（官方交流群 ${QQ_COMMUNITY_GROUP} · 开发群 ${QQ_DEV_GROUP}，入群需 GitHub 验证）。按以下 4 步完成下载、选包与可选安全校验。`}</p>
          <div class="hero-cta-row">
            <a class="btn-primary" href="${escapeHtml(apkUrl)}" data-release-apk-link>
              ${icon("download")}
              <span>${isEn ? "Download APK" : "下载主程序 APK"}</span>
              <span class="btn-primary__meta tnum" data-release-apk-meta>${escapeHtml(tag)}${apkSize ? ` · ${escapeHtml(apkSize)}` : ""}</span>
            </a>
            <a class="btn-mirror" href="${mirrorUrl}" target="_blank" rel="noopener noreferrer">
              ${icon("flash")}
              <span>${isEn ? "Mirror酱 Fast Download" : "Mirror酱高速下载"}</span>
              ${icon("arrow-up-right")}
            </a>
            <a class="btn-secondary" href="${prefix}/guide/">${icon("compass")}<span>${isEn ? "Next: 3-Min Setup Guide" : "下一步：3 分钟使用引导"}</span></a>
          </div>
        </div>
        ${renderArtFigure("tika-download.webp", isEn ? "Hand-drawn rough-crayon illustration of Tika holding a smartphone" : "手绘粗蜡笔风缇卡举手机欢呼插画", "art-figure--page")}
      </div>
    </section>

    <section class="section wrap">
      <div class="guide-step" data-reveal>
        <div class="guide-step__num tnum">01</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Check Device & Game Environment" : "步骤 1 · 核对设备与游戏环境"}</h2>
          <div class="table-scroll">
            <table class="spec-table">
              <thead>
                <tr>
                  <th>${isEn ? "Requirement" : "核对项"}</th>
                  <th>${isEn ? "Specification" : "最低与推荐规格"}</th>
                  <th>${isEn ? "Notes" : "补充说明"}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="col-key"><strong>${isEn ? "Android OS" : "Android 系统"}</strong></td>
                  <td class="tnum">Android 9+ (minSdk 28)</td>
                  <td>${isEn ? "Background virtual display requires Android 10+ with Shizuku or Root." : "后台息屏虚拟屏需要 Android 10+ 搭配 Shizuku 或 Root。"}</td>
                </tr>
                <tr>
                  <td class="col-key"><strong>${isEn ? "CPU ABI" : "设备架构"}</strong></td>
                  <td class="tnum">arm64-v8a (16KB page-aligned)</td>
                  <td>${isEn ? "Bundles native C++20 libpetit_agent.so built for 64-bit ARMv8 devices." : "内置 16KB 页对齐原生 libpetit_agent.so，仅支持 64 位 ARM 设备。"}</td>
                </tr>
                <tr>
                  <td class="col-key"><strong>${isEn ? "Target Game" : "目标游戏"}</strong></td>
                  <td class="tnum">com.miHoYo.Planet</td>
                  <td>${isEn ? "CN Petit Planet (Simplified Chinese UI). Set in-game UI Indent = 0.0." : "《星布谷地》国服简体中文端（渠道包可在任务选项改包名）；须设 UI 缩进 0.0。"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="guide-step" data-reveal>
        <div class="guide-step__num tnum">02</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Download Main APK" : "步骤 2 · 下载主程序 APK"}</h2>
          <p class="section-desc">${isEn ? "Formal releases and official builds marked as signed with the official Release key share the same persistent RSA-4096 Release Keystore, enabling seamless in-place upgrades." : "正式版及标注「正式 Release 签名」的官方构建均使用 huanxin886/PetitMeow 持久化 Release 证书签名，支持直接覆盖升级。"}</p>

          <div class="dl-primary-row">
            <div class="dl-primary-row__info">
              <div class="dl-primary-row__name tnum" data-release-apk-name>${escapeHtml(apkName)}</div>
              <div class="dl-primary-row__meta tnum" data-release-apk-sub>${escapeHtml([tag, apkSize, formatDate(latest?.publishedAt)].filter(Boolean).join(" · "))}</div>
            </div>
            <div class="dl-primary-row__actions">
              <a class="btn-primary" href="${escapeHtml(apkUrl)}" data-release-apk-link>${icon("download")}<span>${isEn ? "Direct Download" : "直接下载"}</span></a>
              <a class="btn-mirror" href="${mirrorUrl}" target="_blank" rel="noopener noreferrer">${icon("flash")}<span>${isEn ? "Mirror酱 Fast Download" : "Mirror酱高速下载"}</span>${icon("arrow-up-right")}</a>
            </div>
          </div>
          <p class="dl-mirror-note">${isEn ? "Free users can download directly from GitHub Releases. If you have a Mirror酱 CDK, use Mirror酱 Fast Download above or enter your CDK in App Settings → Check for Updates for one-tap CDN acceleration." : "免费用户直接从 GitHub Releases 下载即可；已有 Mirror酱 CDK 的用户可前往「Mirror酱高速下载」，或在 App「设置 → 更新检查」填入 CDK 一键高速更新。"}</p>

          <div class="dl-variants" data-release-variants-wrap${apkUniversal || apkX86 ? "" : " hidden"}>
            <span class="dl-variants__label">${isEn ? "Other ABI builds:" : "其他架构安装包："}</span>
            <a class="text-link tnum" href="${escapeHtml(apkUniversal?.url || RELEASES_URL)}" data-release-universal-link${apkUniversal ? "" : " hidden"}>
              <span data-release-universal-label>${escapeHtml(apkUniversal ? `universal APK${apkUniversal.size ? ` (${formatBytes(apkUniversal.size)})` : ""}` : "")}</span>
              ${icon("download")}
            </a>
            <a class="text-link tnum" href="${escapeHtml(apkX86?.url || RELEASES_URL)}" data-release-x86_64-link${apkX86 ? "" : " hidden"}>
              <span data-release-x86_64-label>${escapeHtml(apkX86 ? `x86_64 APK${apkX86.size ? ` (${formatBytes(apkX86.size)})` : ""}` : "")}</span>
              ${icon("download")}
            </a>
          </div>

          <div class="dl-pre-row" data-release-pre-wrap${pre ? "" : " hidden"}>
            <div class="dl-primary-row__info">
              <div class="dl-pre-row__head">
                <span class="pastel-tag pastel-tag--sky">${isEn ? "Beta / Preview Channel" : "测试 / 预览通道"}</span>
                <span class="dl-primary-row__name tnum" data-release-pre-name>${escapeHtml(preApk?.name || "")}</span>
              </div>
              <div class="dl-primary-row__meta tnum" data-release-pre-sub>${escapeHtml(pre ? [pre.tag, preSize, formatDate(pre.publishedAt)].filter(Boolean).join(" · ") : "")}</div>
            </div>
            <div class="dl-primary-row__actions">
              <a class="btn-secondary" href="${escapeHtml(preApk?.url || RELEASES_URL)}" data-release-pre-link>${icon("flask")}<span>${isEn ? "Download Preview APK" : "下载测试版 APK"}</span></a>
              <a class="text-link" href="${escapeHtml(pre?.htmlUrl || RELEASES_URL)}" target="_blank" rel="noopener noreferrer" data-release-pre-page>${isEn ? "Release Notes" : "查看详情"}${icon("arrow-up-right")}</a>
            </div>
          </div>

          <aside class="callout callout--important">
            <div class="callout__title">${icon("flash")}<span>${isEn ? "Migrating from Early Test-Signed Builds" : "早期临时签名包迁移说明"}</span></div>
            <div class="callout__body">
              <p>${isEn ? "If you currently run an early preview (≤ v0.2.3-preview.20261207.562), a local debug build, or a PR artifact, Android will block direct overwrite due to signature difference. First export your Calibration .zip and Island Map Overrides .zip inside the app, uninstall the old APK, then install the official signed APK." : "若你当前装的是更早期的临时测试签名预览版（≤ v0.2.3-preview.20261207.562）、本地 debug 包或 PR 试构建包，跨签名覆盖会被 Android 拦截。请先在「校准模式」导出校准包 .zip、在「岛屿地图编辑器」导出地图覆写 .zip 备份，卸载旧包后再装标注正式 Release 签名的官方构建。"}</p>
            </div>
          </aside>

          <details class="verify-details">
            <summary class="verify-details__summary">
              ${icon("shield-check")}
              <span>${isEn ? "Optional: Verify Signing Certificate SHA-256 & File Integrity" : "可选高级校验：核对签名证书 SHA-256 与文件哈希"}</span>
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
                <div class="verify-line" data-release-sha-row${apkSha ? "" : " hidden"}>
                  <span class="verify-line__key">${isEn ? "APK File SHA-256" : "当前 APK SHA-256"}</span>
                  <code class="verify-line__val tnum" data-release-sha-val>${escapeHtml(apkSha)}</code>
                  <button type="button" class="mini-copy" data-copy-text="${escapeHtml(apkSha)}" data-release-sha-copy aria-label="${escapeHtml(t.copy)}">${icon("copy")}<span class="copy-label">${escapeHtml(t.copy)}</span></button>
                </div>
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

      <div class="guide-step" data-reveal>
        <div class="guide-step__num tnum">03</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Offline Resource Packs (Optional Hot-Import)" : "步骤 3 · 离线资源包选型引导（按需热导入）"}</h2>
          <p class="section-desc">${isEn ? "Every APK already embeds the full baseline resource pack — new users do NOT need to download a ZIP. Only grab a standalone pack when hot-updating pipelines or importing offline." : "主程序 APK 已内置完整基线资源，首次安装直接可用，无需额外下载 ZIP。仅当你希望不重装 APK 就单独热更新规则/模板或离线备份时，再按需选型导入："}</p>
          <div class="table-scroll">
            <table class="spec-table">
              <thead>
                <tr>
                  <th>${isEn ? "Package" : "资源包版本"}</th>
                  <th>${isEn ? "Included Models" : "包含内容"}</th>
                  <th>${isEn ? "When to Use" : "适用场景"}</th>
                  <th>${isEn ? "Download" : "直链下载"}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="col-key tnum"><strong>petitmeow-resource-v*.zip</strong></td>
                  <td>${escapeHtml(isEn ? `Full pipelines + ${fullModelsSummary}` : `完整任务规则 + ${fullModelsSummary}`)}</td>
                  <td>${isEn ? "Recommended for hot-importing full ONNX neural detection and templates." : "需要离线热更新完整 ONNX 视觉检测模型与全部模板时选用。"}</td>
                  <td class="tnum">
                    <a class="text-link" href="${escapeHtml(resFull?.url || RELEASES_URL)}" data-release-resfull-link${resFull ? "" : " hidden"}><span data-release-resfull-label>${escapeHtml(resFull ? `${resFull.name}${resFull.size ? ` (${formatBytes(resFull.size)})` : ""}` : "")}</span>${icon("download")}</a>
                    <a class="text-link" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer" data-release-resfull-fallback${resFull ? " hidden" : ""}>GitHub Releases${icon("arrow-up-right")}</a>
                  </td>
                </tr>
                <tr>
                  <td class="col-key tnum"><strong>petitmeow-resource-v*-lite.zip</strong></td>
                  <td>${isEn ? "Full pipelines + PP-OCRv6 (excludes .onnx model)" : "完整任务规则 + PP-OCRv6（不含 .onnx 模型）"}</td>
                  <td>${isEn ? "Smaller hot-update bundle when only updating JSON rules or templates." : "仅热更新任务配置与模板、希望减小下载体积时选用。"}</td>
                  <td class="tnum">
                    <a class="text-link" href="${escapeHtml(resLite?.url || RELEASES_URL)}" data-release-reslite-link${resLite ? "" : " hidden"}><span data-release-reslite-label>${escapeHtml(resLite ? `${resLite.name}${resLite.size ? ` (${formatBytes(resLite.size)})` : ""}` : "")}</span>${icon("download")}</a>
                    <a class="text-link" href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer" data-release-reslite-fallback${resLite ? " hidden" : ""}>GitHub Releases${icon("arrow-up-right")}</a>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="guide-step" data-reveal>
        <div class="guide-step__num tnum">04</div>
        <div class="guide-step__body">
          <h2 class="section-title">${isEn ? "Companion Tool (Shizuku) & Checksums" : "步骤 4 · 配套工具（Shizuku）与官方校验清单"}</h2>
          <p class="section-desc">${isEn ? "To enable 720P background virtual display without Root or PC tethering, install Shizuku from its official website. You can also download SHA256SUMS.txt from the current release." : "若需免 Root、免电脑开启 720P 息屏后台虚拟屏，请从 Shizuku 官网安装配套服务；如需核对官方校验值可直接下载当前发行版的 SHA256SUMS.txt。"}</p>

          <div class="companion-row">
            <a class="btn-secondary" href="${SHIZUKU_URL}" target="_blank" rel="noopener noreferrer">${icon("layers")}<span>${isEn ? "Official Shizuku Website (shizuku.rikka.app)" : "前往 Shizuku 官网（shizuku.rikka.app）"}</span>${icon("arrow-up-right")}</a>
            <a class="btn-secondary" href="${escapeHtml(latest?.shaSumsUrl || RELEASES_URL)}" data-release-shasums-link${latest?.shaSumsUrl ? "" : " hidden"}>${icon("shield-check")}<span>SHA256SUMS.txt</span></a>
          </div>
        </div>
      </div>
    </section>

    <section class="section section--tinted" data-reveal>
      <div class="wrap">
        <div class="release-band__head">
          <div>
            <h2 class="section-title">${isEn ? "Release History" : "历史发行列表"}</h2>
            <p class="section-desc">${isEn ? "Recent builds published on huanxin886/PetitMeow." : "最近发布于 huanxin886/PetitMeow 的官方版本记录。"}</p>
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
                <th>${isEn ? "APK Asset" : "APK 产物"}</th>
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
    title: isEn ? "Download Guide · PetitMeow" : "下载引导与校验 · PetitMeow",
    description: isEn
      ? "Download official PetitMeow arm64-v8a APKs, verify release signing certificate SHA-256, and choose offline resource packs."
      : "下载 PetitMeow 星布喵官方 arm64-v8a APK，按需核对签名证书 SHA-256 与文件哈希，获取离线资源包与 Shizuku 配套工具。",
    canonicalPath: isEn ? "/en/download/" : "/download/",
    activeNav: "download",
    bodyHtml,
    spriteSvg,
    pageClass: "page-download",
    release,
    meta: m,
  });
}
