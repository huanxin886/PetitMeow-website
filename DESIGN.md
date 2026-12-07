# PetitMeow（星布喵）官方网站前端设计规范（DESIGN.md · v3 星布谷地可爱治愈大厂版）

本规范以 **《星布谷地》（Petit Planet）官方明亮、可爱、治愈的星球慢生活气质** 为核心视觉灵魂，融合 **Zachary Zhang《Frontend Rules That Get AI to Build Clean Interfaces》** 的清爽排版纪律（无盒中盒、4px 栅格、Geist 字体、Reicon 图标、充裕留白、按意图交互）与 **Apple / Google / Grok 大厂级轻盈流畅动效**，展示 **5 张真机实拍 Android 客户端截图** 与 **纯白底粗蜡笔手绘「鹊可 & 咕咕」角色插画**。

## 1. Visual Tone & Color（星布谷地可爱治愈 × 舒适大厂色盘）

- **默认：晴空暖纸浅色（Cozy Starlight Daylight）**：
  - 主画布：`#FDFBF7`（柔和暖奶油白，不刺眼、自带绘本纸感），次级舒展带：`#F5F3EC` / `#F2F7FF`（极轻柔的晴空淡蓝/奶油分区带），主文字：`#18181B`，次文字：`#646873`，极细边界：`rgba(24, 24, 27, 0.08)`。
  - 核心强调色：星布天空蓝 `#2F7CF6`（悬停 `#1D68E0`，WCAG AA ≥ 4.5:1），局部用极克制的《星布谷地》治愈粉彩点缀（鹊可羽蓝柔底 `#EAF3FF`、咕咕奶黄柔底 `#FFF6DF`、樱花粉柔底 `#FDECF2`）营造官方可爱温度，绝不使用刺眼霓虹或厚重深色阴影。
  - 纯白底粗蜡笔「鹊可 & 咕咕」插画在浅色暖纸底上通过 `mix-blend-mode: multiply` 自然融纸，犹如官方绘本插画。
- **可选：治愈星夜深色（Cozy Starry Night）**：
  - 柔深蓝夜空 `#11141E`，次级面 `#181C2A`，主文字 `#F4F5F8`，次文字 `#9CA3B5`，强调色 `#60A5FA`；手绘插画放入柔和暖纸圆角贴纸画框（`#FAF8F3`，圆角 `24px`），点按顶栏切换钮通过 View Transitions 圆心扩散丝滑切换。

## 2. Layout & Clean Hierarchy（居中真机舞台 + 零盒中盒）

- **唯一干净吸顶顶栏（`64px`）**：彻底取消重复浮动胶囊，全站统一一套吸顶顶栏（滚动柔和毛玻璃），包含：圆角蜡笔鹊可徽标 + `星布喵 PetitMeow` | `下载引导` | `使用引导` | `使用文档`（安全三角形双栏下拉菜单）| `更新日志` | `/` 搜索 | 实时 **`★ Star`** | `EN/中文` | 明暗切换。
- **居中可爱旗舰首屏**：
  - 顶部柔和星芒小点缀 + `星布喵 PetitMeow` 亲切清晰标题 + 一句治愈定位介绍；
  - **真机实拍 5 屏手机展示舞台**（`app-tasks` / `app-home` / `app-themes` / `app-settings` / `app-diagnostics`，100% 裁净状态栏无隐私信息）：桌面端呈轻巧克制微 3D 三台竖屏手机错落展示（侧翼 `±5deg` 轻斜，点击侧翼/拖拽/圆点平滑切换，点中央手机全屏灯箱放大），旁边大方呈现可爱的粗蜡笔「鹊可 & 咕咕」（`quece-hero.webp`，零遮挡手机与按钮）；
  - 居中温暖大厂主下载按钮（纯净星布蓝圆润胶囊/大圆角，极轻悬停上浮扫光 + `scale(0.97)` 按压回弹）+ `下载引导与选包` + `3 分钟使用引导`；
  - 居中 4 键圆润胶囊 Dock：`使用文档` · **`GitHub · ★ <实时 Star>`** · `问题反馈` · `友情链接`（不含「主题与风格」按钮）；
  - 底部温柔一行：`AGPL-3.0 开源免费 · 向下滑动探索星布喵 ↓`（不含日切倒计时、首页零 `RSA-4096` 指纹长串）。
- **无盒中盒与 1.5× 留白**：下屏所有章节通过左对齐、柔和粉彩区块背景带和 `96px–120px` 舒展留白分层，杜绝边框卡片里套边框子卡片。

## 3. Type, 4px Grid & Reicon

- 全局自托管 **Geist** + **Geist Mono**（数字 `tabular-nums`）+ 圆润无衬线中文回退；所有间距与尺寸为 `4px` 整数倍；全站图标采用 **Reicon**（`24×24` 透明框、`18px` 图形、`1.5px` 描边）；柔和圆角 `12px / 16px / 24px / 32px / 999px`。

## 4. Tangible & Lightweight Motion（明显可见的丝滑滚屏展开 + 轻量物理手感）

- **清晰可见的滚屏逐层展开**：所有下屏区块与子元素采用 `[data-reveal]` + `[data-reveal-stagger]`（`opacity: 0; transform: translate3d(0, 32px, 0) scale(0.98)` → `opacity: 1; transform: none`，`540ms cubic-bezier(0.22, 1, 0.36, 1)`，子项 `70ms` 错落递增，`IntersectionObserver` `threshold: 0.12`, `rootMargin: "0px 0px -48px 0px"`），下滚时肉眼明显看到每个章节优雅舒展浮现；点击锚点与 `prefers-reduced-motion` 时即时呈现绝不空白。
- **轻巧零负担**：零全屏 Canvas、零重型大光球、零常驻空转 rAF；仅保留 View Transitions 换肤、硬件加速滑动胶囊 Tab、柔和手绘角色微浮（`CSS keyframes` 低成本）、按压回弹与高清灯箱。

## 5. Multi-Viewport Acceptance

- 严格验收 `1440×900`、`1280×800`、`768×1024`、`390×844` 亮/暗双主题零横向溢出（`scrollWidth <= innerWidth`）、0 报错、0 破图、0 顶栏重叠、0 快捷键渗字。
