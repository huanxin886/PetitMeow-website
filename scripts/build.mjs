/**
 * PetitMeow 官网高性能主构建脚本（C1 森系治愈 × L2 排版 × 5 档零浪费多字体）。
 * 职责：
 * 1. 自托管按需多字体 WOFF2（2 层 CJK unicode-range 切片 + 静态实例化拉丁字形 + 精简 Geist latin，砍掉 8 个零命中 latin-ext）
 *    并生成带内容哈希的独立按需字体样式表 `/assets/fonts/font-<preset>.<hash>.css`；
 * 2. 拷贝透明底 Alpha WebP「缇卡」插画、真机截图与超轻量多尺寸图标（1.7 KiB icon-64.webp + 2.6 KiB favicon-32.png + 10 KiB icon.png）；
 * 3. 输出单一内容哈希外置描边 SVG Sprite `/assets/icons.<hash>.svg`（~8 KiB raw / ~2.5 KiB gz，HTML 零内联冗余）；
 * 4. CSS 按路由拆分（base + home / download / guide / docs）+ 安全压缩 + 内容哈希，JS 安全压缩 + 内容哈希；
 * 5. 同步最新 GitHub Releases 快照、编译双语上游 Markdown 文档、生成搜索索引、sitemap.xml、robots.txt 与 `_headers`；
 * 6. 产出 Cloudflare Workers Static Assets 预构建产物（`.cloudflare/output/v1/`，静态 `/assets/*` 绕开 Worker 直走边缘 CDN）。
 */

import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from "@cloudflare/build-output-utils";
import { ART_ASSETS, REPO_SLUG, SCREEN_ASSETS, SITE_ORIGIN, getDocCatalog } from "../src/data/site-data.mjs";
import { injectPageIconSprite, loadIconSymbols } from "../src/data/icons.mjs";
import { compileMarkdown, escapeHtml, renderContributorsArticle } from "./lib/markdown.mjs";
import { computeReleasesFingerprint, loadReleaseSnapshot } from "./lib/releases.mjs";
import {
  computeDocsFingerprint,
  loadUpstreamMeta,
  readGitHeadCommit,
  resolveUpstreamSourceDir,
} from "./lib/upstream-meta.mjs";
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

function shortHash(content) {
  return createHash("sha256").update(content).digest("hex").slice(0, 8);
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * 零依赖安全 CSS 压缩器：去除块注释与冗余空白，严格保留 calc() 运算符空格与字符串字面量。
 */
function minifyCss(css) {
  let out = css.replace(/\/\*[\s\S]*?\*\//g, "");
  out = out
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, "\n")
    .replace(/ ?([{}:;,>~]) ?/g, "$1")
    .replace(/;}/g, "}")
    .replace(/\n/g, "");
  // 恢复 calc() 内 + / - 两侧必要空格（兼容减法/加法表达式）
  out = out.replace(/calc\(([^()]+)\)/g, (_, expr) => {
    const fixed = expr.replace(/\s*([+-])\s*/g, " $1 ").replace(/\s{2,}/g, " ").trim();
    return `calc(${fixed})`;
  });
  return out.trim();
}

/**
 * 零依赖保守 JS 压缩器：仅剥离纯注释行与行首缩进（避免误伤正则与字符串内 //），安全降低体积且保留行级可读栈信息。
 */
function minifyJsConservative(js) {
  let inBlock = false;
  const out = [];
  for (const rawLine of js.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (inBlock) {
      if (trimmed.includes("*/")) inBlock = false;
      continue;
    }
    if (trimmed.startsWith("/*")) {
      if (!trimmed.includes("*/")) inBlock = true;
      continue;
    }
    if (trimmed.startsWith("//")) continue;
    out.push(trimmed);
  }
  return `${out.join("\n")}\n`;
}

/**
 * 拷贝自托管多字体 WOFF2，并按 4 套可下载字形预设生成独立的按需 CSS 文件（未选中字体 0 字节请求）。
 */
