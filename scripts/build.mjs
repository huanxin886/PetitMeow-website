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
    "download.css",
    "docs.css",
  ];
  const jsParts = ["core-ui.js", "stage-and-data.js", "release-sync.js"];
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
  const upstreamDir = await resolveUpstreamSourceDir(ROOT);
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const [fontCount, symbolMap, release, meta, docsState, websiteHead] = await Promise.all([
    copySelfHostedFonts(),
    loadIconSymbols(ROOT),
    loadReleaseSnapshot(ROOT),
    loadUpstreamMeta(upstreamDir),
    computeDocsFingerprint(upstreamDir),
    readGitHeadCommit(ROOT),
    copyStaticMedia(upstreamDir),
    assembleStylesAndScripts(),
  ]);
  const spriteSvg = "<!--__ICON_SPRITE__-->";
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
    latestStableTag: release.latestStable?.tag || (!release.latest?.prerelease ? release.latest?.tag : null) || null,
    latestPrereleaseTag: release.latestPrerelease?.tag || (release.latest?.prerelease ? release.latest?.tag : null) || null,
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
    await writeHtmlPage(homeRoute, renderHomePage({ lang, release, meta, spriteSvg }), symbolMap);
    sitemapUrls.push(homeRoute);

    const downloadRoute = `${prefix}/download/`;
    await writeHtmlPage(downloadRoute, renderDownloadPage({ lang, release, meta, spriteSvg }), symbolMap);
    sitemapUrls.push(downloadRoute);

    const guideRoute = `${prefix}/guide/`;
    await writeHtmlPage(guideRoute, renderGuidePage({ lang, release, meta, spriteSvg }), symbolMap);
    sitemapUrls.push(guideRoute);

    const docsIndexRoute = `${prefix}/docs/`;
    await writeHtmlPage(docsIndexRoute, renderDocsIndexPage({ lang, release, meta, spriteSvg }), symbolMap);
    sitemapUrls.push(docsIndexRoute);

    // 将功能引导页纳入全局搜索，方便搜索“下载/签名/后端/向导”
    searchIndex[lang].push(
      {
        title: lang === "en" ? "Download, ABI Selection (arm64-v8a / x86_64 / universal) & Verification" : "下载引导、三架构选型（arm64-v8a / x86_64 / universal）与校验",
        pageTitle: lang === "en" ? "Download" : "下载引导",
        url: downloadRoute,
        excerpt:
          lang === "en"
            ? "arm64-v8a phone APK, x86_64 emulator APK, universal dual-ABI APK, 32-bit unsupported, Mirror酱 CDN, hardware tiers, pi.zip / pi-nomodels.zip offline resource packs, Shizuku, SHA256SUMS, INSTALL_FAILED_NO_MATCHING_ABIS."
            : "arm64-v8a 手机版、x86_64 模拟器版、universal 通用版三架构选型对比、不支持 32 位说明、Mirror酱高速镜像、四档硬件门槛、离线资源包 pi.zip / pi-nomodels.zip、Shizuku、SHA256SUMS 与 INSTALL_FAILED_NO_MATCHING_ABIS 排障。",
      },
      {
        title: lang === "en" ? "3-Minute Interactive Setup Guide & Checklist" : "3 分钟交互式使用引导与核对清单",
        pageTitle: lang === "en" ? "Guide" : "使用引导",
        url: guideRoute,
        excerpt:
          lang === "en"
            ? `Shizuku wireless debugging, Root, Accessibility + MediaProjection wizard, UI Indent 0.0 checklist, ${meta.presetCount} presets & FAQ.`
            : `Shizuku 无线调试 / Root / 无障碍三后端向导、UI缩进 0.0 首次启动核对清单、${meta.presetCount} 套预设与常见问题。`,
      },
    );
  }

  // 2. 编译全部双语上游文档（含单源 README 与结构化安全渲染的 Contributors）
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
      });

      await writeHtmlPage(pageUrl, pageHtml, symbolMap);
      sitemapUrls.push(pageUrl);
      searchIndex[lang].push(...compiled.searchEntries);
      docCount++;
    }
  }

  // 3. 404、搜索索引、robots.txt、sitemap.xml 与静态安全头兜底
  await writeFile(
    path.join(DIST, "404.html"),
    injectPageIconSprite(renderNotFoundPage({ release, meta, spriteSvg }), symbolMap),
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
    `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n\n/sync-state.json\n  Cache-Control: no-store\n\n/assets/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/assets/art/*\n  Cache-Control: public, max-age=3600, must-revalidate\n\n/assets/screens/*\n  Cache-Control: public, max-age=3600, must-revalidate\n`,
    "utf8",
  );

  // 4. 产出 Cloudflare Workers Static Assets Build Output Specification (.cloudflare/output/v1)
  await emitCloudflareBuildOutput();

  console.log(
    `[build] Built ${sitemapUrls.length} pages (${docCount} doc articles) + 404.html | tasks=${meta.taskCount} presets=${meta.presetCount} options=${meta.optionCount} mcp=${meta.mcpToolCount}/${meta.mcpResourceCount} contributors=${meta.contributors?.stats?.total || 0} | fonts=${fontCount} | release=${release.latest?.tag || "fallback"} (${release.source})`,
  );
  console.log(`[build] Search index: zh=${searchIndex.zh.length}, en=${searchIndex.en.length}`);
  console.log(`[build] Emitted dist/ and .cloudflare/output/v1/`);
}

build().catch((err) => {
  console.error("[build] Failed:", err);
  process.exit(1);
});
