# PetitMeow（星布喵）官方网站前端设计规范（DESIGN.md · v4 C1 森系治愈 × L2 排版）

本规范定义 PetitMeow（星布喵）官方网站 v4 的视觉系统、排版布局、固定「元气甜圆」自托管字体体系、零抖动 60fps 动效纪律与前端工程性能契约，以 **《星布谷地》（Petit Planet）原生森系治愈空气感（C1 色盘）** 与 **1360px 首页宽版心 × L2 无框星轨悬浮双机首屏 + 12 列均衡 Bento 拼图** 为核心，搭配 **5 张真机实拍脱敏 Android 客户端截图** 与 **内容哈希防旧缓存的透明底 Alpha WebP 粗蜡笔「缇卡」角色插画**，并通过 `scripts/verify.mjs` 的 6 道 Shift-Left 硬门禁长期守卫质量不退化。

---

## 1. Visual Tone & Color（C1 午后暖燕麦 × 暖松星夜，数学 WCAG AA ≥ 4.5:1）

所有核心色盘定义于 `src/styles/fonts-and-tokens.css`，由构建期自动化门禁以标准 WCAG 2.1 sRGB 相对亮度公式逐组验收对比度 `>= 4.5:1`。

### 1.1 默认浅色：午后暖燕麦（Cozy Oat & Moss Daylight，`data-theme="light"`）

| Token | 色值 | 角色与对比度说明 |
| --- | --- | --- |
| `--bg` | `#FDFBF5` | 主画布（午后暖燕麦绘本纸底） |
| `--bg-subtle` / `--bg-sky` / `--bg-tray` | `#F5F0E4` / `#EEF4E9` / `#F3EDE0` | 轻柔区块分区带与柔化托盘底色 |
| `--bg-elev` / `--bg-hover` | `#FFFFFF` / `#ECE5D6` | 浮层卡片与悬停底色 |
| `--text` / `--text-body` / `--text-muted` | `#2D2620` / `#4B4138` / `#6A5E53` | 标题（14.40:1）、正文（9.61:1）、辅助说明（6.08:1 on `--bg`，5.53:1 on `--bg-subtle`） |
| `--accent` / `--accent-hover` / `--accent-soft` | `#3B6B35` / `#2E5629` / `#EBF4E4` | 苔藓牛油果绿主强调（6.08:1 on `--bg`），搭配 `--accent-on: #FFFFFF`（6.29:1） |
| `--mirror-bg` / `--mirror-on` | `linear-gradient(135deg, #9F5B09 0%, #8C4A05 100%)` / `#FFFFFF` | Mirror酱高速镜像琥珀渐变（起止色对比度 5.28:1 / 6.78:1） |
| `--pastel-sky` + `--pastel-sky-ink` | `#EBF4E4` + `#2B5226` | 森林浅绿粉彩胶囊与图标底（7.95:1） |
| `--pastel-butter` + `--pastel-butter-ink` | `#FCF1D5` + `#7F4E00` | 奶油蜂蜜粉彩胶囊与图标底（6.24:1） |
| `--pastel-blush` + `--pastel-blush-ink` | `#FDEEF3` + `#A02E59` | 樱花草莓粉彩胶囊与图标底（6.17:1） |

### 1.2 可选深色：暖松星夜（Warm Pine Starry Night，`data-theme="dark"`）

| Token | 色值 | 角色与对比度说明 |
| --- | --- | --- |
| `--bg` / `--bg-subtle` / `--bg-elev` | `#151814` / `#1B2019` / `#222920` | 暖松星夜深绿灰主画布与层次面 |
| `--text` / `--text-body` / `--text-muted` | `#F5F2EA` / `#D2CEC3` / `#A4A196` | 标题（16.01:1）、正文（11.39:1）、次文字（6.92:1 on `--bg`，5.77:1 on `--bg-elev`） |
| `--accent` / `--accent-hover` / `--accent-on` | `#8CC67A` / `#A3D693` / `#121A10` | 鼠尾草柔绿主强调（8.93:1 on `--bg`；按钮字 8.87:1） |
| `--mirror-bg` / `--mirror-on` | `linear-gradient(135deg, #ECC059 0%, #D9A234 100%)` / `#181308` | 暖金镜像按钮（起止色对比度 10.79:1 / 8.07:1） |