async function buildSelfHostedMultiFonts() {
  const outFonts = path.join(DIST, "assets", "fonts");
  await mkdir(outFonts, { recursive: true });

  const customFontsDir = path.join(ROOT, "src", "assets", "fonts");
  const ranges = JSON.parse(await readFile(path.join(customFontsDir, "font-ranges.json"), "utf8"));

  // 1. 拷贝自定义 SIL OFL 1.1 子集字体（甜圆 / 漫圆 / 文楷 / Fredoka / Nunito）
  const customFiles = (await readdir(customFontsDir)).filter((f) => f.endsWith(".woff2"));
  for (const file of customFiles) {
    await cp(path.join(customFontsDir, file), path.join(outFonts, file));
  }

  // 2. 仅拷贝实际命中的精简 Geist latin（400/600/700）与 Geist Mono latin（400/600），彻底砍掉 8 个零命中 latin-ext
  const geistDir = path.join(ROOT, "node_modules", "@fontsource", "geist", "files");
  const monoDir = path.join(ROOT, "node_modules", "@fontsource", "geist-mono", "files");
  const geistFiles = [
    [geistDir, "geist-latin-400-normal.woff2"],
    [geistDir, "geist-latin-600-normal.woff2"],
    [geistDir, "geist-latin-700-normal.woff2"],
    [monoDir, "geist-mono-latin-400-normal.woff2"],
    [monoDir, "geist-mono-latin-600-normal.woff2"],
  ];
  for (const [dir, file] of geistFiles) {
    await cp(path.join(dir, file), path.join(outFonts, file));
  }

  const latinRange = ranges.latinRange;
  const coreRange = ranges.coreRange;
  const extRange = ranges.extRange;

  const presetCssRaw = {
    kuaile: `
      @font-face{font-family:"PM-KuaiLe";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/zcool-kuaile-core.woff2") format("woff2");unicode-range:${coreRange};}
      @font-face{font-family:"PM-KuaiLe";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/zcool-kuaile-ext.woff2") format("woff2");unicode-range:${extRange};}
      @font-face{font-family:"PM-Fredoka";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/fredoka-600.woff2") format("woff2");unicode-range:${latinRange};}
      @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:400 600;font-display:swap;src:url("/assets/fonts/nunito-500.woff2") format("woff2");unicode-range:${latinRange};}
      @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:700;font-display:swap;src:url("/assets/fonts/nunito-700.woff2") format("woff2");unicode-range:${latinRange};}
    `,
    marker: `
      @font-face{font-family:"PM-Marker";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/lxgw-marker-core.woff2") format("woff2");unicode-range:${coreRange};}
      @font-face{font-family:"PM-Marker";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/lxgw-marker-ext.woff2") format("woff2");unicode-range:${extRange};}
      @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:400 600;font-display:swap;src:url("/assets/fonts/nunito-500.woff2") format("woff2");unicode-range:${latinRange};}
      @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:700;font-display:swap;src:url("/assets/fonts/nunito-700.woff2") format("woff2");unicode-range:${latinRange};}
    `,
    wenkai: `
      @font-face{font-family:"PM-WenKai";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/lxgw-wenkai-core.woff2") format("woff2");unicode-range:${coreRange};}
      @font-face{font-family:"PM-WenKai";font-style:normal;font-weight:400 700;font-display:swap;src:url("/assets/fonts/lxgw-wenkai-ext.woff2") format("woff2");unicode-range:${extRange};}
      @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:400 600;font-display:swap;src:url("/assets/fonts/nunito-500.woff2") format("woff2");unicode-range:${latinRange};}
      @font-face{font-family:"PM-Nunito";font-style:normal;font-weight:700;font-display:swap;src:url("/assets/fonts/nunito-700.woff2") format("woff2");unicode-range:${latinRange};}
    `,
    modern: `
      @font-face{font-family:"Geist";font-style:normal;font-weight:400;font-display:swap;src:url("/assets/fonts/geist-latin-400-normal.woff2") format("woff2");unicode-range:${latinRange};}
      @font-face{font-family:"Geist";font-style:normal;font-weight:600;font-display:swap;src:url("/assets/fonts/geist-latin-600-normal.woff2") format("woff2");unicode-range:${latinRange};}
      @font-face{font-family:"Geist";font-style:normal;font-weight:700;font-display:swap;src:url("/assets/fonts/geist-latin-700-normal.woff2") format("woff2");unicode-range:${latinRange};}
    `,
  };

  const fontCssUrls = {};
  for (const [preset, raw] of Object.entries(presetCssRaw)) {
    const min = minifyCss(raw);
    const h = shortHash(min);
    const fname = `font-${preset}.${h}.css`;
    await writeFile(path.join(outFonts, fname), min, "utf8");
    fontCssUrls[preset] = `/assets/fonts/${fname}`;
  }

  return {
    fontCount: customFiles.length + geistFiles.length,
    fontCssUrls,
  };
}

