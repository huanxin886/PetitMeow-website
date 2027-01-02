/**
 * 交互式任务参数速查中心与错误码排障中心模板（零外部 CDN / 零运行时数据库）：
 * - `/docs/reference/` & `/en/docs/reference/`：全部任务与配置选项，支持 8 大分组过滤、
 *   成熟度筛选（stable / new / experimental）、实时关键词过滤与确定性深链 `#task-<TaskName>` / `#opt-<OptionName>`；
 * - `/docs/troubleshooting/` & `/en/docs/troubleshooting/`：结构化错误码排障中心（承接 App 诊断卡 `#err-<CODE>` 深链），
 *   旧版上游无 help_index.json 时平滑回退至高频症状排障卡；
 * - 路由按需加载 `/assets/reference.<8hex>.css` 与 `/assets/reference.<8hex>.js`，首页零增量。
 */

import {
  REPO_URL,
  getDocCatalog,
  getFeatureGroups,
  getUiText,
  resolveMeta,
} from "../data/site-data.mjs";
import { icon } from "../data/icons.mjs";
import { escapeHtml } from "../../scripts/lib/markdown.mjs";
import { renderPage } from "./layout.mjs";
import {
  getSidebarSections,
  renderDocPager,
  renderDocsSidebar,
  renderMobileTocDrawer,
} from "./docs.mjs";

const MATURITY_META = {
  stable: { tint: "sky", zh: "稳定", en: "Stable" },
  new: { tint: "butter", zh: "新增", en: "New" },
  experimental: { tint: "blush", zh: "实验性", en: "Experimental" },
};

const OPTION_TYPE_LABELS = {
  select: { zh: "单选", en: "Select" },
  switch: { zh: "开关", en: "Switch" },
  input: { zh: "输入", en: "Input" },
  checkbox: { zh: "多选", en: "Multi" },
};

const ERROR_DOMAIN_META = {
  runtime: {
    zh: "运行时与守护保护",
    en: "Runtime & Guards",
    zhDesc: "任务执行中断、工具耐久耗尽、体力与模型熔断等运行期状态码。",
    enDesc: "Task execution guards, tool durability stops, stamina checks, and inference circuit breakers.",
  },
  cross_end: {
    zh: "跨端与原生 Agent",
    en: "Cross-End & Native Agent",
    zhDesc: "Kotlin 客户端与 C++20 Native Agent 跨端通信、视觉帧与控制器错误码。",
    enDesc: "Cross-process communication, native C++20 Agent frames, and controller errors.",
  },
  storage_and_config: {
    zh: "存储与配置校验",
    en: "Storage & PI Config",
    zhDesc: "资源目录挂载、JSON/PI V2 配置解析、枚举越界与本地持久化错误码。",
    enDesc: "Resource root mounting, PI V2 config validation, invalid enum values, and local storage errors.",
  },
  precheck_and_visit: {
    zh: "启动预检与好友拜访",
    en: "Precheck & Visit",
    zhDesc: "运行前硬件/分辨率/权限预检项、启动准备失败与好友拜访失败原因码。",
    enDesc: "Pre-run hardware/display/permission checks, launch preparation failures, and visit failure reasons.",
  },
};

const SEVERITY_META = {
  error: { tint: "blush", zh: "错误", en: "Error" },
  fatal: { tint: "blush", zh: "严重", en: "Fatal" },
  warn: { tint: "butter", zh: "警告", en: "Warn" },
  warning: { tint: "butter", zh: "警告", en: "Warn" },
  info: { tint: "sky", zh: "提示", en: "Info" },
};

const ACTION_TYPE_LABELS = {
  OPEN_SHIZUKU_AUTH: { zh: "前往 Shizuku 授权", en: "Open Shizuku Auth" },
  SWITCH_BACKEND: { zh: "切换运行后端", en: "Switch Control Backend" },
  OPEN_DEVELOPER_SETTINGS: { zh: "打开系统开发者选项", en: "Open Developer Options" },
  OPEN_BATTERY_OPTIMIZATION: { zh: "关闭系统省电限制", en: "Disable Battery Optimization" },
  OPEN_CALIBRATION: { zh: "进入实机校准模式", en: "Open Live Calibration" },
  JUMP_SETTING_INFERENCE: { zh: "定位推理加速设置", en: "Open Inference Settings" },
  JUMP_SETTING_DISPLAY: { zh: "定位显示与虚拟屏设置", en: "Open Display Settings" },
  JUMP_TASK_OPTIONS: { zh: "调整任务参数选项", en: "Open Task Options" },
  REVERIFY_RESOURCES: { zh: "重校验并修复资源包", en: "Reverify Resource Pack" },
  EXPORT_DIAG_BUNDLE: { zh: "导出脱敏诊断包", en: "Export Diagnostic Bundle" },
  OPEN_OFFICIAL_DOC: { zh: "查阅官方排障文档", en: "Open Official Guide" },
  RETRY_RUN: { zh: "调整后重新运行", en: "Retry Run" },
  NONE: { zh: "按步骤人工核对", en: "Follow Manual Steps" },
};

/**
 * 旧版上游无 help_index.json 时的平滑回退高频症状排障卡（严禁编造虚构错误码）。
 */
