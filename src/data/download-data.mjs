/**
 * 下载引导页（`/download/` & `/en/download/`）双语结构化数据。
 * 所有内容严格对应上游 PetitMeow 主仓发布规范、硬件四档门槛与资源包架构，不含硬编码过时版本号。
 */

import {
  DEFAULT_UPSTREAM_META,
  MIRRORCHYAN_EN_URL,
  MIRRORCHYAN_ZH_URL,
  QQ_COMMUNITY_GROUP,
  QQ_DEV_GROUP,
  RELEASES_URL,
  formatModelSummary,
} from "./site-data.mjs";

/**
 * 三大 64 位 APK 架构选型卡片数据（arm64-v8a / x86_64 / universal）。
 */
export function getAbiCards(lang = "zh") {
  const isEn = lang === "en";
  if (isEn) {
    return [
      {
        key: "arm64-v8a",
        assetField: "apk",
        icon: "mobile",
        tint: "sky",
        recommended: true,
        badge: "Most Phones · Recommended",
        title: "arm64-v8a",
        subtitle: "64-bit ARM Native Build for Android Phones & Tablets",
        principle:
          "Ships only 64-bit ARMv8 instructions and 16 KB (0x4000) page-aligned native vision libraries (libpetit_agent.so) — smallest APK size, fastest install, and lowest RAM footprint.",
        devices:
          "Virtually all Android phones & tablets released since 2018 (Xiaomi / Redmi, OPPO / OnePlus / realme, vivo / iQOO, Huawei / Honor HarmonyOS-compatible, Samsung, Google Pixel) plus ARM cloud phones.",
        updateNote:
          "In-app updates lock to arm64-v8a assets automatically and only fall back to universal if unavailable.",
        ctaLabel: "Download arm64-v8a APK",
        unavailableLabel: "Check GitHub Releases",
      },
      {
        key: "x86_64",
        assetField: "apkX86_64",
        icon: "monitor",
        tint: "butter",
        recommended: false,
        badge: "Emulators & x86 Cloud",
        title: "x86_64",
        subtitle: "64-bit x86 Native Build for PC Emulators & x86 Cloud Phones",
        principle:
          "Natively compiled x86_64 vision & ONNX engine — avoids crashes, black screens, and severe frame drops caused by running ARM native libraries through emulator translation layers (libhoudini / libndk_translation).",
        devices:
          "Desktop 64-bit Android emulators on Windows/macOS (MuMu, LDPlayer, BlueStacks, Nox, etc.) and x86 cloud phones. Switch to this build immediately if you see a 'missing x86_64' or ABI mismatch warning.",
        updateNote:
          "In-app updates lock to x86_64 assets automatically so emulators never silently downgrade to ARM builds.",
        ctaLabel: "Download x86_64 APK",
        unavailableLabel: "Check GitHub Releases",
      },
      {
        key: "universal",
        assetField: "apkUniversal",
        icon: "package",
        tint: "blush",
        recommended: false,
        badge: "All-in-One · Fallback",
        title: "universal",
        subtitle: "Dual-ABI Compatibility Build (arm64-v8a + x86_64 Inside)",
        principle:
          "Bundles both 64-bit native library sets in a single APK so Android automatically extracts the matching ABI on install — zero guesswork, at the cost of ~25–30 MB larger download size.",
        devices:
          "Ideal when you are unsure of a cloud phone, custom tablet, or emulator's underlying CPU ABI, or want one shared APK file across both phones and PC emulators. Prefer a single-ABI build once you know your device.",
        updateNote:
          "In-app updates strictly match universal assets and will not swap to a single-ABI package.",
        ctaLabel: "Download universal APK",
        unavailableLabel: "Check GitHub Releases",
      },
    ];
  }

  return [
    {
      key: "arm64-v8a",
      assetField: "apk",
      icon: "mobile",
      tint: "sky",
      recommended: true,
      badge: "大多数手机首选 · 推荐",
      title: "arm64-v8a",
      subtitle: "64 位 ARM 真机原生版（安卓手机 / 平板 / ARM 云手机）",
      principle:
        "仅内置 64 位 ARM 原生指令集与 16 KB（0x4000）页对齐原生视觉引擎（libpetit_agent.so），安装包体积最小、安装最快、运行内存占用最低。",
      devices:
        "绝大多数 2018 年及以后发布的安卓实体手机与平板（小米 / 红米、OPPO / 一加 / 真我、vivo / iQOO、华为 / 荣耀鸿蒙兼容机、三星、Google Pixel 等）及 ARM 架构云手机。",
      updateNote: "应用内更新会自动优先匹配同架构 arm64-v8a 包，找不到时才回退 universal。",
      ctaLabel: "下载 arm64-v8a APK",
      unavailableLabel: "前往 Releases 查看",
    },
    {
      key: "x86_64",
      assetField: "apkX86_64",
      icon: "monitor",
      tint: "butter",
      recommended: false,
      badge: "电脑模拟器 / x86 专用",
      title: "x86_64",
      subtitle: "64 位 x86 原生版（桌面安卓模拟器 / x86 云手机）",
      principle:
        "原生编译 64 位 x86 视觉与 ONNX 推理引擎，避免模拟器经 ARM 转译层（libhoudini / libndk_translation）运行原生库导致的闪退、黑屏或严重掉帧。",
      devices:
        "Windows / macOS 桌面端主流 64 位 x86 安卓模拟器（MuMu 模拟器、雷电模拟器、蓝叠 BlueStacks、夜神模拟器等）及 x86 架构云手机。遇到 missing x86_64 或 ABI 不匹配提示请换装此版。",
      updateNote: "应用内更新会锁定 x86_64 同架构资产，避免模拟器升级时被误换 ARM 包。",
      ctaLabel: "下载 x86_64 APK",
      unavailableLabel: "前往 Releases 查看",
    },
    {
      key: "universal",
      assetField: "apkUniversal",
      icon: "package",
      tint: "blush",
      recommended: false,
      badge: "全架构通用 · 不踩坑",
      title: "universal",
      subtitle: "全架构通用兼容版（同时内含 arm64-v8a + x86_64）",
      principle:
        "单个安装包同时内置两套 64 位原生库，安装时由 Android 系统自动挑取匹配架构，开箱即用零选型门槛；代价是包体比单架构版约大 25–30 MB。",
      devices:
        "不确定云手机、魔改平板或模拟器底层芯片架构，或希望留存一份包给多台不同架构设备复用时选择；明确确认设备架构时优先选对应单架构版。",
      updateNote: "应用内更新时只匹配 universal 通用版，不会自动降级换成单架构包。",
      ctaLabel: "下载 universal APK",
      unavailableLabel: "前往 Releases 查看",
    },
  ];
}

