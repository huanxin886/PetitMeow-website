/**
 * PetitMeow 官网全量自动化验收脚本（npm test · v3）。
 * 覆盖：
 * 1. 静态资产完整性（4 张蜡笔角色插画 + 5 张真机实拍 Android 截图 + App 图标 + 16 个自托管 Geist 字体）；
 * 2. 全站 HTML 0 死链、0 失效 #anchor、0 原始 GFM Alert、0 缺失 Reicon 符号、0 &amp; 锚点漏洞、0 空白复制钮；
 * 3. 首页专项红线：默认浅色主题 (data-theme="light")、无 .float-nav、无 日切 / 主题与风格、无 RSA-4096 / 38:87:D9:63、全部 5 张真机图引用完整；
 * 4. Markdown XSS、锚点防碰撞（Intro/Intro/Intro-1）、越界码点与 // / 反斜杠拦截单测；
 * 5. Release 选版、SHA256SUMS 解析与构建期 XSS 转义单测；
 * 6. dist/styles.css 4px 间距网格严格审计；
 * 7. search-zh/en.json、release.json、sitemap.xml、robots.txt 与 deploy.yml（含 environment: production）安全语法审计；
 * 8. Cloudflare Build Output v1 与 Worker（www 301、/api/github-live.json、独立降级 null 语义、分级缓存头）单测。
 */

import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ART_ASSETS, DOC_CATALOG, SCREEN_ASSETS } from "../src/data/site-data.mjs";
import { compileMarkdown } from "./lib/markdown.mjs";
import { normalizeReleases, parseSha256SumsForFile } from "./lib/releases.mjs";
import { resolveUpstreamSourceDir } from "./lib/upstream-meta.mjs";
import { renderHomePage } from "../src/templates/home.mjs";
import workerModule from "../src/worker.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const failures = [];
let passedChecks = 0;

function check(label, fn) {
  try {
    fn();
    passedChecks++;
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
  }
}

async function checkAsync(label, fn) {
  try {
    await fn();
    passedChecks++;
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
  }
}

async function fileExistsNonEmpty(p) {
  try {
    const info = await stat(p);
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
}

async function walkHtmlFiles(dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walkHtmlFiles(full)));
    else if (ent.isFile() && ent.name.endsWith(".html")) out.push(full);
  }
  return out;
}

function resolveDistTarget(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  if (clean === "/") return path.join(DIST, "index.html");
  const rel = clean.replace(/^\/+/, "");
  if (clean.endsWith("/")) return path.join(DIST, rel, "index.html");
  return path.join(DIST, rel);
}

