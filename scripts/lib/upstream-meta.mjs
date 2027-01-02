/**
 * 上游 PetitMeow 单源元数据派生与文档指纹引擎（零第三方依赖，纯 Node.js ESM）。
 * 职责：
 * 1. 统一定义上游跟踪文件清单 TRACKED_UPSTREAM_PATHS（与 deploy.yml sparse-checkout 严格同源）；
 * 2. 解析上游目录（兼容 UPSTREAM_DIR / PETITMEOW_SOURCE_DIR / .upstream/PetitMeow / 兄弟目录）；
 * 3. 计算跨平台一致的文档与资源内容指纹 docsFingerprint（排除本地私有 docs/arch|audit|adr）；
 * 4. 实时从 interface.json、manifest.json、contributors.json、capability 源码与 mcp-guide.md 派生全站元数据。
 */

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * 与 .github/workflows/deploy.yml 的 sparse-checkout 严格对齐的上游跟踪路径清单。
 * 修改此处时须同步检查 deploy.yml，防止变更检测与实际构建出现路径漂移。
 */
export const TRACKED_UPSTREAM_PATHS = [
  "README.md",
  "README.en.md",
  "BUILDING.md",
  "BUILDING.en.md",
  "CHANGELOG.md",
  "CHANGELOG.en.md",
  "CONTRIBUTORS.md",
  "THIRD_PARTY_NOTICES.md",
  "docs",
  "app/src/main/assets/contributors.json",
  "resource/interface.json",
  "resource/locales",
  "resource/manifest.json",
  "resource/resource/data/help_index.json",
];

// 与上游 .gitignore 保持一致：仅存在于本地开发仓的私有架构/审计目录不纳入官网公开文档指纹
const IGNORED_DOC_DIRS = new Set(["arch", "audit", "adr"]);
const TEXT_FILE_EXTS = new Set([".md", ".json", ".txt", ".yml", ".yaml", ".xml", ".svg"]);

const SAFE_GITHUB_LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const SAFE_COMMIT_SHA_RE = /^[a-f0-9]{40}$/i;

async function pathStat(p) {
  try {
    return await stat(p);
  } catch {
    return null;
  }
}

async function exists(p) {
  return (await pathStat(p)) !== null;
}

