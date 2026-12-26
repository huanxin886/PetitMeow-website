# PetitMeow（星布喵）官方网站前端设计规范（DESIGN.md · v4 C1 森系治愈 × L2 排版）

本规范定义 PetitMeow（星布喵）官方网站 v4 的视觉系统、排版布局、按需多字体体系、动效纪律与前端工程性能契约，以 **《星布谷地》（Petit Planet）原生森系治愈绘本气质（C1 色盘）** 与 **L2 左文右机双栏 + 12 列非对称 Bento 拼图** 为核心，搭配 **5 张真机实拍脱敏 Android 客户端截图** 与 **透明底 Alpha WebP 粗蜡笔「缇卡」角色插画**，并通过 `scripts/verify.mjs` 的 6 道 Shift-Left 硬门禁长期守卫质量不退化。

---

## 1. Visual Tone & Color（C1 午后暖燕麦 × 暖松星夜，数学 WCAG AA ≥ 4.5:1）

所有核心色盘定义于 `src/styles/fonts-and-tokens.css`，由构建期自动化门禁以标准 WCAG 2.1 sRGB 相对亮度公式逐组验收对比度 `>= 4.5:1`。

### 1.1 默认浅色：午后暖燕麦（Cozy Oat & Moss Daylight，`data-theme="light"`）

| Token | 色值 | 角色与对比度说明 |
| --- | --- | --- |
| `--bg` | `#FDFBF5` | 主画布（午后暖燕麦绘本纸底） |
| `--bg-subtle` / `--bg-sky` / `--bg-tray` | `#F5F0E4` / `#EEF4E9` / `#F3EDE0` | 轻柔区块分区带与点阵画板底色 |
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

- **透明底「缇卡」插画适配**：4 张粗蜡笔手绘「缇卡」角色插画均输出为透明底 Alpha WebP（`tika-{hero,download,guide,mascot}.webp`）；浅色画布自然落纸，深色模式通过柔和暖白描边贴纸轮廓呈现，避免生硬白块。
- **防闪烁换肤**：首帧内联脚本读取 `localStorage("pm_theme")` 设定 `data-theme`，默认固定为 `light`；切换按钮配合 View Transitions API 圆心扩散与动态 `<meta name="theme-color">`（`#FDFBF5` / `#151814`）。

---

## 2. Layout Architecture（唯一 64px 顶栏 × L2 左文右机 × 12 列 Bento）

- **唯一 64px 吸顶顶栏（零重复浮动导航）**：
  - 首屏零 `backdrop-filter` 合成开销，滚动后启用柔和毛玻璃与底边分隔线；
  - 集成 1.7 KiB `icon-64.webp` 品牌徽标、`下载引导` / `使用引导` / `使用文档`（安全三角形双栏下拉菜单）/ `更新日志`、**`Aa` 5 档字体切换**、`/` 全站搜索、实时 **`★ Star`**、`EN/中文`、明暗换肤与移动抽屉。
- **L2 黄金 55:45 左文右机首屏（`.hero-l2`）**：
  - **左栏（叙事与转化）**：版本徽章、`星布喵 PetitMeow` 标题与定位承诺、**Split Download Pill**（左侧主钮直下 `arm64-v8a`，右侧下拉菜单一键选择 `arm64-v8a` / `x86_64` / `universal` 与三架构指南）+ `3 分钟快速上手`、轻辅助行（Mirror酱 / 一键复制 QQ 群号 / AGPL-3.0 免费承诺）以及 **4 项统一量词 KPI**（任务数 / 一键预设数 / 双精度视觉模型组数 / 本地 MCP 工具数，均由上游单源派生）。
  - **右栏（真机舞台 + 互动缇卡）**：暖燕麦点阵画板承托 **5 张脱敏实拍竖屏截图**（默认首屏展示画面最饱满的 `app-home.webp`，零假状态栏、支持点击侧翼/拖拽/圆点切屏及全屏高清灯箱放大）；透明底「缇卡」立于舞台右下角，点击角色或气泡循环切换鼓励短句并触发轻弹反馈。
- **12 列非对称治愈 Bento 拼图（`#features`）**：
  - 桌面端以 12 列网格按 `7 + 5` / `5 + 7` 非对称排布 4 大核心卖点卡（5 场景自动钓鱼 + 迷你手机实拍、日常一条龙与离线工作台 + 缇卡插画、白线砍树赶海与全岛建图、三后端 + 5 端 Bot 远控 + 本地 MCP）；
  - 下接 `#capabilities` **8 大分组完整任务守恒卡**（每组标记 `data-group-task-count`，全组求和严格等于上游 `interface.json` 任务总数）、四层架构条、三后端对照表、实时同步预设浏览器、安全护栏与精简贡献者头像墙（首页展示前 24 位，完整名单直达 `/docs/contributors/`）。

---

## 3. 5 档零浪费按需多字体体系 & SIL OFL 1.1 开源署名

所有字体完全自托管于 `dist/assets/fonts/`，**未选中的字体 0 字节请求**：首帧脚本仅注入当前激活的 1 套内容哈希字体样式表 `font-<preset>.<8hex>.css`；中文显示字体按站点实际字频做 **2 层 `unicode-range` 切片（`core` 首屏高频字 + `ext` 长文扩展字）**，代码与等宽数字采用精简 **Geist Mono Latin（400/600）**，彻底移除所有未命中的 `latin-ext` 文件。

