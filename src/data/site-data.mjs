/**
 * PetitMeow 官网结构化内容与站点常量（中英双语）。
 * 所有动态数量、预设清单、模型列表、MCP 规模与贡献者名单均由构建期 upstreamMeta 单源派生，
 * 杜绝官网与上游 PetitMeow 主仓出现双份硬编码漂移。
 */

export const SITE_ORIGIN = "https://petitmeow.cn";
export const REPO_SLUG = "huanxin886/PetitMeow";
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const ISSUES_URL = `${REPO_URL}/issues`;
export const SHIZUKU_URL = "https://shizuku.rikka.app/";
export const MIRRORCHYAN_ZH_URL = "https://mirrorchyan.com/zh/projects?rid=PetitMeow";
export const MIRRORCHYAN_EN_URL = "https://mirrorchyan.com/en/projects?rid=PetitMeow";
export const QQ_COMMUNITY_GROUP = "152598498";
export const QQ_DEV_GROUP = "1139544355";

export const SIGNING_FINGERPRINT_COLON =
  "38:87:D9:63:02:D8:7B:F1:8D:48:71:39:CD:4B:4B:33:7B:51:86:01:41:D1:31:B1:65:AB:8F:AD:14:5D:46:67";
export const SIGNING_FINGERPRINT_COMPACT =
  "3887d96302d87bf18d487139cd4b4b337b51860141d131b165ab8fad145d4667";

export const ART_ASSETS = [
  "tika-hero.webp",
  "tika-download.webp",
  "tika-guide.webp",
  "tika-mascot.webp",
];

/**
 * 构建期未传入 upstreamMeta 时的结构兜底（仅用于孤立单测，正式构建一律由 upstream-meta.mjs 实时派生）。
 */
export const DEFAULT_UPSTREAM_META = {
  version: "0.4.2",
  taskCount: 48,
  groupCount: 8,
  presetCount: 8,
  optionCount: 314,
  pointCount: 18,
  roiCount: 33,
  anchorCount: 51,
  templateCount: 50,
  redeemCodeCount: 11,
  mcpToolCount: 62,
  mcpResourceCount: 6,
  tasks: [],
  groups: [],
  presets: [],
  models: [],
  contributors: {
    schemaVersion: 1,
    generatedAt: "",
    repos: {
      petitmeow: REPO_SLUG,
      upstream: "architect9331/MaaPetit",
    },
    stats: { total: 0, petitmeow: 0, upstream: 0, both: 0 },
    list: [],
  },
};

/**
 * 从 manifest.json 派生双精度 ONNX 视觉模型组数（排除 OCR 与 _int8 伴生文件）。
 */
export function countVisionModelPairs(meta) {
  const m = resolveMeta(meta);
  const models = Array.isArray(m.models) ? m.models : [];
  const baseVision = models.filter(
    (item) =>
      item.fileName?.endsWith(".onnx") &&
      !item.role?.startsWith("ocr_") &&
      !item.fileName.endsWith("_int8.onnx"),
  );
  return baseVision.length > 0 ? baseVision.length : 9;
}

function resolveMeta(meta) {
  return meta && typeof meta === "object" ? { ...DEFAULT_UPSTREAM_META, ...meta } : DEFAULT_UPSTREAM_META;
}

/**
 * 格式化字节大小为清晰可读字符串（如 63.8 MB / 219 KB）。
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * 格式化 ISO 日期为 YYYY-MM-DD。
 */
export function formatDate(iso) {
  if (!iso || typeof iso !== "string") return "";
  return iso.slice(0, 10);
}

/**
 * 根据 manifest.json 真实模型清单生成双语模型摘要文本（上游增删模型自动同步）。
 */
export function formatModelSummary(meta, lang = "zh") {
  const m = resolveMeta(meta);
  const models = Array.isArray(m.models) ? m.models : [];
  const hasOcr = models.some((item) => item.role?.startsWith("ocr_"));
  const visionModels = models.filter(
    (item) => item.fileName?.endsWith(".onnx") && !item.role?.startsWith("ocr_"),
  );

  const parts = [];
  if (hasOcr || models.length === 0) {
    parts.push("PP-OCRv6 small");
  }
  if (visionModels.length > 0) {
    const names = visionModels.map((item) => {
      const sz = item.size ? formatBytes(item.size) : "";
      return sz ? `${item.fileName} (${sz})` : item.fileName;
    });
    parts.push(...names);
  } else {
    parts.push(lang === "en" ? "ONNX vision models" : "ONNX 视觉模型");
  }

  return parts.join(lang === "en" ? " + " : " + ");
}

/**
 * 网页端可自由切换的 5 档免费开源（SIL OFL 1.1）与原生字体预设（默认：kuaile 元气甜圆）。
 * 未选中的字体 0 字节请求，仅在访客点击切换时按需注入带内容哈希的独立字体样式表。
 */
export const FONT_PRESETS = [
  {
    id: "kuaile",
    zhShort: "甜圆",
    enShort: "Sweet",
    zhName: "元气甜圆（默认）",
    enName: "Playful Sweet (Default)",
    zhDesc: "站酷快乐体 + Fredoka · 软萌可爱招牌字",
    enDesc: "ZCOOL KuaiLe + Fredoka · Playful rounded headings",
  },
  {
    id: "marker",
    zhShort: "漫圆",
    enShort: "Comic",
    zhName: "星布漫圆",
    enName: "Starlight Comic",
    zhDesc: "霞鹜漫黑 + Nunito · 绘本圆润清晰",
    enDesc: "LXGW Marker Gothic + Nunito · Crisp cozy comic",
  },
  {
    id: "wenkai",
    zhShort: "文楷",
    enShort: "Book",
    zhName: "温润手账",
    enName: "Warm Journal",
    zhDesc: "霞鹜文楷 + Nunito · 温柔绘本楷韵",
    enDesc: "LXGW WenKai + Nunito · Soft storybook serif feel",
  },
  {
    id: "modern",
    zhShort: "现代",
    enShort: "Modern",
    zhName: "极净大厂",
    enName: "Modern Clean",
    zhDesc: "精简 Geist · 现代几何高可读",
    enDesc: "Geist Latin · Clean geometric precision",
  },
  {
    id: "system",
    zhShort: "原生",
    enShort: "Native",
    zhName: "极速原生（0 KB）",
    enName: "Zero-KB Native",
    zhDesc: "纯系统字体栈 · 零字体网络请求",
    enDesc: "Pure OS system fonts · Zero font download",
  },
];

