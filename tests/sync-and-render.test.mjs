/**
 * 官网单源同步引擎、安全 Markdown/贡献者渲染、双通道版本指纹与每日 CI 检测自动化单测（node --test）。
 */

import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildStepSummaryMarkdown,
  evaluateSyncDecision,
  fetchLiveSyncState,
  formatGithubOutputs,
  parseLiveSyncState,
} from "../scripts/check-upstream-sync.mjs";
import {
  compileMarkdown,
  renderContributorsArticle,
  renderContributorsWallHtml,
} from "../scripts/lib/markdown.mjs";
import {
  computeReleasesFingerprint,
  fetchPaginatedReleases,
  normalizeReleases,
  pickReleaseAssets,
} from "../scripts/lib/releases.mjs";
import { renderDownloadPage } from "../src/templates/download.mjs";
import { countVisionModelPairs, getFeatureGroups } from "../src/data/site-data.mjs";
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