/**
 * 架构快速选型对比矩阵（含不支持 32 位说明）。
 */
export function getAbiDecisionMatrix(lang = "zh") {
  if (lang === "en") {
    return [
      {
        abi: "arm64-v8a",
        tag: "Recommended",
        tint: "sky",
        devices: "Modern Android phones, tablets & ARM cloud phones",
        size: "Smallest (single 64-bit ARM native set)",
        perf: "Native ARM64 speed, lowest RAM & fastest install",
        pitfall: "Do not install on x86_64 PC emulators (causes missing x86_64 or translation crashes)",
      },
      {
        abi: "x86_64",
        tag: "Emulators",
        tint: "butter",
        devices: "MuMu, LDPlayer, BlueStacks, Nox & x86 cloud phones",
        size: "Small (single 64-bit x86 native set)",
        perf: "Native x86_64 ONNX execution; eliminates ARM bridge stutter/black screen",
        pitfall: "Cannot install on ARM phones (INSTALL_FAILED_NO_MATCHING_ABIS); requires 64-bit emulator instance",
      },
      {
        abi: "universal",
        tag: "Fallback",
        tint: "blush",
        devices: "Unknown cloud/custom devices or multi-device offline archive",
        size: "Largest (~25–30 MB bigger; bundles both 64-bit ABIs)",
        perf: "Runtime matches native ABI; higher download & storage footprint",
        pitfall: "Does not add 32-bit support; switch to single-ABI when bandwidth/storage matters",
      },
      {
        abi: "armeabi-v7a / x86 (32-bit)",
        tag: "Unsupported",
        tint: "muted",
        devices: "Legacy 32-bit phones or 32-bit Android emulator instances",
        size: "Not published",
        perf: "Incompatible with 64-bit MaaFramework & 16 KB aligned native libs",
        pitfall: "Always fails with INSTALL_FAILED_NO_MATCHING_ABIS — create a 64-bit emulator instance or use a 64-bit device",
      },
    ];
  }

  return [
    {
      abi: "arm64-v8a",
      tag: "手机首选",
      tint: "sky",
      devices: "主流安卓实体手机、平板与 ARM 架构云手机",
      size: "体积最小（仅含 64 位 ARM 原生库）",
      perf: "真机原生运行速度最佳，内存占用最低、安装最快",
      pitfall: "请勿装在 x86 电脑模拟器上，易触发 missing x86_64 或转译闪退",
    },
    {
      abi: "x86_64",
      tag: "模拟器专用",
      tint: "butter",
      devices: "MuMu / 雷电 / 蓝叠 / 夜神等桌面模拟器与 x86 云手机",
      size: "体积较小（仅含 64 位 x86 原生库）",
      perf: "绕开 ARM 转译层，原生跑满视觉模型与 ONNX 推理",
      pitfall: "不能装在 ARM 手机（报 INSTALL_FAILED_NO_MATCHING_ABIS）；模拟器须新建 64 位实例",
    },
    {
      abi: "universal",
      tag: "通用兜底",
      tint: "blush",
      devices: "不清楚底层芯片的云机/魔改平板，或一包多设备留存",
      size: "体积最大（比单架构约大 25–30 MB，含双 64 位库）",
      perf: "系统安装时自动挑取匹配库，运行性能等同对应单架构版",
      pitfall: "仍不支持 32 位系统；明确设备架构时建议优先下载单架构版省流量",
    },
    {
      abi: "armeabi-v7a / x86（32 位）",
      tag: "不支持",
      tint: "muted",
      devices: "老旧纯 32 位安卓设备或 32 位模拟器实例",
      size: "不提供构建",
      perf: "不支持 64 位原生视觉引擎与 16 KB 页对齐动态库",
      pitfall: "安装必报 INSTALL_FAILED_NO_MATCHING_ABIS，需更换 64 位设备或切换 64 位模拟器",
    },
  ];
}