export const FALLBACK_SYMPTOM_CARDS = [
  {
    id: "abi-mismatch",
    domain: "install",
    severity: "error",
    keywords: "INSTALL_FAILED_NO_MATCHING_ABIS missing x86_64 arm64 universal 32位 模拟器",
    zh: {
      title: "安装报 INSTALL_FAILED_NO_MATCHING_ABIS 或模拟器提示 missing x86_64",
      cause: "下载的 APK 架构与设备 CPU 不匹配，或电脑模拟器创建了不支持的 32 位实例。",
      steps: [
        "实体安卓手机和平板下载 arm64-v8a，Windows/macOS 模拟器下载 x86_64，不确定选 universal。",
        "若模拟器是 32 位实例，先在多开器中新建 Android 9+ 64 位实例后再安装。",
      ],
      linkPath: "/download/#install-faq",
      linkText: "查看架构选型与安装 FAQ",
    },
    en: {
      title: "INSTALL_FAILED_NO_MATCHING_ABIS or Emulator Warns missing x86_64",
      cause: "APK ABI does not match the target CPU, or the emulator instance is 32-bit.",
      steps: [
        "Install arm64-v8a on Android phones/tablets, x86_64 on PC emulators, or universal if unsure.",
        "If running a 32-bit emulator instance, create a 64-bit Android 9+ instance first.",
      ],
      linkPath: "/download/#install-faq",
      linkText: "Open ABI & Install FAQ",
    },
  },
  {
    id: "restricted-settings",
    domain: "permission",
    severity: "warn",
    keywords: "受限设置 受限制的设置 Android 13 无障碍 Accessibility restricted settings",
    zh: {
      title: "Android 13+ 无障碍开关灰显，提示「受限设置」",
      cause: "Android 13 及以上系统默认拦截侧载应用直接开启无障碍权限。",
      steps: [
        "打开系统「设置 → 应用 → PetitMeow」，点击右上角三点菜单，选择「允许受限设置」。",
        "返回系统无障碍设置页重新开启 PetitMeow 服务。",
      ],
      linkPath: "/docs/setup-backends/",
      linkText: "阅读后端与权限配置指南",
    },
    en: {
      title: "Accessibility Toggle Greyed Out on Android 13+ (Restricted Settings)",
      cause: "Android 13+ blocks sideloaded APKs from enabling Accessibility until explicitly allowed.",
      steps: [
        "Open System Settings -> Apps -> PetitMeow -> top-right menu -> Allow restricted settings.",
        "Return to Accessibility settings and enable PetitMeow.",
      ],
      linkPath: "/docs/setup-backends/",
      linkText: "Read Backends Guide",
    },
  },
  {
    id: "capture-black-screen",
    domain: "display",
    severity: "error",
    keywords: "黑屏 整个屏幕 单个应用 MediaProjection 录屏 冻结 entire screen black screen",
    zh: {
      title: "Android 14–16 前台录屏黑屏或切换弹窗后画面冻结",
      cause: "系统录屏授权弹窗误选了「单个应用」，导致切换界面时截帧失效。",
      steps: [
        "停止当前任务并重新点击启动，在系统录屏弹窗中选择「整个屏幕」。",
        "如设备支持 Shizuku 或 Root，优先改用 720P 后台虚拟屏彻底绕开前台录屏限制。",
      ],
      linkPath: "/guide/#backend-wizard",
      linkText: "查看三后端配置向导",
    },
    en: {
      title: "Black or Frozen Screen Capture on Android 14–16",
      cause: "MediaProjection permission was granted to 'A single app' instead of 'Entire screen'.",
      steps: [
        "Stop the run, start again, and choose 'Entire screen' in the system capture dialog.",
        "If Shizuku or Root is available, switch to the 720P background virtual display.",
      ],
      linkPath: "/guide/#backend-wizard",
      linkText: "Open Backend Wizard",
    },
  },
  {
    id: "resolution-ui-indent",
    domain: "display",
    severity: "warn",
    keywords: "720P 1080P UI缩进 ui_indent 偏移 点击不准 校准 智能分辨率 HarmonyOS",
    zh: {
      title: "按钮点击偏移、识图命中低或鸿蒙设备分辨率跳变",
      cause: "游戏内 UI 缩进未设为 0.0、系统开启了智能分辨率降档，或非 16:9 前台屏未校准。",
      steps: [
        "在游戏内打开「手机 → 设置 → 画面 → UI缩进」，将其设为 0.0 并关闭偏色护眼滤镜。",
        "华为/荣耀设备关闭系统「智能分辨率」，前台非 16:9 屏进入校准模式执行四角自动校准。",
      ],
      linkPath: "/docs/calibration-guide/",
      linkText: "查看实机校准指南",
    },
    en: {
      title: "Misaligned Taps, Low Recognition Accuracy, or Smart Resolution Scaling",
      cause: "In-game UI Indent is not 0.0, OEM smart resolution changed screen metrics, or a non-16:9 screen needs calibration.",
      steps: [
        "Set in-game Phone -> Settings -> Display -> UI Indent to 0.0 and disable tint filters.",
        "Turn off OEM Smart Resolution; run 1-frame AutoCornerCalibrator on non-16:9 foreground screens.",
      ],
      linkPath: "/docs/calibration-guide/",
      linkText: "Open Live Calibration Guide",
    },
  },
  {
    id: "export-diagnostics",
    domain: "diagnostics",
    severity: "info",
    keywords: "petit_diag zip 日志 诊断包 反馈 Issue 导出",
    zh: {
      title: "遇到偶发卡死或闪退，如何收集脱敏排查信息",
      cause: "纯文字描述缺少帧状态与运行日志，难以复现具体卡点。",
      steps: [
        "在 App 任务页或设置页诊断工具中导出脱敏诊断包 petit_diag_*.zip（自动遮黑 UID）。",
        "核对压缩包内无私人信息后，附带机型、Android 版本与运行模式提交至 GitHub Issues。",
      ],
      linkPath: "/docs/manual/",
      linkText: "查看用户手册排障章节",
    },
    en: {
      title: "How to Export a Redacted Diagnostic Bundle for Crashes or Stalls",
      cause: "Text descriptions alone lack frame states and runtime traces needed to diagnose stalls.",
      steps: [
        "Export a redacted petit_diag_*.zip bundle from the app diagnostics tab (UID is masked automatically).",
        "Attach device model, Android version, backend mode, and the zip to GitHub Issues.",
      ],
      linkPath: "/docs/manual/",
      linkText: "Open User Manual",
    },
  },
];

