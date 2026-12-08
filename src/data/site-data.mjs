/**
 * PetitMeow 官网结构化内容与站点常量（中英双语）。
 * 所有数字、任务名、预设参数、签名指纹均来自上游 PetitMeow 源码一手核验。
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
 * 5 张真机实拍脱敏 Android 客户端竖屏截图（统一 540×1102 WebP，零状态栏隐私）。
 */
export const APP_SCREENS = [
  {
    key: "tasks",
    file: "app-tasks.webp",
    zhTitle: "任务编排与实时指标",
    enTitle: "Task Queue & Live Metrics",
    zhCaption: "日常领奖一条龙、离线运行与 28 项任务快捷编排",
    enCaption: "Daily claims pipeline, offline execution & 28-task queue",
  },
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
    zhTitle: "5 套旗舰 UI 主题风格",
    enTitle: "5 Flagship UI Themes",
    zhCaption: "原生星布 / 飞书简约 / 极简液态 / 质感跃动 / 精密工坊即时切换",
    enCaption: "Switch between Starry Native, Semi, Liquid Minimal, Expressive & Linear Studio",
  },
  {
    key: "settings",
    file: "app-settings.webp",
    zhTitle: "硬件急停 · MCP · AI 与三后端",
    enTitle: "Emergency Stop · MCP · AI & Backends",
    zhCaption: "双音量硬件急停、Mirror酱高速更新、本地 MCP（51 工具）与独立 BYOK AI",
    enCaption: "Hardware emergency stop, Mirror酱 fast updates, opt-in local MCP (51 tools) & BYOK AI",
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

export const SCREEN_ASSETS = APP_SCREENS.map((s) => s.file);

/**
 * 文档路由映射表：将上游 PetitMeow 仓库的 Markdown 文件映射为站内稳定 URL。
 */
export const DOC_CATALOG = [
  {
    slug: "manual",
    group: "user",
    zhFile: "docs/zh/user/manual.md",
    enFile: "docs/en/user/manual.md",
    zhTitle: "用户手册",
    enTitle: "User Manual",
    zhDesc: "28 项任务、6 套一键预设、实时指标、岛屿小地图与硬件急停完整参考。",
    enDesc: "Complete guide to all 28 tasks, 6 presets, live metrics, minimap editor, and safety guardrails.",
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
    zhDesc: "51 个锚点与 ROI 槽位、单帧四角自动校准与 overrides/ 升级保留层。",
    enDesc: "51 point & ROI slots, 1-frame 4-corner auto calibration, and persistent overrides/ layer.",
    icon: "sliders",
  },
  {
    slug: "mcp-guide",
    group: "user",
    zhFile: "docs/zh/user/mcp-guide.md",
    enFile: "docs/en/user/mcp-guide.md",
    zhTitle: "本地 MCP 与 AI",
    enTitle: "Local MCP & BYOK AI",
    zhDesc: "零依赖本地 Streamable HTTP MCP（51 工具）与独立 BYOK AI 助手配置。",
    enDesc: "Zero-dependency local Streamable HTTP MCP (51 tools) and decoupled BYOK AI assistant.",
    icon: "terminal-square",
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
    zhDesc: "37 张触屏模板、ONNX 海岸/鱼影/抛竿圈识别与 H_rect 岛屿全景寻路架构说明。",
    enDesc: "37 touch templates, ONNX coastal/fish/cast-ring detection, and H_rect island panorama navigation.",
    icon: "map",
  },
  {
    slug: "ci-workflows",
    group: "dev",
    zhFile: "docs/zh/dev/ci-workflows.md",
    enFile: "docs/en/dev/ci-workflows.md",
    zhTitle: "CI/CD 与签名规范",
    enTitle: "CI/CD & Signing",
    zhDesc: "5 条 GitHub Actions 流水线、持久化 Release 签名与离线资源包构建。",
    enDesc: "5 GitHub Actions workflows, persistent release keystore signing, and resource packaging.",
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
];

export const DOC_GROUPS = {
  zh: [
    { id: "user", title: "用户指南", desc: "安装、后端、校准与日常使用" },
    { id: "dev", title: "开发与架构", desc: "源码构建、视觉寻路与 CI/CD" },
    { id: "quick", title: "快捷入口", desc: "下载校验、上手向导与版本动态" },
  ],
  en: [
    { id: "user", title: "User Guides", desc: "Backends, calibration, tasks & MCP" },
    { id: "dev", title: "Architecture & Dev", desc: "Source builds, vision nav & CI/CD" },
    { id: "quick", title: "Quick Links", desc: "Downloads, interactive setup & releases" },
  ],
};

/**
 * PetitMeow Android 客户端内置 5 套旗舰 UI 样式（来自 DesignTokens.kt & Theme.kt）。
 */
export const APP_THEMES = [
  {
    id: "default",
    enumName: "DEFAULT",
    zhName: "原生星布",
    enName: "Starry Native",
    zhNote: "暖石底 · 钴蓝强调 · Classic Flat 底栏",
    enNote: "Warm stone · Cobalt blue · Classic Flat bar",
    bg: "#FAF9F6",
    surface: "#FFFFFF",
    border: "#E7E4DC",
    accent: "#2563EB",
    accentSoft: "#EFF6FF",
    text: "#18181B",
    muted: "#6B6A66",
    radius: "12px",
    barStyle: "flat",
  },
  {
    id: "semi",
    enumName: "SEMI_DESIGN",
    zhName: "飞书简约",
    enName: "Semi Clean",
    zhNote: "纯白冷灰 · Semi 蓝 · 6px 零阴影描边",
    enNote: "Crisp white · Semi blue · 6px flat stroke",
    bg: "#FFFFFF",
    surface: "#F7F8FA",
    border: "#DDE1E8",
    accent: "#0064FA",
    accentSoft: "#EAF2FF",
    text: "#1C1F23",
    muted: "#6B7075",
    radius: "8px",
    barStyle: "flat",
  },
  {
    id: "apple",
    enumName: "APPLE_HIG",
    zhName: "极简液态",
    enName: "Liquid Minimal",
    zhNote: "分组灰底 · iOS 蓝 · 悬浮胶囊底栏",
    enNote: "Grouped gray · iOS blue · Floating capsule bar",
    bg: "#F2F2F7",
    surface: "#FFFFFF",
    border: "#DFDFE6",
    accent: "#007AFF",
    accentSoft: "#E8F2FF",
    text: "#111114",
    muted: "#6C6C72",
    radius: "20px",
    barStyle: "capsule",
  },
  {
    id: "material",
    enumName: "MATERIAL_EXPRESSIVE",
    zhName: "质感跃动",
    enName: "Expressive Mint",
    zhNote: "薄荷冷青 · 翡翠绿 · 胶囊色阶分层",
    enNote: "Cool mint · Emerald · Expressive pill bar",
    bg: "#F3F7F6",
    surface: "#E7F0EE",
    border: "transparent",
    accent: "#0F766E",
    accentSoft: "#D6ECE8",
    text: "#10211F",
    muted: "#4F6B67",
    radius: "20px",
    barStyle: "pill",
  },
  {
    id: "linear",
    enumName: "LINEAR_STUDIO",
    zhName: "精密工坊",
    enName: "Linear Studio",
    zhNote: "黑曜石墨 · 靛蓝 · 1px 细线 + tnum",
    enNote: "Obsidian graphite · Indigo · Hairline console",
    bg: "#0B0C0F",
    surface: "#14161C",
    border: "#262934",
    accent: "#818CF8",
    accentSoft: "#1F2237",
    text: "#F4F5F8",
    muted: "#9599A8",
    radius: "8px",
    barStyle: "hairline",
  },
];

/**
 * 6 套内置一键预设（精确对应 resource/interface.json 与 manual.md）。
 */
export const PRESETS = [
  {
    id: "DailyClaims",
    zhName: "日常领奖一条龙",
    enName: "Daily Claims Suite",
    zhSummary: "一键串联邮件、活动、足迹、图鉴、集市日常与公测兑换码，启动与关闭按需勾选。",
    enSummary: "Chains mail, events, footprints, encyclopedia, bazaar daily, and redeem codes in one pass.",
    tasks: [
      "PetitStartApp",
      "PetitClaimMail",
      "PetitClaimEvents",
      "PetitClaimFootprints",
      "PetitClaimEncyclopedia",
      "PetitClaimBazaarDaily",
      "PetitRedeemCodes",
      "PetitStopApp",
    ],
    zhParams: "内置 11 个 2026-12-04 公测码 + 自定义码；首尾启停默认取消勾选",
    enParams: "11 built-in launch redeem codes + custom codes; start/stop unchecked by default",
    zhGuardrail: "活动领取严格屏蔽「购买 / 充值 / 前往 / 解锁 / 兑换 / 抽取 / 祈愿」按钮，零误氪风险。",
    enGuardrail: "Event claims strictly block purchase, top-up, unlock, exchange, and gacha buttons.",
  },
  {
    id: "FixedFishing",
    zhName: "定点自动钓鱼",
    enName: "Fixed-Spot Fishing",
    zhSummary: "面向水面持竿自动瞄准、抛竿、咬钩识别与温和控线收鱼，挂完自动收尾。",
    enSummary: "Auto-aims water, casts, detects bites via fp16 ONNX, feeds hunger, and reels smoothly.",
    tasks: ["PetitFixedFishing", "PetitStopApp"],
    zhParams: "默认 20 竿 · ONNX 鱼影与抛竿圈识别 · 零饥饿补食 · 渔获 OCR",
    enParams: "20 casts default · ONNX fish-shadow & cast-ring detection · auto-eat · catch OCR",
    zhGuardrail: "WaitBite 18 FPS（<2,000 px 守门快筛）与 Reel 26 FPS 动态窗，自动按后端切换 45/115ms 或 85/195ms 脉冲。",
    enGuardrail: "18 FPS WaitBite gatekeeper & 26 FPS dynamic Reel window; auto-tunes 45/115ms vs 85/195ms pulse.",
  },
  {
    id: "CoastalFishing",
    zhName: "海岸巡逻海钓",
    enName: "Coastal Patrol Fishing",
    zhSummary: "接入 NavSession 沿海岸沙滩往返巡逻，结合 ONNX 海岸/鱼影/抛竿圈识别与闭环转屏追鱼预判精准抛竿。",
    enSummary: "Patrols coastline via NavSession with ONNX shore/fish/cast-ring detection and closed-loop camera tracking.",
    tasks: ["PetitCoastalFishing", "PetitStopApp"],
    zhParams: "默认 20 条或 15 分钟上限 · 闭环转屏追鱼预判 · 地图白/黑名单热重载",
    enParams: "20 fish or 15 min cap · closed-loop fish tracking · live include/exclude map zones",
    zhGuardrail: "无缓存岛屿时 100% 静默回退经典沙滩巡逻逻辑，无需强制先建图。",
    enGuardrail: "Silently falls back to classic beach patrol if no island panorama cache exists.",
  },
  {
    id: "CoastalPickup",
    zhName: "定时自动赶海",
    enName: "Timed Beachcombing",
    zhSummary: "沿沙滩双道巡逻采集贝壳与珊瑚枝，遇到沙坑或洞穴自动联动赶海钳。",
    enSummary: "Two-lane beach sweep picking shells and coral branches while triggering tongs automatically.",
    tasks: ["PetitCoastalPickup", "PetitStopApp"],
    zhParams: "默认 5 分钟 / 1 轮 · 仅拾取贝壳珊瑚 · 联动钳子赶海",
    enParams: "5 min / 1 loop default · shells & coral only · auto tongs synergy",
    zhGuardrail: "语义门控主动屏蔽雪球等非目标交互项，128 张负样本保持 0 误触发。",
    enGuardrail: "Semantic gate blocks snowballs and junk prompts with 0 false positives across 128 negative samples.",
  },
  {
    id: "ExplorationFull",
    zhName: "常驻探索全开",
    enName: "Always-On Exploration",
    zhSummary: "手动跑图伴随辅助，11 级优先级并发调度 9 项高频交互，不抢手控节奏。",
    enSummary: "Companion assist while you play manually, dispatching 9 high-frequency actions across 11 priority tiers.",
    tasks: ["PetitExplorationAssist"],
    zhParams: "默认开 9 项：节拍 / 对话 / 吃食 / 收线 / 拾取 / 跳跃 / 钳子 / 捕虫 / 烹饪",
    enParams: "9 enabled by default: rhythm, dialogue, eat, reel, pickup, jump, tongs, bug, cooking",
    zhGuardrail: "足迹与图鉴自动领取默认关闭；节拍演奏针对 30 FPS 专门调优。",
    enGuardrail: "Footprints & encyclopedia auto-claim stay off by default; rhythm tuned for 30 FPS.",
  },
  {
    id: "AutoWoodcutting",
    zhName: "自动砍树摇果",
    enName: "Auto Woodcutting & Fruit",
    zhSummary: "读取当前岛屿正射全景缓存，按「先摇果后砍树」遍历全岛并清扫掉落物。",
    enSummary: "Reads cached island panorama to shake fruit, chop trees, and sweep drops along an optimal tour.",
    tasks: ["PetitIslandMapInit", "PetitAutoWoodcutting", "PetitStopApp"],
    zhParams: "shake_then_chop · 每 7 棵或不确定度 >1.6 格开图纠偏 · 06:00 UTC+8 日切",
    enParams: "shake_then_chop · relocalizes every 7 trees or >1.6-cell drift · 06:00 UTC+8 reset",
    zhGuardrail: "配合小地图编辑器拖拽白名单 include_zones 可严格「只砍框选区」，保护景观树与建筑。",
    enGuardrail: "Supports minimap whitelist include_zones to strictly harvest inside boxed zones only.",
  },
];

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
 * 首次启动核对清单（支持 localStorage 持久化）。
 */
export const CHECKLIST_ITEMS = [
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
    zhDetail: "1280×720@240dpi 与 37 张模板及 51 槽位基准 1:1 匹配；前台模式则手动进主世界。",
    enDetail: "1280×720@240dpi matches all 37 templates & 51 calibration slots 1:1; foreground users enter world manually.",
  },
];

/**
 * 常见问题 FAQ（引导页折叠手风琴）。
 */
export const FAQ_ITEMS = [
  {
    zhQ: "安装新版本 APK 提示「签名不一致」或「无法覆盖安装」怎么办？",
    enQ: "Why does Android say package signature mismatch when upgrading?",
    zhA: "正式版及标注「正式 Release 签名」的官方构建均使用同一持久化 Release 证书（签名证书 SHA-256 前缀 38:87:D9:63），同通道后续可直接覆盖升级。若你当前安装的是更早期的临时测试签名包、本地 debug 包或 PR 试构建包，请先在校准模式导出校准包 .zip、在岛屿地图编辑器导出地图覆写 .zip，卸载旧包后再安装标注正式 Release 签名的官方构建。",
    enA: "Formal releases and official builds marked as signed with the official Release key share the persistent Release certificate (signing certificate SHA-256 prefix 38:87:D9:63) for direct in-place upgrades. If migrating from an older ephemeral-signed preview, local debug build, or PR artifact, export your calibration .zip and island map overrides .zip first, uninstall the old APK, then install an official Release-signed build.",
  },
  {
    zhQ: "APK 已经自带资源了吗？什么时候需要下载 petitmeow-resource-v*.zip？",
    enQ: "Does the APK bundle resources? When do I need petitmeow-resource-v*.zip?",
    zhA: "主程序 APK 已内置完整的当前版本资源基线（含 PP-OCRv6 与 fp16 fish_n_640.onnx），首次安装无需额外下载 ZIP。只有当你希望不重装 APK 就单独热更新任务配置/模板，或需要离线备份导入时，才在「设置 → 资源包管理」导入完整版或无 ONNX 的 -lite.zip。",
    enA: "Yes. Every APK bundles the full resource baseline (including PP-OCRv6 and fp16 fish_n_640.onnx), so fresh installs work out of the box. Download the standalone resource ZIP only when hot-updating pipelines/templates without reinstalling, or choose -lite.zip if you do not want the ONNX detector.",
  },
  {
    zhQ: "我的手机是非 16:9 宽屏，需要全部手动重新标点吗？",
    enQ: "My phone is not 16:9 — do I need to manually calibrate all 51 slots?",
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

/**
 * 界面文案字典（导航、通用按钮、页脚、搜索弹窗等）。
 */
export const UI_TEXT = {
  zh: {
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
      { href: "/docs/changelog/", title: "更新日志", desc: "v0.3.1 ONNX 海岸/鱼影/抛竿圈识别、闭环追鱼与 Mirror酱加速", icon: "clock" },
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
  },
  en: {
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
      { href: "/en/docs/changelog/", title: "Changelog", desc: "v0.3.1 ONNX coastal/fish/cast-ring detection, closed-loop tracking & Mirror酱", icon: "clock" },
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
  },
};

/**
 * 格式化字节大小为清晰可读字符串（与常见下载体积标注一致，如 63.8 MB）。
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