/**
 * 四档硬件配置参考门槛（与上游 README / manual 校准标准一致）。
 */
export function getHardwareTiers(lang = "zh") {
  if (lang === "en") {
    return [
      {
        tier: "Best Performance",
        tint: "sky",
        osAbi: "Android 12+ (API ≥ 31), 64-bit arm64-v8a / x86_64",
        cpuRam: "≥ 8 cores @ ≥ 2.8 GHz (or ≥ 12 threads @ ≥ 2.3 GHz high-IPC), 12 GB+ nominal RAM (≥ 9.0 GiB kernel, ≥ 2.5 GiB free)",
        env: "≥ 6.0 GiB remaining free storage (game needs ≥ 12 GB separately); Shizuku / Root virtual display ready",
        result: "Full 720P/1080P background virtual display & parallel vision inference; silent launch.",
      },
      {
        tier: "Recommended",
        tint: "butter",
        osAbi: "Android 10+ (API ≥ 29; virtual display supported), 64-bit ABI",
        cpuRam: "≥ 4 cores @ ≥ 2.2 GHz (max tier when CPU clock is SELinux-restricted), 8 GB nominal RAM (≥ 6.5 GiB kernel, ≥ 1.0 GiB free)",
        env: "≥ 2.0 GiB remaining free storage (game needs ≥ 12 GB separately); Shizuku / Root available",
        result: "Meets game's official 8 GB recommended RAM baseline; smooth daily/fishing AFK.",
      },
      {
        tier: "May Have Issues",
        tint: "blush",
        osAbi: "Android 9 (API 28, foreground-only) or Accessibility fallback",
        cpuRam: "2–3 cores, 1.6–2.2 GHz low clock, 6 GB nominal RAM (4.5–6.5 GiB kernel, game minimum only), or < 1.0 GiB free RAM",
        env: "0.5–2.0 GiB remaining storage, Accessibility foreground-only, or incomplete models",
        result: "Runnable with pre-start risk prompt; prone to stutter or background eviction under 6 GB RAM.",
      },
      {
        tier: "Unusable",
        tint: "muted",
        osAbi: "Below Android 9, 32-bit-only ABI, or x86_64 emulator missing native bridge libs",
        cpuRam: "Single-core CPU, < 1.6 GHz max clock, or ≤ 4 GB nominal RAM (< 4.5 GiB kernel, below game's 6 GB minimum)",
        env: "< 512 MiB remaining storage or corrupted resource pack",
        result: "Native load failure or immediate OOM crash expected; strong pre-start warning.",
      },
    ];
  }

  return [
    {
      tier: "性能最好的配置",
      tint: "sky",
      osAbi: "Android 12+（API ≥ 31），64 位 arm64-v8a / x86_64",
      cpuRam: "≥ 8 核且主频 ≥ 2.8 GHz（或 ≥ 12 线程 ≥ 2.3 GHz 高 IPC 旗舰）、12 GB+ 标称内存（内核 ≥ 9.0 GiB 且可用 ≥ 2.5 GiB）",
      env: "剩余存储 ≥ 6.0 GiB（游戏本体另需 ≥ 12 GB）；Shizuku / Root 后台虚拟屏就绪",
      result: "720P / 1080P 后台虚拟屏与多线程视觉并发全开，长期挂机流畅稳定。",
    },
    {
      tier: "推荐的配置",
      tint: "butter",
      osAbi: "Android 10+（API ≥ 29，支持后台虚拟屏），64 位架构",
      cpuRam: "≥ 4 核且主频 ≥ 2.2 GHz（SELinux 限制读不到主频时最高评为此档）、8 GB 标称内存（内核 ≥ 6.5 GiB 且可用 ≥ 1.0 GiB）",
      env: "剩余存储 ≥ 2.0 GiB（游戏本体另需 ≥ 12 GB）；Shizuku / Root 可用",
      result: "达到游戏官方 8 GB 推荐内存基线，后台虚拟屏与完整视觉识别均顺畅运行。",
    },
    {
      tier: "可能存在问题的配置",
      tint: "blush",
      osAbi: "Android 9（API 28，仅前台模式）或无障碍降级运行",
      cpuRam: "2–3 核、主频 1.6–2.2 GHz 偏低、6 GB 标称内存（仅达游戏最低线，开虚拟屏易杀后台）或可用内存 < 1.0 GiB",
      env: "剩余存储 0.5–2.0 GiB、仅无障碍前台模式或视觉模型不全",
      result: "可启动但存在卡顿、仅前台受限或被系统杀后台风险；启动前弹窗提醒。",
    },
    {
      tier: "完全不可使用的配置",
      tint: "muted",
      osAbi: "低于 Android 9、纯 32 位设备或模拟器缺 64 位原生库",
      cpuRam: "单核处理器、主频 < 1.6 GHz，或 ≤ 4 GB 标称内存（内核 < 4.5 GiB，低于游戏 6 GB 最低线）",
      env: "剩余存储 < 512 MiB 或资源包初始化损坏",
      result: "极易闪退、内存溢出或无法加载原生引擎；启动前强警示拦截。",
    },
  ];
}

