/**
 * PetitMeow 官网实时 GitHub Star & 三架构 Release 全字段水合模块：
 * 1. 首选 Worker 边缘接口 /api/github-live.json；
 * 2. 当 Cloudflare 共享出口 IP 遭遇 GitHub API 403 限流并回退静态快照时，
 *    浏览器端自动通过访客独立 IP 直连 GitHub Releases / Repo API（带 5 分钟 sessionStorage 缓存），
 *    彻底杜绝官网页面在发版后停留旧版本；
 * 3. 原子刷新全部三架构 APK 卡片（arm64-v8a / x86_64 / universal）、每架构 SHA-256 校验与切换命令、
 *    双通道预览条、离线资源包、SHA256SUMS 链接及历史发行表（全程安全 DOM API，零 innerHTML 拼接）。
 */

(() => {
  "use strict";

  const PM = window.__PM__ || {};
  const isEn = Boolean(PM.isEn);
  const reducedMotion = PM.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)");
  const setUseIcon =
    PM.setUseIcon ||
    ((useEl, iconNameOrHref) => {
      if (!useEl || !iconNameOrHref) return;
      useEl.setAttribute(
        "href",
        iconNameOrHref.includes("#")
          ? iconNameOrHref
          : `${window.__PM_ASSETS__?.sprite || ""}#icon-${iconNameOrHref}`,
      );
    });

  const RELEASES_URL = "https://github.com/huanxin886/PetitMeow/releases";
  const GH_REPO_API = "https://api.github.com/repos/huanxin886/PetitMeow";
  const GH_RELEASES_API = "https://api.github.com/repos/huanxin886/PetitMeow/releases?per_page=30";
  const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
  const CACHE_KEY_WORKER = "pm_worker_live_v1";
  const CACHE_KEY_RELEASES = "pm_gh_releases_v1";
  const CACHE_KEY_REPO = "pm_gh_repo_v1";

  const hasReleaseNodes = Boolean(
    document.querySelector(
      "[data-release-apk-link], [data-release-history-tbody], [data-release-split-pre-link]",
    ),
  );

  const SAFE_URL_RE = /^https:\/\/github\.com\/huanxin886\/PetitMeow\/[^\s"'<>]+$/;
  const DOWNLOAD_ASSET_RE =
    /^https:\/\/github\.com\/huanxin886\/PetitMeow\/releases\/download\/([A-Za-z0-9._+-]+)\/([A-Za-z0-9._-]+)$/;
  const SAFE_TAG_RE = /^[A-Za-z0-9._+-]{1,80}$/;
  const SAFE_ASSET_RE = /^[A-Za-z0-9._-]{1,120}$/;
  const SHA256_RE = /^[a-f0-9]{64}$/i;
  const MIRROR_STORAGE_KEY = "pm_dl_mirror";
  const VALID_MIRRORS = new Set(["gh-proxy", "ghproxy-net", "worker", "direct"]);

  let activeMirror = isEn ? "direct" : "gh-proxy";
  let activeVerifyArch = "arm64-v8a";
  let starAnimRaf = 0;
  let currentArchFilenames = {
    "arm64-v8a": "",
    x86_64: "",
    universal: "",
  };

  function isSafeRepoUrl(url) {
    return typeof url === "string" && SAFE_URL_RE.test(url);
  }

  function wrapDownloadUrl(rawUrl, mirrorId) {
    if (typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    const match = DOWNLOAD_ASSET_RE.exec(trimmed);
    if (!match) return trimmed;
    const [, tag, asset] = match;
    if (tag.includes("..") || asset.includes("..")) return trimmed;
    if (mirrorId === "gh-proxy") return `https://gh-proxy.com/${trimmed}`;
    if (mirrorId === "ghproxy-net") return `https://ghproxy.net/${trimmed}`;
    if (mirrorId === "worker") return `/dl/${tag}/${asset}`;
    return trimmed;
  }

  function setAssetLink(el, rawUrl) {
    if (!el) return;
    if (isSafeRepoUrl(rawUrl) && DOWNLOAD_ASSET_RE.test(rawUrl)) {
      el.dataset.rawHref = rawUrl;
      el.setAttribute("href", wrapDownloadUrl(rawUrl, activeMirror));
    } else {
      delete el.dataset.rawHref;
      el.setAttribute("href", rawUrl || RELEASES_URL);
    }
  }

  function applyMirrorToPage(mirrorId, persist = false) {
    const next = VALID_MIRRORS.has(mirrorId) ? mirrorId : isEn ? "direct" : "gh-proxy";
    activeMirror = next;
    if (persist) {
      try {
        localStorage.setItem(MIRROR_STORAGE_KEY, next);
      } catch {
        // 隐私模式或存储受限时仅当前会话生效
      }
    }
    document.querySelectorAll("[data-dl-mirror]").forEach((btn) => {
      const on = btn.dataset.dlMirror === next;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll("a[data-raw-href]").forEach((a) => {
      const raw = a.dataset.rawHref || "";
      if (isSafeRepoUrl(raw) && DOWNLOAD_ASSET_RE.test(raw)) {
        a.setAttribute("href", wrapDownloadUrl(raw, next));
      }
    });
  }

  function initDownloadMirrorSwitcher() {
    const buttons = Array.from(document.querySelectorAll("[data-dl-mirror]"));
    try {
      const saved = localStorage.getItem(MIRROR_STORAGE_KEY);
      if (saved && VALID_MIRRORS.has(saved)) {
        activeMirror = saved;
      }
    } catch {
      // 忽略存储读取异常
    }
    applyMirrorToPage(activeMirror, false);

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.dlMirror || "";
        if (!VALID_MIRRORS.has(chosen)) return;
        applyMirrorToPage(chosen, true);
      });
    });

    window.addEventListener("storage", (e) => {
      if (e.key === MIRROR_STORAGE_KEY && e.newValue && VALID_MIRRORS.has(e.newValue)) {
        applyMirrorToPage(e.newValue, false);
      }
    });
  }

  function formatBytesClient(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
  }

  function extractDigest(digest) {
    if (typeof digest !== "string") return null;
    const cleaned = digest.trim().replace(/^sha256:/i, "");
    return SHA256_RE.test(cleaned) ? cleaned.toLowerCase() : null;
  }

  function readSessionCache(key) {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.ts !== "number" || Date.now() - parsed.ts > CLIENT_CACHE_TTL_MS) {
        return null;
      }
      return parsed.data || null;
    } catch {
      return null;
    }
  }

  function writeSessionCache(key, data) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
    } catch {}
  }

  function createDownloadIconNode() {
    const span = document.createElement("span");
    span.className = "ico";
    span.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "ico__svg");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("focusable", "false");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    setUseIcon(use, "download");
    svg.appendChild(use);
    span.appendChild(svg);
    return span;
  }

  function animateStarNodes(targetStars) {
    if (typeof targetStars !== "number" || !Number.isFinite(targetStars) || targetStars < 0) return;
    if (starAnimRaf) {
      cancelAnimationFrame(starAnimRaf);
      starAnimRaf = 0;
    }
    const nodes = Array.from(document.querySelectorAll("[data-gh-stars-prefix]"));
    if (nodes.length === 0) return;

    const firstNumMatch = (nodes[0].textContent || "").match(/(\d+)\s*$/);
    const setVal = (val) => {
      nodes.forEach((el) => {
        el.textContent = `${el.dataset.ghStarsPrefix || "★ "}${val}`;
      });
    };

    // 初始文本不含数字（例如占位符 "—"）时直接写入，避免从 0 动画跳变
    if (!firstNumMatch) {
      setVal(targetStars);
      return;
    }

    const startStars = Number(firstNumMatch[1]);
    if (reducedMotion.matches || startStars === targetStars) {
      setVal(targetStars);
      return;
    }

    const startTime = performance.now();
    const duration = 420;
    const step = (now) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(startStars + (targetStars - startStars) * eased));
      if (p < 1) {
        starAnimRaf = requestAnimationFrame(step);
      } else {
        starAnimRaf = 0;
      }
    };
    starAnimRaf = requestAnimationFrame(step);
  }

  function syncVerifyCommandsForArch(archKey) {
    const fallbackName =
      currentArchFilenames["arm64-v8a"] ||
      document.querySelector('[data-release-arch-name="arm64-v8a"]')?.textContent?.trim() ||
      "PetitMeow-arm64-v8a.apk";
    const fileName =
      currentArchFilenames[archKey] ||
      document.querySelector(`[data-release-arch-name="${archKey}"]`)?.textContent?.trim() ||
      fallbackName;

    document.querySelectorAll("[data-release-ps-cmd]").forEach((el) => {
      el.textContent = `Get-FileHash .\\${fileName} -Algorithm SHA256`;
    });
    document.querySelectorAll("[data-release-mac-cmd]").forEach((el) => {
      el.textContent = `shasum -a 256 ${fileName}`;
    });
    document.querySelectorAll("[data-release-linux-cmd]").forEach((el) => {
      el.textContent = `sha256sum ${fileName}`;
    });
    document.querySelectorAll("[data-release-apksigner-cmd]").forEach((el) => {
      el.textContent = `apksigner verify --print-certs ${fileName}`;
    });
  }

  function initVerifyArchTabs() {
    const tabs = Array.from(document.querySelectorAll("[data-verify-arch-tab]"));
    if (tabs.length === 0) return;
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const key = tab.dataset.verifyArchTab || "arm64-v8a";
        activeVerifyArch = key;
        tabs.forEach((t) => {
          const on = t.dataset.verifyArchTab === key;
          t.classList.toggle("is-active", on);
          t.setAttribute("aria-pressed", String(on));
        });
        syncVerifyCommandsForArch(key);
      });
    });
  }

  function syncResourcePackNode(asset, linkSel, labelSel, fallbackSel) {
    const links = document.querySelectorAll(linkSel);
    const labels = document.querySelectorAll(labelSel);
    const fallbacks = document.querySelectorAll(fallbackSel);
    if (asset && isSafeRepoUrl(asset.url)) {
      const sizeStr = formatBytesClient(asset.size);
      links.forEach((a) => {
        setAssetLink(a, asset.url);
        a.hidden = false;
      });
      labels.forEach((el) => {
        el.textContent = sizeStr ? `${asset.name} (${sizeStr})` : asset.name;
      });
      fallbacks.forEach((fb) => {
        fb.hidden = true;
      });
    } else {
      links.forEach((a) => {
        setAssetLink(a, RELEASES_URL);
        a.hidden = true;
      });
      labels.forEach((el) => {
        el.textContent = "";
      });
      fallbacks.forEach((fb) => {
        fb.hidden = false;
      });
    }
  }

  function syncArchCardAndSha(archKey, asset, tag, dateStr, releasePageUrl) {
    const validAsset = Boolean(asset && isSafeRepoUrl(asset.url) && SAFE_ASSET_RE.test(asset.name || ""));
    const sizeStr = validAsset ? formatBytesClient(asset.size) : "";
    const prevDomName =
      document.querySelector(`[data-release-arch-name="${archKey}"]`)?.textContent?.trim() || "";
    const prevFileName = currentArchFilenames[archKey] || prevDomName;
    currentArchFilenames[archKey] = validAsset ? asset.name : "";

    document.querySelectorAll(`[data-release-arch-name="${archKey}"]`).forEach((el) => {
      el.textContent = validAsset ? asset.name : `PetitMeow-${archKey}.apk`;
    });
    document.querySelectorAll(`[data-release-arch-meta="${archKey}"]`).forEach((el) => {
      el.textContent = validAsset
        ? [tag, sizeStr, dateStr].filter(Boolean).join(" · ")
        : isEn
          ? "Not attached in current release"
          : "当前版本暂未附带此架构包";
    });
    document.querySelectorAll(`[data-release-arch-link="${archKey}"]`).forEach((a) => {
      if (validAsset) {
        setAssetLink(a, asset.url);
        a.hidden = false;
      } else if (a.dataset.fallbackHref) {
        // 首页分裂菜单项缺架构包时重置为安全引导地址，与 SSR 回退行为完全一致
        setAssetLink(a, a.dataset.fallbackHref);
        a.hidden = false;
      } else {
        a.hidden = true;
      }
    });
    document.querySelectorAll(`[data-release-arch-btn-meta="${archKey}"]`).forEach((el) => {
      el.textContent = sizeStr;
    });
    document.querySelectorAll(`[data-release-arch-fallback="${archKey}"]`).forEach((a) => {
      a.setAttribute("href", releasePageUrl);
      a.hidden = validAsset;
    });

    const incomingSha =
      validAsset && typeof asset.sha256 === "string" && SHA256_RE.test(asset.sha256)
        ? asset.sha256.toLowerCase()
        : "";
    const existingSha =
      document.querySelector(`[data-release-arch-sha-val="${archKey}"]`)?.textContent?.trim() || "";
    // 浏览器直连 GitHub 兜底若缺少 asset.digest 且文件名未变，保留 SSR 已渲染的合法 SHA-256
    const keepExistingSha =
      validAsset && !incomingSha && prevFileName === asset.name && SHA256_RE.test(existingSha);
    const validSha = incomingSha || (keepExistingSha ? existingSha.toLowerCase() : "");

    document.querySelectorAll(`[data-release-arch-sha-row="${archKey}"]`).forEach((row) => {
      row.hidden = !validSha;
    });
    document.querySelectorAll(`[data-release-arch-sha-val="${archKey}"]`).forEach((el) => {
      el.textContent = validSha;
    });
    document.querySelectorAll(`[data-release-arch-sha-copy="${archKey}"]`).forEach((btn) => {
      btn.dataset.copyText = validSha;
    });
  }

  function hydrateHistoryTables(history) {
    if (!Array.isArray(history) || history.length === 0) return;

    const tbody = document.querySelector("[data-release-history-tbody]");
    if (!tbody) return;

    const frag = document.createDocumentFragment();
    history.slice(0, 8).forEach((r) => {
      if (!r || !SAFE_TAG_RE.test(r.tag || "")) return;
      const tr = document.createElement("tr");

      const tdTag = document.createElement("td");
      tdTag.className = "col-key tnum";
      const tagLink = document.createElement("a");
      tagLink.setAttribute("href", isSafeRepoUrl(r.htmlUrl) ? r.htmlUrl : RELEASES_URL);
      tagLink.setAttribute("target", "_blank");
      tagLink.setAttribute("rel", "noopener noreferrer");
      const strong = document.createElement("strong");
      strong.textContent = r.tag;
      tagLink.appendChild(strong);
      tdTag.appendChild(tagLink);

      const tdKind = document.createElement("td");
      tdKind.textContent = r.prerelease
        ? isEn
          ? "Preview"
          : "预览版"
        : isEn
          ? "Release"
          : "正式版";

      const tdDate = document.createElement("td");
      tdDate.className = "tnum";
      tdDate.textContent = typeof r.publishedAt === "string" ? r.publishedAt.slice(0, 10) : "";

      const tdAssets = document.createElement("td");
      const abiEntries = [
        { label: "arm64-v8a", asset: r.apk },
        { label: "x86_64", asset: r.apkX86_64 },
        { label: "universal", asset: r.apkUniversal },
      ].filter((item) => item.asset && isSafeRepoUrl(item.asset.url));

      if (abiEntries.length === 0) {
        tdAssets.textContent = "—";
      } else {
        const wrap = document.createElement("div");
        wrap.className = "history-abi-links";
        abiEntries.forEach(({ label, asset }) => {
          const a = document.createElement("a");
          a.className = "history-abi-pill tnum";
          setAssetLink(a, asset.url);
          if (typeof asset.name === "string" && SAFE_ASSET_RE.test(asset.name)) {
            a.setAttribute("title", asset.name);
          }
          const sz = formatBytesClient(asset.size);
          a.appendChild(document.createTextNode(sz ? `${label} (${sz})` : label));
          a.appendChild(createDownloadIconNode());
          wrap.appendChild(a);
        });
        tdAssets.appendChild(wrap);
      }

      tr.append(tdTag, tdKind, tdDate, tdAssets);
      frag.appendChild(tr);
    });
    if (frag.childNodes.length > 0) {
      tbody.replaceChildren(frag);
    }
  }

  function applyReleaseHydration(data) {
    if (!data || typeof data !== "object") return;
    // 严格校验 typeof === 'number'，绝不将 null 误写成 0
    if (typeof data.stars === "number" && Number.isFinite(data.stars)) {
      animateStarNodes(data.stars);
    }

    // 文档/引导等无发行节点页面仅刷新 Star 数，跳过耗时的下载卡与历史表遍历
    if (!hasReleaseNodes) return;

    const latest = data.latest;
    const apk = latest?.apk;
    if (!latest || !apk || !isSafeRepoUrl(apk.url) || !SAFE_TAG_RE.test(latest.tag || "")) return;

    const sizeStr = formatBytesClient(apk.size);
    const dateStr = typeof latest.publishedAt === "string" ? latest.publishedAt.slice(0, 10) : "";
    const metaStr = sizeStr ? `${latest.tag} · ${sizeStr}` : latest.tag;
    const releasePageUrl = isSafeRepoUrl(latest.htmlUrl) ? latest.htmlUrl : RELEASES_URL;

    document.querySelectorAll("[data-release-apk-link]").forEach((a) => setAssetLink(a, apk.url));
    // 首页主下载胶囊仅写包体积，与 SSR 严格幂等避免首屏 CTA 跳宽 CLS
    document.querySelectorAll("[data-release-apk-size]").forEach((el) => {
      el.textContent = sizeStr || latest.tag;
    });
    document.querySelectorAll("[data-release-apk-meta]").forEach((el) => {
      el.textContent = metaStr;
    });
    document.querySelectorAll("[data-release-latest-tag]").forEach((el) => {
      el.textContent = latest.tag;
    });
    document.querySelectorAll("[data-release-latest-date]").forEach((el) => {
      el.textContent = dateStr;
    });
    document.querySelectorAll("[data-release-latest-page]").forEach((a) => {
      a.setAttribute("href", releasePageUrl);
    });

    // 全量更新三架构卡片与三架构 SHA-256 校验行
    syncArchCardAndSha("arm64-v8a", latest.apk, latest.tag, dateStr, releasePageUrl);
    syncArchCardAndSha("x86_64", latest.apkX86_64, latest.tag, dateStr, releasePageUrl);
    syncArchCardAndSha("universal", latest.apkUniversal, latest.tag, dateStr, releasePageUrl);
    syncVerifyCommandsForArch(activeVerifyArch);

    if (isSafeRepoUrl(latest.shaSumsUrl)) {
      document.querySelectorAll("[data-release-shasums-link]").forEach((a) => {
        setAssetLink(a, latest.shaSumsUrl);
        a.hidden = false;
      });
    } else {
      document.querySelectorAll("[data-release-shasums-link]").forEach((a) => {
        a.hidden = true;
      });
    }

    syncResourcePackNode(
      latest.resourceFull,
      "[data-release-resfull-link]",
      "[data-release-resfull-label]",
      "[data-release-resfull-fallback]",
    );
    syncResourcePackNode(
      latest.resourceLite,
      "[data-release-reslite-link]",
      "[data-release-reslite-label]",
      "[data-release-reslite-fallback]",
    );

    // 同步双通道最新预发布版（含首页分裂菜单双向同步）
    const pre =
      data.latestPrerelease &&
      data.latestPrerelease.tag !== latest.tag &&
      data.latestPrerelease.apk &&
      isSafeRepoUrl(data.latestPrerelease.apk.url)
        ? data.latestPrerelease
        : null;
    const splitPreSize = pre ? formatBytesClient(pre.apk.size) : "";
    document.querySelectorAll("[data-release-split-pre-link]").forEach((a) => {
      setAssetLink(a, pre ? pre.apk.url : a.dataset.fallbackHref || RELEASES_URL);
    });
    document.querySelectorAll("[data-release-split-pre-tag]").forEach((el) => {
      el.textContent = pre ? pre.tag : el.dataset.fallbackTag || "Beta";
    });
    document.querySelectorAll("[data-release-split-pre-size]").forEach((el) => {
      el.textContent = pre
        ? splitPreSize || pre.tag
        : el.dataset.fallbackSize || (isEn ? "Channel" : "查看");
    });

    document.querySelectorAll("[data-release-pre-wrap]").forEach((el) => {
      el.hidden = !pre;
    });
    document.querySelectorAll("[data-release-pre-empty]").forEach((el) => {
      el.hidden = Boolean(pre);
    });
    if (pre) {
      const preSize = formatBytesClient(pre.apk.size);
      const preDate = typeof pre.publishedAt === "string" ? pre.publishedAt.slice(0, 10) : "";
      const preMeta = [pre.tag, preSize].filter(Boolean).join(" · ");
      const preSub = [pre.tag, preSize, preDate].filter(Boolean).join(" · ");
      document.querySelectorAll("[data-release-pre-link]").forEach((a) => {
        setAssetLink(a, pre.apk.url);
      });
      document.querySelectorAll("[data-release-pre-meta]").forEach((el) => {
        el.textContent = preMeta;
      });
      document.querySelectorAll("[data-release-pre-name]").forEach((el) => {
        el.textContent = pre.apk.name;
      });
      document.querySelectorAll("[data-release-pre-sub]").forEach((el) => {
        el.textContent = preSub;
      });
      if (isSafeRepoUrl(pre.htmlUrl)) {
        document.querySelectorAll("[data-release-pre-page]").forEach((a) => {
          a.setAttribute("href", pre.htmlUrl);
        });
      }
      const hasPreX86 = Boolean(pre.apkX86_64 && isSafeRepoUrl(pre.apkX86_64.url));
      const hasPreUni = Boolean(pre.apkUniversal && isSafeRepoUrl(pre.apkUniversal.url));
      document.querySelectorAll("[data-release-pre-variants]").forEach((el) => {
        el.hidden = !hasPreX86 && !hasPreUni;
      });
      document.querySelectorAll("[data-release-pre-x86_64-link]").forEach((a) => {
        if (hasPreX86) setAssetLink(a, pre.apkX86_64.url);
        a.hidden = !hasPreX86;
      });
      document.querySelectorAll("[data-release-pre-x86_64-label]").forEach((el) => {
        if (hasPreX86) {
          const s = formatBytesClient(pre.apkX86_64.size);
          el.textContent = s ? `x86_64 (${s})` : "x86_64";
        }
      });
      document.querySelectorAll("[data-release-pre-universal-link]").forEach((a) => {
        if (hasPreUni) setAssetLink(a, pre.apkUniversal.url);
        a.hidden = !hasPreUni;
      });
      document.querySelectorAll("[data-release-pre-universal-label]").forEach((el) => {
        if (hasPreUni) {
          const s = formatBytesClient(pre.apkUniversal.size);
          el.textContent = s ? `universal (${s})` : "universal";
        }
      });
    }

    hydrateHistoryTables(data.history);
  }

  /**
   * 浏览器端兜底：将 GitHub /releases 原始响应规整为与 Worker 一致的安全结构。
   */
  function normalizeClientReleases(rawList) {
    if (!Array.isArray(rawList) || rawList.length === 0) return null;

    const pickAssets = (assets) => {
      const list = (Array.isArray(assets) ? assets : []).filter(
        (a) =>
          a &&
          typeof a.name === "string" &&
          SAFE_ASSET_RE.test(a.name) &&
          isSafeRepoUrl(a.browser_download_url),
      );
      const pack = (a) =>
        a
          ? {
              name: a.name,
              url: a.browser_download_url,
              size: Number(a.size) || 0,
              sha256: extractDigest(a.digest),
            }
          : null;

      const apk = list.find((a) => /^PetitMeow-.*-arm64-v8a\.apk$/i.test(a.name)) || null;
      const apkX86 = list.find((a) => /^PetitMeow-.*-x86_64\.apk$/i.test(a.name)) || null;
      const apkUni =
        list.find((a) => /^PetitMeow-.*-universal\.apk$/i.test(a.name)) ||
        list.find(
          (a) =>
            /^PetitMeow-.*\.apk$/i.test(a.name) &&
            !/(?:arm64-v8a|armeabi-v7a|x86_64|x86)\.apk$/i.test(a.name),
        ) ||
        null;
      const resFull =
        list.find(
          (a) =>
            /^petitmeow-resource-v[^/]*\.zip$/i.test(a.name) &&
            !/-(?:lite|nomodels)\.zip$/i.test(a.name),
        ) ||
        list.find((a) => /^(?:.*-)?pi\.zip$/i.test(a.name)) ||
        null;
      const resLite =
        list.find((a) => /^petitmeow-resource-v[^/]*-(?:lite|nomodels)\.zip$/i.test(a.name)) ||
        list.find((a) => /^(?:.*-)?pi-nomodels\.zip$/i.test(a.name)) ||
        null;
      const shaSums =
        list.find((a) => /^(?:SHA256SUMS|checksums?)(?:\.txt)?$/i.test(a.name)) || null;

      return {
        apk: pack(apk),
        apkX86_64: pack(apkX86),
        apkUniversal: pack(apkUni),
        resourceFull: pack(resFull),
        resourceLite: pack(resLite),
        shaSumsUrl: shaSums ? shaSums.browser_download_url : null,
      };
    };

    const seen = new Set();
    const withApk = [];
    for (const r of rawList) {
      if (!r || r.draft || typeof r.tag_name !== "string" || !SAFE_TAG_RE.test(r.tag_name)) continue;
      if (seen.has(r.tag_name)) continue;
      seen.add(r.tag_name);
      const assets = pickAssets(r.assets);
      if (assets.apk) withApk.push({ raw: r, assets });
    }
    if (withApk.length === 0) return null;

    const stableIdx = withApk.findIndex((e) => !e.raw.prerelease);
    const stableEntry = stableIdx >= 0 ? withApk[stableIdx] : null;
    const primaryEntry = stableEntry || withApk[0];

    const preIdx = withApk.findIndex((e) => Boolean(e.raw.prerelease));
    const candidatePre = preIdx >= 0 ? withApk[preIdx] : null;
    let preEntry = null;
    if (candidatePre) {
      if (!stableEntry) {
        preEntry = candidatePre;
      } else {
        const preTime = Date.parse(candidatePre.raw.published_at || "");
        const stableTime = Date.parse(stableEntry.raw.published_at || "");
        const isNewer =
          Number.isFinite(preTime) && Number.isFinite(stableTime)
            ? preTime >= stableTime
            : preIdx < stableIdx;
        if (isNewer) preEntry = candidatePre;
      }
    }

    const toRecord = ({ raw: r, assets: a }) => ({
      tag: r.tag_name,
      name: r.name || r.tag_name,
      prerelease: Boolean(r.prerelease),
      publishedAt: r.published_at || r.created_at || "",
      htmlUrl: isSafeRepoUrl(r.html_url) ? r.html_url : RELEASES_URL,
      apk: a.apk,
      apkX86_64: a.apkX86_64,
      apkUniversal: a.apkUniversal,
      resourceFull: a.resourceFull,
      resourceLite: a.resourceLite,
      shaSumsUrl: a.shaSumsUrl,
    });

    const latest = toRecord(primaryEntry);
    const latestPrerelease = preEntry
      ? preEntry.raw.tag_name === primaryEntry.raw.tag_name
        ? latest
        : toRecord(preEntry)
      : null;

    return {
      source: "client-github-live",
      latest,
      latestStable: stableEntry ? latest : null,
      latestPrerelease,
      history: withApk.slice(0, 8).map(toRecord),
    };
  }

  async function hydrateGithubLive() {
    let gotLiveStars = false;
    let gotLiveReleases = false;

    const handleWorkerPayload = (data) => {
      applyReleaseHydration(data);
      if (data?.source === "worker-github-live") {
        gotLiveReleases = true;
      }
      if (
        (data?.source === "worker-github-live" || data?.source === "worker-partial-live") &&
        typeof data.stars === "number"
      ) {
        gotLiveStars = true;
      }
    };

    // 子页跳转优先命中 5 分钟 sessionStorage 缓存，减少重复请求 /api/github-live.json
    const cachedWorker = readSessionCache(CACHE_KEY_WORKER);
    if (cachedWorker) {
      handleWorkerPayload(cachedWorker);
    } else {
      try {
        // 省略 cache: "no-store"，允许浏览器正常复用 Worker 下发的 max-age=300 / SWR 缓存
        const res = await fetch("/api/github-live.json");
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === "object") {
            // 仅缓存真正的实时 Worker 响应，不将限流降级快照锁入 sessionStorage
            if (data.source === "worker-github-live") {
              writeSessionCache(CACHE_KEY_WORKER, data);
            }
            handleWorkerPayload(data);
          }
        }
      } catch {
        // 边缘接口不可达时继续走浏览器端 GitHub API 兜底
      }
    }

    // 降级直连 GitHub Releases / Repo API 时并行拉取，省去 1 次串行公网 RTT
    const fallbackTasks = [];

    if (hasReleaseNodes && !gotLiveReleases) {
      const cached = readSessionCache(CACHE_KEY_RELEASES);
      if (cached) {
        applyReleaseHydration(cached);
      } else {
        fallbackTasks.push(
          fetch(GH_RELEASES_API, {
            headers: { Accept: "application/vnd.github+json" },
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((raw) => {
              const normalized = raw ? normalizeClientReleases(raw) : null;
              if (normalized) {
                writeSessionCache(CACHE_KEY_RELEASES, normalized);
                applyReleaseHydration(normalized);
              }
            })
            .catch(() => {
              // 离线或 GitHub 直连受限时保留页面构建期静态快照
            }),
        );
      }
    }

    if (!gotLiveStars) {
      const cachedRepo = readSessionCache(CACHE_KEY_REPO);
      if (typeof cachedRepo?.stars === "number") {
        animateStarNodes(cachedRepo.stars);
      } else {
        fallbackTasks.push(
          fetch(GH_REPO_API, {
            headers: { Accept: "application/vnd.github+json" },
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((repo) => {
              if (typeof repo?.stargazers_count === "number") {
                writeSessionCache(CACHE_KEY_REPO, { stars: repo.stargazers_count });
                animateStarNodes(repo.stargazers_count);
              }
            })
            .catch(() => {
              // 离线或 GitHub 直连受限时保留现有 Star 文本
            }),
        );
      }
    }

    if (fallbackTasks.length > 0) {
      await Promise.all(fallbackTasks);
    }
  }

  initDownloadMirrorSwitcher();
  initVerifyArchTabs();
  hydrateGithubLive();
})();
