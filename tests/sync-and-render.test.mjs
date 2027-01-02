/**
 * 官网单源同步引擎、安全 Markdown/贡献者渲染、双通道版本指纹与每日 CI 检测自动化单测（node --test）。
 */

import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import {
  buildStepSummaryMarkdown,
  evaluateSyncDecision,
  fetchLiveSyncState,
  formatGithubOutputs,
  parseLiveSyncState,
} from "../scripts/check-upstream-sync.mjs";
import {
  compileMarkdown,
  decodeHtmlEntities,
  highlightCode,
  renderContributorsArticle,
  renderContributorsWallHtml,
} from "../scripts/lib/markdown.mjs";
import { renderMermaidSvg } from "../scripts/lib/mermaid-svg.mjs";
import { generateInitialsAvatarSvg, localizeContributorAvatars } from "../scripts/lib/avatars.mjs";
import {
  computeReleasesFingerprint,
  fetchPaginatedReleases,
  normalizeReleases,
  pickReleaseAssets,
} from "../scripts/lib/releases.mjs";
import { renderDownloadPage } from "../src/templates/download.mjs";
import { renderHomePage } from "../src/templates/home.mjs";
import { compileChangelogArticle, parseChangelogMarkdown } from "../src/templates/changelog.mjs";
import { renderReferencePage, renderTroubleshootingPage } from "../src/templates/reference.mjs";
import {
  countVisionModelPairs,
  getFeatureGroups,
  wrapReleaseDownloadUrl,
} from "../src/data/site-data.mjs";
import workerModule, { parseReleaseDownloadProxyPath } from "../src/worker.mjs";
import {
  TRACKED_UPSTREAM_PATHS,
  computeDocsFingerprint,
  loadUpstreamMeta,
  resolveUpstreamSourceDir,
} from "../scripts/lib/upstream-meta.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

describe("upstream-meta: single-source derivation & fingerprint", () => {
  it("parses real upstream PetitMeow-Next checkout accurately with zero fish_n_640 residue", async () => {
    const nextDir = path.resolve(ROOT, "..", "PetitMeow-Next");
    const upstreamDir = (await exists(path.join(nextDir, "resource", "interface.json")))
      ? nextDir
      : await resolveUpstreamSourceDir(ROOT);

    const meta = await loadUpstreamMeta(upstreamDir);
    assert.ok(meta.taskCount > 0, "taskCount must be positive");
    assert.ok(meta.presetCount > 0, "presetCount must be positive");
    assert.ok(meta.optionCount > 0, "optionCount must be positive");
    assert.ok(meta.mcpToolCount > 0, "mcpToolCount must be positive");
    assert.ok(meta.contributors.stats.total > 0, "contributors list must not be empty");

    for (const c of meta.contributors.list) {
      assert.match(c.htmlUrl, /^https:\/\/github\.com\/[A-Za-z0-9-]+$/);
      assert.match(c.avatarUrl, /^https:\/\/avatars\.githubusercontent\.com\//);
    }

    // 单源一致性断言：派生计数必须严格等于当前上游 interface.json / manifest.json 实况
    const ifaceRaw = JSON.parse(await readFile(path.join(upstreamDir, "resource", "interface.json"), "utf8"));
    const manifestRaw = await readFile(path.join(upstreamDir, "resource", "manifest.json"), "utf8");
    const manifestJson = JSON.parse(manifestRaw);
    assert.equal(meta.taskCount, Array.isArray(ifaceRaw.task) ? ifaceRaw.task.length : 0);
    assert.equal(meta.presetCount, Array.isArray(ifaceRaw.preset) ? ifaceRaw.preset.length : 0);
    assert.equal(meta.optionCount, ifaceRaw.option ? Object.keys(ifaceRaw.option).length : 0);

    const manifestModels = Array.isArray(manifestJson.models) ? manifestJson.models : [];
    assert.ok(manifestModels.length > 0, "manifest.json must declare non-empty models");
    const expectedModelNames = manifestModels
      .filter((m) => m && typeof m.path === "string")
      .map((m) => path.posix.basename(m.path));
    const modelNames = meta.models.map((m) => m.fileName);
    // 单源一致性：不写死会随上游迭代退役的模型名，严格校验与 manifest.json 1:1 对齐
    assert.deepEqual(modelNames, expectedModelNames, "parsed models must match manifest.json 1:1");
    assert.ok(
      meta.models.some((m) => m.role.startsWith("ocr_")),
      "must include at least one OCR model",
    );
    const expectedVisionPairs = manifestModels.filter((m) => {
      const fileName = typeof m?.path === "string" ? path.posix.basename(m.path) : "";
      const role = typeof m?.role === "string" ? m.role : "";
      return fileName.endsWith(".onnx") && !role.startsWith("ocr_") && !fileName.endsWith("_int8.onnx");
    }).length;
    assert.ok(expectedVisionPairs > 0, "manifest.json must declare non-OCR ONNX vision models");
    assert.equal(
      countVisionModelPairs(meta),
      expectedVisionPairs,
      "countVisionModelPairs must derive directly from manifest.json",
    );
    if (!manifestRaw.includes("fish_n_640")) {
      assert.equal(
        modelNames.some((n) => n.includes("fish_n_640")),
        false,
        "must not contain removed fish_n_640",
      );
    }

    // 本地 PetitMeow-Next 目录（含最新 62 MCP 工具与升级后 manifest.json）追加精确回归
    if (upstreamDir === nextDir && !manifestRaw.includes("fish_n_640")) {
      assert.ok(meta.taskCount >= 30);
      assert.ok(meta.groupCount >= 6);
      assert.ok(meta.presetCount >= 8);
      assert.ok(meta.optionCount >= 184);
      assert.ok(meta.mcpToolCount >= 62);
      assert.ok(meta.mcpResourceCount >= 6);
      if (expectedModelNames.some((n) => n.endsWith("_int8.onnx"))) {
        assert.ok(
          modelNames.some((n) => n.endsWith("_int8.onnx")),
          "must preserve int8 quantized ONNX models declared in manifest.json",
        );
      }
    }

    const fp = await computeDocsFingerprint(upstreamDir);
    assert.match(fp.docsFingerprint, /^[a-f0-9]{64}$/);
    assert.ok(fp.fileCount >= 10);
    assert.equal(
      Object.keys(fp.trackedFiles).some((k) => k.startsWith("docs/arch/") || k.includes("/audit/")),
      false,
      "docsFingerprint must exclude local-only docs/arch and audit dirs",
    );
  });

  it("computeDocsFingerprint is sensitive to tracked edits, ignores docs/arch, and normalizes CRLF/LF", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "pm-docs-fp-"));
    try {
      await mkdir(path.join(tmp, "docs", "zh", "user"), { recursive: true });
      await mkdir(path.join(tmp, "docs", "arch"), { recursive: true });
      await writeFile(path.join(tmp, "README.md"), "# Hello\nLine 2\n", "utf8");
      await writeFile(path.join(tmp, "docs", "zh", "user", "manual.md"), "# Manual\n", "utf8");
      await writeFile(path.join(tmp, "docs", "arch", "private.md"), "secret-arch-v1\n", "utf8");

      const fp1 = await computeDocsFingerprint(tmp);

      // 更改私有 docs/arch 文件不应影响 docsFingerprint
      await writeFile(path.join(tmp, "docs", "arch", "private.md"), "secret-arch-v2\n", "utf8");
      const fpAfterArch = await computeDocsFingerprint(tmp);
      assert.equal(fpAfterArch.docsFingerprint, fp1.docsFingerprint);

      // CRLF 与 LF 换行符应得出完全相同的指纹
      await writeFile(path.join(tmp, "README.md"), "# Hello\r\nLine 2\r\n", "utf8");
      const fpCrlf = await computeDocsFingerprint(tmp);
      assert.equal(fpCrlf.docsFingerprint, fp1.docsFingerprint);

      // 更改受跟踪文档必须改变指纹
      await writeFile(path.join(tmp, "README.md"), "# Hello\nLine 2 updated\n", "utf8");
      const fpEdited = await computeDocsFingerprint(tmp);
      assert.notEqual(fpEdited.docsFingerprint, fp1.docsFingerprint);
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });
});

