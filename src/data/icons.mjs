/**
 * 极简高精度 1.5px 圆头描边 SVG 图标注册表（外置强缓存 Sprite）。
 * 相比直接提取展开填充轮廓路径（单页 69 KiB / 全站重复 1.70 MB），
 * 原生几何描边路径（stroke="currentColor" stroke-width="1.5" round）全套 53 枚图标总计仅 ~8 KiB（gzip ~2.5 KiB），
 * 输出为带内容哈希的单一外部文件 `/assets/icons.<hash>.svg`（immutable 1 年缓存），HTML 零内联体积膨胀。
 */

import { createHash } from "node:crypto";

/**
 * 全站图标几何路径映射（24×24 viewBox，统一 1.5px 柔和圆头圆角描边）。
 */
export const ICON_PATHS = {
  "alert-triangle":
    '<path d="M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  "arrow-down": '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  "arrow-left": '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  "arrow-up": '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  "arrow-up-right": '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  bug: '<path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6Z"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "chevron-left": '<path d="m15 18-6-6 6-6"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  compass:
    '<circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  copy: '<rect width="13" height="13" x="9" y="9" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  cpu: '<rect width="14" height="14" x="5" y="5" rx="2.5"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  danger: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  "file-text":
    '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h6"/><path d="M8 9h2"/>',
  flash: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  flask: '<path d="M10 2v6.5L5.2 17.6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 1.8-2.9L14 8.5V2"/><path d="M8.5 2h7"/><path d="M7.5 14h9"/>',
  github:
    '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18Z"/>',
  hashtag: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  "help-circle":
    '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4"/><path d="M12 17h.01"/>',
  "info-circle": '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  layers: '<path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z"/><path d="M9 4v13.5M15 6.5V20"/>',
  maximize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  "message-circle":
    '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  mobile: '<rect width="12" height="18" x="6" y="3" rx="2.5"/><path d="M11 17h2"/>',
  monitor: '<rect width="18" height="12" x="3" y="4" rx="2"/><path d="M8 20h8M12 16v4"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/>',
  package:
    '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12 20 7.5M12 12v9M12 12 4 7.5"/><path d="m16 5.25-8 4.5"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  "shield-check":
    '<path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
  "shield-lock":
    '<path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"/><rect width="6" height="4.5" x="9" y="11" rx="1"/><path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/>',
  sparkle: '<path d="M12 3 14.4 9.6 21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z"/>',
  sparkles:
    '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M19 3v3M17.5 4.5h3M5 17v3M3.5 18.5h3"/>',
  star: '<polygon points="12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.9 12 17.8 6.2 20.9 7.3 14.4 2.6 9.8 9.1 8.9 12 3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  temperature: '<path d="M14 14.76V5a2 2 0 0 0-4 0v9.76a4 4 0 1 0 4 0Z"/>',
  "terminal-square": '<rect width="18" height="16" x="3" y="4" rx="2.5"/><path d="m8 10 3 2.5L8 15M13 15h4"/>',
  type: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a3.5 3.5 0 0 1 0 6.75"/>',
  "volume-high":
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  xmark: '<path d="M18 6 6 18M6 6l12 12"/>',
};

export const REICON_MAP = ICON_PATHS;

/**
 * 构建全站共享的单一外部 SVG Sprite 文档与内容哈希文件名。
 */
export function buildExternalIconSprite() {
  const symbols = Object.entries(ICON_PATHS)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([id, body]) =>
        `<symbol id="icon-${id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</symbol>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg">${symbols}</svg>`;
  const hash = createHash("sha256").update(svg, "utf8").digest("hex").slice(0, 8);
  return {
    svg,
    fileName: `icons.${hash}.svg`,
    publicUrl: `/assets/icons.${hash}.svg`,
    symbolIds: new Set(Object.keys(ICON_PATHS).map((id) => `icon-${id}`)),
  };
}

/**
 * 兼容构建脚本导出接口，返回与旧签名兼容的 symbol 集合。
 */
export async function loadIconSymbols() {
  const built = buildExternalIconSprite();
  const symbolMap = new Map();
  for (const [id, body] of Object.entries(ICON_PATHS)) {
    symbolMap.set(
      id,
      `<symbol id="icon-${id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</symbol>`,
    );
  }
  symbolMap.sprite = built;
  return symbolMap;
}

/**
 * 将页面中的 `#icon-*` 引用统一重写为外置强缓存 Sprite URL（零 HTML 内联体积膨胀），
 * 并清除旧的 `<!--__ICON_SPRITE__-->` 占位注释。
 */
export function injectPageIconSprite(html, symbolMap, spriteUrl = "") {
  const resolvedUrl = spriteUrl || symbolMap?.sprite?.publicUrl || "";
  let out = html.replace("<!--__ICON_SPRITE__-->", "");
  if (resolvedUrl) {
    out = out.replace(/<use\s+href="#(icon-[a-z0-9-]+)"/g, (_, sym) => {
      const bare = sym.slice(5);
      if (symbolMap && !symbolMap.has(bare)) {
        throw new Error(`Missing icon symbol definition for "#${sym}"`);
      }
      return `<use href="${resolvedUrl}#${sym}"`;
    });
  }
  return out;
}

/**
 * 生成 24×24 透明容器 + 18px 线性图标 HTML。
 */
export function icon(name, extraClass = "") {
  if (!Object.prototype.hasOwnProperty.call(ICON_PATHS, name)) {
    throw new Error(`Unknown icon symbol "${name}". Register it in src/data/icons.mjs first.`);
  }
  const cls = extraClass ? `ico ${extraClass}` : "ico";
  return `<span class="${cls}" aria-hidden="true"><svg class="ico__svg" width="18" height="18" viewBox="0 0 24 24" fill="none" focusable="false"><use href="#icon-${name}"/></svg></span>`;
}
