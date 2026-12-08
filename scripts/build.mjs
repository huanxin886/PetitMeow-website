/**
 * PetitMeow 官网主构建脚本。
 * 职责：
 * 1. 自托管拷贝 Geist / Geist Mono (400/500/600/700, latin + latin-ext) woff2；
 * 2. 拷贝 4 张纯白底手绘蜡笔角色插画与上游 App 图标；
 * 3. 构建期抽取 Reicon 线性图标生成内联 SVG Sprite；
 * 4. 同步最新 GitHub Releases 快照并输出 dist/release.json；
 * 5. 编译上游 PetitMeow 双语 Markdown 文档、生成中英文搜索索引、全站 HTML、sitemap.xml、robots.txt；
 * 6. 产出 Cloudflare Workers Static Assets 预构建产物（.cloudflare/output/v1/）。
 */

import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from "@cloudflare/build-output-utils";
import { ART_ASSETS, DOC_CATALOG, SCREEN_ASSETS, SITE_ORIGIN } from "../src/data/site-data.mjs";
import { injectPageIconSprite, loadIconSymbols } from "../src/data/icons.mjs";
import { compileMarkdown, escapeHtml } from "./lib/markdown.mjs";
import { loadReleaseSnapshot } from "./lib/releases.mjs";
import { renderHomePage } from "../src/templates/home.mjs";
import { renderDownloadPage } from "../src/templates/download.mjs";
import { renderGuidePage } from "../src/templates/guide.mjs";
import {
  renderDocArticlePage,
  renderDocsIndexPage,
  renderNotFoundPage,
} from "../src/templates/docs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const FONT_WEIGHTS = ["400", "500", "600", "700"];
const FONT_SUBSETS = ["latin", "latin-ext"];

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * 解析上游 PetitMeow 仓库路径：
 * 优先使用环境变量 PETITMEOW_SOURCE_DIR，其次检查 CI 默认 .upstream/PetitMeow 与本地兄弟目录 ../PetitMeow。
 */
async function resolveUpstreamSourceDir() {
  const candidates = [
    process.env.PETITMEOW_SOURCE_DIR,
    path.join(ROOT, ".upstream", "PetitMeow"),
    path.resolve(ROOT, "..", "PetitMeow"),
  ].filter(Boolean);

  for (const dir of candidates) {
    const resolved = path.resolve(ROOT, dir);
    if (await exists(path.join(resolved, "docs", "zh", "user", "manual.md"))) {
      return resolved;
    }
  }
  throw new Error(
    `Upstream PetitMeow repository not found. Checked: ${candidates.join(", ")}. Set PETITMEOW_SOURCE_DIR.`,
  );
}

async function copySelfHostedFonts() {
  const outFonts = path.join(DIST, "assets", "fonts");
  await mkdir(outFonts, { recursive: true });

  const geistDir = path.join(ROOT, "node_modules", "@fontsource", "geist", "files");
  const monoDir = path.join(ROOT, "node_modules", "@fontsource", "geist-mono", "files");

  let copied = 0;
  for (const subset of FONT_SUBSETS) {
    for (const weight of FONT_WEIGHTS) {
      const f1 = `geist-${subset}-${weight}-normal.woff2`;
      const f2 = `geist-mono-${subset}-${weight}-normal.woff2`;
      await cp(path.join(geistDir, f1), path.join(outFonts, f1));
      await cp(path.join(monoDir, f2), path.join(outFonts, f2));
      copied += 2;
    }
  }
  return copied;
}

async function copyStaticMedia(upstreamDir) {
  const outArt = path.join(DIST, "assets", "art");
  const outScreens = path.join(DIST, "assets", "screens");
  await Promise.all([mkdir(outArt, { recursive: true }), mkdir(outScreens, { recursive: true })]);

  for (const file of ART_ASSETS) {
    const src = path.join(ROOT, "src", "assets", "art", file);
    if (!(await exists(src))) {
      throw new Error(`Required character illustration missing: ${src}`);
    }
    await cp(src, path.join(outArt, file));
  }

  for (const file of SCREEN_ASSETS) {
    const src = path.join(ROOT, "src", "assets", "screens", file);
    if (!(await exists(src))) {
      throw new Error(`Required real Android screenshot missing: ${src}`);
    }
    await cp(src, path.join(outScreens, file));
  }

  const upstreamIcon = path.join(upstreamDir, "resource", "resource", "icon.png");
  const localIcon = path.join(ROOT, "src", "assets", "icon.png");
  const iconSrc = (await exists(localIcon)) ? localIcon : upstreamIcon;
  if (!(await exists(iconSrc))) {
    throw new Error(`App icon missing in both ${upstreamIcon} and ${localIcon}`);
  }
  await cp(iconSrc, path.join(DIST, "assets", "icon.png"));
}