/**
 * 5 张真机实拍脱敏 Android 客户端竖屏截图（统一 540×1102 WebP，零状态栏隐私）。
 * 将画面最饱满、顶部纯黑占比仅 0.3% 的 app-home.webp 排为首屏默认图，消除旧版黑框观感。
 */
export function getAppScreens(meta) {
  const m = resolveMeta(meta);
  return [
    {
      key: "home",
      file: "app-home.webp",
      zhTitle: "首页概览与后台虚拟屏",
      enTitle: "Home Overview & Virtual Display",
      zhCaption: "Shizuku 已授权、720P 息屏后台模式与服务就绪状态",
      enCaption: "Shizuku authorized, 720P background display & service readiness",
    },
    {
      key: "themes",
      file: "app-themes.webp",
      zhTitle: "4 套主题风格与纯黑 OLED",
      enTitle: "4 UI Themes & Pure-Black OLED",
      zhCaption: "经典暖石蓝 / Arc 精密视界 / 星屿暖纸 / 自定义主题编辑器即时切换",
      enCaption: "Switch between Warm Stone, Arc Precision, Warm Paper & Custom Theme Editor",
    },
    {
      key: "settings",
      file: "app-settings.webp",
      zhTitle: "硬件急停 · MCP · AI 与三后端",
      enTitle: "Emergency Stop · MCP · AI & Backends",
      zhCaption: `双音量硬件急停、Mirror酱高速更新、本地 MCP（${m.mcpToolCount} 工具）与独立 BYOK AI`,
      enCaption: `Hardware emergency stop, Mirror酱 fast updates, opt-in local MCP (${m.mcpToolCount} tools) & BYOK AI`,
    },
    {
      key: "tasks",
      file: "app-tasks.webp",
      zhTitle: "任务编排与实时指标",
      enTitle: "Task Queue & Live Metrics",
      zhCaption: `日常领奖一条龙、离线运行与 ${m.taskCount} 项任务快捷编排`,
      enCaption: `Daily claims pipeline, offline execution & ${m.taskCount}-task queue`,
    },
    {
      key: "diagnostics",
      file: "app-diagnostics.webp",
      zhTitle: "运行诊断与离线调试包",
      enTitle: "Run Diagnostics & Debug Bundle",
      zhCaption: "多维日志排障视图、UID 遮黑检视与一键导出脱敏 ZIP",
      enCaption: "Multi-channel run logs, UID-masked snapshots & one-tap diagnostic ZIP export",
    },
  ];
}

export const APP_SCREENS = getAppScreens();
export const SCREEN_ASSETS = APP_SCREENS.map((s) => s.file);

/**
 * 文档路由映射表：将上游 PetitMeow 仓库的 Markdown 文件映射为站内稳定 URL。
 */
export function getDocCatalog(meta) {
  const m = resolveMeta(meta);
  const contribTotal = m.contributors?.stats?.total || 0;
  return [
    {
      slug: "readme",
      group: "user",
      zhFile: "README.md",
      enFile: "README.en.md",
      zhTitle: "项目总览 (README)",
      enTitle: "Project Overview (README)",
      zhDesc: `直接同步自上游主仓 README：功能全景、${m.taskCount} 项任务与 ${m.presetCount} 套预设总表、路线图与贡献者墙。`,
      enDesc: `Synced directly from upstream README: feature overview, all ${m.taskCount} tasks & ${m.presetCount} presets, roadmap, and contributors.`,
      icon: "file-text",
    },
    {
      slug: "manual",
      group: "user",
      zhFile: "docs/zh/user/manual.md",
      enFile: "docs/en/user/manual.md",
      zhTitle: "用户手册",
      enTitle: "User Manual",
      zhDesc: `${m.taskCount} 项任务、${m.presetCount} 套一键预设、实时指标、岛屿小地图与硬件急停完整参考。`,
      enDesc: `Complete guide to all ${m.taskCount} tasks, ${m.presetCount} presets, live metrics, minimap editor, and safety guardrails.`,
      icon: "book",
    },
    {
      slug: "setup-backends",
      group: "user",
      zhFile: "docs/zh/user/setup-backends.md",
      enFile: "docs/en/user/setup-backends.md",
      zhTitle: "后端与虚拟屏配置",
      enTitle: "Backends & Virtual Display",
      zhDesc: "Shizuku 无线调试、Root 与无障碍 + MediaProjection 三后端配置与降级差异。",
      enDesc: "Configure Shizuku wireless debugging, Root, or Accessibility + MediaProjection and degradation rules.",
      icon: "layers",
    },
    {
      slug: "calibration-guide",
      group: "user",
      zhFile: "docs/zh/user/calibration-guide.md",
      enFile: "docs/en/user/calibration-guide.md",
      zhTitle: "实机校准指南",
      enTitle: "Live Calibration Guide",
      zhDesc: `${m.anchorCount} 个锚点与 ROI 槽位、单帧四角自动校准与 overrides/ 升级保留层。`,
      enDesc: `${m.anchorCount} point & ROI slots, 1-frame 4-corner auto calibration, and persistent overrides/ layer.`,
      icon: "sliders",
    },
    {
      slug: "mcp-guide",
      group: "user",
      zhFile: "docs/zh/user/mcp-guide.md",
      enFile: "docs/en/user/mcp-guide.md",
      zhTitle: "本地 MCP 与 AI",
      enTitle: "Local MCP & BYOK AI",
      zhDesc: `零依赖本地 Streamable HTTP MCP（${m.mcpToolCount} 工具 + ${m.mcpResourceCount} 资源）与独立 BYOK AI 助手配置。`,
      enDesc: `Zero-dependency local Streamable HTTP MCP (${m.mcpToolCount} tools + ${m.mcpResourceCount} resources) and decoupled BYOK AI assistant.`,
      icon: "terminal-square",
    },
    {
      slug: "qqbot-guide",
      group: "user",
      zhFile: "docs/zh/user/qqbot-guide.md",
      enFile: "docs/en/user/qqbot-guide.md",
      zhTitle: "QQ Bot 与远程控制",
      enTitle: "QQ Bot & Remote Control",
      zhDesc: "QQ 官方 Bot v2、Telegram、Discord、KOOK 与微信 ClawBot 双向远程指令与通知配置。",
      enDesc: "Two-way remote control & notifications via QQ Bot v2, Telegram, Discord, KOOK, and WeChat ClawBot.",
      icon: "message-circle",
      isNew: true,
    },
    {
      slug: "architecture",
      group: "dev",
      zhFile: "docs/zh/dev/architecture.md",
      enFile: "docs/en/dev/architecture.md",
      zhTitle: "系统架构",
      enTitle: "System Architecture",
      zhDesc: "MaaFramework PI V2、C++20 Native Agent 与 Android Compose 分层导览。",
      enDesc: "Architecture tour across MaaFramework PI V2, C++20 Native Agent, and Android Compose.",
      icon: "cpu",
    },
    {
      slug: "mobile-asset-and-nav-index",
      group: "dev",
      zhFile: "docs/zh/dev/mobile-asset-and-nav-index.md",
      enFile: "docs/en/dev/mobile-asset-and-nav-index.md",
      zhTitle: "视觉资产与寻路索引",
      enTitle: "Vision Assets & Navigation",
      zhDesc: `${m.templateCount} 张触屏模板、ONNX 海岸/鱼影/抛竿圈识别与 H_rect 岛屿全景寻路架构说明。`,
      enDesc: `${m.templateCount} touch templates, ONNX coastal/fish/cast-ring detection, and H_rect island panorama navigation.`,
      icon: "map",
    },
    {
      slug: "ci-workflows",
      group: "dev",
      zhFile: "docs/zh/dev/ci-workflows.md",
      enFile: "docs/en/dev/ci-workflows.md",
      zhTitle: "CI/CD 与签名规范",
      enTitle: "CI/CD & Signing",
      zhDesc: "GitHub Actions 流水线、持久化 Release 签名与离线资源包构建说明。",
      enDesc: "GitHub Actions workflows, persistent release keystore signing, and resource packaging.",
      icon: "shield-check",
    },
    {
      slug: "building",
      group: "dev",
      zhFile: "BUILDING.md",
      enFile: "BUILDING.en.md",
      zhTitle: "源码构建指南",
      enTitle: "Build from Source",
      zhDesc: "从源码编译 arm64-v8a APK、16KB 对齐 C++20 Agent 与资源校验。",
      enDesc: "Build arm64-v8a APK, 16KB-aligned C++20 native agent, and asset verification from source.",
      icon: "code",
    },
    {
      slug: "changelog",
      group: "release",
      zhFile: "CHANGELOG.md",
      enFile: "CHANGELOG.en.md",
      zhTitle: "更新日志",
      enTitle: "Changelog",
      zhDesc: "版本里程碑、视觉热路径优化、岛屿建图与安全隐私演进记录。",
      enDesc: "Release milestones, vision hot-path improvements, island mapping, and privacy updates.",
      icon: "clock",
    },
    {
      slug: "contributors",
      group: "release",
      zhFile: "CONTRIBUTORS.md",
      enFile: "CONTRIBUTORS.md",
      zhTitle: "贡献者名单",
      enTitle: "Contributors",
      zhDesc:
        contribTotal > 0
          ? `共 ${contribTotal} 位开源贡献者与上游源版致谢头像墙，自动同步自上游仓库。`
          : "开源贡献者与上游源版致谢头像墙，自动同步自上游仓库。",
      enDesc:
        contribTotal > 0
          ? `${contribTotal} open-source contributors and upstream acknowledgements synced directly from PetitMeow.`
          : "Open-source contributors and upstream acknowledgements synced directly from PetitMeow.",
      icon: "users",
    },
  ];
}