describe("markdown: safe <details>, contributors wall & XSS defense", () => {
  const sampleContributors = {
    schemaVersion: 1,
    generatedAt: "2026-12-14T00:00:00Z",
    stats: { total: 2, petitmeow: 1, upstream: 2, both: 1 },
    list: [
      {
        login: "huanxin886",
        htmlUrl: "https://github.com/huanxin886",
        avatarUrl: "https://avatars.githubusercontent.com/u/318361438?v=4&s=128",
        petitmeowCommits: 120,
        upstreamCommits: 6,
        totalCommits: 126,
        sources: ["petitmeow", "upstream"],
      },
      {
        // 恶意条目：非 GitHub 头像与 javascript: 主页，应被白名单拦截
        login: "evil-user",
        htmlUrl: "javascript:alert(1)",
        avatarUrl: "https://evil.example/avatar.png",
        petitmeowCommits: 1,
        upstreamCommits: 0,
        totalCommits: 1,
        sources: ["petitmeow"],
      },
    ],
  };

  it("renders paired <details> safely while blocking attribute XSS and summary HTML injection", () => {
    const md = [
      "<div align=\"center\">",
      "",
      "<img src=\"resource/resource/icon.png\" alt=\"PetitMeow\" width=\"180\" height=\"180\" />",
      "",
      "# 星布喵 (PetitMeow)",
      "",
      "</div>",
      "",
      "<details>",
      "<summary>展开任务表 <img src=x onerror=alert(1)></summary>",
      "",
      "| # | Task |",
      "| ---: | :--- |",
      "| 1 | `PetitStartApp` |",
      "",
      "</details>",
      "",
      "<details ontoggle=\"alert(9)\">",
      "<summary>Evil Attr</summary>",
      "body",
      "</details>",
      "",
      "<!-- CONTRIBUTORS:START -->",
      "<table><tr><td>raw-table-must-not-escape</td></tr></table>",
      "<!-- CONTRIBUTORS:END -->",
      "",
      "<a href=\"https://www.star-history.com/#huanxin886/PetitMeow&Date\">",
      " <picture>",
      "   <img alt=\"Star History Chart\" src=\"https://api.star-history.com/svg?repos=huanxin886/PetitMeow&type=Date\" />",
      " </picture>",
      "</a>",
    ].join("\n");

    const { html } = compileMarkdown(md, {
      sourceRelPath: "README.md",
      lang: "zh",
      pageUrl: "/docs/readme/",
      pageTitle: "README",
      contributors: sampleContributors,
    });

    assert.ok(html.includes('<details class="doc-details">'), "must render safe <details>");
    assert.ok(html.includes("<table><thead>"), "must render inner Markdown table");
    assert.equal(html.includes("<img src=x"), false, "summary HTML must be escaped");
    assert.equal(html.includes('ontoggle="alert(9)"'), false, "dangerous details attr must be escaped");
    assert.equal(html.includes("&lt;div align"), false, "top <div align=center> must be stripped");
    assert.equal(html.includes("&lt;picture"), false, "Star History <picture> must be converted");
    assert.ok(html.includes('src="/assets/icon.png"'), "icon.png must rewrite to /assets/icon.png");
    assert.ok(html.includes("contributors-grid"), "CONTRIBUTORS block must render avatar wall");
    assert.ok(html.includes("huanxin886"), "valid contributor must appear");
    assert.equal(html.includes("evil.example"), false, "non-GitHub avatar host must be rejected");
    assert.equal(html.includes("raw-table-must-not-escape"), false, "raw HTML table inside block must be replaced");
  });

  it("renders Contributors article and avatar wall with strict URL allowlist", () => {
    const wall = renderContributorsWallHtml(sampleContributors, { lang: "en" });
    assert.ok(wall.includes("https://avatars.githubusercontent.com/u/318361438"));
    assert.equal(wall.includes("evil-user"), false);

    const article = renderContributorsArticle({
      contributors: sampleContributors,
      lang: "zh",
      pageUrl: "/docs/contributors/",
      pageTitle: "贡献者名单",
    });
    assert.ok(article.toc.length >= 2);
    assert.ok(article.html.includes("contributors-stats"));
    assert.ok(article.html.includes("huanxin886"));
    assert.equal(article.html.includes("javascript:"), false);
  });

  it("handles $& / $` summary replacement tokens, nested <details>, and raw.githubusercontent.com relative images", () => {
    const md = [
      "<details>",
      "<summary>Cost $& $` $' $$1</summary>",
      "",
      "Outer paragraph.",
      "",
      "<details>",
      "<summary>Inner $& Detail</summary>",
      "",
      "Nested content.",
      "",
      "</details>",
      "",
      "</details>",
      "",
      "![Preview](docs/assets/demo.png)",
    ].join("\n");

    const { html } = compileMarkdown(md, {
      sourceRelPath: "README.md",
      lang: "en",
      pageUrl: "/en/docs/readme/",
      pageTitle: "README",
    });

    const detailsOpenCount = (html.match(/<details class="doc-details">/g) || []).length;
    assert.equal(detailsOpenCount, 2, "must render both outer and nested <details>");
    assert.equal(html.includes("PMDETAILS"), false, "must not leak placeholder tokens");
    assert.ok(html.includes("Cost $&amp; $` $&#39; $$1"), `summary dollar tokens corrupted: ${html}`);
    assert.ok(html.includes("Inner $&amp; Detail"), "nested summary dollar token must stay literal");
    assert.ok(html.includes("Nested content."), "nested <details> body must render");
    assert.ok(
      html.includes('src="https://raw.githubusercontent.com/huanxin886/PetitMeow/main/docs/assets/demo.png"'),
      "relative repo image must rewrite to raw.githubusercontent.com",
    );
    assert.equal(html.includes("/blob/main/docs/assets/demo.png"), false, "image must not point to /blob/main/");
    assert.ok(html.includes('decoding="async"'), "markdown images must include decoding=async");
  });
});

describe("site-data & repo hygiene regressions", () => {
  it("counts unknown upstream groups via countByGroup and falls back to humanizeId in English", () => {
    const mockMeta = {
      groups: [
        { name: "seasonal_event", label: "夏日庆典" },
        { name: "empty_group", label: "空分组" },
      ],
      tasks: [
        { name: "TaskA", group: ["seasonal_event"] },
        { name: "TaskB", group: ["seasonal_event"] },
      ],
    };

    const zhGroups = getFeatureGroups(mockMeta, "zh");
    const zhSeasonal = zhGroups.find((g) => g.id === "seasonal_event");
    assert.ok(zhSeasonal, "ZH must include unknown non-empty group");
    assert.equal(zhSeasonal.count, 2);
    assert.equal(zhSeasonal.title, "夏日庆典");
    assert.equal(zhGroups.some((g) => g.id === "empty_group"), false, "empty group must be omitted");

    const enGroups = getFeatureGroups(mockMeta, "en");
    const enSeasonal = enGroups.find((g) => g.id === "seasonal_event");
    assert.ok(enSeasonal, "EN must include unknown non-empty group");
    assert.equal(enSeasonal.count, 2);
    assert.equal(enSeasonal.title, "Seasonal Event");
    assert.equal(/[\u4e00-\u9fff]/.test(enSeasonal.title), false, "EN group title must not leak Chinese");
    assert.equal(/[\u4e00-\u9fff]/.test(enSeasonal.desc), false, "EN group desc must not leak Chinese");
  });

  it("keeps README.md free of hardcoded 32-hex Cloudflare Account IDs", async () => {
    const readme = await readFile(path.join(ROOT, "README.md"), "utf8");
    const hex32Matches = readme.match(/\b[a-f0-9]{32}\b/gi) || [];
    assert.deepEqual(hex32Matches, [], `README.md leaked 32-hex ID(s): ${hex32Matches.join(", ")}`);
    assert.ok(readme.includes("<your-cloudflare-account-id>"), "README.md must use placeholder account ID");
  });
});

