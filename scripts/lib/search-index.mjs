/**
 * 全文搜索索引构建与拼音/俗称/错误码词袋增强引擎（构建期零依赖 ESM）。
 * 职责：
 * 1. 统一生成紧凑结构化条目 { t, p, u, k, g?, id?, b, kw? }，彻底废除 220 字符硬截断；
 * 2. 为高频玩家检索词自动附加轻量拼音与俗称别名（如 diaoyu/dy、ganhai、shizuku、受限设置、xuni、lantu）；
 * 3. 为 /download/、/guide/、/docs/reference/（全部任务与参数）与 /docs/troubleshooting/（全部错误码与症状）逐条生成可搜索索引。
 */

import {
  BACKENDS,
  buildPresets,
  getChecklistItems,
  getFaqItems,
  getFeatureGroups,
  resolveMeta,
} from "../../src/data/site-data.mjs";
import {
  getAbiCards,
  getChannelComparison,
  getDownloadFaqItems,
  getHardwareTiers,
} from "../../src/data/download-data.mjs";

/**
 * 领域拼音与玩家俗称映射规则：仅在条目标题/正文/ID 命中对应信号词时附加，避免词袋膨胀。
 */
const ALIAS_RULES = [
  {
    re: /钓鱼|鱼塘|海钓|抛竿|收线|鱼影|六池|fishing|pond|coastal.*fish|sixpond|cast/i,
    zh: "diaoyu dy 钓鱼 鱼竿 抛竿 收线 鱼塘 六池 海钓",
    en: "fishing cast reel pond coastal sixpond diaoyu",
  },
  {
    re: /赶海|沙滩|贝壳|珊瑚|钳子|beachcombing|beach|coastalpickup|tongs/i,
    zh: "ganhai gh 赶海 沙滩 贝壳 珊瑚 钳子",
    en: "beachcombing beach shell coral tongs ganhai",
  },
  {
    re: /砍树|白线|斧头|果园|摇树|木头|woodcut|chop|axe|orchard/i,
    zh: "kanshu ks bailxian 砍树 白线 斧头 摇树 捡木",
    en: "woodcutting woodcut chop axe white-line orchard kanshu",
  },
  {
    re: /烹饪|做菜|菜谱|食谱|厨具|料理|cook|recipe|stove|dish|valuecook/i,
    zh: "pengren pr zuocai shipu caipu 烹饪 做菜 食谱 菜谱 厨具",
    en: "cooking cook recipe stove dish valuecook pengren",
  },
  {
    re: /种花|杂交|采花|摆花|染色|花朵|flower|hybrid|dye/i,
    zh: "zhonghua hua zajiao ranse 种花 杂交 染色 采花 摆花",
    en: "flower hybrid dye garden planting zhonghua",
  },
  {
    re: /蓝图|施工|地砖|blueprint|ublk/i,
    zh: "lantu lt 蓝图 施工 建造 地砖",
    en: "blueprint construction tile ublk lantu",
  },
  {
    re: /建图|小地图|全景|寻路|floatingx|minimap|islandmap|panorama|nav/i,
    zh: "ditu jiantu xiaoditu xunlu 地图 建图 小地图 寻路 悬浮窗",
    en: "island map minimap panorama floatingx navigation ditu",
  },
  {
    re: /shizuku|虚拟屏|息屏|无线调试|virtual.?display|vd_drifted/i,
    zh: "shizuku szx xuni xuniping 虚拟屏 息屏 后台 无线调试 adb",
    en: "shizuku virtual display off-screen wireless debugging adb xuni",
  },
  {
    re: /无障碍|受限设置|受限制的设置|accessibility|restricted.?setting/i,
    zh: "wuzhangai wza shouxian 受限设置 受限制的设置 无障碍",
    en: "accessibility restricted settings",
  },
  {
    re: /录屏|整个屏幕|黑屏|mediaprojection|entire.?screen|black.?screen/i,
    zh: "luping heiping 录屏 整个屏幕 黑屏",
    en: "mediaprojection entire screen black screen",
  },
  {
    re: /校准|锚点|roi|刘海|偏移|calibrat|anchor|override/i,
    zh: "jiaozhun jz maodian 校准 锚点 槽位 偏移 刘海屏",
    en: "calibration anchor roi slot offset notch jiaozhun",
  },
  {
    re: /mcp|byok|ai\s*助手|streamable|capability|get_task_status|read_manual/i,
    zh: "mcp ai byok gongju 本地接口 工具 代理",
    en: "mcp ai byok streamable http tools resources proxy",
  },
  {
    re: /qq\s*bot|telegram|discord|kook|clawbot|微信|通知|远程|webhook/i,
    zh: "qqbot qq tg telegram discord kook weixin 微信 远程 通知 机器人",
    en: "qqbot telegram discord kook wechat clawbot remote notification webhook",
  },
  {
    re: /背包|制作队列|材料|backpack|craftqueue/i,
    zh: "beibao zhizuo 背包 扫描 制作 队列",
    en: "backpack scan craft queue inventory beibao",
  },
  {
    re: /友邻|好友|npc|送礼|对话|neighbor|friend|gift/i,
    zh: "youlin haoyou npc 友邻 送礼 对话 喜好",
    en: "neighbor friend npc gift chat preference youlin",
  },
  {
    re: /演奏|节拍|节奏|谱面|rhythm|chart/i,
    zh: "yanzou jiepai 演奏 节拍 节奏 音游 谱面",
    en: "rhythm music chart beat performance yanzou",
  },
  {
    re: /堆肥|配肥|肥料|compost|n-p-k|npk/i,
    zh: "duifei feiliao npk 堆肥 配肥 肥料",
    en: "compost fertilizer npk planner duifei",
  },
  {
    re: /格连|格伦|卖鱼|街市|广场|glen|bazaar|aggregator|shopping/i,
    zh: "gelian maiyu jieshi guangchang 格连 卖鱼 商店 星空街市 广场",
    en: "glen shop sell fish bazaar plaza aggregator gelian",
  },
  {
    re: /星海|待办|图鉴|starsea|checklist|album|encyclopedia/i,
    zh: "xinghai daiban tujian 星海 待办 图鉴 收藏",
    en: "starsea checklist album encyclopedia xinghai",
  },
  {
    re: /编译|源码|构建|gradlew|ndk|cmake|build|agent/i,
    zh: "bianyi goujian yuanma 编译 构建 源码 gradlew ndk cmake",
    en: "build source compile gradlew ndk cmake agent",
  },
  {
    re: /onnx|nnapi|xnnpack|ncnn|推理|基准|benchmark|int8|fp32|model/i,
    zh: "tuili moxing jizhun 推理 模型 基准 熔断 int8",
    en: "onnx nnapi xnnpack ncnn inference benchmark circuit int8",
  },
  {
    re: /arm64|x86_64|universal|模拟器|abi|sha256|签名|mirror|镜像|32\s*位|install_failed/i,
    zh: "xiazai moniqi qianming jingxiang 下载 模拟器 架构 签名 校验 mirror酱",
    en: "download apk abi arm64 x86_64 universal emulator signature sha256 mirrorchyan",
  },
  {
    re: /ui\s*缩进|ui_indent|720p|1080p|分辨率|智能分辨率|harmony/i,
    zh: "fenbianlv suojin 分辨率 720p 1080p ui缩进 ui_indent 鸿蒙",
    en: "resolution 720p 1080p ui indent ui_indent harmonyos smart resolution",
  },
  {
    re: /诊断|导出|报错|故障|错误码|闪退|崩溃|diagnostic|petit_diag|error|guard_|crash/i,
    zh: "baocuo guzhang cuowu shantui paizhang zhenduan 报错 故障 错误码 排障 诊断包",
    en: "error code troubleshooting diagnostic zip crash fix guard",
  },
];