export const DOC_CATALOG = getDocCatalog();

export const DOC_GROUPS = {
  zh: [
    { id: "user", title: "用户指南", desc: "总览、安装、后端、校准与日常使用" },
    { id: "dev", title: "开发与架构", desc: "源码构建、视觉寻路与 CI/CD" },
    { id: "quick", title: "快捷入口", desc: "下载校验、上手向导、版本与贡献者" },
  ],
  en: [
    { id: "user", title: "User Guides", desc: "Overview, backends, calibration & MCP" },
    { id: "dev", title: "Architecture & Dev", desc: "Source builds, vision nav & CI/CD" },
    { id: "quick", title: "Quick Links", desc: "Downloads, setup, releases & contributors" },
  ],
};

/**
 * 8 大任务分组全景数据（任务数自动从上游 interface.json 实时统计，绝不写死）。
 */
export function getFeatureGroups(meta, lang = "zh") {
  const m = resolveMeta(meta);
  const isEn = lang === "en";
  const countByGroup = {};
  for (const t of Array.isArray(m.tasks) ? m.tasks : []) {
    for (const g of Array.isArray(t.group) ? t.group : []) {
      countByGroup[g] = (countByGroup[g] || 0) + 1;
    }
  }

  const specs = [
    {
      id: "routine",
      icon: "sparkles",
      tint: "sky",
      zhTitle: "日常领取与社交",
      enTitle: "Daily Claims & Social",
      zhDesc: "飞件箱、活动签到（严禁付费项）、络米足迹、全分类图鉴同步、星空街市、17 位友邻对话、批量兑码与每日卖鱼。",
      enDesc: "Mail, event check-ins (zero paid taps), footprints, encyclopedia sync, bazaar daily, 17-neighbor chats, redeem codes & fish selling.",
    },
    {
      id: "periodic",
      icon: "compass",
      tint: "butter",
      zhTitle: "5 场景全能自动钓鱼",
      enTitle: "5-Scene Auto Fishing",
      zhDesc: "覆盖定点、海岸巡逻、河道巡逻、鱼塘沿线与星空街市绕桥；30 Hz 极速提竿、上钩音效混音识别与炫彩渔获自动截存。",
      enDesc: "Fixed, coastal, river, pond white-line & bazaar bridge fishing; 30 Hz yellow-wave bite detection, non-exclusive audio & rare-catch gallery.",
    },
    {
      id: "gathering",
      icon: "map",
      tint: "blush",
      zhTitle: "白线砍树、赶海与采花",
      enTitle: "Woodcutting, Beach & Flowers",
      zhDesc: "双道沙滩防涉水赶海（屏蔽雪球、联动钳子）、自动捕虫、白线低视角砍树选果、白线自动采花与自动摆花。",
      enDesc: "Two-lane beachcombing (snowball-safe + tongs), bug catching, white-line orchard woodcutting, flower harvesting & auto placement.",
    },
    {
      id: "crafting",
      icon: "play",
      tint: "sky",
      zhTitle: "主动烹饪与 24 首节奏演奏",
      enTitle: "Cooking & 24 Rhythm Charts",
      zhDesc: "多菜自动规划烹饪、食谱扫描与便携厨具自动收放、工作台手工制作，以及音频识别 + 24 首内置谱面自动节奏挑战。",
      enDesc: "Multi-dish cooking planner, portable stove management, workbench crafting, plus audio-synced auto rhythm with 24 built-in charts.",
    },
    {
      id: "mapping",
      icon: "layers",
      tint: "butter",
      zhTitle: "全岛建图、工作台与蓝图",
      enTitle: "Island Mapping & Workbenches",
      zhDesc: "全景建图与悬浮透明小地图编辑器、离线杂交花/食谱工作台、多账号统计账本、星球蓝图只读预演与全量 ZIP 备份。",
      enDesc: "Panorama mapping & FloatingX minimap, offline hybrid-flower & recipe workbenches, multi-account ledger, blueprint dry-run & full ZIP backup.",
    },
    {
      id: "assist",
      icon: "flash",
      tint: "blush",
      zhTitle: "常驻探索与多端远程控制",
      enTitle: "Companion Assist & Remote Bots",
      zhDesc: "11 级并发探索伴随（手动抛竿自动收线/零饥饿补食/自动对话），并支持 QQ/Telegram/Discord/KOOK/微信 ClawBot 双向远控。",
      enDesc: "11-tier concurrent manual-play assist plus opt-in two-way remote control over QQ Bot v2, Telegram, Discord, KOOK & WeChat ClawBot.",
    },
    {
      id: "game_control",
      icon: "mobile",
      tint: "sky",
      zhTitle: "多服自动启停与进服",
      enTitle: "Multi-Server Launch & Lifecycle",
      zhDesc: "全局切换官服、B 服、国际服与自定义包名，自动拉起游戏、处理热更新重拉并确认主世界 HUD 就绪。",
      enDesc: "Switch Official, Bilibili, Global or custom package names with automatic relaunch, update handling & HUD ready verification.",
    },
    {
      id: "developer",
      icon: "terminal-square",
      tint: "butter",
      zhTitle: "诊断快照与扩展日常",
      enTitle: "Diagnostics & Extended Daily",
      zhDesc: "纯离线抓取当前帧诊断快照与 OCR 报告，并包含 7 项独立实验性扩展日常子任务供按需开启。",
      enDesc: "Pure offline UI inspection snapshots & OCR reports, plus 7 opt-in experimental extended daily subtasks.",
    },
  ];

  const knownIds = new Set(specs.map((s) => s.id));
  const tints = ["sky", "butter", "blush"];
  const known = specs
    .filter((s) => (countByGroup[s.id] || 0) > 0 || !Array.isArray(m.groups) || m.groups.length === 0)
    .map((s) => ({
      ...s,
      count: countByGroup[s.id] || 0,
      title: isEn ? s.enTitle : s.zhTitle,
      desc: isEn ? s.enDesc : s.zhDesc,
    }));

  const extras = (Array.isArray(m.groups) ? m.groups : [])
    .filter((g) => g?.name && !knownIds.has(g.name) && (Number(g.count) || 0) > 0)
    .map((g, idx) => ({
      id: g.name,
      icon: "layers",
      tint: tints[idx % tints.length],
      count: Number(g.count) || 0,
      title: g.label || g.name,
      desc: isEn
        ? `Upstream synced task group "${g.label || g.name}" (${Number(g.count) || 0} tasks).`
        : `实时同步自上游主仓的「${g.label || g.name}」分组（共 ${Number(g.count) || 0} 项任务）。`,
    }));

  return [...known, ...extras];
}