/**
 * 下载渠道对比表数据（GitHub Releases vs Mirror酱）。
 */
export function getChannelComparison(lang = "zh") {
  if (lang === "en") {
    return [
      {
        name: "GitHub Releases",
        tag: "Free Forever · Open Source",
        tint: "sky",
        builds: "Stable Releases · Beta · Daily & CI Previews",
        assets: "All 3 APK ABIs (arm64-v8a / x86_64 / universal), offline resource packs, .sha256 & SHA256SUMS.txt",
        inApp: "Default zero-cost in-app update source; no CDK or account required.",
        url: RELEASES_URL,
        cta: "Open GitHub Releases",
      },
      {
        name: "Mirror酱 (MirrorChyan)",
        tag: "Accelerated CN CDN · Optional",
        tint: "butter",
        builds: "Stable Releases & Beta Tag Releases (auto-synced; RID: PetitMeow)",
        assets: "High-speed regional CDN delivery for users with slow GitHub connectivity",
        inApp: "Enter your Mirror酱 CDK in App Settings → Update Check for one-tap accelerated updates.",
        url: MIRRORCHYAN_EN_URL,
        cta: "Open Mirror酱",
      },
    ];
  }

  return [
    {
      name: "GitHub Releases",
      tag: "官方永久免费 · 开源直下",
      tint: "sky",
      builds: "正式版 / Beta / 每日与 CI 自动预览版全收录",
      assets: "完整三架构 APK（arm64-v8a / x86_64 / universal）、离线资源包、独立 .sha256 与 SHA256SUMS.txt",
      inApp: "App 内默认免费更新源，无需账号、无需 CDK，永久开源免费。",
      url: RELEASES_URL,
      cta: "前往 GitHub Releases",
    },
    {
      name: "Mirror酱高速镜像",
      tag: "国内 CDN 加速 · 按需可选",
      tint: "butter",
      builds: "正式版与 Beta 预发布 Tag 版（自动同步，资源 ID：PetitMeow）",
      assets: "面向国内访问 GitHub 较慢用户的官方认证高速分发镜像",
      inApp: "已有 CDK 可直接网页直下，或在 App「设置 → 更新检查」填入 CDK 一键高速更新。",
      url: MIRRORCHYAN_ZH_URL,
      cta: "前往 Mirror酱高速下载",
    },
  ];
}