describe("releases: dual-channel selection, pagination & fingerprint noise filtering", () => {
  const mkRelease = (tag, prerelease, publishedAt, extraAssets = []) => ({
    tag_name: tag,
    name: `PetitMeow ${tag}`,
    prerelease,
    draft: false,
    published_at: publishedAt,
    html_url: `https://github.com/huanxin886/PetitMeow/releases/tag/${tag}`,
    assets: [
      {
        name: `PetitMeow-${tag.replace(/^v/, "")}-arm64-v8a.apk`,
        browser_download_url: `https://github.com/huanxin886/PetitMeow/releases/download/${tag}/PetitMeow-${tag.replace(/^v/, "")}-arm64-v8a.apk`,
        size: 80000000,
        digest: `sha256:${"a".repeat(64)}`,
      },
      ...extraAssets,
    ],
  });

  it("tracks latestStable and latestPrerelease separately and ignores star/fetchedAt noise in fingerprint", () => {
    const rawList = [
      mkRelease("v0.3.5-beta.2", true, "2026-12-13T05:59:39Z"),
      mkRelease("v0.3.4", false, "2026-12-11T00:06:50Z", [
        {
          name: "PetitMeow-0.3.4-universal.apk",
          browser_download_url:
            "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-universal.apk",
          size: 110000000,
          digest: `sha256:${"b".repeat(64)}`,
        },
        {
          name: "PetitMeow-0.3.4-x86_64.apk",
          browser_download_url:
            "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.4/PetitMeow-0.3.4-x86_64.apk",
          size: 90000000,
          digest: `sha256:${"c".repeat(64)}`,
        },
      ]),
    ];

    const snap1 = normalizeReleases(rawList, { stargazers_count: 15, forks_count: 2 });
    const snap2 = normalizeReleases(rawList, { stargazers_count: 999, forks_count: 88 });
    snap2.fetchedAt = "2099-01-01T00:00:00.000Z";

    assert.equal(snap1.latest.tag, "v0.3.4");
    assert.equal(snap1.latestStable.tag, "v0.3.4");
    assert.equal(snap1.latestPrerelease.tag, "v0.3.5-beta.2");
    assert.equal(snap1.latest.apkUniversal.name, "PetitMeow-0.3.4-universal.apk");
    assert.equal(snap1.latest.apkX86_64.name, "PetitMeow-0.3.4-x86_64.apk");

    // 仅 Star/Fork/时间变化时 releasesFingerprint 必须完全一致
    assert.equal(
      computeReleasesFingerprint(snap1),
      computeReleasesFingerprint(snap2),
      "releasesFingerprint must ignore stars, forks, and fetchedAt",
    );

    // 预发布版本号升级必须改变 releasesFingerprint
    const rawListBumped = [
      mkRelease("v0.3.5-beta.3", true, "2026-12-14T06:00:00Z"),
      rawList[1],
    ];
    const snap3 = normalizeReleases(rawListBumped, { stargazers_count: 15 });
    assert.notEqual(
      computeReleasesFingerprint(snap1),
      computeReleasesFingerprint(snap3),
      "prerelease bump must change releasesFingerprint",
    );
  });

  it("paginates past 30 prereleases and falls back to /releases/latest to find stable", async () => {
    const page1 = Array.from({ length: 30 }, (_, idx) =>
      mkRelease(`v0.3.5-preview.${idx}`, true, `2026-12-14T00:${String(idx).padStart(2, "0")}:00Z`),
    );
    const stableFallback = mkRelease("v0.3.4", false, "2026-12-11T00:06:50Z");

    const calledUrls = [];
    const mockFetch = async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes("page=1")) {
        return new Response(JSON.stringify(page1), { status: 200 });
      }
      if (String(url).includes("page=2")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (String(url).endsWith("/releases/latest")) {
        return new Response(JSON.stringify(stableFallback), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    };

    const list = await fetchPaginatedReleases({}, mockFetch);
    const norm = normalizeReleases(list, null);
    assert.equal(norm.latestStable.tag, "v0.3.4");
    assert.equal(norm.latestPrerelease.tag, "v0.3.5-preview.0");
    assert.ok(calledUrls.some((u) => u.endsWith("/releases/latest")));
  });

  it("parses all 3 ABI APKs, pi.zip / pi-nomodels.zip & checksums, and hides older prereleases once stable ships", () => {
    const pickedAlt = pickReleaseAssets([
      {
        name: "PetitMeow-0.4.0-arm64-v8a.apk",
        browser_download_url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.4.0/PetitMeow-0.4.0-arm64-v8a.apk",
        size: 120000000,
      },
      {
        name: "PetitMeow-0.4.0-x86_64.apk",
        browser_download_url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.4.0/PetitMeow-0.4.0-x86_64.apk",
        size: 125000000,
      },
      {
        name: "PetitMeow-0.4.0.apk",
        browser_download_url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.4.0/PetitMeow-0.4.0.apk",
        size: 150000000,
      },
      {
        name: "pi.zip",
        browser_download_url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.4.0/pi.zip",
        size: 85000000,
      },
      {
        name: "pi-nomodels.zip",
        browser_download_url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.4.0/pi-nomodels.zip",
        size: 1700000,
      },
      {
        name: "checksums.txt",
        browser_download_url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.4.0/checksums.txt",
        size: 400,
      },
    ]);
    assert.equal(pickedAlt.apk?.name, "PetitMeow-0.4.0-arm64-v8a.apk");
    assert.equal(pickedAlt.apkX86_64?.name, "PetitMeow-0.4.0-x86_64.apk");
    assert.equal(pickedAlt.apkUniversal?.name, "PetitMeow-0.4.0.apk");
    assert.equal(pickedAlt.resourceFull?.name, "pi.zip");
    assert.equal(pickedAlt.resourceLite?.name, "pi-nomodels.zip");
    assert.ok(pickedAlt.shaSumsUrl?.endsWith("/checksums.txt"));

    // 正式版 v0.3.5 发布时间晚于 v0.3.5-beta.2 时，不应把旧 beta 标为 latestPrerelease
    const newerStable = normalizeReleases(
      [
        mkRelease("v0.3.5", false, "2026-12-14T14:21:44Z"),
        mkRelease("v0.3.5-beta.2", true, "2026-12-13T05:59:39Z"),
      ],
      null,
    );
    assert.equal(newerStable.latest.tag, "v0.3.5");
    assert.equal(newerStable.latestStable.tag, "v0.3.5");
    assert.equal(newerStable.latestPrerelease, null);
  });
});

describe("download template: bilingual 3-ABI guide rendering & XSS protection", () => {
  it("renders all 3 ABI cards, 32-bit notice, hardware tiers, channels & FAQ in both zh and en", () => {
    const sampleRelease = {
      stars: 44,
      latest: {
        tag: "v0.3.5",
        name: "PetitMeow v0.3.5",
        prerelease: false,
        publishedAt: "2026-12-14T14:21:44Z",
        htmlUrl: "https://github.com/huanxin886/PetitMeow/releases/tag/v0.3.5",
        apk: {
          name: "PetitMeow-0.3.5-arm64-v8a.apk",
          url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5/PetitMeow-0.3.5-arm64-v8a.apk",
          size: 126088122,
          sha256: "e".repeat(64),
        },
        apkX86_64: {
          name: "PetitMeow-0.3.5-x86_64.apk",
          url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5/PetitMeow-0.3.5-x86_64.apk",
          size: 129543863,
          sha256: "c".repeat(64),
        },
        apkUniversal: {
          name: "PetitMeow-0.3.5-universal.apk",
          url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5/PetitMeow-0.3.5-universal.apk",
          size: 152380360,
          sha256: "7".repeat(64),
        },
        resourceFull: {
          name: "petitmeow-resource-v0.3.5-beta.2.zip",
          url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5/petitmeow-resource-v0.3.5-beta.2.zip",
          size: 88622583,
        },
        resourceLite: {
          name: "petitmeow-resource-v0.3.5-beta.2-lite.zip",
          url: "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5/petitmeow-resource-v0.3.5-beta.2-lite.zip",
          size: 1797945,
        },
        shaSumsUrl: "https://github.com/huanxin886/PetitMeow/releases/download/v0.3.5/SHA256SUMS.txt",
      },
      latestPrerelease: null,
      history: [],
    };

    for (const lang of ["zh", "en"]) {
      const html = renderDownloadPage({ lang, release: sampleRelease });
      assert.ok(html.includes("PetitMeow-0.3.5-arm64-v8a.apk"), `${lang} missing arm64 APK`);
      assert.ok(html.includes("PetitMeow-0.3.5-x86_64.apk"), `${lang} missing x86_64 APK`);
      assert.ok(html.includes("PetitMeow-0.3.5-universal.apk"), `${lang} missing universal APK`);
      assert.ok(html.includes("armeabi-v7a"), `${lang} missing 32-bit unsupported note`);
      assert.ok(html.includes("INSTALL_FAILED_NO_MATCHING_ABIS"), `${lang} missing ABI error FAQ`);
      assert.ok(html.includes("e".repeat(64)), `${lang} missing arm64 sha256`);
      assert.ok(html.includes("c".repeat(64)), `${lang} missing x86_64 sha256`);
      assert.ok(html.includes("7".repeat(64)), `${lang} missing universal sha256`);
    }
  });
});

describe("check-upstream-sync: decision matrix & live state fetching", () => {
  const baseState = {
    upstreamCommit: "1".repeat(40),
    docsFingerprint: "a".repeat(64),
    trackedFileCount: 30,
    manifestVersion: "0.3.5-beta.2",
    latestStableTag: "v0.3.4",
    latestPrereleaseTag: "v0.3.5-beta.2",
    releasesFingerprint: "b".repeat(64),
    websiteCommit: "2".repeat(40),
  };

  it("skips when docs and releases fingerprints match (e.g. only Stars/time changed)", () => {
    const decision = evaluateSyncDecision({
      eventName: "schedule",
      forceDeploy: false,
      currentState: baseState,
      liveResult: { status: 200, state: { ...baseState }, error: null },
      websiteCommit: baseState.websiteCommit,
    });
    assert.equal(decision.shouldBuild, false);
    assert.equal(decision.shouldDeploy, false);
    assert.equal(decision.reason, "up_to_date");
  });

  it("triggers build & deploy when docsFingerprint changes", () => {
    const decision = evaluateSyncDecision({
      eventName: "schedule",
      currentState: { ...baseState, docsFingerprint: "f".repeat(64) },
      liveResult: { status: 200, state: { ...baseState }, error: null },
      websiteCommit: baseState.websiteCommit,
    });
    assert.equal(decision.shouldBuild, true);
    assert.equal(decision.shouldDeploy, true);
    assert.equal(decision.docsChanged, true);
    assert.equal(decision.releaseChanged, false);
    assert.equal(decision.reason, "docs_updated");
  });

  it("triggers build & deploy when releasesFingerprint changes (new stable or prerelease tag)", () => {
    const decision = evaluateSyncDecision({
      eventName: "schedule",
      currentState: {
        ...baseState,
        latestPrereleaseTag: "v0.3.5-beta.3",
        releasesFingerprint: "e".repeat(64),
      },
      liveResult: { status: 200, state: { ...baseState }, error: null },
      websiteCommit: baseState.websiteCommit,
    });
    assert.equal(decision.shouldBuild, true);
    assert.equal(decision.shouldDeploy, true);
    assert.equal(decision.docsChanged, false);
    assert.equal(decision.releaseChanged, true);
    assert.equal(decision.reason, "releases_updated");
  });

  it("triggers initial sync when remote /sync-state.json returns 404", () => {
    const decision = evaluateSyncDecision({
      eventName: "schedule",
      currentState: baseState,
      liveResult: { status: 404, state: null, error: null },
      websiteCommit: baseState.websiteCommit,
    });
    assert.equal(decision.shouldBuild, true);
    assert.equal(decision.shouldDeploy, true);
    assert.equal(decision.reason, "initial_sync_missing_live_state");
  });

  it("skips conservatively on transient 503 unless failOpen or forceDeploy is enabled", () => {
    const skipped = evaluateSyncDecision({
      eventName: "schedule",
      currentState: baseState,
      liveResult: { status: 503, state: null, error: "http_503" },
      websiteCommit: baseState.websiteCommit,
    });
    assert.equal(skipped.shouldBuild, false);
    assert.equal(skipped.reason, "live_state_unreachable_skip");

    const forced = evaluateSyncDecision({
      eventName: "workflow_dispatch",
      forceDeploy: true,
      currentState: baseState,
      liveResult: { status: 503, state: null, error: "http_503" },
      websiteCommit: baseState.websiteCommit,
    });
    assert.equal(forced.shouldBuild, true);
    assert.equal(forced.shouldDeploy, true);
    assert.equal(forced.reason, "force_deploy");

    const pr = evaluateSyncDecision({
      eventName: "pull_request",
      currentState: baseState,
      liveResult: { status: 200, state: { ...baseState }, error: null },
    });
    assert.equal(pr.shouldBuild, true);
    assert.equal(pr.shouldDeploy, false);
  });

  it("validates live state JSON schema, fetches 404/200 cleanly, and formats CI outputs", async () => {
    assert.equal(parseLiveSyncState({ docsFingerprint: "not-a-hash" }), null);

    let calls = 0;
    const res404 = await fetchLiveSyncState("https://petitmeow.cn/sync-state.json", {
      retries: 2,
      fetchImpl: async () => {
        calls++;
        return new Response("Not Found", { status: 404 });
      },
    });
    assert.equal(res404.status, 404);
    assert.equal(calls, 1, "404 must not trigger retries");

    const res200 = await fetchLiveSyncState("https://petitmeow.cn/sync-state.json", {
      runId: "42",
      fetchImpl: async (url) => {
        assert.ok(String(url).includes("nocache=42"));
        return new Response(JSON.stringify(baseState), { status: 200 });
      },
    });
    assert.equal(res200.status, 200);
    assert.equal(res200.state.docsFingerprint, baseState.docsFingerprint);

    const decision = evaluateSyncDecision({
      eventName: "schedule",
      currentState: baseState,
      liveResult: res200,
      websiteCommit: baseState.websiteCommit,
    });
    const out = formatGithubOutputs(decision, baseState);
    assert.ok(out.includes("should_build=false"));
    assert.ok(out.includes("should_deploy=false"));
    const md = buildStepSummaryMarkdown({
      eventName: "schedule",
      currentState: baseState,
      liveResult: res200,
      decision,
    });
    assert.ok(md.includes("SKIPPED (UP TO DATE)"));
  });

  it("keeps deploy.yml sparse-checkout strictly aligned with TRACKED_UPSTREAM_PATHS and schedules hourly sync", async () => {
    const yml = await readFile(path.join(ROOT, ".github", "workflows", "deploy.yml"), "utf8");
    assert.ok(yml.includes('cron: "17 * * * *"'), "deploy.yml must check upstream hourly");
    const blocks = [...yml.matchAll(/sparse-checkout:\s*\|\r?\n((?:[ \t]+[^\r\n]+\r?\n?)+)/g)];
    assert.equal(blocks.length, 2, "deploy.yml must have sparse-checkout in both check-upstream and build-and-verify");
    for (const m of blocks) {
      const paths = m[1]
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      assert.deepEqual(paths, TRACKED_UPSTREAM_PATHS);
    }
  });
});

describe("P1: independent changelog, full-text search, reference/troubleshooting & CN download mirrors", () => {
  it("folds changelog past latest 5 releases into minor-series <details> with clean version TOC", () => {
    const versions = [
      ["0.4.13", "2027-01-01"],
      ["0.4.12", "2026-12-30"],
      ["0.4.11", "2026-12-30"],
      ["0.4.10", "2026-12-29"],
      ["0.4.9", "2026-12-28"],
      ["0.4.8", "2026-12-27"],
      ["0.3.11", "2026-12-23"],
      ["0.2.0", "2026-12-06"],
      ["0.1.0", "2026-12-06"],
    ];
    const md = [
      "# 更新日志",
      "",
      "> 版本说明。",
      "",
      ...versions.flatMap(([v, d]) => [
        `## [${v}] - ${d}`,
        "",
        "### 新增",
        `- Release ${v} feature entry`,
        "",
        "### 修复",
        `- Release ${v} bugfix entry`,
        "",
      ]),
    ].join("\n");

    const parsed = parseChangelogMarkdown(md);
    assert.equal(parsed.releases.length, 9);
    assert.equal(parsed.releases[0].id, "v0-4-13");

    const compiled = compileChangelogArticle(md, { lang: "zh", pageUrl: "/docs/changelog/", pageTitle: "更新日志" });
    assert.equal(compiled.expandedCount, 5);
    assert.equal(compiled.archiveGroupCount, 4);
    assert.equal(compiled.toc.length, 9);
    assert.deepEqual(
      compiled.toc.map((x) => x.id),
      [
        "v0-4-13",
        "v0-4-12",
        "v0-4-11",
        "v0-4-10",
        "v0-4-9",
        "series-v0-4-x",
        "series-v0-3-x",
        "series-v0-2-x",
        "series-v0-1-x",
      ],
    );
    assert.ok(compiled.html.includes('id="v0-3-11"'), "archived release must preserve deep-link version anchor");
    assert.equal(compiled.searchEntries.length, 9);
    assert.ok(compiled.searchEntries.every((e) => e.k === "changelog"));
  });

  it("indexes full-text paragraphs, code blocks & GFM alerts without 220-char truncation while preserving -- slugger", () => {
    const longPara = "A".repeat(480) + " unique-tail-marker";
    const md = [
      "## Main Interface & Task Queue",
      "",
      longPara,
      "",
      "```bash",
      "./gradlew :app:testDebugUnitTest --tests get_task_status",
      "```",
      "",
      "> [!WARNING]",
      "> Android 13+ must enable 受限设置 before Accessibility.",
    ].join("\n");

    const compiled = compileMarkdown(md, {
      sourceRelPath: "docs/zh/user/manual.md",
      lang: "zh",
      pageUrl: "/docs/manual/",
      pageTitle: "用户手册",
    });

    assert.equal(compiled.toc[0]?.id, "main-interface--task-queue");
    assert.equal(compiled.searchEntries.length, 1);
    const body = compiled.searchEntries[0].b;
    assert.ok(body.length > 480, "body must not be truncated at 220 chars");
    assert.ok(body.includes("unique-tail-marker"), "tail of long paragraph must be indexed");
    assert.ok(body.includes("gradlew"), "fenced code block must be indexed");
    assert.ok(body.includes("get_task_status"), "MCP tool inside code block must be indexed");
    assert.ok(body.includes("受限设置"), "GFM alert content must be indexed");
    assert.equal(body.includes("[!WARNING]"), false, "GFM alert marker tag should be stripped from body");
  });

  it("loads help_index.json gracefully when present and falls back cleanly when absent", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "pm-help-idx-"));
    try {
      await mkdir(path.join(tmp, "docs", "zh", "user"), { recursive: true });
      await mkdir(path.join(tmp, "resource", "resource", "data"), { recursive: true });
      await writeFile(path.join(tmp, "docs", "zh", "user", "manual.md"), "# Manual\n", "utf8");
      await writeFile(
        path.join(tmp, "resource", "interface.json"),
        JSON.stringify({
          version: "0.4.13",
          global_option: ["Game_ClientServer"],
          group: [{ name: "periodic", label: "自动钓鱼", description: "钓鱼分组" }],
          task: [
            {
              name: "PetitSixPondFishing",
              label: "双排六池钓鱼",
              group: ["periodic"],
              maturity: "new",
              description: "六池连钓测试",
              option: ["SixPond_Mode"],
            },
          ],
          option: {
            Game_ClientServer: {
              type: "select",
              label: "服务器",
              description: "选择客户端渠道",
              default_case: "official",
              cases: [{ name: "official", label: "官服" }],
            },
            SixPond_Mode: {
              type: "switch",
              label: "极速抛竿",
              description: "开启极速抛竿",
              default_case: "off",
              cases: [
                { name: "on", label: "开启" },
                { name: "off", label: "关闭" },
              ],
            },
          },
          preset: [],
        }),
        "utf8",
      );
      await writeFile(
        path.join(tmp, "resource", "manifest.json"),
        JSON.stringify({ version: "0.4.13", mcp: { tools: 68, resources: 6 }, models: [] }),
        "utf8",
      );

      // 无 help_index.json 时平滑回退
      const metaFallback = await loadUpstreamMeta(tmp);
      assert.equal(metaFallback.helpIndex.available, false);
      assert.deepEqual(metaFallback.helpIndex.errors, []);
      assert.equal(metaFallback.mcpToolCount, 68);
      assert.equal(metaFallback.tasks[0].maturity, "new");
      assert.ok(metaFallback.options.SixPond_Mode);

      const trFallbackHtml = renderTroubleshootingPage({
        lang: "zh",
        doc: { slug: "troubleshooting", group: "user", zhTitle: "错误码排障中心", enTitle: "Error Code Troubleshooting", zhDesc: "d", enDesc: "d" },
        meta: metaFallback,
      });
      assert.ok(trFallbackHtml.includes('id="symptom-abi-mismatch"'));

      // 存在 help_index.json 时完整渲染确定性 #err-* 锚点
      await writeFile(
        path.join(tmp, "resource", "resource", "data", "help_index.json"),
        JSON.stringify({
          schema_version: 1,
          version: "0.4.13",
          counts: { errors: 1, observability_errors: 1 },
          errors: [
            {
              code: "GUARD_TOOL_BROKEN",
              domain: "runtime",
              source: "ObservabilityErrorCode",
              severity: "warn",
              actionType: "JUMP_TASK_OPTIONS",
              docSlug: "troubleshooting",
              zh: {
                title: "工具耐久耗尽保护停机",
                hint: "鱼竿已损坏且无备用工具。",
                nextActionLabel: "检查任务修理选项",
                cause: "耐久归零主动停机。",
                steps: ["补充备用工具。", "开启自动修理后重试。"],
              },
              en: {
                title: "Tool Durability Guard Stop",
                hint: "Rod broke with no spare.",
                nextActionLabel: "Check repair options",
                cause: "Stopped to avoid empty swings.",
                steps: ["Restock spare tool.", "Enable auto repair."],
              },
            },
          ],
        }),
        "utf8",
      );

      const metaFull = await loadUpstreamMeta(tmp);
      assert.equal(metaFull.helpIndex.available, true);
      assert.equal(metaFull.helpIndex.errors.length, 1);

      const refHtml = renderReferencePage({
        lang: "zh",
        doc: { slug: "reference", group: "user", zhTitle: "任务与参数速查", enTitle: "Reference", zhDesc: "d", enDesc: "d" },
        meta: metaFull,
      });
      assert.ok(refHtml.includes('id="task-PetitSixPondFishing"'));
      assert.ok(refHtml.includes('id="opt-SixPond_Mode"'));
      assert.ok(refHtml.includes('id="opt-Game_ClientServer"'));

      const trFullHtml = renderTroubleshootingPage({
        lang: "zh",
        doc: { slug: "troubleshooting", group: "user", zhTitle: "错误码排障中心", enTitle: "Troubleshooting", zhDesc: "d", enDesc: "d" },
        meta: metaFull,
      });
      assert.ok(trFullHtml.includes('id="err-GUARD_TOOL_BROKEN"'));
      assert.ok(trFullHtml.includes("工具耐久耗尽保护停机"));
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });

  it("wraps CN release asset links via gh-proxy.com, preserves data-raw-href, and validates /dl/ proxy strictly", async () => {
    const rawApk = "https://github.com/huanxin886/PetitMeow/releases/download/v0.4.13/PetitMeow-0.4.13-arm64-v8a.apk";
    assert.equal(wrapReleaseDownloadUrl(rawApk, "gh-proxy"), `https://gh-proxy.com/${rawApk}`);
    assert.equal(wrapReleaseDownloadUrl(rawApk, "ghproxy-net"), `https://ghproxy.net/${rawApk}`);
    assert.equal(wrapReleaseDownloadUrl(rawApk, "worker"), "/dl/v0.4.13/PetitMeow-0.4.13-arm64-v8a.apk");
    assert.equal(wrapReleaseDownloadUrl(rawApk, "direct"), rawApk);
    assert.equal(
      wrapReleaseDownloadUrl("https://github.com/huanxin886/PetitMeow/releases", "gh-proxy"),
      "https://github.com/huanxin886/PetitMeow/releases",
    );

    const parsedValid = parseReleaseDownloadProxyPath("/dl/v0.4.13/PetitMeow-0.4.13-arm64-v8a.apk");
    assert.equal(parsedValid?.upstreamUrl, rawApk);
    assert.equal(parseReleaseDownloadProxyPath("/dl/./repo.apk"), null);
    assert.equal(parseReleaseDownloadProxyPath("/dl/v0.4.13/."), null);
    assert.equal(parseReleaseDownloadProxyPath("/dl/../other/repo.apk"), null);
    assert.equal(parseReleaseDownloadProxyPath("/dl/v0.4.13/sub/file.apk"), null);
    assert.equal(parseReleaseDownloadProxyPath("/dl/v0.4.13/%2e%2e.apk"), null);

    const sampleRelease = {
      stars: 50,
      latest: {
        tag: "v0.4.13",
        publishedAt: "2027-01-01T00:00:00Z",
        htmlUrl: "https://github.com/huanxin886/PetitMeow/releases/tag/v0.4.13",
        apk: { name: "PetitMeow-0.4.13-arm64-v8a.apk", url: rawApk, size: 95000000 },
      },
      history: [],
    };
    const zhHome = renderHomePage({ lang: "zh", release: sampleRelease });
    const enHome = renderHomePage({ lang: "en", release: sampleRelease });
    assert.ok(zhHome.includes(`href="https://gh-proxy.com/${rawApk}"`));
    assert.ok(zhHome.includes(`data-raw-href="${rawApk}"`));
    assert.ok(enHome.includes(`href="${rawApk}"`));
    assert.ok(enHome.includes(`data-raw-href="${rawApk}"`));

    // 验证 Worker /dl/ 路由：非法路径返回 400、416 透传 Content-Range 且取消未读流、Range 校验与超时返回 504
    const mockEnv = { ASSETS: { async fetch() { return new Response("ok"); } } };
    const mockCtx = { waitUntil() {} };
    for (const badUrl of [
      "https://petitmeow.cn/dl/v0.4.13/%2e%2e/secret",
      "https://petitmeow.cn/dl/v0.4.13/sub/file.apk",
      "https://petitmeow.cn/dl/only-tag",
    ]) {
      const badRes = await workerModule.fetch(new Request(badUrl), mockEnv, mockCtx);
      assert.equal(badRes.status, 400, `Expected 400 for ${badUrl}`);
    }

    const origFetch = globalThis.fetch;
    try {
      let seenRange = null;
      let canceled416 = false;
      globalThis.fetch = async (_url, init) => {
        seenRange = init?.headers?.get?.("Range") ?? null;
        return {
          ok: false,
          status: 416,
          headers: new Headers({ "Content-Range": "bytes */95000000" }),
          body: {
            async cancel() {
              canceled416 = true;
            },
          },
        };
      };
      const res416 = await workerModule.fetch(
        new Request("https://petitmeow.cn/dl/v0.4.13/PetitMeow-0.4.13-arm64-v8a.apk", {
          headers: { Range: "bytes=999999999-" },
        }),
        mockEnv,
        mockCtx,
      );
      assert.equal(res416.status, 416, "416 Range Not Satisfiable must pass through");
      assert.equal(res416.headers.get("content-range"), "bytes */95000000");
      assert.equal(res416.headers.get("cache-control"), "no-store");
      assert.equal(seenRange, "bytes=999999999-");
      assert.equal(canceled416, true, "416 error branch must cancel unread upstream body");

      // 非法 Range 头不得透传到上游
      let seenInvalidRange = "unset";
      globalThis.fetch = async (_url, init) => {
        seenInvalidRange = init?.headers?.get?.("Range") ?? null;
        return new Response("ok-stream", { status: 200 });
      };
      const resBadRange = await workerModule.fetch(
        new Request("https://petitmeow.cn/dl/v0.4.13/PetitMeow-0.4.13-arm64-v8a.apk", {
          headers: { Range: "items=0-5; evil=1" },
        }),
        mockEnv,
        mockCtx,
      );
      assert.equal(resBadRange.status, 200);
      assert.equal(seenInvalidRange, null, "Malformed Range header must not be forwarded upstream");

      // 响应头阶段 AbortError 超时必须返回 504 + no-store
      globalThis.fetch = async () => {
        const err = new Error("aborted");
        err.name = "AbortError";
        throw err;
      };
      const res504 = await workerModule.fetch(
        new Request("https://petitmeow.cn/dl/v0.4.13/PetitMeow-0.4.13-arm64-v8a.apk"),
        mockEnv,
        mockCtx,
      );
      assert.equal(res504.status, 504);
      assert.equal(res504.headers.get("cache-control"), "no-store");
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("ranks exact ID search hits strictly above partial substring ID matches in real core-ui.js", async () => {
    const coreUiCode = await readFile(path.join(ROOT, "src", "js", "core-ui.js"), "utf8");
    const fakeDocument = {
      documentElement: { dataset: { lang: "zh", theme: "light" }, clientWidth: 1280, classList: { add() {}, remove() {} } },
      body: { style: {} },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
      getElementById: () => null,
    };
    const fakeWindow = {
      innerWidth: 1280,
      location: { hash: "", origin: "https://petitmeow.cn", pathname: "/" },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      addEventListener() {},
      setTimeout,
      clearTimeout,
    };
    const ctx = vm.createContext({
      window: fakeWindow,
      document: fakeDocument,
      getComputedStyle: () => ({ scrollbarGutter: "" }),
      localStorage: { getItem: () => null, setItem() {} },
      requestAnimationFrame: () => 0,
      URL,
      Set,
      Array,
      Number,
      String,
      Boolean,
      Math,
    });
    vm.runInContext(coreUiCode, ctx);

    const { normalizeSearchItem, rankSearchItems } = fakeWindow.__PM__;
    assert.equal(typeof rankSearchItems, "function");

    const sampleEntries = [
      {
        id: "Fishing_CustomStopLimits",
        t: "自定义停止上限 (Fishing_CustomStopLimits)",
        p: "任务与参数速查",
        u: "/docs/reference/#opt-Fishing_CustomStopLimits",
        k: "option",
        b: "配合 Fishing_CustomStop 使用，超过上限自动停止钓鱼 Fishing_CustomStop Fishing_CustomStop。",
        kw: "diaoyu Fishing_CustomStop",
      },
      {
        id: "Fishing_CustomStop",
        t: "自定义停止条件 (Fishing_CustomStop)",
        p: "任务与参数速查",
        u: "/docs/reference/#opt-Fishing_CustomStop",
        k: "option",
        b: "按数量或时长控制自动停止。",
      },
      {
        id: "Fishing_RadiantScreenshotMode",
        t: "炫彩截图模式 (Fishing_RadiantScreenshotMode)",
        p: "任务与参数速查",
        u: "/docs/reference/#opt-Fishing_RadiantScreenshotMode",
        k: "option",
        b: "配合 Fishing_RadiantScreenshot 调整炫彩截图保存策略。",
      },
      {
        id: "Fishing_RadiantScreenshot",
        t: "炫彩渔获自动截图 (Fishing_RadiantScreenshot)",
        p: "任务与参数速查",
        u: "/docs/reference/#opt-Fishing_RadiantScreenshot",
        k: "option",
        b: "钓到炫彩鱼自动截存。",
      },
    ].map(normalizeSearchItem);

    const resStop = rankSearchItems(sampleEntries, "Fishing_CustomStop", "all");
    assert.equal(resStop[0]?.item.id, "Fishing_CustomStop", "Exact ID Fishing_CustomStop must rank #1");

    const resRadiant = rankSearchItems(sampleEntries, "Fishing_RadiantScreenshot", "all");
    assert.equal(resRadiant[0]?.item.id, "Fishing_RadiantScreenshot", "Exact ID Fishing_RadiantScreenshot must rank #1");
  });
});

describe("P2: static Mermaid SVG, lexical code highlighter, native README badges & self-hosted avatars", () => {
  it("renders flowchart TD/LR with subgraphs, edge labels, dashed arrows, subgraph targets & XSS escaping, and falls back gracefully on unsupported types", () => {
    const diagramTd = [
      "flowchart TD",
      '    subgraph SSOT["Compile-Time Source"]',
      '        A["config/src (a -> b)"] -->|"build_script.py"| B["interface.json"]',
      "    end",
      '    Core[":core"] -.->|"opt-in <script>alert(1)</script>"| Tele["telemetry"]',
      "    B --> Core",
      "    Agent --> SSOT",
    ].join("\n");

    const rendered = renderMermaidSvg(diagramTd, { diagramId: "test-1", ariaLabel: "Flow" });
    assert.ok(rendered, "valid flowchart TD must render SVG");
    assert.ok(rendered.svgHtml.includes('<svg class="mermaid-svg"'));
    assert.ok(rendered.svgHtml.includes("Compile-Time Source"));
    assert.ok(rendered.svgHtml.includes("config/src (a -&gt; b)"));
    assert.ok(rendered.svgHtml.includes("mermaid-svg__edge--dashed"));
    assert.equal(rendered.svgHtml.includes("<script>"), false, "Mermaid labels must escape XML/HTML");
    assert.ok(rendered.plainText.includes("Compile-Time Source"));
    assert.ok(rendered.plainText.includes("interface.json"));

    const diagramLr = [
      "flowchart LR",
      '    PR["pull_request -> main"] --> Gate["pr-check.yml"] --> Check["build"]',
      '    HF["Manual"] --> Hotfix["hotfix.yml"]',
    ].join("\n");
    const renderedLr = renderMermaidSvg(diagramLr, { diagramId: "test-2" });
    assert.ok(renderedLr && renderedLr.svgHtml.includes("pr-check.yml"));
    assert.ok(renderedLr.svgHtml.includes("hotfix.yml"));

    // 未知图表类型必须返回 null，交由 compileMarkdown 安全回退为代码块
    assert.equal(renderMermaidSvg("sequenceDiagram\n  Alice->>Bob: Hi"), null);

    const { html: fallbackHtml } = compileMarkdown("```mermaid\nsequenceDiagram\n  Alice->>Bob: Hi\n```", {
      lang: "en",
      pageUrl: "/en/docs/test/",
    });
    assert.ok(fallbackHtml.includes('class="language-mermaid"'));
    assert.equal(fallbackHtml.includes("<svg class=\"mermaid-svg\""), false);
  });

  it("highlights target languages with .tok-* classes, escapes HTML safely, and preserves exact plain text for copy button", () => {
    const samples = [
      ["bash", '# run tests\nexport MODE="fast"\nif [ $MODE = "fast" ]; then\n  echo "ok" && npm test\nfi'],
      ["powershell", '$env:PETITMEOW_SOURCE_DIR = "D:\\Work"\nGet-FileHash .\\app.apk -Algorithm SHA256 # check 256'],
      ["json", '{"version": "0.4.13", "count": 63, "enabled": true}'],
      ["yaml", "name: Deploy\non:\n  push:\n    branches: [main]\n  retries: 3 # max"],
      ["kotlin", '/* header */\nfun loadConfig(count: Int = 42): Boolean {\n  val tag = "<script>x</script>"\n  return count > 0\n}'],
      ["cpp", '#include <vector>\n// fast match\nint match(int n) { return n + 0x10; }'],
      ["ts", 'const fn = async (x: number) => {\n  return compute(x, "hi");\n};'],
      ["python", 'def greet(name):\n    # hello\n    return f"hi {name}" if name else None'],
    ];

    for (const [lang, raw] of samples) {
      const highlighted = highlightCode(raw, lang);
      assert.ok(highlighted.includes('class="tok-kw"'), `${lang} should emit .tok-kw`);
      assert.equal(highlighted.includes("<script>"), false, `${lang} must escape raw HTML`);
      const roundTripped = decodeHtmlEntities(highlighted.replace(/<[^>]+>/g, ""));
      assert.equal(roundTripped, raw, `${lang} highlighted HTML textContent must equal raw code verbatim`);
    }
  });

  it("replaces shields.io badges & Star History with zero-external-image HTML capsules and preserves target hrefs", () => {
    const md = [
      "[![版本](https://img.shields.io/github/v/release/huanxin886/PetitMeow?include_prereleases&label=release&color=2f7d57)](https://github.com/huanxin886/PetitMeow/releases)",
      "[![Mirror酱高速下载](https://img.shields.io/badge/Mirror%E9%85%B1-%E9%AB%98%E9%80%9F%E4%B8%8B%E8%BD%BD-3b82f6)](https://mirrorchyan.com/zh/projects?rid=PetitMeow)",
      "[![Stars](https://img.shields.io/github/stars/huanxin886/PetitMeow?color=d6a24a)](https://github.com/huanxin886/PetitMeow/stargazers)",
      "[![许可](https://img.shields.io/badge/license-AGPL--3.0--only-54665e)](LICENSE)",
      "",
      '<a href="https://www.star-history.com/#huanxin886/PetitMeow&Date">',
      " <picture>",
      '   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=huanxin886/PetitMeow&type=Date" />',
      " </picture>",
      "</a>",
    ].join("\n");

    const { html } = compileMarkdown(md, {
      sourceRelPath: "README.md",
      lang: "zh",
      pageUrl: "/docs/readme/",
      release: { stars: 128, latest: { tag: "v0.4.13" } },
      meta: { version: "0.4.13" },
    });

    assert.equal(/<img\b[^>]*src=["']https?:\/\//i.test(html), false, "README badges & Star History must emit 0 external <img>");
    assert.ok(html.includes('class="readme-badge-link"'));
    assert.ok(html.includes("v0.4.13"));
    assert.ok(html.includes("Mirror酱"));
    assert.ok(html.includes("AGPL-3.0-only"));
    assert.ok(html.includes("★ 128"));
    assert.ok(html.includes('class="readme-star-card"'));
    assert.ok(html.includes('href="https://www.star-history.com/#huanxin886/PetitMeow&amp;Date"'));
  });

  it("localizes contributor avatars to hashed WebP with cache reuse and deterministic offline SVG fallback", async () => {
    const svg = generateInitialsAvatarSvg("huanxin886");
    assert.ok(svg.startsWith("<svg ") && svg.includes(">HU<"));

    const tmp = await mkdtemp(path.join(os.tmpdir(), "pm-avatars-test-"));
    try {
      const distDir = path.join(tmp, "dist");
      const cacheDir = path.join(tmp, "cache");
      const contributors = {
        list: [
          {
            login: "huanxin886",
            avatarUrl: "https://avatars.githubusercontent.com/u/318361438?v=4&s=128",
          },
          {
            login: "MirrorChyanDesu",
            avatarUrl: "https://avatars.githubusercontent.com/u/12345?v=4&s=128",
          },
        ],
      };

      // 1. 离线模式：100% 确定性生成本地 SVG 首字母头像
      const offRes = await localizeContributorAvatars(contributors, {
        projectRoot: tmp,
        distDir,
        cacheDir,
        offline: true,
      });
      assert.equal(offRes.stats.total, 2);
      assert.equal(offRes.stats.svgFallbackCount, 2);
      assert.equal(offRes.stats.webpCount, 0);
      const localSvgUrl = offRes.byLogin.get("huanxin886");
      assert.match(localSvgUrl, /^\/assets\/avatars\/huanxin886\.[a-f0-9]{8}\.svg$/);
      assert.equal(await exists(path.join(distDir, localSvgUrl.replace(/^\/+/, ""))), true);

      // 2. 在线模式（Mock 返回合法 1x1 PNG + 1 条 404 容错）：1 条转 WebP 入缓存，1 条回退 SVG，二次构建命中缓存
      const tinyPng = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      );
      let fetchCalls = 0;
      const mockFetch = async (url) => {
        fetchCalls++;
        if (String(url).includes("318361438")) {
          return new Response(tinyPng, { status: 200, headers: { "Content-Type": "image/png" } });
        }
        return new Response("not found", { status: 404 });
      };

      const onRes1 = await localizeContributorAvatars(contributors, {
        projectRoot: tmp,
        distDir,
        cacheDir,
        offline: false,
        fetchImpl: mockFetch,
      });
      assert.equal(onRes1.stats.webpCount, 1);
      assert.equal(onRes1.stats.svgFallbackCount, 1);
      assert.match(onRes1.byLogin.get("huanxin886"), /^\/assets\/avatars\/huanxin886\.[a-f0-9]{8}\.webp$/);
      assert.match(onRes1.byLogin.get("mirrorchyandesu"), /^\/assets\/avatars\/mirrorchyandesu\.[a-f0-9]{8}\.svg$/);

      const callsBeforeReuse = fetchCalls;
      const onRes2 = await localizeContributorAvatars(
        { list: [contributors.list[0]] },
        { projectRoot: tmp, distDir, cacheDir, offline: false, fetchImpl: mockFetch },
      );
      assert.equal(onRes2.stats.cacheHits, 1, "second build must reuse cached WebP avatar");
      assert.equal(fetchCalls, callsBeforeReuse, "cached avatar must not trigger network fetch");
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });

  it("materializes PI V2 interface.json languages ($key) & cases[].description bilingually with zero $key leakage", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "pm-pi-i18n-"));
    try {
      await mkdir(path.join(tmp, "docs", "zh", "user"), { recursive: true });
      await mkdir(path.join(tmp, "resource", "locales"), { recursive: true });
      await writeFile(path.join(tmp, "docs", "zh", "user", "manual.md"), "# Manual\n", "utf8");
      await writeFile(
        path.join(tmp, "resource", "manifest.json"),
        JSON.stringify({ version: "0.4.14", mcp: { tools: 68, resources: 6 }, models: [] }),
        "utf8",
      );
      await writeFile(
        path.join(tmp, "resource", "locales", "zh-cn.json"),
        JSON.stringify({
          "group.periodic.label": "自动钓鱼",
          "group.periodic.description": "五场景自动钓鱼任务组",
          "task.PetitFixedFishing.label": "定点自动钓鱼",
          "task.PetitFixedFishing.description": "面向水面自动抛竿与收线。",
          "option.CastStrategy.label": "抛竿策略",
          "option.CastStrategy.description": "按时段切换抛竿参数。",
          "option.CastStrategy.case.adaptive.label": "全时段自适应",
          "option.CastStrategy.case.adaptive.description": "自动根据画面亮度切换昼夜策略。",
          "preset.FixedFishing.label": "定点钓鱼预设",
          "preset.FixedFishing.description": "一键开启定点自动钓鱼。",
        }),
        "utf8",
      );
      await writeFile(
        path.join(tmp, "resource", "locales", "en.json"),
        JSON.stringify({
          "group.periodic.label": "Auto Fishing",
          "group.periodic.description": "Five-scenario automatic fishing group",
          "task.PetitFixedFishing.label": "Fixed-Spot Fishing",
          "task.PetitFixedFishing.description": "Automatically casts and reels facing water.",
          "option.CastStrategy.label": "Cast Strategy",
          "option.CastStrategy.description": "Switches cast parameters by time of day.",
          "option.CastStrategy.case.adaptive.label": "All-Day Adaptive",
          "option.CastStrategy.case.adaptive.description": "Automatically switches day/night mode by luminance.",
          "preset.FixedFishing.label": "Fixed Fishing Preset",
          "preset.FixedFishing.description": "One-tap fixed-spot auto fishing.",
        }),
        "utf8",
      );
      await writeFile(
        path.join(tmp, "resource", "interface.json"),
        JSON.stringify({
          version: "0.4.14",
          languages: {
            "zh-CN": "./locales/zh-cn.json",
            en: "./locales/en.json",
          },
          group: [{ name: "periodic", label: "$group.periodic.label", description: "$group.periodic.description" }],
          task: [
            {
              name: "PetitFixedFishing",
              label: "$task.PetitFixedFishing.label",
              group: ["periodic"],
              maturity: "stable",
              description: "$task.PetitFixedFishing.description",
              option: ["CastStrategy"],
            },
          ],
          option: {
            CastStrategy: {
              type: "select",
              label: "$option.CastStrategy.label",
              description: "$option.CastStrategy.description",
              default_case: "adaptive",
              cases: [
                {
                  name: "adaptive",
                  label: "$option.CastStrategy.case.adaptive.label",
                  description: "$option.CastStrategy.case.adaptive.description",
                },
              ],
            },
          },
          preset: [
            {
              name: "FixedFishing",
              label: "$preset.FixedFishing.label",
              description: "$preset.FixedFishing.description",
              task: [{ name: "PetitFixedFishing" }],
            },
          ],
        }),
        "utf8",
      );

      const meta = await loadUpstreamMeta(tmp);
      assert.equal(meta.tasks[0].label, "定点自动钓鱼");
      assert.equal(meta.tasks[0].enLabel, "Fixed-Spot Fishing");
      assert.equal(meta.options.CastStrategy.cases[0].label, "全时段自适应");
      assert.equal(meta.options.CastStrategy.cases[0].enDescription, "Automatically switches day/night mode by luminance.");

      const doc = { slug: "reference", group: "user", zhTitle: "任务与参数速查", enTitle: "Reference", zhDesc: "d", enDesc: "d" };
      const zhRefHtml = renderReferencePage({ lang: "zh", doc, meta });
      const enRefHtml = renderReferencePage({ lang: "en", doc, meta });
      assert.equal(/\$(?:task|option|group|preset)\./.test(zhRefHtml), false, "ZH reference leaked raw $key");
      assert.equal(/\$(?:task|option|group|preset)\./.test(enRefHtml), false, "EN reference leaked raw $key");
      assert.ok(zhRefHtml.includes("定点自动钓鱼"));
      assert.ok(zhRefHtml.includes("自动根据画面亮度切换昼夜策略。"));
      assert.ok(enRefHtml.includes("Fixed-Spot Fishing"));
      assert.ok(enRefHtml.includes("All-Day Adaptive"));
      assert.ok(enRefHtml.includes("Automatically switches day/night mode by luminance."));
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });
});