function collectTaskOptionTree(directOptions, optionsMap, isEn = false) {
  const result = [];
  const visited = new Set();

  const walk = (optName, depth, parentCaseLabel = "") => {
    if (!optName || visited.has(optName)) return;
    const opt = optionsMap[optName];
    if (!opt) return;
    visited.add(optName);
    result.push({ opt, depth, parentCaseLabel });
    const optTitle = isEn && opt.enLabel ? opt.enLabel : opt.label;
    for (const c of opt.cases || []) {
      const caseTitle = isEn && c.enLabel ? c.enLabel : c.label;
      for (const sub of c.option || []) {
        walk(sub, depth + 1, `${optTitle} = ${caseTitle}`);
      }
    }
  };

  for (const name of directOptions || []) {
    walk(name, 0, "");
  }
  return result;
}

function renderOptionBlock(entry, { isEn, renderedOptionIds, anchorCopyLabel }) {
  const { opt, depth, parentCaseLabel } = entry;
  const optId = `opt-${opt.name}`;
  const isPrimary = !renderedOptionIds.has(optId);
  if (isPrimary) renderedOptionIds.add(optId);

  const optLabel = isEn && opt.enLabel ? opt.enLabel : opt.label;
  const optDesc = isEn && opt.enDescription ? opt.enDescription : opt.description;
  const typeMeta = OPTION_TYPE_LABELS[opt.type] || { zh: opt.type, en: opt.type };
  const typeLabel = isEn ? typeMeta.en : typeMeta.zh;
  const nestedClass = depth > 0 ? " ref-opt--nested" : "";

  if (!isPrimary) {
    return `<div class="ref-opt${nestedClass}">
      <div class="ref-opt__head">
        <div class="ref-opt__name-wrap">
          <span class="ref-opt__label">${escapeHtml(optLabel)}</span>
          <a class="ref-opt__ref-link tnum" href="#${escapeHtml(optId)}">${escapeHtml(opt.name)}</a>
        </div>
        <span class="pastel-tag pastel-tag--muted">${escapeHtml(typeLabel)}</span>
      </div>
    </div>`;
  }

  const casesHtml =
    opt.cases?.length > 0
      ? `<div class="ref-opt__cases">${opt.cases
          .map((c) => {
            const isDef = opt.defaultCase && c.name === opt.defaultCase;
            const defTag = isDef ? (isEn ? " (default)" : "（默认）") : "";
            const cLabel = isEn && c.enLabel ? c.enLabel : c.label;
            const cDesc = isEn && c.enDescription ? c.enDescription : c.description;
            return `<div class="ref-opt__case${isDef ? " ref-opt__case--default" : ""}">
              <span class="ref-opt__case-name"><strong>${escapeHtml(cLabel)}</strong> <code class="ref-code">${escapeHtml(c.name)}</code>${escapeHtml(defTag)}</span>
              ${cDesc ? `<span class="ref-opt__case-desc">${escapeHtml(cDesc)}</span>` : ""}
            </div>`;
          })
          .join("")}</div>`
      : "";

  const inputsHtml =
    opt.inputs?.length > 0
      ? `<div class="ref-opt__inputs">${opt.inputs
          .map((inp) => {
            const inpLabel = isEn && inp.enLabel ? inp.enLabel : inp.label;
            const inpDesc = isEn && inp.enDescription ? inp.enDescription : inp.description;
            return `<div class="ref-opt__input-row">
              <span><strong>${escapeHtml(inpLabel)}</strong> (<code class="ref-code">${escapeHtml(inp.name)}</code> · ${escapeHtml(inp.pipelineType)})${inpDesc ? ` — ${escapeHtml(inpDesc)}` : ""}</span>
              ${inp.defaultValue !== "" ? `<span class="tnum">${isEn ? "Default:" : "默认值："}${escapeHtml(inp.defaultValue)}</span>` : ""}
            </div>`;
          })
          .join("")}</div>`
      : "";

  const condNote = parentCaseLabel
    ? `<span class="pastel-tag pastel-tag--muted">${isEn ? "When" : "条件"}: ${escapeHtml(parentCaseLabel)}</span>`
    : "";

  return `<div class="ref-opt${nestedClass}" id="${escapeHtml(optId)}" data-ref-option="${escapeHtml(opt.name)}">
    <div class="ref-opt__head">
      <div class="ref-opt__name-wrap">
        <span class="ref-opt__label">${escapeHtml(optLabel)}</span>
        <code class="ref-id">${escapeHtml(opt.name)}</code>
        ${condNote}
      </div>
      <div class="ref-opt__meta">
        <span class="pastel-tag pastel-tag--muted">${escapeHtml(typeLabel)}</span>
        <button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(optId)}" aria-label="${escapeHtml(anchorCopyLabel)}" title="${escapeHtml(anchorCopyLabel)}">${icon("hashtag")}</button>
      </div>
    </div>
    ${optDesc ? `<p class="ref-opt__desc">${escapeHtml(optDesc)}</p>` : ""}
    ${casesHtml}
    ${inputsHtml}
  </div>`;
}

/**
 * 渲染交互式任务与参数速查页（`/docs/reference/` & `/en/docs/reference/`）。
 */