/**
 * 下载与安装专项排障 FAQ（直接复用全站 [data-faq-item] 无障碍折叠手风琴）。
 */
export function getDownloadFaqItems(lang = "zh", meta = null) {
  const m = meta && typeof meta === "object" ? { ...DEFAULT_UPSTREAM_META, ...meta } : DEFAULT_UPSTREAM_META;
  const modelsSummary = formatModelSummary(m, lang);

  if (lang === "en") {
    return [
      {
        q: "Install fails with INSTALL_FAILED_NO_MATCHING_ABIS, 'App not installed', or emulator warns 'missing x86_64'?",
        a: "This means the APK CPU architecture does not match your device. Use arm64-v8a for real Android phones/tablets, x86_64 for Windows/macOS Android emulators (MuMu, LDPlayer, BlueStacks, Nox) and x86 cloud phones, or universal if you are unsure. If you are running a 32-bit (armeabi-v7a / x86) emulator instance, create a 64-bit Android 9+ instance first — 32-bit Android is unsupported.",
      },
      {
        q: "Upgrade blocked by 'Package conflicts with an existing package' (Signature Mismatch)?",
        a: "All official Stable builds and official previews labeled with the persistent Release key (signing certificate SHA-256 starting with 38:87:D9:63) upgrade directly in place. If your old install is an early test-signed preview (≤ v0.2.3-preview.20261207.562), local debug build, or PR artifact, export your Calibration .zip and Island Map Overrides .zip inside PetitMeow first, uninstall the old app, then install the official APK and re-import your backups.",
      },
      {
        q: "How do I verify the APK SHA-256 checksum and official signing certificate?",
        a: "Expand 'Optional: Verify Signing Certificate SHA-256 & File Integrity' in Step 1 above, switch to the ABI you downloaded (arm64-v8a / x86_64 / universal), copy the PowerShell / macOS / Linux hash command, and compare the output against both the displayed hash and official SHA256SUMS.txt. You can also run apksigner verify --print-certs to confirm certificate SHA-256 equals 38:87:D9:63:...:46:67.",
      },
      {
        q: "Chinese ROMs (HyperOS / MIUI, HarmonyOS Pure Mode, ColorOS, OriginOS) warn about unknown sources or block Accessibility?",
        a: "Because PetitMeow is an open-source sideloaded APK outside commercial app stores, OEM security scanners show generic sideload warnings. After verifying the official SHA-256 hash, enable 'Install unknown apps' (or temporarily allow one-time install under Pure Mode / Security Guard). On Android 13+, if Accessibility says 'Restricted setting', open System Settings → Apps → PetitMeow → top-right ⋮ menu → 'Allow restricted settings'.",
      },
      {
        q: "Do new users need to download offline resource packs (petitmeow-resource-v*.zip / pi.zip)?",
        a: `No. Every APK already embeds the full baseline resource pack (assets/pi.zip, including ${modelsSummary}), so fresh installs work immediately. Download the standalone Full or Lite (-lite.zip / pi-nomodels.zip) pack only when you want to hot-update pipelines/templates without reinstalling the APK, and import it in Settings → Resource Pack Management (your overrides/ calibrations are always preserved). Need help? Join free Community QQ ${QQ_COMMUNITY_GROUP} or Dev QQ ${QQ_DEV_GROUP} (GitHub verify).`,
      },
    ];
  }

  return [
    {
      q: "安装报 INSTALL_FAILED_NO_MATCHING_ABIS、解析包失败，或模拟器提示 missing x86_64 怎么办？",
      a: "这表示下载的 APK 架构与当前设备不匹配：实体安卓手机/平板/ARM 云机请装 arm64-v8a；Windows/macOS 电脑安卓模拟器（MuMu / 雷电 / 蓝叠 / 夜神等）与 x86 云机请装 x86_64；不确定芯片架构请装 universal 通用版。若模拟器本身是 32 位实例（armeabi-v7a / 32 位 x86），请先在多开器中新建 Android 9+ 64 位实例（本项目不支持 32 位系统）。",
    },
    {
      q: "升级覆盖安装提示「签名不一致 / 与现有软件包冲突 / 应用未安装」怎么办？",
      a: "所有正式版及标注「正式 Release 签名」的官方预览版共用同一持久化 Release 证书（签名证书 SHA-256 前缀 38:87:D9:63），支持直接覆盖升级。若旧包属于早期临时签名预览版（≤ v0.2.3-preview.20261207.562）、本地 debug 包或 PR 试构建包，请先在 App 内「校准模式」导出校准包 .zip、在「岛屿地图编辑器」导出地图覆写 .zip 备份，再卸载旧版并安装官方新版，最后导入备份恢复。",
    },
    {
      q: "如何核验下载的 APK 文件 SHA-256 哈希与官方签名证书？",
      a: "展开本页步骤 1 底部的「可选高级校验」，切换你实际下载的架构（arm64-v8a / x86_64 / universal），复制对应系统（Windows PowerShell / macOS / Linux）命令运行，将输出与页面展示值及当前发行版 SHA256SUMS.txt 逐位核对；也可用 Android SDK 的 apksigner verify --print-certs 确认签名证书 SHA-256 为 38:87:D9:63:...:46:67。",
    },
    {
      q: "国产系统提示「未知来源风险 / 纯净模式拦截 / 受限设置无法开无障碍」怎么放行？",
      a: "PetitMeow 是开源自签名侧载应用、未上架商业应用商店，国产 ROM（HyperOS / MIUI、鸿蒙纯净模式、ColorOS、OriginOS）会弹出常规侧载风险提示。核对本页官方 SHA-256 哈希无误后，按系统引导允许本浏览器/文件管理器「安装未知来源应用」或单次放行纯净模式安装即可。Android 13+ 开启无障碍若提示「受限设置」，请到系统「设置 → 应用 → PetitMeow → 右上角 ⋮ 菜单 → 允许受限设置」解锁后再开启。",
    },
    {
      q: "首次安装 APK 后，还需要单独下载离线资源包（petitmeow-resource-v*.zip / pi.zip）吗？",
      a: `不需要。三个架构的 APK 本体均已内置完整基线资源（assets/pi.zip，含 ${modelsSummary}），装完即用。仅当你希望不重装 APK 就单独热更新任务配置与模板时，再下载全量包或不含 ONNX 模型的轻量包，在 App「设置 → 资源包管理」通过系统文件选择器导入（绝不清空 overrides/ 个人校准）。更多问题欢迎前往官方免费交流群 ${QQ_COMMUNITY_GROUP} 或开发群 ${QQ_DEV_GROUP}（需 GitHub 验证）。`,
    },
  ];
}