async function assembleStylesAndScripts() {
  const cssParts = [
    "fonts-and-tokens.css",
    "chrome.css",
    "hero-and-preview.css",
    "home-and-guides.css",
    "docs.css",
  ];
  const jsParts = ["core-ui.js", "stage-and-data.js"];
  const [cssChunks, jsChunks] = await Promise.all([
    Promise.all(cssParts.map((name) => readFile(path.join(ROOT, "src", "styles", name), "utf8"))),
    Promise.all(jsParts.map((name) => readFile(path.join(ROOT, "src", "js", name), "utf8"))),
  ]);
  await Promise.all([
    writeFile(path.join(DIST, "styles.css"), `${cssChunks.join("\n\n")}\n`, "utf8"),
    writeFile(path.join(DIST, "app.js"), `${jsChunks.join("\n\n")}\n`, "utf8"),
  ]);
}

async function writeHtmlPage(routePath, html, symbolMap) {
  const rel = routePath === "/" ? "index.html" : `${routePath.replace(/^\/|\/$/g, "")}/index.html`;
  const target = path.join(DIST, rel);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, injectPageIconSprite(html, symbolMap), "utf8");
}

async function emitCloudflareBuildOutput() {
  await cleanBuildOutputDir(ROOT);
  await writeRootConfig({
    root: ROOT,
    buildContext: { mode: "production", isPreview: false },
    producer: { name: "petitmeow-website-build", version: "1.0.0" },
  });

  const bundleDir = getWorkerBundleDir(ROOT);
  await mkdir(bundleDir, { recursive: true });
  await cp(path.join(ROOT, "src", "worker.mjs"), path.join(bundleDir, "worker.mjs"));

  await writeAssets({
    root: ROOT,
    sourceDirectory: DIST,
  });

  await writeWorkerConfig({
    root: ROOT,
    config: {
      name: "petitmeow-website",
      compatibilityDate: "2026-10-31",
      compatibilityFlags: [],
      workersDev: true,
      previewUrls: false,
      domains: ["petitmeow.cn", "www.petitmeow.cn"],
      assets: {
        htmlHandling: "auto-trailing-slash",
        notFoundHandling: "404-page",
        runWorkerFirst: true,
      },
      env: {
        ASSETS: { type: "assets" },
      },
    },
    manifest: {
      type: "complete",
      mainModule: "worker.mjs",
      modules: {
        "worker.mjs": { type: "esm" },
      },
    },
  });
}