/**
 * 按 interface.json preset.name 索引的双语补充文案（护栏与英文译文）。
 * 真正的预设顺序、中文名、简介与任务链完全由 buildPresets(meta) 从上游 interface.json 实时生成；
 * 若上游新增未知 preset，自动平滑渲染其 label/description/tasks，无需手工修改官网。
 */
export const PRESET_I18N_EXTRAS = {
  DailyClaims: {
    enName: "Daily Claims Suite",
    enSummary: "Chains mail, events, footprints, encyclopedia, bazaar daily, and redeem codes in one pass.",
    zhParams: "内置 11 个公测码 + 自定义码；首尾启停默认取消勾选",
    enParams: "11 built-in gift codes + custom codes; start/stop unchecked by default",
    zhGuardrail: "活动领取严格屏蔽「购买 / 充值 / 前往 / 解锁 / 兑换 / 抽取 / 祈愿」按钮，零误氪风险。",
    enGuardrail: "Event claims strictly block purchase, top-up, unlock, exchange, and gacha buttons.",
  },
  FixedFishing: {
    enName: "Fixed-Spot Fishing",
    enSummary: "Auto-aims water, casts, detects bites via ONNX fusion, feeds hunger, and reels smoothly.",
    zhParams: "默认 20 竿 · ONNX 鱼影与抛竿圈识别 · 零饥饿补食 · 渔获 OCR",
    enParams: "20 casts default · ONNX fish-shadow & cast-ring detection · auto-eat · catch OCR",
    zhGuardrail: "WaitBite 18 FPS（<2,000 px 守门快筛）与 Reel 26 FPS 动态窗，自动按后端切换 45/115ms 或 85/195ms 脉冲。",
    enGuardrail: "18 FPS WaitBite gatekeeper & 26 FPS dynamic Reel window; auto-tunes 45/115ms vs 85/195ms pulse.",
  },
  CoastalFishing: {
    enName: "Coastal Patrol Fishing",
    enSummary: "Patrols coastline from anywhere on the island with 2D contour pure pursuit, ONNX fish/coastal detection, and closed-loop tracking.",
    zhParams: "默认 20 条或 15 分钟上限 · 自动寻海 + 海岸分割与 ONNX 鱼影融合 · 遇礁石/栈桥自动掉头",
    enParams: "20 fish or 15 min cap · auto reach coast + ONNX coastal/fish fusion · auto turn-around",
    zhGuardrail: "无缓存岛屿时静默走等高线沙滩巡逻，Shizuku/Root 多指并发，无障碍自动降级分段单指。",
    enGuardrail: "Works without panorama cache; uses multi-touch on Shizuku/Root and degrades gracefully on Accessibility.",
  },
  CoastalPatrolAcceptance: {
    enName: "Coastal Patrol Acceptance (Patrol Only)",
    enSummary: "Zero-interference patrol acceptance profile: forces patrol-only mode without casting or map localization to validate shoreline tracking.",
    zhParams: "强制仅巡海不钓鱼 · 关闭大地图定位与自动补食 · 海岸语义分割紧贴海边往返",
    enParams: "Patrol-only without fishing · map localization & auto-eat disabled · semantic shoreline patrol",
    zhGuardrail: "专为连续巡海与绕障回归验证设计，日常钓鱼请选用「海岸巡逻海钓」预设。",
    enGuardrail: "Dedicated to uninterrupted shoreline patrol & obstacle-avoidance checks; use CoastalFishing for real fishing.",
  },
  CoastalPickup: {
    enName: "Timed Beachcombing",
    enSummary: "Two-lane beach sweep picking shells and coral branches while triggering tongs automatically.",
    zhParams: "默认 5 分钟 / 1 轮 · 仅拾取贝壳珊瑚 · 联动钳子赶海",
    enParams: "5 min / 1 loop default · shells & coral only · auto tongs synergy",
    zhGuardrail: "语义门控主动屏蔽雪球等非目标交互项，离线基准保持 0 误触发。",
    enGuardrail: "Semantic gate blocks snowballs and junk prompts with 0 false positives in offline benchmarks.",
  },
  ExplorationFull: {
    enName: "Always-On Exploration",
    enSummary: "Companion assist while you play manually, dispatching 9 high-frequency actions across 11 priority tiers.",
    zhParams: "默认开 9 项：节拍 / 对话 / 吃食 / 收线 / 拾取 / 跳跃 / 钳子 / 捕虫 / 烹饪",
    enParams: "9 enabled by default: rhythm, dialogue, eat, reel, pickup, jump, tongs, bug, cooking",
    zhGuardrail: "足迹与图鉴自动领取默认关闭；遇分支对话自动暂停，节拍演奏针对 30 FPS 专门调优。",
    enGuardrail: "Footprints & encyclopedia auto-claim stay off; pauses on dialogue choices and tunes rhythm for 30 FPS.",
  },
  AutoWoodcutting: {
    enName: "White-Line Woodcutting & Fruit",
    enSummary: "Follows laid white-line routes to shake fruit trees first and chop timber without needing full island mapping.",
    zhParams: "沿白线依次到站砍树 · 遇摇树提示优先摇果 · 免建图即开即用",
    enParams: "Follows white-line path · shakes fruit before chopping · no panorama map required",
    zhGuardrail: "运行前请先装备斧头；也可结合小地图编辑器白名单与岛屿缓存灵活规划采伐区。",
    enGuardrail: "Equip an axe beforehand; also supports minimap include_zones when combined with island caches.",
  },
  InlandLakeFishing: {
    enName: "Inland Pond Line Fishing",
    enSummary: "Follows white-line or paved paths around inland ponds to spot fish shadows, cast, and reel automatically.",
    zhParams: "可选白线或铺路沿塘巡逻 · 默认 15 分钟或 20 条停止 · ONNX 鱼影识别",
    enParams: "White-line or paved pond patrol · 15 min or 20 fish default cap · ONNX fish detection",
    zhGuardrail: "适配内陆鱼塘单岸线与多光照水面，支持双音量键 300ms 硬件急停与 RAII 抬手保护。",
    enGuardrail: "Tuned for inland pond shorelines and varied lighting, guarded by 300ms emergency stop and RAII TouchGuard.",
  },
};