- **《星布谷地》空气氛围与材质变量**：亮/暗双主题补充 `--atmos-{sky,meadow,sun,blush}`（晴空雾蓝、草坡绿、蜜黄日光、淡桃霞多层径向光晕，暗色另叠稀疏静态微星）、`--orbit-ink`（星球轨道虚线）、`--hill-fill`（底部柔和丘陵波浪转场）、`--paper-grain-op`（极淡静态绘本纸纹）、`--stage-pedestal`（悬浮椭圆地影）、`--tika-halo`（暖阳/月光背晕）、`--btn-accent-grad` / `--btn-accent-lip`（糖衣高光主钮，WCAG AA ≥ 5.67:1）与 `--cue-bg`（半透明玻璃胶囊底）。
- **透明底「缇卡」插画适配**：4 张粗蜡笔手绘「缇卡」角色插画均输出为透明底 Alpha WebP（`tika-{hero,download,guide,mascot}.webp`）；浅色画布自然落纸，深色模式精简为单层轻量暖白描边（`drop-shadow`）配合静态 `::before` 月光背晕，兼顾贴纸层次与 60fps 零核显掉帧。
- **防闪烁换肤**：首帧内联脚本读取 `localStorage("pm_theme")` 设定 `data-theme`，默认固定为 `light`；切换按钮配合 View Transitions API 圆心扩散与动态 `<meta name="theme-color">`（`#FDFBF5` / `#151814`）。

---

## 2. Layout Architecture（唯一 64px 顶栏 × L2 左文右机 × 12 列 Bento）

- **唯一 64px 吸顶顶栏（零重复浮动导航）**：
  - 首屏零 `backdrop-filter` 合成开销，滚动后启用柔和毛玻璃与底边分隔线；
  - 集成 1.7 KiB `icon-64.webp` 品牌徽标、`下载引导` / `使用引导` / `使用文档`（安全三角形双栏下拉菜单）/ `更新日志`、带弹性动效与热门快选胶囊的 `/` 全站搜索、实时 **`★ Star`**、`EN/中文`、明暗换肤与移动抽屉。
- **1360px 首页宽版心 × L2 无框星轨悬浮首屏（`.hero-l2`）**：
  - **版心与氛围层**：首页启用专属宽版心 `--wrap-max-home: 1360px`（`/docs/` 与 `/guide/` 维持 `--wrap-max: 1200px` 阅读行宽），桌面端以 `0.96fr : 1.04fr`（半屏 `961–1140px` `1.02fr : 0.98fr`）排布；背景叠加多层空气径向光晕、静态绘本纸纹 `::before` 与底部无缝柔和丘陵波浪转场 `::after`；
  - **左栏（叙事与转化）**：版本徽章、`星布喵 PetitMeow` 流体大标题（`clamp(44px, 4vw, 64px)`）与定位承诺、**Split Download Pill**（糖衣微高光渐变主钮直下 `arm64-v8a`，右侧下拉菜单一键选择 `arm64-v8a` / `x86_64` / `universal` 与常驻「预览 / 测试版通道」）+ `3 分钟快速上手`、轻辅助行（Mirror酱 / 常驻预览版通道 / 一键复制 QQ 群号 / AGPL-3.0 免费承诺）以及 **4 项统一量词 KPI**（任务数 / 一键预设数 / 双精度视觉模型组数 / 本地 MCP 工具数，均由上游单源派生）；
  - **右栏（无框星轨空气透视悬浮舞台 + 互动缇卡）**：彻底去除 `.l2-stage` 边框与点阵圆角盒，以纤细斜倾虚线星球轨道弧 `::before` + 柔化椭圆地影 `::after` 承托 **5 张脱敏实拍竖屏截图**（`.triptych__world` 放开 `overflow: visible` 完整呈现柔和投影），主屏挺立 + 后屏 `-5.5°` 倾斜叠放，控制条升级为温润半透明玻璃浮片；支持点击后屏翻面、10px 方向滞回锁定 + 1:1 rubberband 阻尼跟手拖拽、Apple flick 切张与高清灯箱放大；透明底「缇卡」立于暖阳/月光背晕上，点击角色或气泡循环切换鼓励短句并播放可中断 WAAPI 弹跳；
  - **底部锚定双箭头 Scroll Cue（`.hero-scroll-cue`）**：以 Flex `margin-top: auto` 锚定首屏底沿，采用温润玻璃胶囊与双向下箭头错峰波浪呼吸；悬停定格优雅下探，滚离 `scrollY > 72px` 时复用单 rAF 自动平滑淡出。