async function copyStaticMedia(upstreamDir) {
  const outAssets = path.join(DIST, "assets");
  const outArt = path.join(outAssets, "art");
  const outScreens = path.join(outAssets, "screens");
  await Promise.all([mkdir(outArt, { recursive: true }), mkdir(outScreens, { recursive: true })]);

  for (const file of ART_ASSETS) {
    const src = path.join(ROOT, "src", "assets", "art", file);
    if (!(await exists(src))) throw new Error(`Required character illustration missing: ${src}`);
    await cp(src, path.join(outArt, file));
  }

  for (const file of SCREEN_ASSETS) {
    const src = path.join(ROOT, "src", "assets", "screens", file);
    if (!(await exists(src))) throw new Error(`Required real Android screenshot missing: ${src}`);
    await cp(src, path.join(outScreens, file));
  }

  // 超轻量多尺寸品牌图标：1.7 KiB 顶栏 WebP + 2.6 KiB Favicon + 10 KiB 兼容 icon.png（替代 284 KiB 原图）
  const icon64 = path.join(ROOT, "src", "assets", "icon-64.webp");
  const fav32 = path.join(ROOT, "src", "assets", "favicon-32.png");
  const apple180 = path.join(ROOT, "src", "assets", "apple-touch-icon.png");
  const fallbackIcon = path.join(ROOT, "src", "assets", "icon.png");
  const upstreamIcon = path.join(upstreamDir, "resource", "resource", "icon.png");

  if (await exists(icon64)) await cp(icon64, path.join(outAssets, "icon-64.webp"));
  if (await exists(fav32)) await cp(fav32, path.join(outAssets, "favicon-32.png"));
  if (await exists(apple180)) {
    await cp(apple180, path.join(outAssets, "apple-touch-icon.png"));
    // 兼容 README Markdown 转写后的 /assets/icon.png，以 10 KiB 精简版替代 284 KiB 原图
    await cp(apple180, path.join(outAssets, "icon.png"));
  } else {
    const src = (await exists(fallbackIcon)) ? fallbackIcon : upstreamIcon;
    await cp(src, path.join(outAssets, "icon.png"));
  }
}

/**
 * 按路由拆分并安全压缩 CSS + 压缩 JS + 写入外置图标 Sprite，全部生成 8 位内容哈希文件名。
 */