| 档位 ID | 中文名称 | 字体组合 | 交付文件与特点 |
| --- | --- | --- | --- |
| `kuaile`（默认） | 元气甜圆 | ZCOOL KuaiLe（标题中文）+ Fredoka（标题拉丁）+ Nunito（正文拉丁） | `font-kuaile.<hash>.css` · 软萌治愈绘本招牌感 |
| `marker` | 星布漫圆 | LXGW Marker Gothic（中文字形）+ Nunito（拉丁） | `font-marker.<hash>.css` · 绘本圆润清晰易读 |
| `wenkai` | 温润手账 | LXGW WenKai（中文字形）+ Nunito（拉丁） | `font-wenkai.<hash>.css` · 温柔手账楷韵 |
| `modern` | 极净大厂 | 精简 Geist Latin（400/600/700）+ 系统无衬线中文 | `font-modern.<hash>.css` · 现代几何高可读 |
| `system` | 极速原生 | 纯 OS 原生字体栈（`system-ui` / PingFang SC / Microsoft YaHei） | **0 KB** 字体网络下载 |

### SIL Open Font License 1.1 开源字体署名

本站自托管子集化的全部第三方字体均遵循 **SIL Open Font License 1.1 (OFL-1.1)**：

- **ZCOOL KuaiLe（站酷快乐体）** — Copyright ZCOOL / Hu XiaoBo Studio (via Google Fonts), SIL OFL 1.1
- **Fredoka** — Copyright Milena Brandao (via Google Fonts), SIL OFL 1.1
- **LXGW Marker Gothic（霞鹜漫黑）** — Copyright LXGW (落霞孤鹜), SIL OFL 1.1
- **LXGW WenKai（霞鹜文楷）** — Copyright LXGW (落霞孤鹜), SIL OFL 1.1
- **Nunito** — Copyright Vernon Adams, Cyreal & Jacques Le Bailly (via Google Fonts), SIL OFL 1.1
- **Geist & Geist Mono** — Copyright Vercel Inc. (via `@fontsource/geist` & `@fontsource/geist-mono`), SIL OFL 1.1

---

## 4. 4px 栅格、外置描边 SVG Sprite、按路由分包与边缘加速

- **严格 4px 间距网格**：全站 `margin*`、`padding*`、`gap`、`row-gap`、`column-gap` 像素值必须为 `4` 的整数倍（由门禁 4 对全部压缩产物 `dist/assets/*.css` 强制校验）。
- **外置描边 SVG Sprite**：`src/data/icons.mjs` 统一以 `24×24` viewBox、`1.5px` 圆头圆角描边几何路径构建单一外部内容哈希文件 `/assets/icons.<8hex>.svg`（体积预算 `<= 16 KiB`，gzip 约 2.5 KiB），HTML 中零内联 `<svg class="sr-sprite">`，全站跨页共享 1 年 `immutable` 缓存。
- **按路由 CSS 分包 + 内容哈希**：
  - 公共基础包：`/assets/base.<hash>.css`（`fonts-and-tokens.css` + `chrome.css`）
  - 路由专属包：`/assets/home.<hash>.css`、`/assets/download.<hash>.css`、`/assets/guide.<hash>.css`、`/assets/docs.<hash>.css`（各子页不加载首页专用的 `hero-and-preview.css`，文档页不加载首页/下载页组件样式）
  - 公共交互脚本：`/assets/app.<hash>.js`（`core-ui.js` + `stage-and-data.js` + `release-sync.js`）
- **LCP 与零布局抖动动效纪律**：
  - 首屏关键图 `app-home.webp` 与 `tika-hero.webp` 在 `<head>` 声明 `rel="preload"` 且严禁 `loading="lazy"`；隐藏灯箱 `data-lb-img` 零静态 `src=` 防首页偷跑；
  - 滑动胶囊指示条与核对清单进度条仅用 GPU `transform`（`translate3d` / `scaleX`）驱动，零 `width`/`height` 布局抖动、零 `box-shadow` 动画；滚屏揭示 `[data-reveal]` 带 IntersectionObserver + 轻量 scroll 兜底与 `prefers-reduced-motion` / `beforeprint` 即时展开，杜绝长截屏留白。
- **Cloudflare 静态绕过与分级缓存**：
  - `worker.config.json` 配置 `assets.runWorkerFirst: ["/*", "!/assets/*"]`，所有 `/assets/*` 静态文件直接由 Cloudflare 边缘 CDN 返回，绕开 Worker 计费与冷启动；
  - `_headers` 与 `src/worker.mjs` 对 `/assets/fonts/*`、`/assets/*.css`、`/assets/*.js`、`/assets/icons.*.svg` 下发 `Cache-Control: public, max-age=31536000, immutable`；`/sync-state.json` 强制 `no-store`；`/api/github-live.json` 下发 `public, max-age=300, stale-while-revalidate=3600` 并配合前端 5 分钟 `sessionStorage` 缓存。

---

## 5. Multi-Viewport & Shift-Left Acceptance

- **视口验收矩阵**：`1440×900`（亮/暗双主题及全页长截屏）、`1280×800`、`768×1024`、`390×844`（亮/暗双主题）以及 `/download/`、`/guide/`、`/docs/`、`/en/`，要求零横向溢出（`scrollWidth <= clientWidth`）、0 console/page error、0 破图、0 `/` 快捷键渗字、5 档字体与互动气泡实测可用。
- **6 道 Shift-Left 自动化门禁（`npm test`）**：外置 Sprite 与符号完整性、HTML 体积与强缓存预算、逐路由零未定义/错配样式类、全量 4px 网格与任务总数守恒、LCP 零 lazy 与灯箱零偷跑、C1 亮/暗数学 WCAG AA 对比度门禁。