async function readJsonSafe(filePath) {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readTextSafe(filePath) {
  try {
    return await readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

/**
 * 校验 GitHub 主页链接（仅允许 https://github.com/<login>）。
 */
function isSafeGithubProfileUrl(url) {
  if (typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") return false;
    const segments = parsed.pathname.replace(/^\/+|\/+$/g, "").split("/");
    return segments.length === 1 && SAFE_GITHUB_LOGIN_RE.test(segments[0]);
  } catch {
    return false;
  }
}

/**
 * 校验并规范化 GitHub 头像链接（仅允许 https://avatars.githubusercontent.com/...，统一附加 s=128）。
 */
function normalizeSafeAvatarUrl(url) {
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" || parsed.hostname !== "avatars.githubusercontent.com") {
      return null;
    }
    if (!parsed.searchParams.has("s")) {
      parsed.searchParams.set("s", "128");
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * 解析上游 PetitMeow 仓库路径：
 * 优先 UPSTREAM_DIR / PETITMEOW_SOURCE_DIR，其次探测 .upstream/PetitMeow 与本地兄弟目录。
 */
export async function resolveUpstreamSourceDir(projectRoot) {
  const candidates = [
    process.env.UPSTREAM_DIR,
    process.env.PETITMEOW_SOURCE_DIR,
    path.join(projectRoot, ".upstream", "PetitMeow"),
    path.resolve(projectRoot, "..", "PetitMeow"),
    path.resolve(projectRoot, "..", "PetitMeow-Next"),
  ].filter(Boolean);

  let fallbackCandidate = null;
  for (const dir of candidates) {
    const resolved = path.resolve(projectRoot, dir);
    const hasManual = await exists(path.join(resolved, "docs", "zh", "user", "manual.md"));
    if (!hasManual) continue;
    const hasInterface = await exists(path.join(resolved, "resource", "interface.json"));
    if (hasInterface) return resolved;
    if (!fallbackCandidate) fallbackCandidate = resolved;
  }
  if (fallbackCandidate) return fallbackCandidate;

  throw new Error(
    `Upstream PetitMeow repository not found. Checked: ${candidates.join(", ")}. Set UPSTREAM_DIR or PETITMEOW_SOURCE_DIR.`,
  );
}

/**
 * 读取指定 Git 目录的 HEAD 完整 40 位提交哈希（不可用时返回空字符串）。
 */
export async function readGitHeadCommit(repoDir) {
  try {
    const { stdout } = await execFileAsync("git", ["-C", repoDir, "rev-parse", "HEAD"], {
      timeout: 5000,
    });
    const sha = stdout.trim();
    return SAFE_COMMIT_SHA_RE.test(sha) ? sha.toLowerCase() : "";
  } catch {
    return "";
  }
}

async function collectTrackedFiles(upstreamDir, relEntry, outSet) {
  const normalizedRel = relEntry.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  const absPath = path.join(upstreamDir, normalizedRel);
  const info = await pathStat(absPath);
  if (!info) return;

  if (info.isFile()) {
    outSet.add(normalizedRel);
    return;
  }
  if (!info.isDirectory()) return;

  const entries = await readdir(absPath, { withFileTypes: true });
  for (const ent of entries) {
    if (ent.name.startsWith(".")) continue;
    if (ent.isDirectory() && normalizedRel.startsWith("docs") && IGNORED_DOC_DIRS.has(ent.name)) {
      continue;
    }
    const childRel = `${normalizedRel}/${ent.name}`;
    if (ent.isDirectory()) {
      await collectTrackedFiles(upstreamDir, childRel, outSet);
    } else if (ent.isFile()) {
      outSet.add(childRel);
    }
  }
}

function hashFileContent(relPath, rawBuffer) {
  const ext = path.posix.extname(relPath).toLowerCase();
  const hasher = createHash("sha256");
  // 文本文件统一按 LF 哈希，确保 Windows CRLF 检出与 Linux CI 检出得出完全一致的指纹
  if (TEXT_FILE_EXTS.has(ext)) {
    const normalized = rawBuffer.toString("utf8").replace(/\r\n/g, "\n");
    hasher.update(normalized, "utf8");
  } else {
    hasher.update(rawBuffer);
  }
  return hasher.digest("hex");
}

/**
 * 遍历上游跟踪文件集合并计算确定性内容指纹 docsFingerprint。
 */
export async function computeDocsFingerprint(
  upstreamDir,
  trackedPaths = TRACKED_UPSTREAM_PATHS,
) {
  const fileSet = new Set();
  for (const entry of trackedPaths) {
    await collectTrackedFiles(upstreamDir, entry, fileSet);
  }

  // 按码点字典序排序，彻底避免 locale 差异导致的顺序漂移
  const sortedPaths = [...fileSet].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const trackedFiles = {};
  const aggregate = createHash("sha256");

  for (const relPath of sortedPaths) {
    const buf = await readFile(path.join(upstreamDir, relPath));
    const fileSha = hashFileContent(relPath, buf);
    trackedFiles[relPath] = fileSha;
    aggregate.update(`${relPath}\0${fileSha}\n`, "utf8");
  }

  const envCommit = (process.env.UPSTREAM_COMMIT || "").trim();
  const upstreamCommit = SAFE_COMMIT_SHA_RE.test(envCommit)
    ? envCommit.toLowerCase()
    : await readGitHeadCommit(upstreamDir);

  return {
    docsFingerprint: aggregate.digest("hex"),
    fileCount: sortedPaths.length,
    upstreamCommit,
    trackedFiles,
  };
}

function stripKotlinComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/**
 * 统计 MCP 工具数与只读资源数：
 * 优先级：manifest.json 显式 mcp 字段 -> capability Kotlin 源码声明 -> mcp-guide.md 标题与表格统计。
 */
async function extractMcpCounts(upstreamDir, manifest) {
  if (
    Number.isInteger(manifest?.mcp?.tools) &&
    manifest.mcp.tools > 0 &&
    Number.isInteger(manifest?.mcp?.resources) &&
    manifest.mcp.resources > 0
  ) {
    return {
      mcpToolCount: manifest.mcp.tools,
      mcpResourceCount: manifest.mcp.resources,
      mcpSource: "manifest",
    };
  }

  // 当完整仓库存在 capability/ 源码目录时，直接统计真实注册的 CapabilityTool / CapabilityResource
  const capabilityDir = path.join(
    upstreamDir,
    "app",
    "src",
    "main",
    "java",
    "com",
    "aliothmoon",
    "maafw",
    "capability",
  );
  const capStat = await pathStat(capabilityDir);
  if (capStat?.isDirectory()) {
    let toolCount = 0;
    let resourceCount = 0;
    const entries = await readdir(capabilityDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isFile() || !ent.name.endsWith(".kt")) continue;
      const src = await readTextSafe(path.join(capabilityDir, ent.name));
      if (!src) continue;
      const cleaned = stripKotlinComments(src);
      toolCount += (cleaned.match(/(?<!class\s)\bCapabilityTool\s*\(/g) || []).length;
      resourceCount += (cleaned.match(/(?<!class\s)\bCapabilityResource\s*\(/g) || []).length;
    }
    if (toolCount > 0) {
      return {
        mcpToolCount: toolCount,
        mcpResourceCount: resourceCount > 0 ? resourceCount : 5,
        mcpSource: "capability-kotlin",
      };
    }
  }

  // 稀疏检出模式：从双语 mcp-guide.md 标题与表格行提取工具数与资源数
  const zhGuide = await readTextSafe(path.join(upstreamDir, "docs", "zh", "user", "mcp-guide.md"));
  const enGuide = await readTextSafe(path.join(upstreamDir, "docs", "en", "user", "mcp-guide.md"));
  const guideText = zhGuide || enGuide || "";

  let headerTools = 0;
  let headerResources = 0;
  const zhMatch = guideText.match(/（(\d+)\s*个?工具\s*\+\s*(\d+)\s*个?只读资源）/);
  const enMatch = (enGuide || guideText).match(
    /\((\d+)\s*Tools?\s*\+\s*(\d+)\s*Read-Only\s*Resources?\)/i,
  );
  if (zhMatch) {
    headerTools = Number(zhMatch[1]);
    headerResources = Number(zhMatch[2]);
  } else if (enMatch) {
    headerTools = Number(enMatch[1]);
    headerResources = Number(enMatch[2]);
  }

  const tableTools = (guideText.match(/^\|\s*\d+\s*\|\s*`[a-z0-9_]+`\s*\|/gm) || []).length;
  const tableResources = (guideText.match(/^\|\s*`petitmeow:\/\/[^`]+`\s*\|/gm) || []).length;

  return {
    mcpToolCount: headerTools || tableTools || 51,
    mcpResourceCount: headerResources || tableResources || 5,
    mcpSource: "mcp-guide",
  };
}

/**
 * 校验并规范化单条贡献者记录（供上游同步解析与 Markdown 贡献者墙渲染共用）。
 */
export function sanitizeContributorEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const login = typeof raw.login === "string" ? raw.login.trim() : "";
  if (!SAFE_GITHUB_LOGIN_RE.test(login)) return null;

  const htmlUrl = isSafeGithubProfileUrl(raw.html_url || raw.htmlUrl)
    ? String(raw.html_url || raw.htmlUrl).trim()
    : `https://github.com/${login}`;
  const avatarUrl = normalizeSafeAvatarUrl(raw.avatar_url || raw.avatarUrl);
  if (!avatarUrl) return null;

  const toCount = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.trunc(Number(v)) : 0);
  const petitmeowCommits = toCount(raw.petitmeow_commits ?? raw.petitmeowCommits);
  const upstreamCommits = toCount(raw.upstream_commits ?? raw.upstreamCommits);
  const totalCommits = toCount(raw.total_commits ?? raw.totalCommits) || petitmeowCommits + upstreamCommits;

  const rawSources = Array.isArray(raw.sources) ? raw.sources : [];
  const sources = [];
  if (rawSources.includes("petitmeow") || petitmeowCommits > 0) sources.push("petitmeow");
  if (rawSources.includes("upstream") || upstreamCommits > 0) sources.push("upstream");

  return {
    login,
    avatarUrl,
    htmlUrl,
    petitmeowCommits,
    upstreamCommits,
    totalCommits,
    sources,
  };
}

function parseContributorsFromMarkdown(mdText) {
  if (!mdText) return null;
  const list = [];
  const seen = new Set();

  const cellRe =
    /<a\s+href="(https:\/\/github\.com\/[^"]+)"[^>]*title="([^"]*)"[^>]*>\s*<img\s+src="(https:\/\/avatars\.githubusercontent\.com\/[^"]+)"/gi;
  for (const m of mdText.matchAll(cellRe)) {
    const htmlUrl = m[1].replace(/&amp;/g, "&");
    const titleAttr = m[2];
    const avatarUrl = m[3].replace(/&amp;/g, "&");
    const login = htmlUrl.split("/").pop() || "";
    if (!login || seen.has(login.toLowerCase())) continue;
    const commitsMatch = titleAttr.match(/\((\d+)\s+commits?\)/i);
    const totalCommits = commitsMatch ? Number(commitsMatch[1]) : 0;
    const item = sanitizeContributorEntry({
      login,
      html_url: htmlUrl,
      avatar_url: avatarUrl,
      total_commits: totalCommits,
      sources: ["petitmeow"],
    });
    if (item) {
      seen.add(login.toLowerCase());
      list.push(item);
    }
  }

  if (list.length === 0) return null;
  const dateMatch = mdText.match(/数据更新时间[：:]\s*`([^`]+)`/);
  return {
    schemaVersion: 1,
    generatedAt: dateMatch ? dateMatch[1] : "",
    repos: {
      petitmeow: "huanxin886/PetitMeow",
      upstream: "architect9331/MaaPetit",
    },
    stats: {
      total: list.length,
      petitmeow: list.length,
      upstream: 0,
      both: 0,
    },
    list,
  };
}

async function loadContributors(upstreamDir) {
  const jsonData = await readJsonSafe(
    path.join(upstreamDir, "app", "src", "main", "assets", "contributors.json"),
  );
  if (jsonData && Array.isArray(jsonData.contributors)) {
    const list = jsonData.contributors.map(sanitizeContributorEntry).filter(Boolean);
    const petitmeowCount = list.filter((c) => c.sources.includes("petitmeow")).length;
    const upstreamCount = list.filter((c) => c.sources.includes("upstream")).length;
    const bothCount = list.filter(
      (c) => c.sources.includes("petitmeow") && c.sources.includes("upstream"),
    ).length;

    return {
      schemaVersion: Number(jsonData.schema_version) || 1,
      generatedAt: typeof jsonData.generated_at === "string" ? jsonData.generated_at : "",
      repos: {
        petitmeow:
          typeof jsonData.repos?.petitmeow === "string"
            ? jsonData.repos.petitmeow
            : "huanxin886/PetitMeow",
        upstream:
          typeof jsonData.repos?.upstream === "string"
            ? jsonData.repos.upstream
            : "architect9331/MaaPetit",
      },
      stats: {
        total: list.length,
        petitmeow: petitmeowCount,
        upstream: upstreamCount,
        both: bothCount,
      },
      list,
    };
  }

  const mdText = await readTextSafe(path.join(upstreamDir, "CONTRIBUTORS.md"));
  const parsedMd = parseContributorsFromMarkdown(mdText);
  if (parsedMd) return parsedMd;

  return {
    schemaVersion: 1,
    generatedAt: "",
    repos: {
      petitmeow: "huanxin886/PetitMeow",
      upstream: "architect9331/MaaPetit",
    },
    stats: { total: 0, petitmeow: 0, upstream: 0, both: 0 },
    list: [],
  };
}

function normalizeErrorLocale(rawLoc) {
  if (!rawLoc || typeof rawLoc !== "object") {
    return { title: "", hint: "", nextActionLabel: "", cause: "", steps: [] };
  }
  return {
    title: typeof rawLoc.title === "string" ? rawLoc.title.trim() : "",
    hint: typeof rawLoc.hint === "string" ? rawLoc.hint.trim() : "",
    nextActionLabel: typeof rawLoc.nextActionLabel === "string" ? rawLoc.nextActionLabel.trim() : "",
    cause: typeof rawLoc.cause === "string" ? rawLoc.cause.trim() : "",
    steps: Array.isArray(rawLoc.steps)
      ? rawLoc.steps.map((s) => (typeof s === "string" ? s.trim() : "")).filter(Boolean)
      : [],
  };
}

/**
 * 优雅解析上游 resource/resource/data/help_index.json：
 * 旧版上游尚未包含该文件时返回 available: false 与空 errors 数组，保证向后兼容。
 */
function normalizeHelpIndex(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.errors)) {
    return {
      available: false,
      schemaVersion: 0,
      version: "",
      counts: null,
      errors: [],
      observabilityErrorCount: 0,
    };
  }

  const seenCodes = new Set();
  const errors = [];
  for (const item of raw.errors) {
    if (!item || typeof item !== "object") continue;
    const code = typeof item.code === "string" ? item.code.trim() : "";
    if (!code || seenCodes.has(code)) continue;
    seenCodes.add(code);
    errors.push({
      code,
      domain: typeof item.domain === "string" && item.domain.trim() ? item.domain.trim() : "runtime",
      source: typeof item.source === "string" ? item.source.trim() : "",
      severity:
        typeof item.severity === "string" && item.severity.trim()
          ? item.severity.trim().toLowerCase()
          : "warn",
      stage: typeof item.stage === "string" ? item.stage.trim() : "",
      module: typeof item.module === "string" ? item.module.trim() : "",
      retryPolicy: typeof item.retryPolicy === "string" ? item.retryPolicy.trim() : "",
      userHintKey: typeof item.userHintKey === "string" ? item.userHintKey.trim() : "",
      nextActionKey: typeof item.nextActionKey === "string" ? item.nextActionKey.trim() : "",
      actionType: typeof item.actionType === "string" && item.actionType.trim() ? item.actionType.trim() : "NONE",
      actionTarget: typeof item.actionTarget === "string" ? item.actionTarget.trim() : "",
      docSlug:
        typeof item.docSlug === "string" && item.docSlug.trim() ? item.docSlug.trim() : "troubleshooting",
      zh: normalizeErrorLocale(item.zh),
      en: normalizeErrorLocale(item.en),
    });
  }

  const obsCount =
    Number.isInteger(raw.counts?.observability_errors) && raw.counts.observability_errors > 0
      ? raw.counts.observability_errors
      : errors.filter((e) => e.source === "ObservabilityErrorCode" && e.code !== "UNKNOWN").length;

  return {
    available: true,
    schemaVersion: Number(raw.schema_version) || 1,
    version: typeof raw.version === "string" ? raw.version.trim() : "",
    counts: raw.counts && typeof raw.counts === "object" ? raw.counts : null,
    errors,
    observabilityErrorCount: obsCount,
  };
}

/**
 * 加载 PI V2 `interface.json` 声明的多语 locale 词典（如 `"zh-CN": "./locales/zh-cn.json"`, `"en": "./locales/en.json"`）。
 * 旧版上游无 `languages` 字段时返回空映射，平滑原样回退；严格校验路径不越出 `resource/` 目录。
 */
async function loadInterfaceLocales(upstreamDir, iface) {
  const langs = iface?.languages;
  if (!langs || typeof langs !== "object" || Array.isArray(langs)) {
    return { available: false, zh: null, en: null };
  }

  const resourceDir = path.resolve(upstreamDir, "resource");
  const loadLangPath = async (rel) => {
    if (typeof rel !== "string" || !rel.trim()) return null;
    const normalized = rel.trim().replace(/\\/g, "/");
    const abs = path.resolve(resourceDir, normalized);
    const relCheck = path.relative(resourceDir, abs);
    if (!relCheck || relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
      return null;
    }
    const parsed = await readJsonSafe(abs);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const dict = Object.create(null);
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string") dict[k] = v;
    }
    return dict;
  };

  let zhPath = null;
  let enPath = null;
  let firstPath = null;
  for (const [langCode, relPath] of Object.entries(langs)) {
    if (typeof relPath !== "string" || !relPath.trim()) continue;
    if (!firstPath) firstPath = relPath;
    const low = langCode.toLowerCase();
    if (!zhPath && (low === "zh-cn" || low === "zh_cn" || low === "zh")) zhPath = relPath;
    if (!enPath && (low === "en" || low === "en-us" || low === "en_us")) enPath = relPath;
  }

  const [zhDict, enDict] = await Promise.all([
    loadLangPath(zhPath || firstPath),
    enPath ? loadLangPath(enPath) : Promise.resolve(null),
  ]);

  return {
    available: Boolean(zhDict || enDict),
    zh: zhDict,
    en: enDict,
  };
}

function resolveLocaleText(rawVal, primaryDict, fallbackDict = null) {
  if (typeof rawVal !== "string") return "";
  const trimmed = rawVal.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("$") && trimmed.length > 1) {
    const key = trimmed.slice(1);
    if (primaryDict && Object.prototype.hasOwnProperty.call(primaryDict, key)) {
      return primaryDict[key].trim();
    }
    if (fallbackDict && Object.prototype.hasOwnProperty.call(fallbackDict, key)) {
      return fallbackDict[key].trim();
    }
  }
  return trimmed;
}

/**
 * 从上游仓库目录实时加载并派生全站结构化元数据。
 */
export async function loadUpstreamMeta(upstreamDir) {
  const [iface, manifest, contributors, rawHelpIndex] = await Promise.all([
    readJsonSafe(path.join(upstreamDir, "resource", "interface.json")),
    readJsonSafe(path.join(upstreamDir, "resource", "manifest.json")),
    loadContributors(upstreamDir),
    readJsonSafe(path.join(upstreamDir, "resource", "resource", "data", "help_index.json")),
  ]);

  const locales = await loadInterfaceLocales(upstreamDir, iface);
  const trZh = (raw, fallback = "") => resolveLocaleText(raw, locales.zh, locales.en) || fallback;
  const trEn = (raw) => {
    if (!locales.en || typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (trimmed.startsWith("$") && trimmed.length > 1) {
      const key = trimmed.slice(1);
      if (Object.prototype.hasOwnProperty.call(locales.en, key)) {
        return locales.en[key].trim();
      }
    }
    return "";
  };

  const helpIndex = normalizeHelpIndex(rawHelpIndex);
  const { mcpToolCount, mcpResourceCount, mcpSource } = await extractMcpCounts(
    upstreamDir,
    manifest,
  );

  const tasks = Array.isArray(iface?.task)
    ? iface.task
        .filter((t) => t && typeof t.name === "string")
        .map((t) => ({
          name: t.name,
          entry: typeof t.entry === "string" ? t.entry : t.name,
          label: trZh(t.label, t.name),
          enLabel: trEn(t.label),
          group: Array.isArray(t.group) ? t.group : typeof t.group === "string" ? [t.group] : [],
          maturity:
            t.maturity === "new" || t.maturity === "experimental" || t.maturity === "stable"
              ? t.maturity
              : "stable",
          defaultCheck: Boolean(t.default_check),
          description: trZh(t.description, ""),
          enDescription: trEn(t.description),
          option: Array.isArray(t.option)
            ? t.option.filter((o) => typeof o === "string" && o.trim())
            : [],
        }))
    : [];

  const groups = Array.isArray(iface?.group)
    ? iface.group
        .filter((g) => g && typeof g.name === "string")
        .map((g) => ({
          name: g.name,
          label: trZh(g.label, g.name),
          enLabel: trEn(g.label),
          description: trZh(g.description, ""),
          enDescription: trEn(g.description),
        }))
    : [];

  const globalOptions = Array.isArray(iface?.global_option)
    ? iface.global_option
        .filter((name) => typeof name === "string" && name.trim())
        .map((name) => name.trim())
    : [];

  // 剥离 pipeline_override 仅保留速查与搜索所需元数据，杜绝冗余体积与原型污染
  const options = Object.create(null);
  if (iface?.option && typeof iface.option === "object") {
    for (const [optName, rawOpt] of Object.entries(iface.option)) {
      if (!optName || !rawOpt || typeof rawOpt !== "object") continue;
      options[optName] = {
        name: optName,
        type: typeof rawOpt.type === "string" && rawOpt.type.trim() ? rawOpt.type.trim() : "select",
        label: trZh(rawOpt.label, optName),
        enLabel: trEn(rawOpt.label),
        description: trZh(rawOpt.description, ""),
        enDescription: trEn(rawOpt.description),
        defaultCase: typeof rawOpt.default_case === "string" ? rawOpt.default_case : "",
        cases: Array.isArray(rawOpt.cases)
          ? rawOpt.cases
              .filter((c) => c && typeof c === "object" && typeof c.name === "string")
              .map((c) => ({
                name: c.name,
                label: trZh(c.label, c.name),
                enLabel: trEn(c.label),
                description: trZh(c.description, ""),
                enDescription: trEn(c.description),
                option: Array.isArray(c.option)
                  ? c.option.filter((sub) => typeof sub === "string" && sub.trim())
                  : [],
              }))
          : [],
        inputs: Array.isArray(rawOpt.inputs)
          ? rawOpt.inputs
              .filter((inp) => inp && typeof inp === "object" && typeof inp.name === "string")
              .map((inp) => ({
                name: inp.name,
                label: trZh(inp.label, inp.name),
                enLabel: trEn(inp.label),
                defaultValue:
                  inp.default !== undefined && inp.default !== null ? String(inp.default) : "",
                pipelineType: typeof inp.pipeline_type === "string" ? inp.pipeline_type : "string",
                description: trZh(inp.description, ""),
                enDescription: trEn(inp.description),
              }))
          : [],
      };
    }
  }

  const presets = Array.isArray(iface?.preset)
    ? iface.preset
        .filter((p) => p && typeof p.name === "string")
        .map((p) => ({
          name: p.name,
          label: trZh(p.label, p.name),
          enLabel: trEn(p.label),
          description: trZh(p.description, ""),
          enDescription: trEn(p.description),
          tasks: Array.isArray(p.task)
            ? p.task.map((t) => (typeof t?.name === "string" ? t.name : "")).filter(Boolean)
            : [],
        }))
    : [];

  const optionCount =
    iface?.option && typeof iface.option === "object"
      ? Object.keys(iface.option).length
      : Number(manifest?.tasks?.options) || 0;

  const taskCount = tasks.length || Number(manifest?.tasks?.count) || 0;
  const groupCount = groups.length || Number(manifest?.tasks?.groups) || 0;
  const presetCount = presets.length || Number(manifest?.tasks?.presets) || 0;

  const pointCount = Number(manifest?.anchors?.points) || 18;
  const roiCount = Number(manifest?.anchors?.rois) || 33;
  const anchorCount = pointCount + roiCount;
  const templateCount = Number(manifest?.templates?.count) || 37;

  const redeemData = Array.isArray(manifest?.data)
    ? manifest.data.find((d) => d?.role === "redeem_codes")
    : null;
  const redeemCodeCount = Number(redeemData?.count) || 11;

  const models = Array.isArray(manifest?.models)
    ? manifest.models
        .filter((m) => m && typeof m.path === "string")
        .map((m) => ({
          path: m.path,
          fileName: path.posix.basename(m.path),
          role: typeof m.role === "string" ? m.role : "",
          required: Boolean(m.required),
          size: Number(m.size) || 0,
          sha256: typeof m.sha256 === "string" ? m.sha256 : "",
          license: typeof m.license === "string" ? m.license : "",
          source: typeof m.source === "string" ? m.source : "",
        }))
    : [];

  const version =
    (typeof manifest?.version === "string" && manifest.version.trim()) ||
    (typeof iface?.version === "string" && iface.version.trim()) ||
    "";

  return {
    version,
    taskCount,
    groupCount,
    presetCount,
    optionCount,
    pointCount,
    roiCount,
    anchorCount,
    templateCount,
    redeemCodeCount,
    mcpToolCount,
    mcpResourceCount,
    mcpSource,
    tasks,
    groups,
    globalOptions,
    options,
    presets,
    models,
    contributors,
    helpIndex,
  };
}