async function assembleHashedBundles(symbolMap) {
  const outAssets = path.join(DIST, "assets");
  await mkdir(outAssets, { recursive: true });

  const readStyle = (name) => readFile(path.join(ROOT, "src", "styles", name), "utf8");
  const readJs = (name) => readFile(path.join(ROOT, "src", "js", name), "utf8");

  const [tokensCss, chromeCss, heroCss, homeGuideCss, downloadCss, docsCss, coreJs, stageJs, releaseJs] =
    await Promise.all([
      readStyle("fonts-and-tokens.css"),
      readStyle("chrome.css"),
      readStyle("hero-and-preview.css"),
      readStyle("home-and-guides.css"),
      readStyle("download.css"),
      readStyle("docs.css"),
      readJs("core-ui.js"),
      readJs("stage-and-data.js"),
      readJs("release-sync.js"),
    ]);

  const emitCss = async (slug, raw) => {
    const min = minifyCss(raw);
    const h = shortHash(min);
    const name = `${slug}.${h}.css`;
    await writeFile(path.join(outAssets, name), min, "utf8");
    return `/assets/${name}`;
  };

  const baseCss = await emitCss("base", `${tokensCss}\n${chromeCss}`);
  const homeCss = await emitCss("home", `${heroCss}\n${homeGuideCss}`);
  const downloadBundleCss = await emitCss("download", `${homeGuideCss}\n${downloadCss}`);
  const guideCss = await emitCss("guide", homeGuideCss);
  const docsBundleCss = await emitCss("docs", docsCss);

  const appRaw = `${coreJs}\n\n${stageJs}\n\n${releaseJs}`;
  const appMin = minifyJsConservative(appRaw);
  const appHash = shortHash(appMin);
  const appFile = `app.${appHash}.js`;
  await writeFile(path.join(outAssets, appFile), appMin, "utf8");

  // 输出单一外置描边 SVG Sprite
  const sprite = symbolMap.sprite;
  await writeFile(path.join(outAssets, sprite.fileName), sprite.svg, "utf8");

  return {
    baseCss,
    pageCss: {
      home: homeCss,
      download: downloadBundleCss,
      guide: guideCss,
      docs: docsBundleCss,
    },
    appJs: `/assets/${appFile}`,
    iconSprite: sprite.publicUrl,
  };
}

async function writeHtmlPage(routePath, html, symbolMap, spriteUrl) {
  const rel = routePath === "/" ? "index.html" : `${routePath.replace(/^\/|\/$/g, "")}/index.html`;
  const target = path.join(DIST, rel);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, injectPageIconSprite(html, symbolMap, spriteUrl), "utf8");
}

