/**
 * 交互式任务参数速查与错误码排障中心客户端脚本（路由级按需加载，首页零增量）。
 * 功能：
 * 1. 关键词 + 分组/故障域 + 成熟度/级别多维实时组合筛选；
 * 2. 一键展开/折叠当前可见卡片与重置筛选；
 * 3. URL #task-* / #opt-* / #err-* / #symptom-* 深链进入与 hashchange 时自动重置冲突筛选、
 *    展开所属 <details> 卡片、平滑滚动定位并短暂高亮目标条目。
 */

(() => {
  "use strict";

  const root = document.querySelector("[data-ref-root]");
  if (!root) return;

  const isEn = document.documentElement.dataset.lang === "en";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mode = root.dataset.refRoot || "tasks";

  const searchInput = root.querySelector("[data-ref-search]");
  const clearBtn = root.querySelector("[data-ref-clear]");
  const groupBtns = Array.from(root.querySelectorAll("[data-ref-group]"));
  const maturityBtns = Array.from(root.querySelectorAll("[data-ref-maturity]"));
  const expandAllBtn = root.querySelector("[data-ref-expand-all]");
  const collapseAllBtn = root.querySelector("[data-ref-collapse-all]");
  const resetBtn = root.querySelector("[data-ref-reset]");
  const countEl = root.querySelector("[data-ref-count]");
  const emptyEl = root.querySelector("[data-ref-empty]");

  const items = Array.from(root.querySelectorAll("[data-ref-item]"));
  const sections = Array.from(root.querySelectorAll("[data-ref-section]"));
  // 启动时从 DOM textContent 与可选跨语补充词构建一次检索缓存，省去 HTML 双份重复体积
  const searchCorpusByItem = new Map(
    items.map((item) => [
      item,
      `${item.id || ""} ${item.dataset.group || ""} ${item.dataset.maturity || ""} ${item.dataset.searchAlt || ""} ${item.textContent || ""}`
        .replace(/\s+/g, " ")
        .toLowerCase(),
    ]),
  );

  let activeGroup = "all";
  let activeMaturity = "all";
  let highlightTimer = 0;
  let lastHighlighted = null;

  function syncPillGroup(btns, attrKey, currentVal) {
    btns.forEach((btn) => {
      const on = btn.dataset[attrKey] === currentVal;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  function updateCountLabel(visibleCount) {
    if (!countEl) return;
    const total = Number(countEl.dataset.total) || items.length;
    if (mode === "troubleshooting") {
      countEl.textContent = isEn
        ? `Showing ${visibleCount} / ${total} codes`
        : `当前显示 ${visibleCount} / ${total} 条`;
    } else {
      countEl.textContent = isEn
        ? `Showing ${visibleCount} / ${total} sections`
        : `当前显示 ${visibleCount} / ${total} 项`;
    }
  }

  function applyFilters() {
    const rawQ = (searchInput?.value || "").trim();
    const q = rawQ.toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    if (clearBtn) clearBtn.hidden = !rawQ;

    const matchedItems = [];
    const visibleBySection = new Map();

    for (const item of items) {
      const itemGroup = item.dataset.group || "";
      const itemMat = item.dataset.maturity || "";
      const corpus = searchCorpusByItem.get(item) || "";

      const groupOk = activeGroup === "all" || itemGroup === activeGroup;
      const matOk = activeMaturity === "all" || itemMat === activeMaturity;
      const queryOk = tokens.length === 0 || tokens.every((tk) => corpus.includes(tk));
      const matched = groupOk && matOk && queryOk;

      item.hidden = !matched;
      if (matched) {
        matchedItems.push(item);
        const sec = item.closest("[data-ref-section]");
        if (sec) {
          visibleBySection.set(sec, (visibleBySection.get(sec) || 0) + 1);
        }
      }
    }

    // 仅当关键词精搜命中总数确实较少（<= 5 条）时才自动展开卡片，避免宽泛搜索误展开前 5 项
    if (tokens.length > 0 && matchedItems.length > 0 && matchedItems.length <= 5) {
      for (const item of matchedItems) {
        item.open = true;
      }
    }

    for (const sec of sections) {
      sec.hidden = !visibleBySection.get(sec);
    }

    updateCountLabel(matchedItems.length);
    if (emptyEl) emptyEl.hidden = matchedItems.length > 0;
  }

  function resetFilters() {
    activeGroup = "all";
    activeMaturity = "all";
    if (searchInput) searchInput.value = "";
    syncPillGroup(groupBtns, "refGroup", "all");
    syncPillGroup(maturityBtns, "refMaturity", "all");
    applyFilters();
  }

  function focusDeepLink(rawHash) {
    if (!rawHash || rawHash === "#") return;
    let id = "";
    try {
      id = decodeURIComponent(rawHash.replace(/^#/, ""));
    } catch {
      return;
    }
    if (!id) return;
    const target = document.getElementById(id);
    if (!target || !root.contains(target)) return;

    // 若当前筛选隐藏了目标卡片或其所属分区，先自动清空筛选确保深链 100% 可见
    const parentCard = target.closest("[data-ref-item]");
    const parentSec = target.closest("[data-ref-section]");
    if (target.hidden || parentCard?.hidden || parentSec?.hidden) {
      resetFilters();
    }

    // 逐级展开所有祖先 <details> 及目标自身
    let node = target;
    while (node && node !== document.body) {
      if (node.tagName === "DETAILS") node.open = true;
      node = node.parentElement;
    }

    requestAnimationFrame(() => {
      target.scrollIntoView({
        behavior: reducedMotion.matches ? "auto" : "smooth",
        block: "center",
      });

      if (lastHighlighted && lastHighlighted !== target) {
        lastHighlighted.classList.remove("is-deep-highlight");
      }
      target.classList.add("is-deep-highlight");
      lastHighlighted = target;
      clearTimeout(highlightTimer);
      highlightTimer = window.setTimeout(() => {
        target.classList.remove("is-deep-highlight");
        if (lastHighlighted === target) lastHighlighted = null;
      }, 2400);
    });
  }

  searchInput?.addEventListener("input", applyFilters);
  clearBtn?.addEventListener("click", () => {
    if (searchInput) {
      searchInput.value = "";
      searchInput.focus();
    }
    applyFilters();
  });

  groupBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeGroup = btn.dataset.refGroup || "all";
      syncPillGroup(groupBtns, "refGroup", activeGroup);
      applyFilters();
    });
  });

  maturityBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeMaturity = btn.dataset.refMaturity || "all";
      syncPillGroup(maturityBtns, "refMaturity", activeMaturity);
      applyFilters();
    });
  });

  expandAllBtn?.addEventListener("click", () => {
    items.forEach((item) => {
      if (!item.hidden) item.open = true;
    });
  });

  collapseAllBtn?.addEventListener("click", () => {
    items.forEach((item) => {
      item.open = false;
    });
  });

  resetBtn?.addEventListener("click", resetFilters);

  // 同页点击锚点跳转（如跨参数引用或右侧 TOC）也自动展开并高亮
  root.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const href = link.getAttribute("href");
    if (href && href.length > 1) {
      window.setTimeout(() => focusDeepLink(href), 0);
    }
  });

  window.addEventListener("hashchange", () => focusDeepLink(window.location.hash));

  applyFilters();
  if (window.location.hash) {
    focusDeepLink(window.location.hash);
  }
})();
