/**
 * 构建期 Reicon SVG Sprite 抽取器。
 * 直接从 node_modules/reicon/icons/*.js 读取真实存在的线性图标定义，
 * 统一锁定 stroke-width="1.5" 与 vector-effect="non-scaling-stroke"，
 * 并支持按页面实际引用的 #icon-* 符号摇树裁剪，显著减小 HTML 体积。
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * 站点实际使用的 Reicon 图标映射（symbolId -> reicon/icons/<FileName>.js）。
 * 每一项均已核验存在于 node_modules/reicon/icons/。
 */
export const REICON_MAP = {
  "alert-triangle": "AlertTriangle",
  "arrow-down": "ArrowDown",
  "arrow-left": "ArrowLeft",
  "arrow-right": "ArrowRight",
  "arrow-up": "ArrowUp",
  "arrow-up-right": "ArrowUpRight",
  "book": "Book",
  "bug": "Bug",
  "check": "Check",
  "chevron-down": "ChevronDown",
  "chevron-left": "ChevronLeft",
  "chevron-right": "ChevronRight",
  "clock": "Clock",
  "code": "Code",
  "compass": "Compass",
  "copy": "Copy",
  "cpu": "Cpu",
  "danger": "Danger",
  "download": "Download",
  "file-text": "FileText",
  "flash": "Flash",
  "flask": "Flask",
  "github": "Github",
  "globe": "Globe",
  "hashtag": "Hashtag",
  "help-circle": "HelpCircle",
  "info-circle": "InfoCircle",
  "layers": "Layers",
  "link": "Link",
  "list": "List",
  "map": "Map",
  "maximize": "Maximize",
  "menu": "Menu",
  "message-circle": "MessageCircle",
  "mobile": "Mobile",
  "monitor": "Monitor",
  "moon": "Moon",
  "package": "Package",
  "play": "Play",
  "search": "Search",
  "shield-check": "ShieldCheck",
  "shield-lock": "ShieldLock",
  "sliders": "Sliders",
  "sparkle": "Sparkle",
  "sparkles": "Sparkles",
  "star": "Star",
  "sun": "Sun",
  "temperature": "Temperature",
  "terminal-square": "TerminalSquare",
  "users": "Users",
  "volume-high": "VolumeHigh",
  "xmark": "Xmark",
};

/**
 * 从 reicon 单个图标模块文本中提取 O（Outline）变体的内部 SVG 片段并压缩多余空白。
 */
function extractOutlineMarkup(source, iconName) {
  const match = source.match(/\bO:\s*`([\s\S]*?)`/);
  if (!match) {
    throw new Error(`Reicon outline markup ("O:") not found in ${iconName}.js`);
  }
  let inner = match[1].trim();
  // 统一描边粗细为 1.5px 并为几何图元补充 non-scaling-stroke，保证在 18px 视觉框内严格维持 1.5px 线宽
  inner = inner.replace(/stroke-width="[^"]*"/g, 'stroke-width="1.5"');
  inner = inner.replace(
    /<(path|circle|rect|line|polyline|polygon|ellipse)\b(?![^>]*vector-effect)/g,
    '<$1 vector-effect="non-scaling-stroke"',
  );
  return inner.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ");
}

/**
 * 加载所有已注册 Reicon 图标的 <symbol> 字符串映射。
 */
export async function loadIconSymbols(projectRoot) {
  const iconsDir = path.join(projectRoot, "node_modules", "reicon", "icons");
  const symbolMap = new Map();

  for (const [symbolId, fileBase] of Object.entries(REICON_MAP)) {
    const iconPath = path.join(iconsDir, `${fileBase}.js`);
    const content = await readFile(iconPath, "utf8");
    const outline = extractOutlineMarkup(content, fileBase);
    symbolMap.set(
      symbolId,
      `<symbol id="icon-${symbolId}" viewBox="0 0 24 24" fill="none">${outline}</symbol>`,
    );
  }
  return symbolMap;
}

/**
 * 按当前 HTML 中真实出现的 <use href="#icon-..."> 摇树拼装最小内联 SVG Sprite。
 * 额外强制保留 check 符号供前端复制按钮成功态动态切换使用。
 */
export function injectPageIconSprite(html, symbolMap) {
  const used = new Set(["check"]);
  for (const m of html.matchAll(/<use\s+href="#icon-([a-z0-9-]+)"/g)) {
    used.add(m[1]);
  }
  const defs = [];
  for (const id of [...used].sort()) {
    const sym = symbolMap.get(id);
    if (!sym) throw new Error(`Missing Reicon symbol definition for "#icon-${id}"`);
    defs.push(sym);
  }
  const sprite = `<svg xmlns="http://www.w3.org/2000/svg" class="sr-sprite" aria-hidden="true" focusable="false"><defs>${defs.join("")}</defs></svg>`;
  return html.replace("<!--__ICON_SPRITE__-->", sprite);
}

/**
 * 生成符合 DESIGN.md 的透明 24×24 容器 + 18px 内部图形的图标 HTML。
 */
export function icon(name, extraClass = "") {
  if (!Object.prototype.hasOwnProperty.call(REICON_MAP, name)) {
    throw new Error(`Unknown Reicon symbol "${name}". Register it in src/data/icons.mjs first.`);
  }
  const cls = extraClass ? `ico ${extraClass}` : "ico";
  return `<span class="${cls}" aria-hidden="true"><svg class="ico__svg" width="18" height="18" viewBox="0 0 24 24" fill="none" focusable="false"><use href="#icon-${name}"/></svg></span>`;
}