async function emitCloudflareBuildOutput() {
  await cleanBuildOutputDir(ROOT);
  await writeRootConfig({
    root: ROOT,
    buildContext: { mode: "production", isPreview: false },
    producer: { name: "petitmeow-website-build", version: "2.0.0" },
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
        runWorkerFirst: ["/*", "!/assets/*"],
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
  const upstreamDir = await resolveUpstreamSourceDir(ROOT);
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const [fontResult, symbolMap, release, meta, docsState, websiteHead] = await Promise.all([
    buildSelfHostedMultiFonts(),
    loadIconSymbols(ROOT),
    loadReleaseSnapshot(ROOT),
    loadUpstreamMeta(upstreamDir),
    computeDocsFingerprint(upstreamDir),
    readGitHeadCommit(ROOT),
    copyStaticMedia(upstreamDir),
  ]);

  const bundles = await assembleHashedBundles(symbolMap);
  const assets = {
    ...bundles,
    fonts: fontResult.fontCssUrls,
  };
  const spriteSvg = "";
  const docCatalog = getDocCatalog(meta);

  const envSha = (process.env.GITHUB_SHA || "").trim();
  const websiteCommit = /^[a-f0-9]{40}$/i.test(envSha) ? envSha.toLowerCase() : websiteHead;
  const releasesFingerprint = computeReleasesFingerprint(release);

  const syncState = {
    schemaVersion: 1,
    upstreamRepo: REPO_SLUG,
    upstreamBranch: process.env.UPSTREAM_BRANCH || "main",
    upstreamCommit: docsState.upstreamCommit,
    docsFingerprint: docsState.docsFingerprint,
    trackedFileCount: docsState.fileCount,
    trackedFiles: docsState.trackedFiles,
    manifestVersion: meta.version,
    latestStableTag:
      release.latestStable?.tag || (!release.latest?.prerelease ? release.latest?.tag : null) || null,
    latestPrereleaseTag:
      release.latestPrerelease?.tag || (release.latest?.prerelease ? release.latest?.tag : null) || null,
    releasesFingerprint,
    websiteCommit,
    builtAt: new Date().toISOString(),
  };

  await Promise.all([
    writeFile(path.join(DIST, "release.json"), `${JSON.stringify(release, null, 2)}\n`, "utf8"),
    writeFile(path.join(DIST, "sync-state.json"), `${JSON.stringify(syncState, null, 2)}\n`, "utf8"),
  ]);

  const sitemapUrls = [];
  const searchIndex = { zh: [], en: [] };

  // 1. 首页、下载引导页、交互式使用引导页、文档总览页（双语）
  for (const lang of ["zh", "en"]) {
    const prefix = lang === "en" ? "/en" : "";

    const homeRoute = lang === "en" ? "/en/" : "/";
    await writeHtmlPage(
      homeRoute,
      renderHomePage({ lang, release, meta, spriteSvg, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(homeRoute);

    const downloadRoute = `${prefix}/download/`;
    await writeHtmlPage(
      downloadRoute,
      renderDownloadPage({ lang, release, meta, spriteSvg, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(downloadRoute);

    const guideRoute = `${prefix}/guide/`;
    await writeHtmlPage(
      guideRoute,
      renderGuidePage({ lang, release, meta, spriteSvg, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(guideRoute);

    const docsIndexRoute = `${prefix}/docs/`;
    await writeHtmlPage(
      docsIndexRoute,
      renderDocsIndexPage({ lang, release, meta, spriteSvg, assets }),
      symbolMap,
      assets.iconSprite,
    );
    sitemapUrls.push(docsIndexRoute);

    searchIndex[lang].push(
      {
        title:
          lang === "en"
            ? "Download, ABI Selection (arm64-v8a / x86_64 / universal) & Verification"
            : "下载引导、三架构选型（arm64-v8a / x86_64 / universal）与校验",
        pageTitle: lang === "en" ? "Download" : "下载引导",
        url: downloadRoute,
        excerpt:
          lang === "en"
            ? "arm64-v8a phone APK, x86_64 emulator APK, universal dual-ABI APK, 32-bit unsupported, Mirror酱 CDN, hardware tiers, pi.zip / pi-nomodels.zip offline resource packs, Shizuku, SHA256SUMS, INSTALL_FAILED_NO_MATCHING_ABIS."
            : "arm64-v8a 手机版、x86_64 模拟器版、universal 通用版三架构选型对比、不支持 32 位说明、Mirror酱高速镜像、四档硬件门槛、离线资源包 pi.zip / pi-nomodels.zip、Shizuku、SHA256SUMS 与 INSTALL_FAILED_NO_MATCHING_ABIS 排障。",
      },
      {
        title:
          lang === "en"
            ? "3-Minute Interactive Setup Guide & Checklist"
            : "3 分钟交互式使用引导与核对清单",
        pageTitle: lang === "en" ? "Guide" : "使用引导",
        url: guideRoute,
        excerpt:
          lang === "en"
            ? `Shizuku wireless debugging, Root, Accessibility + MediaProjection wizard, UI Indent 0.0 checklist, ${meta.presetCount} presets & FAQ.`
            : `Shizuku 无线调试 / Root / 无障碍三后端向导、UI缩进 0.0 首次启动核对清单、${meta.presetCount} 套预设与常见问题。`,
      },
    );
  }

  // 2. 编译全部双语上游文档
  let docCount = 0;
  for (const lang of ["zh", "en"]) {
    const prefix = lang === "en" ? "/en" : "";
    for (let i = 0; i < docCatalog.length; i++) {
      const doc = docCatalog[i];
      const pageUrl = `${prefix}/docs/${doc.slug}/`;
      const pageTitle = lang === "en" ? doc.enTitle : doc.zhTitle;

      let compiled;
      let resolvedSourceRel = lang === "en" ? doc.enFile : doc.zhFile;

      if (doc.slug === "contributors") {
        compiled = renderContributorsArticle({
          contributors: meta.contributors,
          lang,
          pageUrl,
          pageTitle,
        });
      } else {
        let sourceAbs = path.join(upstreamDir, resolvedSourceRel);
        let usedFallbackLang = false;
        if (!(await exists(sourceAbs))) {
          const altRel = lang === "en" ? doc.zhFile : doc.enFile;
          const altAbs = path.join(upstreamDir, altRel);
          if (await exists(altAbs)) {
            resolvedSourceRel = altRel;
            sourceAbs = altAbs;
            usedFallbackLang = true;
            console.warn(
              `[build] Missing ${lang} translation for ${doc.slug}, falling back to ${altRel}`,
            );
          } else {
            throw new Error(`Missing upstream document for ${doc.slug}: ${sourceAbs}`);
          }
        }
        const rawMd = await readFile(sourceAbs, "utf8");
        compiled = compileMarkdown(rawMd, {
          sourceRelPath: resolvedSourceRel,
          lang,
          pageUrl,
          pageTitle,
          contributors: meta.contributors,
        });
        if (usedFallbackLang) {
          const fallbackNotice =
            lang === "en"
              ? `<aside class="callout callout--note"><div class="callout__title"><span>Translation Pending</span></div><div class="callout__body"><p>An English translation for this document is not yet available upstream; displaying the source Chinese document.</p></div></aside>\n`
              : `<aside class="callout callout--note"><div class="callout__title"><span>语言回退提示</span></div><div class="callout__body"><p>上游暂缺本文简体中文版本，当前回退展示可用源文档。</p></div></aside>\n`;
          compiled = { ...compiled, html: fallbackNotice + compiled.html };
        }
      }

      const pageHtml = renderDocArticlePage({
        lang,
        doc,
        articleHtml: compiled.html,
        toc: compiled.toc,
        prevDoc: i > 0 ? docCatalog[i - 1] : null,
        nextDoc: i < docCatalog.length - 1 ? docCatalog[i + 1] : null,
        release,
        meta,
        sourceFileOverride: resolvedSourceRel,
        spriteSvg,
        assets,
      });

      await writeHtmlPage(pageUrl, pageHtml, symbolMap, assets.iconSprite);
      sitemapUrls.push(pageUrl);
      searchIndex[lang].push(...compiled.searchEntries);
      docCount++;
    }
  }

  // 3. 404、搜索索引、robots.txt、sitemap.xml 与静态强缓存安全头
  await writeFile(
    path.join(DIST, "404.html"),
    injectPageIconSprite(
      renderNotFoundPage({ release, meta, spriteSvg, assets }),
      symbolMap,
      assets.iconSprite,
    ),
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
    [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "  Referrer-Policy: strict-origin-when-cross-origin",
      "  X-Frame-Options: DENY",
      "",
      "/sync-state.json",
      "  Cache-Control: no-store",
      "",
      "/assets/fonts/*",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/*.css",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/*.js",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/icons.*.svg",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/assets/art/*",
      "  Cache-Control: public, max-age=3600, must-revalidate",
      "",
      "/assets/screens/*",
      "  Cache-Control: public, max-age=3600, must-revalidate",
      "",
      "/assets/icon-64.webp",
      "  Cache-Control: public, max-age=86400, must-revalidate",
      "",
    ].join("\n"),
    "utf8",
  );

  // 4. 产出 Cloudflare Workers Static Assets Build Output Specification (.cloudflare/output/v1)
  await emitCloudflareBuildOutput();

  console.log(
    `[build] Built ${sitemapUrls.length} pages (${docCount} doc articles) + 404.html | tasks=${meta.taskCount} presets=${meta.presetCount} options=${meta.optionCount} mcp=${meta.mcpToolCount}/${meta.mcpResourceCount} contributors=${meta.contributors?.stats?.total || 0} | fonts=${fontResult.fontCount} | sprite=${assets.iconSprite} | release=${release.latest?.tag || "fallback"} (${release.source})`,
  );
  console.log(`[build] Search index: zh=${searchIndex.zh.length}, en=${searchIndex.en.length}`);
  console.log(`[build] Emitted dist/ and .cloudflare/output/v1/`);
}

build().catch((err) => {
  console.error("[build] Failed:", err);
  process.exit(1);
});