async function build() {
  const upstreamDir = await resolveUpstreamSourceDir();
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const [fontCount, symbolMap, release] = await Promise.all([
    copySelfHostedFonts(),
    loadIconSymbols(ROOT),
    loadReleaseSnapshot(ROOT),
    copyStaticMedia(upstreamDir),
    assembleStylesAndScripts(),
  ]);
  const spriteSvg = "<!--__ICON_SPRITE__-->";

  await writeFile(path.join(DIST, "release.json"), `${JSON.stringify(release, null, 2)}\n`, "utf8");

  const sitemapUrls = [];
  const searchIndex = { zh: [], en: [] };

  // 1. 首页、下载引导页、交互式使用引导页、文档总览页（双语）
  for (const lang of ["zh", "en"]) {
    const prefix = lang === "en" ? "/en" : "";

    const homeRoute = lang === "en" ? "/en/" : "/";
    await writeHtmlPage(homeRoute, renderHomePage({ lang, release, spriteSvg }), symbolMap);
    sitemapUrls.push(homeRoute);

    const downloadRoute = `${prefix}/download/`;
    await writeHtmlPage(downloadRoute, renderDownloadPage({ lang, release, spriteSvg }), symbolMap);
    sitemapUrls.push(downloadRoute);

    const guideRoute = `${prefix}/guide/`;
    await writeHtmlPage(guideRoute, renderGuidePage({ lang, release, spriteSvg }), symbolMap);
    sitemapUrls.push(guideRoute);

    const docsIndexRoute = `${prefix}/docs/`;
    await writeHtmlPage(docsIndexRoute, renderDocsIndexPage({ lang, release, spriteSvg }), symbolMap);
    sitemapUrls.push(docsIndexRoute);

    // 将功能引导页纳入全局搜索，方便搜索“下载/签名/后端/向导”
    searchIndex[lang].push(
      {
        title: lang === "en" ? "Download & RSA-4096 Verification Guide" : "下载引导与 RSA-4096 签名校验",
        pageTitle: lang === "en" ? "Download" : "下载引导",
        url: downloadRoute,
        excerpt:
          lang === "en"
            ? "arm64-v8a APK direct link, Mirror酱 fast CDN download & CDK, official release signing fingerprint, offline resource packs, Shizuku, SHA-256 verification."
            : "arm64-v8a 主程序 APK、Mirror酱高速下载与 CDK 加速、持久化签名公钥 SHA-256 指纹、离线资源包选型、Shizuku 与本地哈希校验命令。",
      },
      {
        title: lang === "en" ? "3-Minute Interactive Setup Guide & Checklist" : "3 分钟交互式使用引导与核对清单",
        pageTitle: lang === "en" ? "Guide" : "使用引导",
        url: guideRoute,
        excerpt:
          lang === "en"
            ? "Shizuku wireless debugging, Root, Accessibility + MediaProjection wizard, UI Indent 0.0 checklist, 6 presets & FAQ."
            : "Shizuku 无线调试 / Root / 无障碍三后端向导、UI缩进 0.0 首次启动核对清单、6 套预设与常见问题。",
      },
    );
  }

  // 2. 编译全部双语上游文档
  let docCount = 0;
  for (const lang of ["zh", "en"]) {
    const prefix = lang === "en" ? "/en" : "";
    for (let i = 0; i < DOC_CATALOG.length; i++) {
      const doc = DOC_CATALOG[i];
      const sourceRel = lang === "en" ? doc.enFile : doc.zhFile;
      const sourceAbs = path.join(upstreamDir, sourceRel);
      const rawMd = await readFile(sourceAbs, "utf8");
      const pageUrl = `${prefix}/docs/${doc.slug}/`;
      const pageTitle = lang === "en" ? doc.enTitle : doc.zhTitle;

      const { html, toc, searchEntries } = compileMarkdown(rawMd, {
        sourceRelPath: sourceRel,
        lang,
        pageUrl,
        pageTitle,
      });

      const pageHtml = renderDocArticlePage({
        lang,
        doc,
        articleHtml: html,
        toc,
        prevDoc: i > 0 ? DOC_CATALOG[i - 1] : null,
        nextDoc: i < DOC_CATALOG.length - 1 ? DOC_CATALOG[i + 1] : null,
        release,
        spriteSvg,
      });

      await writeHtmlPage(pageUrl, pageHtml, symbolMap);
      sitemapUrls.push(pageUrl);
      searchIndex[lang].push(...searchEntries);
      docCount++;
    }
  }

  // 3. 404、搜索索引、robots.txt、sitemap.xml 与静态安全头兜底
  await writeFile(
    path.join(DIST, "404.html"),
    injectPageIconSprite(renderNotFoundPage({ release, spriteSvg }), symbolMap),
    "utf8",
  );
  await writeFile(path.join(DIST, "search-zh.json"), JSON.stringify(searchIndex.zh), "utf8");
  await writeFile(path.join(DIST, "search-en.json"), JSON.stringify(searchIndex.en), "utf8");

  await writeFile(
    path.join(DIST, "robots.txt"),
    `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`,
    "utf8",
  );

  const sitemapBody = sitemapUrls
    .map((u) => `<url><loc>${escapeHtml(`${SITE_ORIGIN}${u}`)}</loc></url>`)
    .join("");
  await writeFile(
    path.join(DIST, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapBody}</urlset>\n`,
    "utf8",
  );

  await writeFile(
    path.join(DIST, "_headers"),
    `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n\n/assets/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/assets/art/*\n  Cache-Control: public, max-age=3600, must-revalidate\n\n/assets/screens/*\n  Cache-Control: public, max-age=3600, must-revalidate\n`,
    "utf8",
  );

  // 4. 产出 Cloudflare Workers Static Assets Build Output Specification (.cloudflare/output/v1)
  await emitCloudflareBuildOutput();

  console.log(
    `[build] Built ${sitemapUrls.length} pages (${docCount} doc articles) + 404.html | fonts=${fontCount} | art=${ART_ASSETS.length} | screens=${SCREEN_ASSETS.length} | release=${release.latest?.tag || "fallback"} (${release.source})`,
  );
  console.log(`[build] Search index: zh=${searchIndex.zh.length}, en=${searchIndex.en.length}`);
  console.log(`[build] Emitted dist/ and .cloudflare/output/v1/`);
}

build().catch((err) => {
  console.error("[build] Failed:", err);
  process.exit(1);
});
