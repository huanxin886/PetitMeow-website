/**
 * 上游文档与版本号双维变更检测脚本（零第三方依赖，纯 Node 22+ ESM）。
 * 供 .github/workflows/deploy.yml 前置 check-upstream 作业直接调用（免 npm ci，秒级完成）：
 * 1. 计算当前上游跟踪文件集合指纹 docsFingerprint（与 deploy.yml sparse-checkout 严格对齐）；
 * 2. 拉取 GitHub Releases（含分页与 /releases/latest 兜底）并计算 releasesFingerprint（剔除 Star/时间戳噪声）；
 * 3. 拉取线上 https://petitmeow.cn/sync-state.json?nocache=... 比对双维指纹与网站 commit；
 * 4. 无更新输出 should_build=false 干净跳过部署；任一更新、首次 404、push 或 force_deploy 即触发构建部署；
 * 5. 将决策结果写入 GITHUB_OUTPUT 与可读对比表写入 GITHUB_STEP_SUMMARY（绝不打印任何凭据）。
 */

import { appendFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SITE_ORIGIN } from "../src/data/site-data.mjs";
import { computeReleasesFingerprint, loadReleaseSnapshot } from "./lib/releases.mjs";
import {
  computeDocsFingerprint,
  loadUpstreamMeta,
  readGitHeadCommit,
  resolveUpstreamSourceDir,
} from "./lib/upstream-meta.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SHA256_RE = /^[a-f0-9]{64}$/i;
const COMMIT_SHA_RE = /^[a-f0-9]{40}$/i;
const SAFE_TAG_RE = /^[A-Za-z0-9._+-]{1,80}$/;

function cleanString(val, re) {
  if (typeof val !== "string") return "";
  const trimmed = val.trim();
  return re.test(trimmed) ? trimmed : "";
}

/**
 * 严格校验线上 /sync-state.json 结构与字段白名单，防范非预期 JSON 注入。
 */
export function parseLiveSyncState(rawJson) {
  if (!rawJson || typeof rawJson !== "object" || Array.isArray(rawJson)) return null;
  const docsFingerprint = cleanString(rawJson.docsFingerprint, SHA256_RE).toLowerCase();
  const releasesFingerprint = cleanString(rawJson.releasesFingerprint, SHA256_RE).toLowerCase();
  if (!docsFingerprint || !releasesFingerprint) return null;

  return {
    schemaVersion: Number(rawJson.schemaVersion) || 1,
    upstreamCommit: cleanString(rawJson.upstreamCommit, COMMIT_SHA_RE).toLowerCase(),
    docsFingerprint,
    releasesFingerprint,
    manifestVersion: cleanString(rawJson.manifestVersion, SAFE_TAG_RE),
    latestStableTag: cleanString(rawJson.latestStableTag, SAFE_TAG_RE) || null,
    latestPrereleaseTag: cleanString(rawJson.latestPrereleaseTag, SAFE_TAG_RE) || null,
    websiteCommit: cleanString(rawJson.websiteCommit, COMMIT_SHA_RE).toLowerCase(),
    builtAt: typeof rawJson.builtAt === "string" ? rawJson.builtAt.slice(0, 40) : "",
  };
}

/**
 * 抓取线上 /sync-state.json（超时 8s，对网络抖动/5xx 最多重试 2 次；404 不重试直接判定首次同步）。
 */