/**
 * 归一化单段文本：压缩空白并剔除控制字符。
 */
export function normalizeSearchText(text) {
  return String(text ?? "")
    .replace(/[\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 根据条目文本与标识派生精准的轻量拼音/别名词袋。
 */
export function enrichKeywords({ id = "", title = "", body = "", extra = "", lang = "zh" } = {}) {
  // 仅依据精确 ID、标题与显式补充词挂载领域拼音/别名，避免正文偶发提及（如模型文件名或参数举例）误污染检索排序
  const probe = `${id} ${title} ${extra}`;
  const existingL = `${id} ${title} ${body}`.toLowerCase();
  const tokens = new Set();
  const addIfNew = (word) => {
    const clean = word.trim();
    if (!clean) return;
    if (existingL.includes(clean.toLowerCase())) return;
    tokens.add(clean);
  };
  if (extra) {
    for (const part of normalizeSearchText(extra).split(/\s+/)) {
      addIfNew(part);
    }
  }
  const key = lang === "en" ? "en" : "zh";
  for (const rule of ALIAS_RULES) {
    if (rule.re.test(probe)) {
      for (const part of rule[key].split(/\s+/)) {
        addIfNew(part);
      }
    }
  }
  return [...tokens].join(" ");
}

/**
 * 构造紧凑结构化搜索索引条目：
 * { t: 标题, p: 页面名, u: URL, k: 类型, g?: 分组, id?: 精确标识, b: 完整正文, kw?: 别名拼音 }
 */
export function createSearchEntry({
  id = "",
  title = "",
  pageTitle = "",
  url = "/",
  kind = "doc",
  group = "",
  body = "",
  extraKeywords = "",
  lang = "zh",
}) {
  const cleanTitle = normalizeSearchText(title) || normalizeSearchText(pageTitle);
  const cleanPage = normalizeSearchText(pageTitle);
  const cleanBody = normalizeSearchText(body);
  const cleanId = normalizeSearchText(id);
  const kw = enrichKeywords({
    id: cleanId,
    title: cleanTitle,
    body: cleanBody,
    extra: extraKeywords,
    lang,
  });

  const entry = {
    t: cleanTitle,
    p: cleanPage,
    u: url,
    k: kind,
    b: cleanBody,
  };
  if (group) entry.g = group;
  if (cleanId) entry.id = cleanId;
  if (kw) entry.kw = kw;
  return entry;
}

/**
 * 为 /download/ 与 /en/download/ 生成按章节与 FAQ 拆分的完整搜索索引条目。
 */
export function buildDownloadSearchEntries(lang, meta) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const baseUrl = `${prefix}/download/`;
  const pageTitle = isEn ? "Download" : "下载引导";
  const m = resolveMeta(meta);

  const abiCards = getAbiCards(lang);
  const tiers = getHardwareTiers(lang);
  const channels = getChannelComparison(lang);
  const faqs = getDownloadFaqItems(lang, m);

  const entries = [
    createSearchEntry({
      title: isEn
        ? "Choose CPU Architecture (arm64-v8a / x86_64 / universal)"
        : "三大架构版本选型与下载（arm64-v8a / x86_64 / universal）",
      pageTitle,
      url: `${baseUrl}#abi-selection`,
      kind: "guide",
      group: "download",
      body: [
        ...abiCards.map((c) => `${c.title} ${c.badge} ${c.subtitle} ${c.principle} ${c.devices}`),
        isEn
          ? "32-bit armeabi-v7a and x86 are unsupported and fail with INSTALL_FAILED_NO_MATCHING_ABIS or missing x86_64."
          : "不支持 32 位 armeabi-v7a / x86，安装报 INSTALL_FAILED_NO_MATCHING_ABIS 或模拟器提示 missing x86_64 时请切 64 位。",
      ].join(" "),
      extraKeywords: "arm64-v8a x86_64 universal armeabi-v7a INSTALL_FAILED_NO_MATCHING_ABIS",
      lang,
    }),
    createSearchEntry({
      title: isEn
        ? "Runtime Environment, Permission Modes & 4 Hardware Tiers"
        : "运行环境、三种权限模式与四档硬件配置门槛",
      pageTitle,
      url: `${baseUrl}#environment-hardware`,
      kind: "guide",
      group: "download",
      body: [
        isEn
          ? "Android 9 minimum, Android 10+ background virtual display, Android 12+ recommended, com.miHoYo.Planet, UI Indent 0.0."
          : "最低 Android 9，Android 10+ 后台虚拟屏，推荐 Android 12+，com.miHoYo.Planet，UI 缩进 0.0。",
        ...tiers.map((r) => `${r.tier}: ${r.osAbi} ${r.cpuRam} ${r.env} ${r.result}`),
      ].join(" "),
      lang,
    }),
    createSearchEntry({
      title: isEn
        ? "APK Bundled Baseline vs Offline Resource Packs (pi.zip / pi-nomodels.zip)"
        : "APK 内置基线 vs 离线资源包（pi.zip / pi-nomodels.zip）导入",
      pageTitle,
      url: `${baseUrl}#resource-packs`,
      kind: "guide",
      group: "download",
      body: isEn
        ? "All 3 APK ABIs bundle assets/pi.zip. Standalone petitmeow-resource-v*.zip, pi.zip, pi-nomodels.zip, Ed25519 hotfix, and FP32 models can be imported via Settings -> Resource Pack Management (SAF) without wiping overrides/."
        : "三架构 APK 均内置 assets/pi.zip 基线。独立全量包 petitmeow-resource-v*.zip / pi.zip、轻量包 pi-nomodels.zip、Ed25519 热更包与 FP32 扩展包可在 设置 -> 资源包管理 通过 SAF 导入，绝不清空 overrides/ 校准。",
      extraKeywords: "pi.zip pi-nomodels.zip hotfix overrides SAF",
      lang,
    }),
    createSearchEntry({
      title: isEn
        ? "Download Channels (GitHub Releases vs MirrorChyan) & SHA-256"
        : "下载渠道对比（GitHub Releases / Mirror酱）与 SHA256SUMS 校验",
      pageTitle,
      url: `${baseUrl}#channels-and-tools`,
      kind: "guide",
      group: "download",
      body: channels.map((ch) => `${ch.name} ${ch.tag} ${ch.builds} ${ch.assets} ${ch.inApp}`).join(" "),
      extraKeywords: "GitHub Releases MirrorChyan Mirror酱 SHA256SUMS apksigner 38:87:D9:63",
      lang,
    }),
  ];

  for (const faq of faqs) {
    entries.push(
      createSearchEntry({
        title: faq.q,
        pageTitle,
        url: `${baseUrl}#install-faq`,
        kind: "guide",
        group: "download",
        body: faq.a,
        lang,
      }),
    );
  }

  return entries;
}

/**
 * 为 /guide/ 与 /en/guide/ 生成按步骤、后端、预设与 FAQ 拆分的完整搜索索引条目。
 */
export function buildGuideSearchEntries(lang, meta) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const baseUrl = `${prefix}/guide/`;
  const pageTitle = isEn ? "Setup Guide" : "使用引导";
  const m = resolveMeta(meta);
  const presets = buildPresets(m);
  const checklist = getChecklistItems(m);
  const faqs = getFaqItems(m);

  const entries = [];

  for (const b of BACKENDS) {
    const name = isEn ? b.enName : b.zhName;
    const steps = isEn ? b.enSteps : b.zhSteps;
    const pitfalls = isEn ? b.enPitfalls : b.zhPitfalls;
    entries.push(
      createSearchEntry({
        title: name,
        pageTitle,
        url: `${baseUrl}#backend-wizard`,
        kind: "guide",
        group: "guide",
        body: [
          isEn ? b.enPrivilege : b.zhPrivilege,
          isEn ? b.enDisplay : b.zhDisplay,
          isEn ? b.enTouch : b.zhTouch,
          isEn ? b.enMinimap : b.zhMinimap,
          ...steps,
          ...pitfalls,
        ].join(" "),
        lang,
      }),
    );
  }

  entries.push(
    createSearchEntry({
      title: isEn ? "First-Launch 5-Item Checklist (UI Indent 0.0 & 720P)" : "首次启动 5 项核对清单（UI 缩进 0.0 与 720P 虚拟屏）",
      pageTitle,
      url: `${baseUrl}#first-launch-checklist`,
      kind: "guide",
      group: "guide",
      body: checklist
        .map((item) => `${isEn ? item.enTitle : item.zhTitle}: ${isEn ? item.enDetail : item.zhDetail}`)
        .join(" "),
      extraKeywords: "ui_indent UI缩进 720P 电池优化 悬浮窗 通知权限",
      lang,
    }),
    createSearchEntry({
      title: isEn ? `Built-In Presets Selection (${m.presetCount})` : `${m.presetCount} 套内置预设场景选择指南`,
      pageTitle,
      url: `${baseUrl}#presets-guide`,
      kind: "guide",
      group: "guide",
      body: presets
        .map((p) => `${p.id} ${isEn ? p.enName : p.zhName}: ${isEn ? p.enSummary : p.zhSummary} ${isEn ? p.enParams : p.zhParams}`)
        .join(" "),
      lang,
    }),
    createSearchEntry({
      title: isEn
        ? "Advanced Capabilities: 1-Frame Calibration, Minimap, Workbenches & Bots"
        : "进阶引导：四角自动校准、悬浮小地图、工作台备份与远程控制",
      pageTitle,
      url: `${baseUrl}#advanced-guide`,
      kind: "guide",
      group: "guide",
      body: isEn
        ? `AutoCornerCalibrator ${m.pointCount} points ${m.roiCount} ROIs overrides/ IslandMapEditorScreen FloatingX hybrid flower recipe workbench full .zip backup QQ Bot v2 Telegram Discord KOOK WeChat ClawBot 300ms dual-volume emergency stop.`
        : `四角自动校准 AutoCornerCalibrator ${m.pointCount} 点位 ${m.roiCount} ROI overrides/ 岛屿全景建图 FloatingX 透明悬浮小地图 杂交花 食谱工作台 全量 .zip 备份 QQ Bot v2 Telegram Discord KOOK 微信 ClawBot 双音量键 300ms 急停。`,
      lang,
    }),
  );

  for (const faq of faqs) {
    entries.push(
      createSearchEntry({
        title: isEn ? faq.enQ : faq.zhQ,
        pageTitle,
        url: `${baseUrl}#faq`,
        kind: "guide",
        group: "guide",
        body: isEn ? faq.enA : faq.zhA,
        lang,
      }),
    );
  }

  return entries;
}

/**
 * 为 /docs/reference/ 与 /en/docs/reference/ 逐条生成全部任务（task）与全部参数（option）搜索条目。
 */
export function buildReferenceSearchEntries(lang, meta) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const baseUrl = `${prefix}/docs/reference/`;
  const pageTitle = isEn ? "Tasks & Options Reference" : "任务与参数速查";
  const m = resolveMeta(meta);
  const groupTitles = Object.fromEntries(getFeatureGroups(m, lang).map((g) => [g.id, g.title]));
  const optionsMap = m.options || {};
  const entries = [];

  // 1. 全部任务逐条入库（精确 ID + 对应语种名 + 描述 + 分组）
  for (const task of Array.isArray(m.tasks) ? m.tasks : []) {
    const primaryGroup = task.group?.[0] || "other";
    const groupLabel = groupTitles[primaryGroup] || primaryGroup;
    const taskLabel = isEn && task.enLabel ? task.enLabel : task.label;
    const taskDesc = isEn && task.enDescription ? task.enDescription : task.description;
    const altLabel = isEn ? task.label : task.enLabel || "";
    const title = isEn ? `${task.name} · ${taskLabel}` : `${taskLabel} (${task.name})`;
    const body = [
      taskDesc,
      `${isEn ? "Group" : "分组"}: ${groupLabel}`,
      `${isEn ? "Maturity" : "成熟度"}: ${task.maturity || "stable"}`,
      task.option?.length ? `${isEn ? "Options" : "参数"}: ${task.option.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    entries.push(
      createSearchEntry({
        id: task.name,
        title,
        pageTitle,
        url: `${baseUrl}#task-${task.name}`,
        kind: "task",
        group: primaryGroup,
        body,
        extraKeywords: `${task.name} ${primaryGroup} ${task.maturity || "stable"} ${altLabel}`.trim(),
        lang,
      }),
    );
  }

  // 2. 全部配置选项逐条入库（包含全局选项与任务嵌套分支选项，保证 100% 选项可搜）
  const optionOwnerMap = new Map();
  const bindOwner = (optName, ownerLabel, groupId) => {
    if (!optName || optionOwnerMap.has(optName)) return;
    optionOwnerMap.set(optName, { ownerLabel, groupId });
    const opt = optionsMap[optName];
    for (const c of opt?.cases || []) {
      for (const sub of c.option || []) bindOwner(sub, ownerLabel, groupId);
    }
  };
  for (const gOpt of Array.isArray(m.globalOptions) ? m.globalOptions : []) {
    bindOwner(gOpt, isEn ? "Global" : "全局选项", "global");
  }
  for (const task of Array.isArray(m.tasks) ? m.tasks : []) {
    const gId = task.group?.[0] || "other";
    const ownerLabel = isEn ? task.enLabel || task.name : `${task.label} (${task.name})`;
    for (const optName of task.option || []) {
      bindOwner(optName, ownerLabel, gId);
    }
  }

  for (const optName of Object.keys(optionsMap)) {
    const opt = optionsMap[optName];
    const optLabel = isEn && opt.enLabel ? opt.enLabel : opt.label;
    const optDesc = isEn && opt.enDescription ? opt.enDescription : opt.description;
    const altOptLabel = isEn ? opt.label : opt.enLabel || "";
    const owner = optionOwnerMap.get(optName) || { ownerLabel: "", groupId: "option" };
    const caseSummary = (opt.cases || [])
      .map((c) => {
        const cLabel = isEn && c.enLabel ? c.enLabel : c.label;
        const cDesc = isEn && c.enDescription ? c.enDescription : c.description;
        return cDesc ? `${cLabel} (${c.name}): ${cDesc}` : `${cLabel} (${c.name})`;
      })
      .join(" / ");
    const inputSummary = (opt.inputs || [])
      .map((inp) => {
        const iLabel = isEn && inp.enLabel ? inp.enLabel : inp.label;
        return `${iLabel} (${inp.name}=${inp.defaultValue})`;
      })
      .join(" / ");
    const body = [
      optDesc,
      owner.ownerLabel ? `${isEn ? "Task" : "所属"}: ${owner.ownerLabel}` : "",
      opt.defaultCase ? `${isEn ? "Default" : "默认"}: ${opt.defaultCase}` : "",
      caseSummary,
      inputSummary,
    ]
      .filter(Boolean)
      .join(" ");

    entries.push(
      createSearchEntry({
        id: optName,
        title: isEn ? `${optName} · ${optLabel}` : `${optLabel} (${optName})`,
        pageTitle,
        url: `${baseUrl}#opt-${optName}`,
        kind: "option",
        group: owner.groupId,
        body,
        extraKeywords: `${optName} ${opt.type} ${altOptLabel}`.trim(),
        lang,
      }),
    );
  }

  return entries;
}