export function renderReferencePage({
  lang,
  doc,
  meta = null,
  release = null,
  prevDoc = null,
  nextDoc = null,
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
  const groupLabel = sections.find((s) => s.key === doc.group)?.title || (isEn ? "Docs" : "文档");
  const editUrl = `${REPO_URL}/blob/main/resource/interface.json`;
  const anchorCopyLabel = isEn ? "Copy deep link" : "复制直达锚点链接";

  const optionsMap = m.options || {};
  const tasks = Array.isArray(m.tasks) ? m.tasks : [];
  const globalOptNames = Array.isArray(m.globalOptions) ? m.globalOptions : [];
  const featureGroups = getFeatureGroups(m, lang);
  const featureGroupById = Object.fromEntries(featureGroups.map((g) => [g.id, g]));

  // 统计每个任务被哪些预设引用
  const taskToPresets = new Map();
  for (const preset of Array.isArray(m.presets) ? m.presets : []) {
    const presetDisplay = isEn && preset.enLabel ? preset.enLabel : preset.label || preset.name;
    for (const taskName of preset.tasks || []) {
      if (!taskToPresets.has(taskName)) taskToPresets.set(taskName, []);
      taskToPresets.get(taskName).push(presetDisplay);
    }
  }

  // 按上游 group 顺序组织任务
  const groupDefs = (Array.isArray(m.groups) && m.groups.length > 0 ? m.groups : featureGroups.map((g) => ({ name: g.id, label: g.title, description: g.desc }))).map(
    (g) => {
      const fg = featureGroupById[g.name];
      const groupTasks = tasks.filter((tk) => tk.group?.includes(g.name));
      return {
        id: g.name,
        title: isEn ? g.enLabel || fg?.enTitle || g.label || g.name : g.label || g.name,
        desc: isEn ? g.enDescription || fg?.enDesc || g.description || "" : g.description || fg?.zhDesc || "",
        tasks: groupTasks,
      };
    },
  );

  // 未归入已知分组的兜底任务（防未来上游增组遗漏）
  const knownGroupIds = new Set(groupDefs.map((g) => g.id));
  const orphanTasks = tasks.filter((tk) => !tk.group?.some((gid) => knownGroupIds.has(gid)));
  if (orphanTasks.length > 0) {
    groupDefs.push({
      id: "other",
      title: isEn ? "Other Tasks" : "其他任务",
      desc: "",
      tasks: orphanTasks,
    });
  }

  const renderedOptionIds = new Set();
  const toc = [];

  // 1. 全局选项区块
  const globalTree = collectTaskOptionTree(globalOptNames, optionsMap, isEn);
  let globalHtml = "";
  if (globalTree.length > 0) {
    toc.push({ depth: 2, id: "group-global", text: isEn ? "Global Options" : "全局选项" });
    const globalOptsHtml = globalTree
      .map((entry) => renderOptionBlock(entry, { isEn, renderedOptionIds, anchorCopyLabel }))
      .join("\n");

    globalHtml = `<section class="ref-group" id="group-global" data-ref-section="global">
      <h2 class="doc-heading">
        <span>${isEn ? "Global Options" : "全局配置选项"}</span>
        <button type="button" class="heading-anchor" data-copy-anchor="#group-global" aria-label="${escapeHtml(anchorCopyLabel)}" title="${escapeHtml(anchorCopyLabel)}">${icon("hashtag")}</button>
      </h2>
      <p class="ref-group__desc">${isEn ? "Applied across all tasks unless overridden inside a specific task." : "对全部任务生效的全局设置，单任务仍可按需覆盖。"}</p>
      <div class="ref-list">
        <details class="ref-card" open data-ref-item data-group="global" data-maturity="stable">
          <summary class="ref-card__summary">
            <div class="ref-card__main">
              <div class="ref-card__title-row">
                <span class="ref-card__title">${isEn ? "Client Server & Shared Policies" : "游戏渠道服与全局策略"}</span>
                <span class="pastel-tag pastel-tag--sky tnum">${globalTree.length} ${isEn ? "options" : "项参数"}</span>
              </div>
              <p class="ref-card__sub">${escapeHtml(globalOptNames.join(" · "))}</p>
            </div>
            ${icon("chevron-down", "ref-card__chev")}
          </summary>
          <div class="ref-card__body">
            <div class="ref-opt-list">${globalOptsHtml}</div>
          </div>
        </details>
      </div>
    </section>`;
  }

  // 2. 八大任务分组区块
  const groupsHtml = groupDefs
    .filter((g) => g.tasks.length > 0)
    .map((grp) => {
      const groupAnchor = `group-${grp.id}`;
      toc.push({ depth: 2, id: groupAnchor, text: `${grp.title} (${grp.tasks.length})` });

      const cardsHtml = grp.tasks
        .map((task) => {
          const mat = MATURITY_META[task.maturity] || MATURITY_META.stable;
          const optTree = collectTaskOptionTree(task.option, optionsMap, isEn);
          const taskId = `task-${task.name}`;
          const taskLabel = isEn && task.enLabel ? task.enLabel : task.label;
          const taskDesc = isEn && task.enDescription ? task.enDescription : task.description;
          const presetsUsing = taskToPresets.get(task.name) || [];

          const optsHtml =
            optTree.length > 0
              ? `<div class="ref-opt-section">
                  <div class="ref-opt-section__title tnum">${isEn ? `Configurable Options (${optTree.length})` : `可配置参数（${optTree.length} 项）`}</div>
                  <div class="ref-opt-list">
                    ${optTree
                      .map((entry) => renderOptionBlock(entry, { isEn, renderedOptionIds, anchorCopyLabel }))
                      .join("\n")}
                  </div>
                </div>`
              : "";

          const presetsHtml =
            presetsUsing.length > 0
              ? `<div class="ref-preset-row">
                  <span>${isEn ? "Included in presets:" : "所属内置预设："}</span>
                  ${presetsUsing.map((p) => `<span class="ref-preset-chip">${escapeHtml(p)}</span>`).join("")}
                </div>`
              : "";

          return `<details class="ref-card" id="${escapeHtml(taskId)}" data-ref-item data-group="${escapeHtml(grp.id)}" data-maturity="${escapeHtml(task.maturity)}">
            <summary class="ref-card__summary">
              <div class="ref-card__main">
                <div class="ref-card__title-row">
                  <span class="ref-card__title">${escapeHtml(taskLabel)}</span>
                  <code class="ref-id">${escapeHtml(task.name)}</code>
                </div>
                <div class="ref-card__badges">
                  <span class="pastel-tag pastel-tag--${mat.tint}">${escapeHtml(isEn ? mat.en : mat.zh)}</span>
                  <span class="pastel-tag pastel-tag--muted tnum">${optTree.length} ${isEn ? "options" : "项参数"}</span>
                </div>
              </div>
              ${icon("chevron-down", "ref-card__chev")}
            </summary>
            <div class="ref-card__body">
              ${taskDesc ? `<p class="ref-card__desc">${escapeHtml(taskDesc)}</p>` : ""}
              ${presetsHtml}
              <div class="ref-card__actions">
                <button type="button" class="ref-copy-link" data-copy-anchor="#${escapeHtml(taskId)}">${icon("copy")}<span class="copy-label">${isEn ? "Copy task link" : "复制任务直达链接"}</span></button>
              </div>
              ${optsHtml}
            </div>
          </details>`;
        })
        .join("\n");

      return `<section class="ref-group" id="${escapeHtml(groupAnchor)}" data-ref-section="${escapeHtml(grp.id)}">
        <h2 class="doc-heading">
          <span>${escapeHtml(grp.title)}</span>
          <button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(groupAnchor)}" aria-label="${escapeHtml(anchorCopyLabel)}" title="${escapeHtml(anchorCopyLabel)}">${icon("hashtag")}</button>
        </h2>
        ${grp.desc ? `<p class="ref-group__desc">${escapeHtml(grp.desc)}</p>` : ""}
        <div class="ref-list">${cardsHtml}</div>
      </section>`;
    })
    .join("\n");

  // 3. 兜底渲染任何未在任务树中出现的孤立选项，保证 meta.optionCount 100% 全部有 #opt-* 锚点
  const orphanOptNames = Object.keys(optionsMap).filter((name) => !renderedOptionIds.has(`opt-${name}`));
  let orphanOptHtml = "";
  if (orphanOptNames.length > 0) {
    toc.push({ depth: 2, id: "group-extra-options", text: isEn ? "Additional Options" : "其他参数" });
    orphanOptHtml = `<section class="ref-group" id="group-extra-options" data-ref-section="extra">
      <h2 class="doc-heading"><span>${isEn ? "Additional Options" : "其他配置选项"}</span></h2>
      <div class="ref-list">
        <details class="ref-card" open data-ref-item data-group="extra" data-maturity="stable">
          <summary class="ref-card__summary">
            <div class="ref-card__main"><span class="ref-card__title tnum">${orphanOptNames.length} ${isEn ? "options" : "项参数"}</span></div>
            ${icon("chevron-down", "ref-card__chev")}
          </summary>
          <div class="ref-card__body">
            <div class="ref-opt-list">
              ${orphanOptNames
                .map((n) => renderOptionBlock({ opt: optionsMap[n], depth: 0, parentCaseLabel: "" }, { isEn, renderedOptionIds, anchorCopyLabel }))
                .join("\n")}
            </div>
          </div>
        </details>
      </div>
    </section>`;
  }

  const groupFilterPills = [
    `<button type="button" class="ref-pill is-active" data-ref-group="all" aria-pressed="true">${isEn ? "All" : "全部分组"} <span class="tnum">${tasks.length}</span></button>`,
    ...(globalTree.length > 0
      ? [
          `<button type="button" class="ref-pill" data-ref-group="global" aria-pressed="false">${isEn ? "Global" : "全局"} <span class="tnum">${globalTree.length}</span></button>`,
        ]
      : []),
    ...groupDefs
      .filter((g) => g.tasks.length > 0)
      .map(
        (g) =>
          `<button type="button" class="ref-pill" data-ref-group="${escapeHtml(g.id)}" aria-pressed="false">${escapeHtml(g.title)} <span class="tnum">${g.tasks.length}</span></button>`,
      ),
  ].join("");

  const maturityCounts = {
    stable: tasks.filter((tk) => tk.maturity === "stable").length,
    new: tasks.filter((tk) => tk.maturity === "new").length,
    experimental: tasks.filter((tk) => tk.maturity === "experimental").length,
  };
  const maturityPills = [
    `<button type="button" class="ref-pill is-active" data-ref-maturity="all" aria-pressed="true">${isEn ? "All" : "全部"}</button>`,
    ...["stable", "new", "experimental"]
      .filter((key) => maturityCounts[key] > 0)
      .map((key) => {
        const metaItem = MATURITY_META[key];
        return `<button type="button" class="ref-pill" data-ref-maturity="${key}" aria-pressed="false">${escapeHtml(isEn ? metaItem.en : metaItem.zh)} <span class="tnum">${maturityCounts[key]}</span></button>`;
      }),
  ].join("");

  const tocLinks = toc
    .map(
      (item) =>
        `<li class="toc-item toc-item--h${item.depth}"><a class="toc-link" href="#${escapeHtml(item.id)}" data-toc-link="${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`,
    )
    .join("");

  const totalItems = tasks.length + (globalTree.length > 0 ? 1 : 0);

  const bodyHtml = `
    <div class="docs-shell wrap">
      <aside class="docs-sidebar" aria-label="${isEn ? "Documentation navigation" : "文档侧栏导航"}">
        ${renderDocsSidebar(lang, doc.slug, catalog, sections)}
      </aside>

      <article class="docs-main" data-ref-root="tasks">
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

        <div class="ref-stats">
          <div class="ref-stat"><strong class="tnum">${m.taskCount}</strong><span>${isEn ? "Tasks" : "任务总数"}</span></div>
          <div class="ref-stat"><strong class="tnum">${m.optionCount}</strong><span>${isEn ? "Options" : "配置参数"}</span></div>
          <div class="ref-stat"><strong class="tnum">${m.groupCount}</strong><span>${isEn ? "Groups" : "功能分组"}</span></div>
          <div class="ref-stat"><strong class="tnum">${m.presetCount}</strong><span>${isEn ? "Presets" : "内置预设"}</span></div>
        </div>

        <div class="ref-toolbar" data-ref-toolbar>
          <div class="ref-search-wrap">
            <span class="ref-search-ico" aria-hidden="true">${icon("search")}</span>
            <input type="search" class="ref-search-input" data-ref-search placeholder="${isEn ? "Filter by task ID, option name, or keyword (e.g. PetitSixPondFishing, ReelTimeoutS)…" : "按任务 ID、中文名或参数名筛选（如 PetitSixPondFishing、抛竿策略、UI）…"}" aria-label="${isEn ? "Filter tasks and options" : "筛选任务与参数"}" autocomplete="off" spellcheck="false">
            <button type="button" class="ref-search-clear" data-ref-clear hidden aria-label="${isEn ? "Clear filter" : "清空筛选"}">${icon("xmark")}</button>
          </div>

          <div class="ref-filter-group">
            <span class="ref-filter-label">${isEn ? "Group" : "分组"}</span>
            <div class="ref-filter-pills" role="group" aria-label="${isEn ? "Filter by group" : "按分组筛选"}">${groupFilterPills}</div>
          </div>

          <div class="ref-filter-group">
            <span class="ref-filter-label">${isEn ? "Maturity" : "成熟度"}</span>
            <div class="ref-filter-pills" role="group" aria-label="${isEn ? "Filter by maturity" : "按成熟度筛选"}">${maturityPills}</div>
          </div>

          <div class="ref-toolbar__foot">
            <span class="ref-count tnum" data-ref-count data-total="${totalItems}">${
              isEn ? `Showing ${totalItems} / ${totalItems} sections` : `当前显示 ${totalItems} / ${totalItems} 项`
            }</span>
            <div class="ref-toolbar__actions">
              <button type="button" class="text-btn" data-ref-expand-all>${isEn ? "Expand visible" : "展开当前"}</button>
              <button type="button" class="text-btn" data-ref-collapse-all>${isEn ? "Collapse all" : "全部折叠"}</button>
            </div>
          </div>
        </div>

        <div class="ref-empty" data-ref-empty hidden>
          <p class="ref-empty__text">${isEn ? "No tasks or options match the current filter." : "没有匹配当前条件的任务或参数。"}</p>
          <button type="button" class="btn-secondary" data-ref-reset>${isEn ? "Reset filters" : "重置筛选条件"}</button>
        </div>

        ${globalHtml}
        ${groupsHtml}
        ${orphanOptHtml}

        <div class="docs-source-bar">
          <a class="text-link" href="${escapeHtml(editUrl)}" target="_blank" rel="noopener noreferrer">${icon("github")}<span>${isEn ? "View interface.json on GitHub" : "在 GitHub 查看 interface.json 真源"}</span>${icon("arrow-up-right")}</a>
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
    activeNav: "docs",
    bodyHtml,
    pageClass: "page-doc page-reference",
    pageCssKeys: ["docs", "reference"],
    pageJsKey: "reference",
    release,
    meta: m,
    assets,
  });
}

/**
 * 渲染错误码排障中心页面（`/docs/troubleshooting/` & `/en/docs/troubleshooting/`）。
 */
export function renderTroubleshootingPage({
  lang,
  doc,
  meta = null,
  release = null,
  prevDoc = null,
  nextDoc = null,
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
  const groupLabel = sections.find((s) => s.key === doc.group)?.title || (isEn ? "Docs" : "文档");
  const editUrl = `${REPO_URL}/blob/main/resource/resource/data/help_index.json`;
  const anchorCopyLabel = isEn ? "Copy error deep link" : "复制错误码直达链接";

  const errors = m.helpIndex?.available ? m.helpIndex.errors : [];
  const hasStructured = errors.length > 0;
  const toc = [];

  let statsHtml = "";
  let filterBarHtml = "";
  let contentHtml = "";

  if (hasStructured) {
    // 按域分组（保持 help_index.json 确定性域顺序）
    const domainGroups = [];
    const byDomain = new Map();
    for (const err of errors) {
      if (!byDomain.has(err.domain)) {
        const g = { domain: err.domain, items: [] };
        byDomain.set(err.domain, g);
        domainGroups.push(g);
      }
      byDomain.get(err.domain).items.push(err);
    }

    const obsCount = m.helpIndex.observabilityErrorCount || errors.filter((e) => e.source === "ObservabilityErrorCode" && e.code !== "UNKNOWN").length;
    statsHtml = `<div class="ref-stats">
      <div class="ref-stat"><strong class="tnum">${errors.length}</strong><span>${isEn ? "Total Codes" : "收录错误码"}</span></div>
      <div class="ref-stat"><strong class="tnum">${obsCount}</strong><span>${isEn ? "Observability Codes" : "跨端诊断码"}</span></div>
      <div class="ref-stat"><strong class="tnum">${domainGroups.length}</strong><span>${isEn ? "Domains" : "故障分类域"}</span></div>
      <div class="ref-stat"><strong class="tnum">100%</strong><span>${isEn ? "App Deep-Link Ready" : "支持 App 深链直达"}</span></div>
    </div>`;

    const domainPills = [
      `<button type="button" class="ref-pill is-active" data-ref-group="all" aria-pressed="true">${isEn ? "All" : "全部分类"} <span class="tnum">${errors.length}</span></button>`,
      ...domainGroups.map((g) => {
        const dm = ERROR_DOMAIN_META[g.domain] || { zh: g.domain, en: g.domain };
        return `<button type="button" class="ref-pill" data-ref-group="${escapeHtml(g.domain)}" aria-pressed="false">${escapeHtml(isEn ? dm.en : dm.zh)} <span class="tnum">${g.items.length}</span></button>`;
      }),
    ].join("");

    const normSev = (s) => (s === "warning" ? "warn" : s === "fatal" ? "error" : s || "warn");
    const sevCounts = { error: 0, warn: 0, info: 0 };
    for (const err of errors) {
      const k = normSev(err.severity);
      if (k in sevCounts) sevCounts[k]++;
    }

    const sevPills = [
      `<button type="button" class="ref-pill is-active" data-ref-maturity="all" aria-pressed="true">${isEn ? "All" : "全部"}</button>`,
      ...["error", "warn", "info"]
        .filter((k) => sevCounts[k] > 0)
        .map((k) => {
          const sm = SEVERITY_META[k];
          return `<button type="button" class="ref-pill" data-ref-maturity="${k}" aria-pressed="false">${escapeHtml(isEn ? sm.en : sm.zh)} <span class="tnum">${sevCounts[k]}</span></button>`;
        }),
    ].join("");

    filterBarHtml = `<div class="ref-toolbar" data-ref-toolbar>
      <div class="ref-search-wrap">
        <span class="ref-search-ico" aria-hidden="true">${icon("search")}</span>
        <input type="search" class="ref-search-input" data-ref-search placeholder="${isEn ? "Paste an error code or symptom (e.g. GUARD_TOOL_BROKEN, MODEL_EP_CIRCUIT_OPEN)…" : "粘贴错误码或故障现象（如 GUARD_TOOL_BROKEN、黑屏、虚拟屏）…"}" aria-label="${isEn ? "Filter error codes" : "筛选错误码"}" autocomplete="off" spellcheck="false">
        <button type="button" class="ref-search-clear" data-ref-clear hidden aria-label="${isEn ? "Clear filter" : "清空筛选"}">${icon("xmark")}</button>
      </div>

      <div class="ref-filter-group">
        <span class="ref-filter-label">${isEn ? "Domain" : "故障域"}</span>
        <div class="ref-filter-pills" role="group" aria-label="${isEn ? "Filter by domain" : "按故障域筛选"}">${domainPills}</div>
      </div>

      <div class="ref-filter-group">
        <span class="ref-filter-label">${isEn ? "Severity" : "级别"}</span>
        <div class="ref-filter-pills" role="group" aria-label="${isEn ? "Filter by severity" : "按级别筛选"}">${sevPills}</div>
      </div>

      <div class="ref-toolbar__foot">
        <span class="ref-count tnum" data-ref-count data-total="${errors.length}">${
          isEn ? `Showing ${errors.length} / ${errors.length} codes` : `当前显示 ${errors.length} / ${errors.length} 条错误码`
        }</span>
        <div class="ref-toolbar__actions">
          <button type="button" class="text-btn" data-ref-expand-all>${isEn ? "Expand visible" : "展开当前"}</button>
          <button type="button" class="text-btn" data-ref-collapse-all>${isEn ? "Collapse all" : "全部折叠"}</button>
        </div>
      </div>
    </div>`;

    contentHtml = domainGroups
      .map((grp) => {
        const dm = ERROR_DOMAIN_META[grp.domain] || {
          zh: grp.domain,
          en: grp.domain,
          zhDesc: "",
          enDesc: "",
        };
        const domId = `domain-${grp.domain}`;
        const domTitle = isEn ? dm.en : dm.zh;
        const domDesc = isEn ? dm.enDesc : dm.zhDesc;
        toc.push({ depth: 2, id: domId, text: `${domTitle} (${grp.items.length})` });

        const cardsHtml = grp.items
          .map((err) => {
            const loc = isEn ? err.en : err.zh;
            const fb = isEn ? err.zh : err.en;
            const errTitle = loc.title || fb.title || err.code;
            const errHint = loc.hint || fb.hint || "";
            const errCause = loc.cause || fb.cause || "";
            const errNext = loc.nextActionLabel || fb.nextActionLabel || "";
            const steps = loc.steps?.length ? loc.steps : fb.steps || [];
            const sevKey = normSev(err.severity);
            const sm = SEVERITY_META[sevKey] || SEVERITY_META.warn;
            const actMeta = ACTION_TYPE_LABELS[err.actionType] || ACTION_TYPE_LABELS.NONE;
            const errAnchor = `err-${err.code}`;

            const altSearch = (isEn ? err.zh.title : err.en.title) || "";

            const stepsHtml =
              steps.length > 0
                ? `<div class="ref-err-steps-title">${isEn ? "Fix Steps" : "排查与处理步骤"}</div>
                   <ol class="ref-err-steps">${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>`
                : "";

            const metaChips = [
              err.source ? `${isEn ? "Source" : "来源"}: ${err.source}` : "",
              err.module ? `${isEn ? "Module" : "模块"}: ${err.module}` : "",
              err.stage ? `${isEn ? "Stage" : "阶段"}: ${err.stage}` : "",
              err.retryPolicy ? `${isEn ? "Retry" : "重试策略"}: ${err.retryPolicy}` : "",
              `${isEn ? "App Action" : "应用内动作"}: ${errNext || (isEn ? actMeta.en : actMeta.zh)}`,
            ]
              .filter(Boolean)
              .map((txt) => `<span class="ref-err-meta__item">${escapeHtml(txt)}</span>`)
              .join("");

            const errSummarySub = errHint || errCause;

            return `<details class="ref-card ref-err-card" id="${escapeHtml(errAnchor)}" data-ref-item data-group="${escapeHtml(err.domain)}" data-maturity="${escapeHtml(sevKey)}"${altSearch ? ` data-search-alt="${escapeHtml(altSearch.toLowerCase())}"` : ""}>
              <summary class="ref-card__summary">
                <div class="ref-card__main">
                  <div class="ref-card__title-row">
                    <code class="ref-code">${escapeHtml(err.code)}</code>
                    <span class="ref-card__title">${escapeHtml(errTitle)}</span>
                  </div>
                  ${errSummarySub ? `<p class="ref-card__sub">${escapeHtml(errSummarySub)}</p>` : ""}
                </div>
                <div class="ref-card__badges">
                  <span class="pastel-tag pastel-tag--${sm.tint}">${escapeHtml(isEn ? sm.en : sm.zh)}</span>
                  ${icon("chevron-down", "ref-card__chev")}
                </div>
              </summary>
              <div class="ref-card__body">
                ${errCause && errCause !== errSummarySub ? `<p class="ref-err-cause"><strong>${isEn ? "Cause: " : "原因说明："}</strong>${escapeHtml(errCause)}</p>` : ""}
                ${stepsHtml}
                <div class="ref-err-meta">${metaChips}</div>
                <div class="ref-card__actions">
                  <button type="button" class="ref-copy-link" data-copy-anchor="#${escapeHtml(errAnchor)}">${icon("copy")}<span class="copy-label">${isEn ? "Copy deep link" : "复制错误码链接"}</span></button>
                </div>
              </div>
            </details>`;
          })
          .join("\n");

        return `<section class="ref-group" id="${escapeHtml(domId)}" data-ref-section="${escapeHtml(grp.domain)}">
          <h2 class="doc-heading">
            <span>${escapeHtml(domTitle)}</span>
            <button type="button" class="heading-anchor" data-copy-anchor="#${escapeHtml(domId)}" aria-label="${escapeHtml(anchorCopyLabel)}" title="${escapeHtml(anchorCopyLabel)}">${icon("hashtag")}</button>
          </h2>
          ${domDesc ? `<p class="ref-group__desc">${escapeHtml(domDesc)}</p>` : ""}
          <div class="ref-list">${cardsHtml}</div>
        </section>`;
      })
      .join("\n");
  } else {
    // 旧版上游回退：无 help_index.json 时平滑展示高频排障卡
    toc.push({ depth: 2, id: "domain-common", text: isEn ? "Common Issues" : "高频故障排查" });
    filterBarHtml = `<div class="ref-toolbar" data-ref-toolbar>
      <div class="ref-search-wrap">
        <span class="ref-search-ico" aria-hidden="true">${icon("search")}</span>
        <input type="search" class="ref-search-input" data-ref-search placeholder="${isEn ? "Filter common issues (e.g. ABI, restricted settings, black screen)…" : "筛选高频故障（如 模拟器、受限设置、黑屏、720P）…"}" aria-label="${isEn ? "Filter issues" : "筛选故障"}" autocomplete="off" spellcheck="false">
        <button type="button" class="ref-search-clear" data-ref-clear hidden aria-label="${isEn ? "Clear filter" : "清空筛选"}">${icon("xmark")}</button>
      </div>
      <div class="ref-toolbar__foot">
        <span class="ref-count tnum" data-ref-count data-total="${FALLBACK_SYMPTOM_CARDS.length}">${
          isEn
            ? `Showing ${FALLBACK_SYMPTOM_CARDS.length} / ${FALLBACK_SYMPTOM_CARDS.length} guides`
            : `当前显示 ${FALLBACK_SYMPTOM_CARDS.length} / ${FALLBACK_SYMPTOM_CARDS.length} 项排查卡`
        }</span>
      </div>
    </div>`;

    const noticeHtml = `<aside class="callout callout--note">
      <div class="callout__title">${icon("info-circle")}<span>${isEn ? "Structured Error Catalog Sync" : "结构化错误码同步说明"}</span></div>
      <div class="callout__body"><p>${
        isEn
          ? "The current upstream snapshot does not include resource/resource/data/help_index.json yet. Common symptom fixes are shown below; structured error codes will populate automatically once synced."
          : "当前上游构建源暂未包含 resource/resource/data/help_index.json，先展示高频故障排查卡；同步新版上游后会自动渲染全量结构化错误码。"
      }</p></div>
    </aside>`;

    const cardsHtml = FALLBACK_SYMPTOM_CARDS.map((card) => {
      const loc = isEn ? card.en : card.zh;
      const sm = SEVERITY_META[card.severity] || SEVERITY_META.warn;
      const cardId = `symptom-${card.id}`;
      return `<details class="ref-card ref-err-card" id="${escapeHtml(cardId)}" open data-ref-item data-group="${escapeHtml(card.domain)}" data-maturity="${escapeHtml(card.severity)}" data-search-alt="${escapeHtml(card.keywords.toLowerCase())}">
        <summary class="ref-card__summary">
          <div class="ref-card__main">
            <div class="ref-card__title-row">
              <span class="ref-card__title">${escapeHtml(loc.title)}</span>
            </div>
          </div>
          <div class="ref-card__badges">
            <span class="pastel-tag pastel-tag--${sm.tint}">${escapeHtml(isEn ? sm.en : sm.zh)}</span>
            ${icon("chevron-down", "ref-card__chev")}
          </div>
        </summary>
        <div class="ref-card__body">
          <p class="ref-err-cause"><strong>${isEn ? "Cause: " : "原因说明："}</strong>${escapeHtml(loc.cause)}</p>
          <ol class="ref-err-steps">${loc.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
          <div class="ref-card__actions">
            <a class="text-link" href="${prefix}${loc.linkPath}">${escapeHtml(loc.linkText)}${icon("arrow-right")}</a>
            <button type="button" class="ref-copy-link" data-copy-anchor="#${escapeHtml(cardId)}">${icon("copy")}<span class="copy-label">${isEn ? "Copy link" : "复制链接"}</span></button>
          </div>
        </div>
      </details>`;
    }).join("\n");

    contentHtml = `${noticeHtml}
      <section class="ref-group" id="domain-common" data-ref-section="common">
        <h2 class="doc-heading"><span>${isEn ? "Common Symptom Fixes" : "高频故障排查卡"}</span></h2>
        <div class="ref-list">${cardsHtml}</div>
      </section>`;
  }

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

      <article class="docs-main" data-ref-root="troubleshooting">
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

        ${statsHtml}
        ${filterBarHtml}

        <div class="ref-empty" data-ref-empty hidden>
          <p class="ref-empty__text">${isEn ? "No matching error codes found." : "没有匹配当前条件的错误码。"}</p>
          <button type="button" class="btn-secondary" data-ref-reset>${isEn ? "Reset filters" : "重置筛选条件"}</button>
        </div>

        ${contentHtml}

        <div class="docs-source-bar">
          <a class="text-link" href="${escapeHtml(editUrl)}" target="_blank" rel="noopener noreferrer">${icon("github")}<span>${isEn ? "View help_index.json on GitHub" : "在 GitHub 查看 help_index.json 真源"}</span>${icon("arrow-up-right")}</a>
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
    activeNav: "docs",
    bodyHtml,
    pageClass: "page-doc page-troubleshooting",
    pageCssKeys: ["docs", "reference"],
    pageJsKey: "reference",
    release,
    meta: m,
    assets,
  });
}