export async function fetchLiveSyncState(
  stateUrl,
  { retries = 2, timeoutMs = 12000, runId = "", fetchImpl = fetch } = {},
) {
  let targetUrl = stateUrl;
  try {
    const parsed = new URL(stateUrl);
    if (runId) parsed.searchParams.set("nocache", String(runId));
    targetUrl = parsed.toString();
  } catch {
    return { status: 0, state: null, error: "invalid_state_url" };
  }

  let lastStatus = 0;
  let lastError = "unknown_error";

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(targetUrl, {
        headers: {
          "User-Agent": "PetitMeow-Website-SyncCheck",
          Accept: "application/json",
          "Cache-Control": "no-cache",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      lastStatus = res.status;

      if (res.status === 404) {
        return { status: 404, state: null, error: null };
      }
      if (res.ok) {
        try {
          const json = await res.json();
          const parsed = parseLiveSyncState(json);
          if (!parsed) {
            return { status: 200, state: null, error: "invalid_live_state_schema" };
          }
          return { status: 200, state: parsed, error: null };
        } catch (parseErr) {
          // 响应体读取阶段超时应交由外层重试，不可误判为损坏 JSON
          if (parseErr?.name === "TimeoutError" || parseErr?.name === "AbortError") {
            throw parseErr;
          }
          return { status: 200, state: null, error: "invalid_live_state_json" };
        }
      }

      lastError = `http_${res.status}`;
      if (res.status >= 400 && res.status < 500) {
        break;
      }
    } catch (err) {
      lastStatus = 0;
      lastError = err?.name === "TimeoutError" ? "timeout" : "network_error";
    }
  }

  return { status: lastStatus, state: null, error: lastError };
}

/**
 * 核心同步决策矩阵：
 * - pull_request: 必构建校验，不部署；
 * - push (main): 官网自身更新，必构建且部署；
 * - force_deploy: 强制构建且部署；
 * - schedule / repository_dispatch / 默认 workflow_dispatch:
 *   对比 docsFingerprint、releasesFingerprint 与 websiteCommit；
 *   404 / 首次缺失 -> 必同步；5xx/超时 -> 默认保守跳过（可用 failOpen 覆盖）；全部一致 -> 秒级跳过。
 */
export function evaluateSyncDecision({
  eventName = "schedule",
  forceDeploy = false,
  currentState,
  liveResult,
  websiteCommit = "",
  failOpen = false,
}) {
  const liveState = liveResult?.state || null;
  const docsChanged = liveState ? liveState.docsFingerprint !== currentState.docsFingerprint : false;
  const releaseChanged = liveState
    ? liveState.releasesFingerprint !== currentState.releasesFingerprint
    : false;
  const websiteChanged = Boolean(
    liveState &&
      websiteCommit &&
      liveState.websiteCommit &&
      liveState.websiteCommit.toLowerCase() !== websiteCommit.toLowerCase(),
  );

  if (eventName === "pull_request") {
    return {
      shouldBuild: true,
      shouldDeploy: false,
      docsChanged,
      releaseChanged,
      websiteChanged,
      reason: "pull_request",
      warning: null,
    };
  }

  if (eventName === "push") {
    return {
      shouldBuild: true,
      shouldDeploy: true,
      docsChanged,
      releaseChanged,
      websiteChanged: true,
      reason: "website_push",
      warning: null,
    };
  }

  if (forceDeploy) {
    return {
      shouldBuild: true,
      shouldDeploy: true,
      docsChanged,
      releaseChanged,
      websiteChanged,
      reason: "force_deploy",
      warning: null,
    };
  }

  // 线上首次尚未发布 sync-state.json（HTTP 404）或返回已损坏的 200 内容 -> 触发首次同步
  if (liveResult?.status === 404 || (liveResult?.status === 200 && !liveState)) {
    return {
      shouldBuild: true,
      shouldDeploy: true,
      docsChanged: true,
      releaseChanged: true,
      websiteChanged: false,
      reason: "initial_sync_missing_live_state",
      warning: liveResult?.error || null,
    };
  }

  // 线上状态因 5xx / 网络抖动不可达：默认保守跳过防盲目部署，支持 --fail-open 覆写
  if (!liveState) {
    return {
      shouldBuild: Boolean(failOpen),
      shouldDeploy: Boolean(failOpen),
      docsChanged: false,
      releaseChanged: false,
      websiteChanged: false,
      reason: failOpen ? "live_state_unreachable_fail_open" : "live_state_unreachable_skip",
      warning: liveResult?.error || "live_state_unreachable",
    };
  }

  if (docsChanged || releaseChanged || websiteChanged) {
    const reasons = [];
    if (docsChanged) reasons.push("docs_updated");
    if (releaseChanged) reasons.push("releases_updated");
    if (websiteChanged) reasons.push("website_commit_updated");
    return {
      shouldBuild: true,
      shouldDeploy: true,
      docsChanged,
      releaseChanged,
      websiteChanged,
      reason: reasons.join("+"),
      warning: null,
    };
  }

  return {
    shouldBuild: false,
    shouldDeploy: false,
    docsChanged: false,
    releaseChanged: false,
    websiteChanged: false,
    reason: "up_to_date",
    warning: null,
  };
}

function shortHash(hex) {
  return hex ? `\`${hex.slice(0, 12)}\`` : "—";
}

/**
 * 生成可观测的 GitHub Actions Step Summary 对比表。
 */
export function buildStepSummaryMarkdown({ eventName, currentState, liveResult, decision }) {
  const live = liveResult?.state || null;
  const verdict = decision.shouldBuild
    ? decision.shouldDeploy
      ? "BUILD & DEPLOY"
      : "BUILD & VERIFY ONLY (PR)"
    : "SKIPPED (UP TO DATE)";

  const rows = [
    ["Trigger Event", `\`${eventName}\``],
    ["Decision", `**${verdict}** (\`${decision.reason}\`)`],
    ["Upstream Commit", shortHash(currentState.upstreamCommit)],
    ["Manifest Version", currentState.manifestVersion ? `\`${currentState.manifestVersion}\`` : "—"],
    ["Tracked Files", String(currentState.trackedFileCount)],
    [
      "Latest Stable Tag",
      `current: \`${currentState.latestStableTag || "none"}\` vs live: \`${live?.latestStableTag || "none"}\``,
    ],
    [
      "Latest Prerelease Tag",
      `current: \`${currentState.latestPrereleaseTag || "none"}\` vs live: \`${live?.latestPrereleaseTag || "none"}\``,
    ],
    [
      "Docs Fingerprint",
      `current: ${shortHash(currentState.docsFingerprint)} vs live: ${shortHash(live?.docsFingerprint)} (${decision.docsChanged ? "CHANGED" : "same"})`,
    ],
    [
      "Releases Fingerprint",
      `current: ${shortHash(currentState.releasesFingerprint)} vs live: ${shortHash(live?.releasesFingerprint)} (${decision.releaseChanged ? "CHANGED" : "same"})`,
    ],
    ["Live State HTTP", String(liveResult?.status ?? "n/a")],
  ];

  const table = [
    "### PetitMeow Upstream Sync Check",
    "",
    "| Dimension | Status |",
    "| :--- | :--- |",
    ...rows.map(([k, v]) => `| ${k} | ${v} |`),
    "",
  ];
  if (decision.warning) {
    table.push(`> Warning: \`${decision.warning}\``, "");
  }
  return table.join("\n");
}

function sanitizeOutputValue(v) {
  return String(v ?? "").replace(/[\r\n]/g, " ");
}

export function formatGithubOutputs(decision, currentState) {
  const pairs = {
    should_build: String(Boolean(decision.shouldBuild)),
    should_deploy: String(Boolean(decision.shouldDeploy)),
    docs_changed: String(Boolean(decision.docsChanged)),
    release_changed: String(Boolean(decision.releaseChanged)),
    docs_fingerprint: currentState.docsFingerprint || "",
    releases_fingerprint: currentState.releasesFingerprint || "",
    upstream_commit: currentState.upstreamCommit || "",
    reason: decision.reason || "",
  };
  return Object.entries(pairs)
    .map(([k, v]) => `${k}=${sanitizeOutputValue(v)}`)
    .join("\n") + "\n";
}

function parseCliArgs(argv) {
  const opts = {
    upstreamDir: "",
    stateUrl: `${SITE_ORIGIN}/sync-state.json`,
    eventName: process.env.GITHUB_EVENT_NAME || "schedule",
    forceDeploy: String(process.env.FORCE_DEPLOY || "").toLowerCase() === "true",
    failOpen: false,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--upstream-dir" && argv[i + 1]) opts.upstreamDir = argv[++i];
    else if (arg === "--state-url" && argv[i + 1]) opts.stateUrl = argv[++i];
    else if (arg === "--event" && argv[i + 1]) opts.eventName = argv[++i];
    else if (arg === "--force") opts.forceDeploy = true;
    else if (arg === "--fail-open") opts.failOpen = true;
    else if (arg === "--dry-run") opts.dryRun = true;
  }
  return opts;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const upstreamDir = opts.upstreamDir
    ? path.resolve(opts.upstreamDir)
    : await resolveUpstreamSourceDir(ROOT);

  const [docsState, meta, release, websiteHead] = await Promise.all([
    computeDocsFingerprint(upstreamDir),
    loadUpstreamMeta(upstreamDir),
    loadReleaseSnapshot(ROOT),
    readGitHeadCommit(ROOT),
  ]);

  const envSha = cleanString(process.env.GITHUB_SHA, COMMIT_SHA_RE).toLowerCase();
  const websiteCommit = envSha || websiteHead;
  const releasesFingerprint = computeReleasesFingerprint(release);

  const currentState = {
    upstreamCommit: docsState.upstreamCommit,
    docsFingerprint: docsState.docsFingerprint,
    trackedFileCount: docsState.fileCount,
    manifestVersion: meta.version,
    latestStableTag:
      release.latestStable?.tag || (!release.latest?.prerelease ? release.latest?.tag : null) || null,
    latestPrereleaseTag:
      release.latestPrerelease?.tag || (release.latest?.prerelease ? release.latest?.tag : null) || null,
    releasesFingerprint,
    websiteCommit,
  };

  const liveResult = await fetchLiveSyncState(opts.stateUrl, {
    runId: process.env.GITHUB_RUN_ID || String(Date.now()),
  });

  const decision = evaluateSyncDecision({
    eventName: opts.eventName,
    forceDeploy: opts.forceDeploy,
    currentState,
    liveResult,
    websiteCommit,
    failOpen: opts.failOpen,
  });

  const summaryMd = buildStepSummaryMarkdown({
    eventName: opts.eventName,
    currentState,
    liveResult,
    decision,
  });

  console.log(summaryMd);
  console.log(
    `[sync-check] should_build=${decision.shouldBuild} should_deploy=${decision.shouldDeploy} reason=${decision.reason} docs=${currentState.docsFingerprint.slice(0, 12)} releases=${currentState.releasesFingerprint.slice(0, 12)}`,
  );

  if (!opts.dryRun) {
    if (process.env.GITHUB_OUTPUT) {
      await appendFile(process.env.GITHUB_OUTPUT, formatGithubOutputs(decision, currentState), "utf8");
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(process.env.GITHUB_STEP_SUMMARY, `${summaryMd}\n`, "utf8");
    }
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch((err) => {
    console.error("[sync-check] Fatal error:", err?.message || err);
    process.exit(1);
  });
}