- **12 列均衡治愈 Bento 拼图（`#features`）**：
  - 首页精简收束为「L2 Hero + 12 列 Bento 拼图 + 页脚」经典两幕结构，4 张 Bento 卡按 `7+5` / `5+7` 对角平衡视觉重心（第 3 卡配懒加载 `tika-guide.webp` 与 3 枚 chip；第 4 卡采用双栏 `.bento-card--split` + 零嵌套盒子的无框细线 `.bento-specs`）；三后端详表、8 套预设体验台、历史发行与 74 位贡献者墙均归位 `/guide/`、`/download/` 与 `/docs/` 专属页面；
  - Bento 底部配备默认折叠的 `<details id="capabilities">`，按需展开 **8 大分组完整任务守恒卡**（全组求和严格等于上游 `interface.json` 任务总数）与四层架构条。

---

## 3. 自托管「元气甜圆」字体体系 & SIL OFL 1.1 开源署名

全站统一锁定 **元气甜圆（`ZCOOL KuaiLe` + `Fredoka` + `Nunito` + `Geist Mono`）** 共 7 个精简 WOFF2 字体（彻底零多余字体与零 `latin-ext`），`@font-face` 直接内置于 `base.<hash>.css` 省掉额外字体样式表请求；中文显示字按站点实际字频做 **2 层 `unicode-range` 切片（`core` 首屏高频字 + `ext` 长文扩展字）** 并保留 `--hinting`。

### SIL Open Font License 1.1 开源字体署名

本站自托管子集化的全部第三方字体均遵循 **SIL Open Font License 1.1 (OFL-1.1)**：

- **ZCOOL KuaiLe（站酷快乐体）** — Copyright ZCOOL / Hu XiaoBo Studio (via Google Fonts), SIL OFL 1.1
- **Fredoka** — Copyright Milena Brandao (via Google Fonts), SIL OFL 1.1
- **Nunito** — Copyright Vernon Adams, Cyreal & Jacques Le Bailly (via Google Fonts), SIL OFL 1.1
- **Geist Mono** — Copyright Vercel Inc. (via `@fontsource/geist-mono`), SIL OFL 1.1

---

## 4. 4px 栅格、外置描边 SVG Sprite、按路由分包与边缘加速

- **严格 4px 间距网格**：全站 `margin*`、`padding*`、`gap`、`row-gap`、`column-gap` 像素值必须为 `4` 的整数倍（由门禁 4 对全部压缩产物 `dist/assets/*.css` 强制校验）。
- **外置描边 SVG Sprite**：`src/data/icons.mjs` 统一以 `24×24` viewBox、`1.5px` 圆头圆角描边几何路径构建单一外部内容哈希文件 `/assets/icons.<8hex>.svg`（体积预算 `<= 16 KiB`，gzip 约 2.5 KiB），HTML 中零内联 `<svg class="sr-sprite">`，全站跨页共享 1 年 `immutable` 缓存。
- **按路由 CSS 分包 + 内容哈希**：
  - 公共基础包：`/assets/base.<hash>.css`（`fonts-and-tokens.css` + `chrome.css`）
  - 路由专属包：`/assets/home.<hash>.css`、`/assets/download.<hash>.css`、`/assets/guide.<hash>.css`、`/assets/docs.<hash>.css`（各子页不加载首页专用的 `hero-and-preview.css`，文档页不加载首页/下载页组件样式）
  - 公共交互脚本：`/assets/app.<hash>.js`（`core-ui.js` + `stage-and-data.js` + `release-sync.js`）