async function run() {
  // 1. 静态插画（4 张）、真机截图（5 张）、App 图标与 Geist 字体校验
  for (const art of ART_ASSETS) {
    await checkAsync(`Art asset exists: ${art}`, async () => {
      assert.equal(await fileExistsNonEmpty(path.join(DIST, "assets", "art", art)), true);
    });
  }

  for (const screen of SCREEN_ASSETS) {
    await checkAsync(`Real Android screenshot exists: ${screen}`, async () => {
      assert.equal(await fileExistsNonEmpty(path.join(DIST, "assets", "screens", screen)), true);
    });
  }

  await checkAsync("App icon exists", async () => {
    assert.equal(await fileExistsNonEmpty(path.join(DIST, "assets", "icon.png")), true);
  });

  await checkAsync("Self-hosted Geist & Geist Mono fonts (16 woff2)", async () => {
    const files = (await readdir(path.join(DIST, "assets", "fonts"))).filter((f) =>
      f.endsWith(".woff2"),
    );
    assert.equal(files.length, 16, `Expected 16 woff2 files, got ${files.length}`);
  });

  // 2. 全站 HTML 扫描
  const htmlFiles = await walkHtmlFiles(DIST);
  const expectedMinPages = 8 + DOC_CATALOG.length * 2 + 1;
  check(`HTML page count >= ${expectedMinPages}`, () => {
    assert.ok(htmlFiles.length >= expectedMinPages);
  });

  const pageMap = new Map();
  for (const file of htmlFiles) {
    const content = await readFile(file, "utf8");
    const ids = new Set([...content.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const symbols = new Set([...content.matchAll(/<symbol\s+id="([^"]+)"/g)].map((m) => m[1]));
    pageMap.set(file, { content, ids, symbols });
  }

  const brokenLinks = [];
  const brokenAnchors = [];
  const rawAlerts = [];
  const badIds = [];
  const missingSymbols = [];
  const emptyCopyBtns = [];

  for (const [file, { content, ids, symbols }] of pageMap.entries()) {
    const relFile = path.relative(DIST, file);

    const alertMatches = content.match(/\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/g);
    if (alertMatches) rawAlerts.push(`${relFile}: ${alertMatches.join(", ")}`);

    for (const id of ids) {
      if (id.includes("&amp;") || /(^|-)amp(-|$)/.test(id)) badIds.push(`${relFile}#${id}`);
    }

    for (const m of content.matchAll(/<use\s+href="#([^"]+)"/g)) {
      if (!symbols.has(m[1])) missingSymbols.push(`${relFile}: missing #${m[1]}`);
    }

    for (const m of content.matchAll(
      /<button\b[^>]*class="[^"]*\b(?:mini-copy|code-copy)\b[^"]*"[^>]*>([\s\S]*?)<\/button>/g,
    )) {
      const inner = m[1];
      const textOnly = inner.replace(/<[^>]+>/g, "").trim();
      if (!inner.includes("#icon-copy") || !textOnly) {
        emptyCopyBtns.push(`${relFile}: empty copy button`);
      }
    }

    for (const m of content.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const target = m[1];
      if (/^(https?:\/\/|mailto:|data:)/i.test(target)) continue;

      if (target.startsWith("#")) {
        const anchor = decodeURIComponent(target.slice(1));
        if (anchor && !ids.has(anchor)) brokenAnchors.push(`${relFile} -> ${target}`);
        continue;
      }

      const hashIdx = target.indexOf("#");
      const urlPath = hashIdx >= 0 ? target.slice(0, hashIdx) : target;
      const hashPart = hashIdx >= 0 ? decodeURIComponent(target.slice(hashIdx + 1)) : "";

      if (!urlPath.startsWith("/")) {
        brokenLinks.push(`${relFile} -> non-root relative "${target}"`);
        continue;
      }

      let diskPath = resolveDistTarget(urlPath);
      if (!(await fileExistsNonEmpty(diskPath))) {
        const altIndex = path.join(DIST, urlPath.replace(/^\/+/, ""), "index.html");
        if (await fileExistsNonEmpty(altIndex)) diskPath = altIndex;
        else {
          brokenLinks.push(`${relFile} -> ${target}`);
          continue;
        }
      }

      if (hashPart && diskPath.endsWith(".html")) {
        const targetPage = pageMap.get(diskPath);
        if (!targetPage || !targetPage.ids.has(hashPart)) {
          brokenAnchors.push(`${relFile} -> ${target}`);
        }
      }
    }
  }

  check("Zero broken internal links", () => assert.deepEqual(brokenLinks, []));
  check("Zero broken #anchors", () => assert.deepEqual(brokenAnchors, []));
  check("Zero unrendered GFM alerts", () => assert.deepEqual(rawAlerts, []));
  check("Zero &amp; anchor slug bugs", () => assert.deepEqual(badIds, []));
  check("All Reicon sprite <use> symbols exist", () => assert.deepEqual(missingSymbols, []));
  check("All copy buttons contain icon & non-empty label", () =>
    assert.deepEqual(emptyCopyBtns, []),
  );

  // 3. v3 首页专项验收红线
  for (const homeRel of ["index.html", path.join("en", "index.html")]) {
    await checkAsync(`Homepage v3 constraints: ${homeRel}`, async () => {
      const html = await readFile(path.join(DIST, homeRel), "utf8");
      assert.ok(html.includes('data-theme="light"'), `${homeRel} must default to light theme`);
      assert.equal(html.includes("float-nav"), false, `${homeRel} must not contain .float-nav`);
      assert.equal(html.includes("data-clock-reset"), false, `${homeRel} must not contain reset clock`);
      assert.equal(html.includes("距 06:00 日切"), false, `${homeRel} must not contain hero reset countdown`);
      assert.equal(html.includes("06:00 Reset in"), false, `${homeRel} must not contain EN hero reset countdown`);
      assert.equal(html.includes("主题与风格"), false, `${homeRel} must not contain 主题与风格`);
      assert.equal(html.includes("Theme &amp; Style"), false, `${homeRel} must not contain Theme & Style`);
      assert.equal(html.includes("RSA-4096"), false, `${homeRel} must not contain RSA-4096`);
      assert.equal(html.includes("38:87:D9:63"), false, `${homeRel} must not expose cert hex`);
      for (const screen of SCREEN_ASSETS) {
        assert.ok(html.includes(`/assets/screens/${screen}`), `${homeRel} missing ${screen}`);
      }
    });
  }

  // 3b. 中英文下载页三架构选型与完整引导专项审计
  for (const dlRel of [path.join("download", "index.html"), path.join("en", "download", "index.html")]) {
    await checkAsync(`Download page 3-ABI & full guide audit: ${dlRel}`, async () => {
      const html = await readFile(path.join(DIST, dlRel), "utf8");
      for (const marker of [
        'data-release-arch-link="arm64-v8a"',
        'data-release-arch-link="x86_64"',
        'data-release-arch-link="universal"',
        "armeabi-v7a",
        "INSTALL_FAILED_NO_MATCHING_ABIS",
        "missing x86_64",
        "pi.zip",
        "pi-nomodels.zip",
        "SHA256SUMS.txt",
        "38:87:D9:63",
        "Mirror酱",
        "GitHub Releases",
      ]) {
        assert.ok(html.includes(marker), `${dlRel} missing required download guide content: ${marker}`);
      }
    });
  }

  // 4. Markdown XSS、越界码点、协议相对 // & 反斜杠拦截、锚点碰撞单测
  check("Markdown XSS, slug collision & URL safety unit test", () => {
    const sample = [
      "## Main Interface & Task Queue",
      "",
      "## Intro",
      "",
      "## Intro",
      "",
      "## Intro-1",
      "",
      "Bad codepoint: &#99999999;",
      "",
      "<script>alert('xss')</script>",
      "",
      "<img src=x onerror=alert(1)>",
      "",
      "[JS](javascript:alert(2)) [ProtoRel](//evil.example/a) [Triple](///evil.example/b) [Backslash](/\\evil.example)",
      "",
      "> [!IMPORTANT]",
      "> Safe callout content.",
    ].join("\n");

    const { html, toc } = compileMarkdown(sample, {
      sourceRelPath: "docs/en/user/manual.md",
      lang: "en",
      pageUrl: "/en/docs/manual/",
      pageTitle: "Test",
    });

    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("<img src=x"), false);
    assert.equal(html.includes("javascript:"), false);
    assert.equal(html.includes("evil.example"), false);
    assert.equal(html.includes("callout--important"), true);
    assert.equal(toc[0]?.id, "main-interface--task-queue");
    const introIds = toc.slice(1, 4).map((x) => x.id);
    assert.equal(new Set(introIds).size, 3, `Slug collision detected: ${introIds.join(", ")}`);
  });

  // 5. Release 选版、SHA256SUMS 解析与构建期 XSS 防护单测
  check("Release normalization & build-time XSS escaping unit test", () => {
    const sums = "a".repeat(64) + "  PetitMeow-0.2.3-arm64-v8a.apk\n";
    assert.equal(parseSha256SumsForFile(sums, "PetitMeow-0.2.3-arm64-v8a.apk"), "a".repeat(64));

    const normalized = normalizeReleases(
      [
        { tag_name: '<script>alert(1)</script>', prerelease: false, assets: [] },
        {
          tag_name: "v0.2.3",
          prerelease: false,
          html_url: "https://evil.example/phish",
          assets: [
            {
              name: "PetitMeow-0.2.3-arm64-v8a.apk",
              browser_download_url:
                "https://github.com/huanxin886/PetitMeow/releases/download/v0.2.3/PetitMeow-0.2.3-arm64-v8a.apk",
              size: 123456,
              digest: `sha256:${"b".repeat(64)}`,
            },
          ],
        },
      ],
      { stargazers_count: 42 },
    );
    assert.equal(normalized.stars, 42);
    assert.equal(normalized.latest.tag, "v0.2.3");
    assert.equal(normalized.latest.htmlUrl, "https://github.com/huanxin886/PetitMeow/releases");
    assert.equal(normalized.latest.apk.sha256, "b".repeat(64));

    const rendered = renderHomePage({
      lang: "zh",
      spriteSvg: "",
      release: {
        stars: 1,
        latest: {
          tag: 'v1"><script>alert(1)</script>',
          publishedAt: "2026-12-08T00:00:00Z",
          apk: { name: "a.apk", url: "https://github.com/huanxin886/PetitMeow/releases", size: 10 },
        },
        history: [],
      },
    });
    assert.equal(rendered.includes("<script>alert(1)</script>"), false);
  });

  // 6. CSS 4px 间距网格审计
  await checkAsync("CSS 4px spacing grid audit (dist/styles.css)", async () => {
    const css = await readFile(path.join(DIST, "styles.css"), "utf8");
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const violations = [];
    const propRegex =
      /\b(margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?|gap|row-gap|column-gap)\s*:\s*([^;{}]+);/gi;
    for (const m of stripped.matchAll(propRegex)) {
      const prop = m[1];
      const val = m[2].trim();
      for (const pxMatch of val.matchAll(/(-?\d+(?:\.\d+)?)px\b/g)) {
        const num = Number(pxMatch[1]);
        if (num % 4 !== 0) violations.push(`${prop}: ${val} (${num}px)`);
      }
    }
    assert.deepEqual(violations, [], `4px violations:\n${violations.join("\n")}`);
  });

  // 7. JSON / XML / Workflow 合法性校验
  for (const name of ["search-zh.json", "search-en.json"]) {
    await checkAsync(`Valid search index: ${name}`, async () => {
      const data = JSON.parse(await readFile(path.join(DIST, name), "utf8"));
      assert.ok(Array.isArray(data) && data.length >= 20);
      for (const entry of data) {
        assert.ok(entry.title && entry.url && entry.url.startsWith("/"));
      }
    });
  }

  await checkAsync("Valid dist/release.json & dual-channel fields", async () => {
    const data = JSON.parse(await readFile(path.join(DIST, "release.json"), "utf8"));
    assert.ok(data.latest?.tag && data.latest?.apk?.url);
    assert.ok(data.stars === null || Number.isFinite(Number(data.stars)));
  });

  await checkAsync("Valid dist/sync-state.json & _headers no-store", async () => {
    const state = JSON.parse(await readFile(path.join(DIST, "sync-state.json"), "utf8"));
    assert.equal(state.schemaVersion, 1);
    assert.match(state.docsFingerprint, /^[a-f0-9]{64}$/);
    assert.match(state.releasesFingerprint, /^[a-f0-9]{64}$/);
    assert.ok(state.trackedFileCount >= 10);
    assert.ok(state.trackedFiles && typeof state.trackedFiles === "object");
    assert.ok(state.latestStableTag || state.latestPrereleaseTag);
    const headersText = await readFile(path.join(DIST, "_headers"), "utf8");
    assert.ok(
      headersText.includes("/sync-state.json\n  Cache-Control: no-store"),
      "dist/_headers must set Cache-Control: no-store for /sync-state.json",
    );
  });

  await checkAsync("Valid dist/sitemap.xml & robots.txt", async () => {
    const xml = await readFile(path.join(DIST, "sitemap.xml"), "utf8");
    assert.ok(xml.includes("<urlset") && xml.includes("https://petitmeow.cn/download/"));
    const robots = await readFile(path.join(DIST, "robots.txt"), "utf8");
    assert.ok(robots.includes("Sitemap: https://petitmeow.cn/sitemap.xml"));
  });

  await checkAsync("Single-source README/Contributors pages & zero stale hardcoding", async () => {
    for (const rel of [
      path.join("docs", "readme", "index.html"),
      path.join("en", "docs", "readme", "index.html"),
      path.join("docs", "contributors", "index.html"),
      path.join("en", "docs", "contributors", "index.html"),
    ]) {
      const html = await readFile(path.join(DIST, rel), "utf8");
      assert.equal(
        /&lt;(?:div\s+align|details|summary|table|tr|td|picture)\b/i.test(html),
        false,
        `${rel} leaked escaped raw HTML tag`,
      );
      if (rel.includes("readme")) {
        assert.ok(html.includes('<details class="doc-details"'), `${rel} missing safe <details>`);
      }
    }

    // 网站源码与模板本身必须零硬编码已移除模型名，所有模型清单严格派生自当前上游 manifest.json
    for (const srcRel of [
      path.join("src", "data", "site-data.mjs"),
      path.join("src", "data", "download-data.mjs"),
      path.join("src", "templates", "home.mjs"),
      path.join("src", "templates", "download.mjs"),
      path.join("src", "templates", "guide.mjs"),
    ]) {
      const srcText = await readFile(path.join(ROOT, srcRel), "utf8");
      assert.equal(srcText.includes("fish_n_640"), false, `${srcRel} must not hardcode fish_n_640`);
    }

    const upstreamDir = await resolveUpstreamSourceDir(ROOT);
    let upstreamManifestHasLegacyFish = false;
    try {
      const manifestText = await readFile(path.join(upstreamDir, "resource", "manifest.json"), "utf8");
      upstreamManifestHasLegacyFish = manifestText.includes("fish_n_640");
    } catch {
      upstreamManifestHasLegacyFish = false;
    }

    if (!upstreamManifestHasLegacyFish) {
      for (const ownedRel of [
        "index.html",
        path.join("en", "index.html"),
        path.join("download", "index.html"),
        path.join("en", "download", "index.html"),
        path.join("guide", "index.html"),
        path.join("en", "guide", "index.html"),
        path.join("docs", "index.html"),
        path.join("en", "docs", "index.html"),
      ]) {
        const html = await readFile(path.join(DIST, ownedRel), "utf8");
        assert.equal(html.includes("fish_n_640"), false, `${ownedRel} still contains stale fish_n_640`);
      }
    }
  });

  await checkAsync("GitHub Actions deploy.yml safety, schedule & dual-check audit", async () => {
    const yml = await readFile(path.join(ROOT, ".github", "workflows", "deploy.yml"), "utf8");
    const badIf = yml
      .split(/\r?\n/)
      .filter((line) => /^\s*if\s*:/.test(line) && line.includes("secrets."));
    assert.deepEqual(badIf, [], `Forbidden secrets.* in if:: ${badIf.join("; ")}`);
    assert.ok(yml.includes("environment: production"), "deploy.yml must isolate production environment");
    assert.ok(yml.includes("schedule:"), "deploy.yml must include hourly schedule trigger");
    assert.ok(yml.includes('cron: "17 * * * *"'), "deploy.yml must schedule hourly lightweight sync check (minute 17)");
    assert.ok(yml.includes("force_deploy:"), "deploy.yml must expose workflow_dispatch force_deploy input");
    assert.ok(yml.includes("check-upstream:"), "deploy.yml must include check-upstream job");
    assert.ok(yml.includes("build-and-verify:"), "deploy.yml must include build-and-verify job");
    assert.ok(yml.includes("persist-credentials: false"), "deploy.yml must disable credential persistence");
    for (const reqPath of [
      "README.md",
      "README.en.md",
      "CONTRIBUTORS.md",
      "app/src/main/assets/contributors.json",
      "resource/interface.json",
      "resource/manifest.json",
    ]) {
      assert.ok(yml.includes(reqPath), `deploy.yml sparse-checkout missing ${reqPath}`);
    }
  });

  // 8. Cloudflare Build Output v1 与 Worker 单测
  await checkAsync("Cloudflare Build Output v1 structure", async () => {
    const outRoot = path.join(ROOT, ".cloudflare", "output", "v1");
    const workerCfg = JSON.parse(
      await readFile(path.join(outRoot, "workers", "default", "worker.config.json"), "utf8"),
    );
    assert.equal(workerCfg.name, "petitmeow-website");
    assert.deepEqual(workerCfg.domains, ["petitmeow.cn", "www.petitmeow.cn"]);
    assert.equal(
      await fileExistsNonEmpty(path.join(outRoot, "workers", "default", "bundle", "worker.mjs")),
      true,
    );
  });

  await checkAsync("Worker /api/github-live.json, partial degradation & cache headers test", async () => {
    const mockEnv = {
      ASSETS: {
        async fetch(req) {
          const u = new URL(req.url);
          if (u.pathname === "/release.json") {
            return new Response(
              JSON.stringify({
                source: "static",
                stars: 7,
                latest: {
                  tag: "v0.2.3",
                  apk: {
                    name: "PetitMeow-0.2.3-arm64-v8a.apk",
                    url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.2.3/PetitMeow-0.2.3-arm64-v8a.apk",
                    size: 1000,
                  },
                },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }
          if (u.pathname === "/missing") return new Response("not found", { status: 404 });
          return new Response("ok", { status: 200 });
        },
      },
    };
    const mockCtx = { waitUntil() {} };

    const wwwRes = await workerModule.fetch(
      new Request("https://www.petitmeow.cn/guide/?a=1"),
      mockEnv,
      mockCtx,
    );
    assert.equal(wwwRes.status, 301);
    assert.equal(wwwRes.headers.get("location"), "https://petitmeow.cn/guide/?a=1");

    const screenRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/assets/screens/app-tasks.webp"),
      mockEnv,
      mockCtx,
    );
    assert.equal(screenRes.headers.get("cache-control"), "public, max-age=3600, must-revalidate");

    const fontRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/assets/fonts/geist-latin-400-normal.woff2"),
      mockEnv,
      mockCtx,
    );
    assert.ok(fontRes.headers.get("cache-control")?.includes("immutable"));

    const syncStateRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/sync-state.json"),
      mockEnv,
      mockCtx,
    );
    assert.equal(syncStateRes.status, 200);
    assert.equal(syncStateRes.headers.get("cache-control"), "no-store");

    const missRes = await workerModule.fetch(
      new Request("https://petitmeow.cn/missing"),
      mockEnv,
      mockCtx,
    );
    assert.equal(missRes.status, 404);
    assert.equal(missRes.headers.get("cache-control"), "no-store");

    // 独立降级测试：Repo API 失败但 Releases API 成功时，stars 应严格保留 null 而非误写成 0，且双通道返回 latestStable + latestPrerelease
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith("/repos/huanxin886/PetitMeow")) {
        return new Response("rate limited", { status: 403 });
      }
      if (u.includes("/releases?per_page=30")) {
        return new Response(
          JSON.stringify([
            {
              tag_name: "v0.3.5-beta.2",
              prerelease: true,
              published_at: "2026-12-13T05:59:39Z",
              html_url: "https://github.com/huanxin886/PetitMeow/releases/tag/v0.3.5-beta.2",
              assets: [
                {
                  name: "PetitMeow-0.3.5-beta.2-arm64-v8a.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5-beta.2/PetitMeow-0.3.5-beta.2-arm64-v8a.apk",
                  size: 87862170,
                  digest: `sha256:${"d".repeat(64)}`,
                },
              ],
            },
            {
              tag_name: "v0.3.4",
              prerelease: false,
              published_at: "2026-12-11T00:06:50Z",
              html_url: "https://github.com/huanxin886/PetitMeow/releases/tag/v0.3.4",
              assets: [
                {
                  name: "PetitMeow-0.3.4-arm64-v8a.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-arm64-v8a.apk",
                  size: 77125475,
                  digest: `sha256:${"c".repeat(64)}`,
                },
                {
                  name: "PetitMeow-0.3.4-x86_64.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-x86_64.apk",
                  size: 80519012,
                  digest: `sha256:${"e".repeat(64)}`,
                },
                {
                  name: "PetitMeow-0.3.4-universal.apk",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-universal.apk",
                  size: 102580185,
                  digest: `sha256:${"f".repeat(64)}`,
                },
                {
                  name: "pi.zip",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/pi.zip",
                  size: 40000000,
                },
                {
                  name: "pi-nomodels.zip",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/pi-nomodels.zip",
                  size: 1200000,
                },
                {
                  name: "checksums.txt",
                  browser_download_url:
                    "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/checksums.txt",
                  size: 512,
                },
              ],
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (u.endsWith("/checksums.txt")) {
        return new Response(
          `${"1".repeat(64)}  pi.zip\n${"2".repeat(64)}  pi-nomodels.zip\n`,
          { status: 200 },
        );
      }
      throw new Error(`unexpected fetch: ${u}`);
    };
    try {
      let seenAuthHeader = "";
      const wrappedFetch = globalThis.fetch;
      globalThis.fetch = async (url, init) => {
        if (init?.headers?.Authorization) seenAuthHeader = init.headers.Authorization;
        return wrappedFetch(url, init);
      };
      const partialRes = await workerModule.fetch(
        new Request("https://petitmeow.cn/api/releases"),
        { ...mockEnv, GITHUB_TOKEN: "test-token-value" },
        mockCtx,
      );
      assert.equal(partialRes.status, 200);
      assert.equal(seenAuthHeader, "Bearer test-token-value", "Worker must forward optional GITHUB_TOKEN");
      const body = await partialRes.json();
      assert.equal(body.stars, null, "stars must stay null when repo API fails");
      assert.equal(body.latest.tag, "v0.3.4");
      assert.equal(body.latestStable.tag, "v0.3.4");
      assert.equal(body.latestPrerelease.tag, "v0.3.5-beta.2");
      assert.equal(body.latest.apk.sha256, "c".repeat(64));
      assert.equal(body.latest.apkX86_64.sha256, "e".repeat(64));
      assert.equal(body.latest.apkUniversal.sha256, "f".repeat(64));
      assert.equal(body.latest.resourceFull.name, "pi.zip");
      assert.equal(body.latest.resourceFull.sha256, "1".repeat(64));
      assert.equal(body.latest.resourceLite.name, "pi-nomodels.zip");
      assert.equal(body.latest.resourceLite.sha256, "2".repeat(64));
      assert.equal(body.latestPrerelease.apk.sha256, "d".repeat(64));

      // 全上游 403 限流降级测试：回退静态快照时必须强制 no-store 且剥离 ETag，防止边缘节点缓存陈旧快照
      globalThis.fetch = async () => new Response("rate limited", { status: 403 });
      const fallbackRes = await workerModule.fetch(
        new Request("https://petitmeow.cn/api/github-live.json"),
        mockEnv,
        mockCtx,
      );
      assert.equal(fallbackRes.status, 200);
      assert.equal(fallbackRes.headers.get("cache-control"), "no-store");
      assert.equal(fallbackRes.headers.get("x-petitmeow-release-source"), "static-fallback");
      assert.equal(fallbackRes.headers.get("etag"), null);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  if (failures.length > 0) {
    console.error(`\n[verify] FAILED (${failures.length} errors, ${passedChecks} passed):`);
    for (const msg of failures) console.error(`  - ${msg}`);
    process.exit(1);
  }

  console.log(
    `[verify] ALL PASSED (${passedChecks} checks, ${htmlFiles.length} HTML pages audited, 0 broken links/anchors, 0 4px-grid violations).`,
  );
}

run().catch((err) => {
  console.error("[verify] Fatal error:", err);
  process.exit(1);
});