/**
 * 为 /docs/troubleshooting/ 与 /en/docs/troubleshooting/ 生成全部错误码或回退症状卡搜索条目。
 */
export function buildTroubleshootingSearchEntries(lang, meta, fallbackSymptoms = []) {
  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";
  const baseUrl = `${prefix}/docs/troubleshooting/`;
  const pageTitle = isEn ? "Error Code Troubleshooting" : "错误码排障中心";
  const m = resolveMeta(meta);
  const errors = m.helpIndex?.available ? m.helpIndex.errors : [];

  if (errors.length > 0) {
    return errors.map((err) => {
      const loc = isEn ? err.en : err.zh;
      const fallbackLoc = isEn ? err.zh : err.en;
      const titleText = loc.title || fallbackLoc.title || err.code;
      const hintText = loc.hint || fallbackLoc.hint || "";
      const causeText = loc.cause || fallbackLoc.cause || "";
      const nextLabel = loc.nextActionLabel || fallbackLoc.nextActionLabel || "";
      const steps = loc.steps?.length ? loc.steps : fallbackLoc.steps || [];

      const body = [hintText, causeText, nextLabel, ...steps].filter(Boolean).join(" ");
      return createSearchEntry({
        id: err.code,
        title: `${err.code} · ${titleText}`,
        pageTitle,
        url: `${baseUrl}#err-${err.code}`,
        kind: "error",
        group: err.domain,
        body,
        extraKeywords: [
          err.code,
          err.domain,
          err.source,
          err.actionType,
          err.userHintKey,
          isEn ? err.zh.title : err.en.title,
        ]
          .filter(Boolean)
          .join(" "),
        lang,
      });
    });
  }

  return fallbackSymptoms.map((sym) => {
    const loc = isEn ? sym.en : sym.zh;
    return createSearchEntry({
      id: sym.id,
      title: loc.title,
      pageTitle,
      url: `${baseUrl}#symptom-${sym.id}`,
      kind: "error",
      group: sym.domain,
      body: [loc.cause, ...loc.steps].join(" "),
      extraKeywords: sym.keywords || "",
      lang,
    });
  });
}