function humanizePresetId(id) {
  return String(id || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim();
}

/**
 * 基于上游 resource/interface.json 动态生成官网展示预设列表。
 */
export function buildPresets(meta) {
  const m = resolveMeta(meta);
  const rawPresets = Array.isArray(m.presets) ? m.presets : [];

  if (rawPresets.length === 0) {
    return Object.entries(PRESET_I18N_EXTRAS).map(([id, extra]) => ({
      id,
      zhName: id,
      enName: extra.enName || humanizePresetId(id),
      zhSummary: extra.zhParams || "",
      enSummary: extra.enSummary || "",
      tasks: [],
      zhParams: extra.zhParams || "",
      enParams: extra.enParams || "",
      zhGuardrail: extra.zhGuardrail || "",
      enGuardrail: extra.enGuardrail || "",
    }));
  }

  return rawPresets.map((p) => {
    const extra = PRESET_I18N_EXTRAS[p.name] || {};
    const taskCount = p.tasks?.length || 0;
    const defaultZhParams =
      taskCount > 0 ? `包含 ${taskCount} 项编排任务（同步自 interface.json）` : "同步自上游 interface.json 默认参数";
    const defaultEnParams =
      taskCount > 0
        ? `Includes ${taskCount} queued task(s) synced from interface.json`
        : "Synced from upstream interface.json defaults";

    return {
      id: p.name,
      zhName: p.label || p.name,
      enName: extra.enName || humanizePresetId(p.name),
      zhSummary: p.description || extra.zhParams || "",
      enSummary: extra.enSummary || p.description || "",
      tasks: Array.isArray(p.tasks) ? p.tasks : [],
      zhParams: extra.zhParams || defaultZhParams,
      enParams: extra.enParams || defaultEnParams,
      zhGuardrail:
        extra.zhGuardrail ||
        "内置 RAII TouchGuard 退出必抬手与双音量键 300ms 硬件急停保护，纯视觉零注入。",
      enGuardrail:
        extra.enGuardrail ||
        "Protected by RAII TouchGuard and 300ms dual-volume hardware emergency stop; pure vision only.",
    };
  });
}

/**
 * 三大运行后端对比数据（来自 setup-backends.md 与 manual.md）。
 */
export const BACKENDS = [
  {
    id: "shizuku",
    recommended: true,
    zhName: "Shizuku（无线调试）",
    enName: "Shizuku (Wireless Debugging)",
    zhTag: "推荐",
    enTag: "Recommended",
    zhPrivilege: "免 Root · 本机无线调试启动",
    enPrivilege: "No Root · Local Wireless Debugging",
    zhDisplay: "Android 10+ 后台虚拟屏（720P / 1080P），息屏/切后台继续运行",
    enDisplay: "Android 10+ background virtual display (720P / 1080P), runs off-screen",
    zhTouch: "5 触点并发 · 钓鱼红线 45ms / 115ms · 自动双指捏合建图",
    enTouch: "5-finger concurrent · 45/115ms reel pulse · auto pinch-zoom mapping",
    zhMinimap: "支持 Display #0 透明 FloatingX 悬浮小地图（穿透 ↔ 编辑）",
    enMinimap: "Supports Display #0 FloatingX overlay minimap (pass-through / edit)",
    zhSteps: [
      "前往 Shizuku 官网安装 Shizuku，开启手机「开发者选项 → 无线调试」。",
      "在 Shizuku 内完成无线调试配对并启动服务（全程无需连接电脑）。",
      "打开 PetitMeow「设置 → 运行后端」，选择 Shizuku 并点击授权。",
      "显示模式选「后台虚拟屏 720P（1280×720@240dpi）」，在队列勾选 PetitStartApp 即可息屏挂机。",
    ],
    enSteps: [
      "Install Shizuku from its official site and enable Developer Options → Wireless Debugging.",
      "Pair and start Shizuku directly on-device via wireless debugging (no PC needed).",
      "Open PetitMeow Settings → Control Backend, choose Shizuku, and grant permission.",
      "Select 720P (1280×720@240dpi) Background Virtual Display and enable PetitStartApp in your queue.",
    ],
    zhPitfalls: [
      "部分国产 ROM 息屏后可能杀掉 Shizuku 或无线调试进程：请将 Shizuku 与 PetitMeow 均设为电池「不受限制」并锁定后台。",
      "游戏内务必将「手机 → 设置 → 画面 → UI缩进」设为 0.0，与内置 1280×720 模板精确对齐。",
    ],
    enPitfalls: [
      "Some OEM ROMs kill wireless debugging when locked: set both Shizuku and PetitMeow battery usage to Unrestricted.",
      "Always set in-game Phone → Settings → Display → UI Indent to 0.0 so the 1280×720 templates align exactly.",
    ],
  },
  {
    id: "root",
    recommended: false,
    zhName: "Root（Magisk / KernelSU）",
    enName: "Root (Magisk / KernelSU)",
    zhTag: "已 Root 机",
    enTag: "Rooted Devices",
    zhPrivilege: "su 提权直连 MaaAndroidNativeController",
    enPrivilege: "Direct su access via MaaAndroidNativeController",
    zhDisplay: "Android 10+ 后台虚拟屏（720P / 1080P），重启后免重配",
    enDisplay: "Android 10+ background virtual display (720P / 1080P), persists across reboots",
    zhTouch: "5 触点并发 · 钓鱼红线 45ms / 115ms · 自动双指捏合建图",
    enTouch: "5-finger concurrent · 45/115ms reel pulse · auto pinch-zoom mapping",
    zhMinimap: "支持 Display #0 透明 FloatingX 悬浮小地图（穿透 ↔ 编辑）",
    enMinimap: "Supports Display #0 FloatingX overlay minimap (pass-through / edit)",
    zhSteps: [
      "在 Magisk / KernelSU / APatch 中确认系统 Root 正常可用。",
      "打开 PetitMeow「设置 → 运行后端」，选择 Root 并在弹出对话框中授予永久权限。",
      "选择后台虚拟屏 720P（推荐）或 1080P，无需额外安装 Shizuku。",
      "勾选 PetitStartApp 或目标预设，点击开始任务即可后台运行。",
    ],
    enSteps: [
      "Ensure Root is active in Magisk, KernelSU, or APatch.",
      "Open PetitMeow Settings → Control Backend, choose Root, and grant superuser access.",
      "Pick 720P (recommended) or 1080P virtual display — no Shizuku required.",
      "Enable PetitStartApp or any preset and tap Start Tasks.",
    ],
    zhPitfalls: [
      "KernelSU 用户请先在管理器中为 io.github.huanxin886.petitmeow 开启超级用户权限，否则检测会回退失败。",
      "仅在启用后台虚拟屏（activeVirtualDisplayId > 0）时，Display #0 悬浮小地图才会显示。",
    ],
    enPitfalls: [
      "On KernelSU, explicitly grant superuser access to io.github.huanxin886.petitmeow in the manager first.",
      "The Display #0 FloatingX minimap activates only when a background virtual display (id > 0) is active.",
    ],
  },
  {
    id: "accessibility",
    recommended: false,
    zhName: "无障碍 + MediaProjection",
    enName: "Accessibility + MediaProjection",
    zhTag: "免提权兜底",
    enTag: "Zero-Privilege",
    zhPrivilege: "免 Root / 免 Shizuku · 仅标准系统权限",
    enPrivilege: "No Root / No Shizuku · Standard Android APIs",
    zhDisplay: "仅前台物理屏运行（不创建虚拟屏）",
    enDisplay: "Foreground physical screen only (no virtual display)",
    zhTouch: "自动降级为分段单指（260ms 步进）· 钓鱼红线 85ms / 195ms · 建图手动缩放",
    enTouch: "Degrades to segmented single-touch (260ms) · 85/195ms reel · manual pinch zoom",
    zhMinimap: "进程级自动收起悬浮小地图（防截屏自遮挡），保留应用内地图编辑器",
    enMinimap: "Auto-hides FloatingX overlay (prevents self-capture); in-app editor remains available",
    zhSteps: [
      "在「设置 → 运行后端」选择「无障碍 + MediaProjection」。",
      "Android 13+ 若无障碍开关灰显，先到「系统设置 → 应用 → PetitMeow → 右上角菜单 → 允许受限设置」，再返回开启无障碍服务。",
      "点击开始任务时，系统弹出录屏授权窗：Android 14–16 务必选择「整个屏幕」（不可选「单个应用」）。",
      "手动切回游戏主世界可操作画面，通过悬浮球或通知栏控制启停；遇紧急情况按双音量键 300ms 急停。",
    ],
    enSteps: [
      "Select Accessibility + MediaProjection in Settings → Control Backend.",
      "On Android 13+, if the Accessibility toggle is greyed out, open App Info → top-right menu → Allow restricted settings first.",
      "When prompted for screen capture on Android 14–16, choose 'Entire screen' (not 'A single app').",
      "Switch into the game's main world and control runs via the floating pill; press both volume keys (300ms) for emergency stop.",
    ],
    zhPitfalls: [
      "Android 14–16 若误选「单个应用」录屏，切任务或弹窗时画面会冻结黑屏，必须选「整个屏幕」。",
      "单指降级下摇杆与视角按 260ms 分段交替执行，且自动关闭透明悬浮小地图以免挡住截帧识别。",
    ],
    enPitfalls: [
      "Selecting 'A single app' on Android 14–16 freezes capture across overlays — always pick 'Entire screen'.",
      "Single-touch degradation alternates movement/camera in 260ms steps and disables FloatingX to avoid occluding screen capture.",
    ],
  },
];

/**
 * 首次启动核对清单（支持 localStorage 持久化，动态注入模板与校准槽位数）。
 */
export function getChecklistItems(meta) {
  const m = resolveMeta(meta);
  return [
    {
      id: "notify",
      zhTitle: "授予通知权限（Android 13+）",
      enTitle: "Grant notification permission (Android 13+)",
      zhDetail: "用于前台保活服务状态显示、任务进度提示与异常通知。",
      enDetail: "Required for foreground service status, task progress alerts, and run notifications.",
    },
    {
      id: "battery",
      zhTitle: "设置电池优化为「不受限制」",
      enTitle: "Set battery optimization to Unrestricted",
      zhDetail: "防止息屏挂机时系统休眠打断 C++20 Agent 与 Shizuku 进程。",
      enDetail: "Prevents OEM Doze mode from terminating the C++20 Agent or Shizuku while screen-off.",
    },
    {
      id: "overlay",
      zhTitle: "开启悬浮窗权限",
      enTitle: "Allow Display over other apps",
      zhDetail: "支持前台悬浮控制球、知情同意弹窗以及虚拟屏模式下的 FloatingX 悬浮小地图。",
      enDetail: "Enables the floating controller pill, consent dialogs, and FloatingX minimap overlay.",
    },
    {
      id: "ui-indent",
      zhTitle: "游戏内将「UI缩进」设为 0.0",
      enTitle: "Set in-game 'UI Indent' to 0.0",
      zhDetail: "路径：游戏内「手机 → 设置 → 画面 → UI缩进 = 0.0」，并关闭重度偏色护眼滤镜。",
      enDetail: "In-game: Phone → Settings → Display → UI Indent = 0.0; disable heavy color-tint filters.",
    },
    {
      id: "vdisplay",
      zhTitle: "虚拟屏选 720P 并勾选 PetitStartApp",
      enTitle: "Choose 720P virtual display & enable PetitStartApp",
      zhDetail: `1280×720@240dpi 与 ${m.templateCount} 张模板及 ${m.anchorCount} 槽位基准 1:1 匹配；前台模式则手动进主世界。`,
      enDetail: `1280×720@240dpi matches all ${m.templateCount} templates & ${m.anchorCount} calibration slots 1:1; foreground users enter world manually.`,
    },
  ];
}

export const CHECKLIST_ITEMS = getChecklistItems();

/**
 * 常见问题 FAQ（引导页折叠手风琴，模型清单与锚点数量动态派生自 manifest.json）。
 */
export function getFaqItems(meta) {
  const m = resolveMeta(meta);
  const zhModels = formatModelSummary(m, "zh");
  const enModels = formatModelSummary(m, "en");
  return [
    {
      zhQ: "安装新版本 APK 提示「签名不一致」或「无法覆盖安装」怎么办？",
      enQ: "Why does Android say package signature mismatch when upgrading?",
      zhA: "正式版及标注「正式 Release 签名」的官方构建均使用同一持久化 Release 证书（签名证书 SHA-256 前缀 38:87:D9:63），同通道后续可直接覆盖升级。若你当前安装的是更早期的临时测试签名包、本地 debug 包或 PR 试构建包，请先在校准模式导出校准包 .zip、在岛屿地图编辑器导出地图覆写 .zip，卸载旧包后再安装标注正式 Release 签名的官方构建。",
      enA: "Formal releases and official builds marked as signed with the official Release key share the persistent Release certificate (signing certificate SHA-256 prefix 38:87:D9:63) for direct in-place upgrades. If migrating from an older ephemeral-signed preview, local debug build, or PR artifact, export your calibration .zip and island map overrides .zip first, uninstall the old APK, then install an official Release-signed build.",
    },
    {
      zhQ: "APK 已经自带资源了吗？什么时候需要下载 petitmeow-resource-v*.zip？",
      enQ: "Does the APK bundle resources? When do I need petitmeow-resource-v*.zip?",
      zhA: `主程序 APK 已内置完整的当前版本资源基线（含 ${zhModels}），首次安装无需额外下载 ZIP。只有当你希望不重装 APK 就单独热更新任务配置/模板，或需要离线备份导入时，才在「设置 → 资源包管理」导入完整版或不含 ONNX 视觉模型的 -lite.zip。`,
      enA: `Yes. Every APK bundles the full resource baseline (${enModels}), so fresh installs work out of the box. Download the standalone resource ZIP only when hot-updating pipelines/templates without reinstalling, or choose -lite.zip if you do not need the ONNX vision models.`,
    },
    {
      zhQ: "我的手机是非 16:9 宽屏，需要全部手动重新标点吗？",
      enQ: `My phone is not 16:9 — do I need to manually calibrate all ${m.anchorCount} slots?`,
      zhA: "不需要。首选后台虚拟屏 720P（天然 16:9，零校准直跑）。若使用前台物理屏，内置 MatchHeight 九宫格安全区已自动适配多数比例；遇到刘海或边距偏移时，进入校准模式抓拍 1 帧并点击「四角自动校准（AutoCornerCalibrator）」即可一键推导并保存至 overrides/，后续升级不丢失。",
      enA: "No. Prefer the 720P background virtual display (native 16:9, zero calibration). On foreground physical screens, MatchHeight 9-slice anchoring handles most ratios; if notches shift HUD edges, capture 1 frame in Calibration Mode and run 1-frame AutoCornerCalibrator — results save to overrides/ and survive upgrades.",
    },
    {
      zhQ: "挂机遇到异常或需要紧急停止时有什么安全保护机制？会上传截图或账号信息吗？",
      enQ: "What emergency-stop and safety guardrails exist? Is any screenshot uploaded?",
      zhA: "全程纯视觉本地运行，零内存注入、不修改游戏包体；内置 RAII TouchGuard 退出必抬手防卡键，以及同时按住双音量键 300ms 硬件急停。遥测与失败截图上报采用双重默认关闭（opt-in），默认零数据零截图出站，即便手动开启也会遮黑右下角 UID。",
      enA: "PetitMeow is strictly local vision with zero memory injection or game file modification. It enforces RAII TouchGuard to prevent stuck touches and a 300ms dual-volume hardware emergency stop. Telemetry and error snapshots are dual opt-in (both off by default) and mask the bottom-right UID even if enabled.",
    },
    {
      zhQ: "有官方 QQ 群或 Mirror酱高速下载源吗？",
      enQ: "Are there official QQ groups or a Mirror酱 fast download source?",
      zhA: "PetitMeow 软件本体永久开源免费（AGPL-3.0-only），所有官方版本均在 GitHub Releases（huanxin886/PetitMeow）免费提供下载。同时项目已接入官方认证的第三方 Mirror酱高速下载源（rid=PetitMeow），适合访问 GitHub 较慢的用户按需选用，应用内「设置 → 更新检查」亦可填入 CDK 实现高速更新。官方仅设两个免费 QQ 群：交流群 152598498（日常交流与答疑，免费开放）、开发群 1139544355（技术协作，入群需通过 GitHub 验证），无任何付费群，谨防倒卖。",
      enA: "PetitMeow is permanently free and open source under AGPL-3.0-only, with every official build published for free on GitHub Releases (huanxin886/PetitMeow). We also support the officially certified third-party Mirror酱 fast download source (rid=PetitMeow) for users who want CN CDN acceleration — you can also enter your CDK in Settings → Check for Updates for fast in-app updates. There are only two free official QQ groups: Community Group 152598498 (open) and Developer Group 1139544355 (GitHub verification required) — no paid groups ever.",
    },
  ];
}

export const FAQ_ITEMS = getFaqItems();

/**
 * 界面文案字典（动态结合 release 最新版本号与 upstreamMeta 贡献者数）。
 */
export function getUiText(lang = "zh", release = null, meta = null) {
  const m = resolveMeta(meta);
  const stableTag = release?.latestStable?.tag || release?.latest?.tag || (m.version ? `v${m.version}` : "");
  const preTag = release?.latestPrerelease?.tag || "";
  const versionTagLabel =
    stableTag && preTag && preTag !== stableTag ? `${stableTag} / ${preTag}` : stableTag || preTag;
  const contribTotal = m.contributors?.stats?.total || 0;

  if (lang === "en") {
    return {
      langCode: "en",
      brandName: "PetitMeow",
      brandSub: "Android Automation",
      navDownload: "Download",
      navGuide: "Guide",
      navDocs: "Docs",
      navChangelog: "Changelog",
      searchLabel: "Search docs",
      searchPlaceholder: "Search tasks, backends, calibration, MCP, or troubleshooting…",
      searchEmpty: "Type keywords to search documentation sections",
      searchNoResult: "No matching entries found. Try another keyword.",
      searchHint: "ESC close · ↑↓ navigate · Enter open",
      switchLang: "中文",
      switchLangLabel: "切换到简体中文",
      themeToggleLabel: "Toggle light/dark theme",
      menuOpenLabel: "Open navigation menu",
      menuCloseLabel: "Close navigation menu",
      skipToContent: "Skip to content",
      copy: "Copy",
      copied: "Copied",
      copyAnchor: "Copy section link",
      tocTitle: "On this page",
      tocOpen: "Contents",
      prevDoc: "Previous",
      nextDoc: "Next",
      backToTop: "Back to top",
      quickLinks: [
        { href: "/en/download/", title: "Download & Verify", desc: "APK direct link, checksums & offline resource packs", icon: "download" },
        { href: "/en/guide/", title: "3-Min Setup Guide", desc: "Interactive backend wizard & first-launch checklist", icon: "compass" },
        {
          href: "/en/docs/changelog/",
          title: "Changelog",
          desc: versionTagLabel
            ? `Latest ${versionTagLabel} release milestones, vision upgrades & fixes`
            : "Release milestones, vision upgrades, island mapping & privacy updates",
          icon: "clock",
        },
        {
          href: "/en/docs/contributors/",
          title: "Contributors",
          desc:
            contribTotal > 0
              ? `${contribTotal} open-source contributors & upstream avatar wall`
              : "Open-source contributors & upstream avatar wall",
          icon: "users",
        },
        { href: ISSUES_URL, title: "GitHub Issues", desc: "Official bug reports & device calibration submissions", icon: "bug", external: true },
      ],
      footerNotice:
        "Independent open-source project (AGPL-3.0-only) · Free forever via GitHub Releases · Optional Mirror酱 fast CDN download · Community QQ 152598498 · Dev QQ 1139544355 (GitHub verification required) · No paid groups.",
      footerDisclaimer:
        "PetitMeow is not affiliated with, endorsed by, or connected to Petit Planet, miHoYo/HoYoverse, or upstream reference authors.",
      footerThanksLabel: "Acknowledgements",
      footerLinksLabel: "Ecosystem",
      footerNavTitle: "Navigation",
      footerDocsTitle: "Documentation",
      footerCommunityTitle: "Open Source",
    };
  }

  return {
    langCode: "zh-CN",
    brandName: "PetitMeow",
    brandSub: "星布喵",
    navDownload: "下载引导",
    navGuide: "使用引导",
    navDocs: "使用文档",
    navChangelog: "更新日志",
    searchLabel: "搜索文档",
    searchPlaceholder: "搜索任务、后端、校准、MCP 或错误排查…",
    searchEmpty: "输入关键词开始检索中英文文档章节",
    searchNoResult: "未找到匹配条目，换个关键词试试。",
    searchHint: "ESC 关闭 · ↑↓ 切换 · Enter 打开",
    switchLang: "EN",
    switchLangLabel: "Switch to English",
    themeToggleLabel: "切换深浅主题",
    menuOpenLabel: "打开导航菜单",
    menuCloseLabel: "关闭导航菜单",
    skipToContent: "跳至主要内容",
    copy: "复制",
    copied: "已复制",
    copyAnchor: "复制本节链接",
    tocTitle: "本页目录",
    tocOpen: "目录",
    prevDoc: "上一篇",
    nextDoc: "下一篇",
    backToTop: "返回顶部",
    quickLinks: [
      { href: "/download/", title: "下载引导与校验", desc: "APK 直链、选包指南与离线资源包", icon: "download" },
      { href: "/guide/", title: "3 分钟使用引导", desc: "三后端配置向导与首次启动核对清单", icon: "compass" },
      {
        href: "/docs/changelog/",
        title: "更新日志",
        desc: versionTagLabel
          ? `最新 ${versionTagLabel} 版本动态、视觉模型与体验更新记录`
          : "版本里程碑、视觉热路径优化、岛屿建图与安全隐私演进记录",
        icon: "clock",
      },
      {
        href: "/docs/contributors/",
        title: "贡献者名单",
        desc:
          contribTotal > 0
            ? `共 ${contribTotal} 位开源贡献者与上游源版头像墙`
            : "开源贡献者与上游源版头像墙",
        icon: "users",
      },
      { href: ISSUES_URL, title: "GitHub Issues", desc: "提交 Bug 反馈、功能建议与机型校准样本", icon: "bug", external: true },
    ],
    footerNotice:
      "独立开源项目（AGPL-3.0-only）· 软件本体永久免费 · 官方免费通过 GitHub Releases 发布 · 支持 Mirror酱高速下载 · 官方交流群 152598498 · 开发群 1139544355（需 GitHub 验证），无任何付费群，谨防倒卖。",
    footerDisclaimer:
      "PetitMeow 与《星布谷地》（Petit Planet）官方、米哈游及上游参考项目作者无任何隶属或授权关系。",
    footerThanksLabel: "上游致谢",
    footerLinksLabel: "友情链接",
    footerNavTitle: "站点导航",
    footerDocsTitle: "核心文档",
    footerCommunityTitle: "开源与社区",
  };
}

export const UI_TEXT = {
  zh: getUiText("zh"),
  en: getUiText("en"),
};