- **LCP 与外静内动零抖动 60fps 动效纪律**：
  - 首屏关键图 `app-home.webp` 与 `tika-hero.webp` 在 `<head>` 声明 `rel="preload"` 且严禁 `loading="lazy"` 或入场 `opacity: 0` 延迟；隐藏灯箱 `data-lb-img` 零静态 `src=` 防首页偷跑；
  - **彻底移除 `pointermove` 舞台视差**，全面实施 **外静内动** 防命中框回弹抖动：`.phone-card` 仅负责槽位与静止热区、悬停仅抬升内层 `.phone-frame`；缇卡三层解耦（`.tika-mascot-btn` 静止热区 → `.tika-hover` 弹簧悬停 → `.art-figure--stage-tika` 4.2s 轻呼吸与可中断 WAAPI 弹跳）；`.bento-card` 静止热区配合内层 `.bento-card__surface` 微浮与 `::after` 伪元素高光描边 `opacity`；
  - **原生 CSS `linear()` 物理弹簧与纯 GPU 合成层**：内置 4 档精确采样 `--ease-spring-{deck,playful,pop,smooth}`（含 `cubic-bezier` 兜底）；`.trip-dot` 改固定 `24px` 占位 + `::after` 纯 GPU `scaleX`（切屏旁侧 0px 偏移）；切张 `out <-> stack` 借双 rAF `.is-instant` 消除跨屏残影；滑动胶囊指示条、核对清单进度条与 `.skip-link` 仅用 GPU `transform` 驱动；严禁常驻 `will-change`（仅拖拽期间临时挂载并在 `pointerup` 即时清空）、零 `box-shadow`/`width`/`height` 过渡、零 FSL 与零空转 rAF；
  - **滚屏揭示与无障碍降级**：`[data-reveal]` 收敛为 `16px / 380ms` + IntersectionObserver + 轻量 scroll 兜底；`prefers-reduced-motion: reduce` 禁用位移/呼吸/弹簧但保留 `160ms` 柔和淡换；补齐 `prefers-reduced-transparency: reduce` 与 `beforeprint` 全显。
- **Cloudflare 静态绕过与分级缓存**：
  - `worker.config.json` 配置 `assets.runWorkerFirst: ["/*", "!/assets/*"]`，所有 `/assets/*` 静态文件直接由 Cloudflare 边缘 CDN 返回，绕开 Worker 计费与冷启动；
  - `_headers` 与 `src/worker.mjs` 对 `/assets/fonts/*`、`/assets/*.css`、`/assets/*.js`、`/assets/icons.*.svg` 下发 `Cache-Control: public, max-age=31536000, immutable`；`/sync-state.json` 强制 `no-store`；`/api/github-live.json` 下发 `public, max-age=300, stale-while-revalidate=3600` 并配合前端 5 分钟 `sessionStorage` 缓存。

---

## 5. Multi-Viewport & Shift-Left Acceptance

- **视口验收矩阵**：`1920×1080`、`1440×900`（亮/暗双主题及全页长截屏）、`1280×720`、`1080×1020`（半屏 `961–1140px`）、`768×1024`（独立平板断点 `641–960px`）、`390×844`（手机 `<=640px` 亮/暗双主题）以及 `/download/`、`/guide/`、`/docs/`、`/en/`，要求零横向溢出（`scrollWidth <= clientWidth`）、0 console/page error、0 破图、0 `/` 快捷键渗字、拖拽切张与双箭头 Scroll Cue、互动气泡实测可用。
- **6 道 Shift-Left 自动化门禁（`npm test`）**：外置 Sprite 与符号完整性、HTML 体积与强缓存预算、逐路由零未定义/错配样式类、全量 4px 网格与任务总数守恒、LCP 零 lazy 与灯箱零偷跑、C1 亮/暗数学 WCAG AA 对比度门禁。
