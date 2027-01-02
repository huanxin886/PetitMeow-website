/**
 * PetitMeow 官网前端核心交互模块（一）：
 * - 统一模态栈（独占 Tab 焦点陷阱 / IME 安全 Esc / 零抖动滚动锁）与统一浮层关闭注册表；
 * - 同步 targetTheme View Transitions 圆心扩散换肤（C1 午后暖燕麦 #FDFBF5 / 暖松星夜 #151814）；
 * - 首页 L2 Hero 分裂下载胶囊（3-ABI 架构与预览通道下拉、键盘导航与 focusout 自动收起）；
 * - 移动端抽屉与文档底部目录抽屉（事件委托关闭，兼容懒克隆 TOC）；
 * - 全屏高清真机截图灯箱（按钮零吞点 + 10px 水平轴锁定滑切 + 键盘左右键与 Esc 恢复聚焦）；
 * - 全局搜索弹窗（IME 保护、并发去重与失败可重试索引、Enter 关闭防锁滚、事件委托与 ARIA 完整同步）。
 */

(() => {
  "use strict";

  const root = document.documentElement;
  const lang = root.dataset.lang === "en" ? "en" : "zh";
  const isEn = lang === "en";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const FOCUSABLE_SEL =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  /* ------------------------------------------------------------------------
     1. 统一最顶层模态栈（Tab 焦点陷阱 + IME 安全 Esc + 零抖动滚动锁）与浮层注册表
     ------------------------------------------------------------------------ */
  const modalStack = [];
  const dropdownRegistry = [];
  let bodyLocked = false;

  function registerDropdown(entry) {
    dropdownRegistry.push(entry);
  }

  function closeAllDropdowns(except = null, restoreFocus = false) {
    dropdownRegistry.forEach((d) => {
      if (d !== except && d.isOpen()) d.close(restoreFocus);
    });
  }

  function syncBodyScrollLock() {
    const shouldLock = modalStack.length > 0;
    if (shouldLock === bodyLocked) return;
    if (shouldLock) {
      // 仅在浏览器未生效 scrollbar-gutter: stable 且存在非悬浮滚动条时补偿 paddingRight
      const gutter = getComputedStyle(root).scrollbarGutter || "";
      const sbw = gutter.includes("stable") ? 0 : Math.max(0, window.innerWidth - root.clientWidth);
      document.body.style.overflow = "hidden";
      document.body.style.paddingRight = sbw > 0 ? `${sbw}px` : "";
      bodyLocked = true;
    } else {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
      bodyLocked = false;
    }
  }

  function pushModal(entry) {
    closeAllDropdowns(null, false);
    const idx = modalStack.findIndex((m) => m.id === entry.id);
    if (idx >= 0) modalStack.splice(idx, 1);
    modalStack.push(entry);
    syncBodyScrollLock();
  }

  function popModal(id) {
    const idx = modalStack.findIndex((m) => m.id === id);
    if (idx >= 0) modalStack.splice(idx, 1);
    syncBodyScrollLock();
  }

  function trapTabKey(container, e) {
    if (!container || e.key !== "Tab") return;
    const focusables = Array.from(container.querySelectorAll(FOCUSABLE_SEL)).filter(
      (el) => !el.hidden && el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden",
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener("click", (e) => {
    dropdownRegistry.forEach((d) => {
      if (d.isOpen() && !d.container.contains(e.target)) d.close(false);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const top = modalStack[modalStack.length - 1];
    if (top) {
      if (e.key === "Escape") {
        e.preventDefault();
        top.close(true);
      } else if (e.key === "Tab") {
        trapTabKey(top.container, e);
      } else if (typeof top.onKey === "function") {
        top.onKey(e);
      }
      return;
    }
    if (e.key === "Escape") {
      const openDrop = dropdownRegistry.find((d) => d.isOpen());
      if (openDrop) {
        e.preventDefault();
        openDrop.close(true);
      }
    }
  });

  /* ------------------------------------------------------------------------
     2. 轻提示 Toast & 共享外置 SVG Sprite 图标助手
     ------------------------------------------------------------------------ */
  const toastEl = document.querySelector("[data-toast]");
  let toastTimer = 0;
  function showToast(msg) {
    if (!toastEl || !msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-open");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("is-open"), 2600);
  }

  function setUseIcon(useEl, iconNameOrHref) {
    if (!useEl || !iconNameOrHref) return;
    const href = iconNameOrHref.includes("#")
      ? iconNameOrHref
      : `${window.__PM_ASSETS__?.sprite || ""}#icon-${iconNameOrHref}`;
    useEl.setAttribute("href", href);
  }

  /* ------------------------------------------------------------------------
     3. 同步 targetTheme View Transitions 圆心扩散换肤（C1 暖燕麦 #FDFBF5 / 暖松星夜 #151814）
     ------------------------------------------------------------------------ */
  let fallbackTimer = 0;
  function runFallback(mutate) {
    root.classList.add("theme-transitioning");
    mutate();
    clearTimeout(fallbackTimer);
    fallbackTimer = window.setTimeout(() => root.classList.remove("theme-transitioning"), 240);
  }

  function withCircleTransition(originEl, mutate, duration = 400) {
    if (reducedMotion.matches || typeof document.startViewTransition !== "function") {
      if (reducedMotion.matches) mutate();
      else runFallback(mutate);
      return;
    }
    const rect = originEl?.getBoundingClientRect?.();
    const hasRect = rect && (rect.width > 0 || rect.height > 0);
    const x = hasRect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = hasRect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    try {
      const vt = document.startViewTransition(() => mutate());
      vt.ready
        .then(() => {
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`] },
            {
              duration,
              easing: "cubic-bezier(0.23, 1, 0.32, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {
          // 连续点击打断上一帧过渡时由浏览器的 AbortError 正常收尾
        });
    } catch {
      runFallback(mutate);
    }
  }

  function initThemeToggle() {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    const themeBtns = Array.from(document.querySelectorAll("[data-theme-toggle]"));
    // 同步跟踪目标主题，防止 View Transitions 动画进行中快速双击丢失切换
    let targetTheme = root.dataset.theme === "dark" ? "dark" : "light";

    function syncThemeUI(mode) {
      const dark = mode === "dark";
      themeMeta?.setAttribute("content", dark ? "#151814" : "#FDFBF5");
      themeBtns.forEach((btn) => {
        btn.setAttribute("aria-pressed", String(dark));
      });
    }

    syncThemeUI(targetTheme);

    themeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        targetTheme = targetTheme === "dark" ? "light" : "dark";
        const next = targetTheme;
        withCircleTransition(btn, () => {
          root.dataset.theme = next;
          try {
            localStorage.setItem("pm_theme", next);
          } catch {
            // 隐私模式或存储受限时退化为当前会话生效
          }
          syncThemeUI(next);
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     4. 首页 L2 Hero 分裂下载胶囊（3-ABI 架构快速下拉 + 预览通道 + 键盘导航）
     ------------------------------------------------------------------------ */
  function initSplitDownload() {
    const wraps = Array.from(document.querySelectorAll("[data-split-dl]"));
    if (wraps.length === 0) return;

    wraps.forEach((wrap) => {
      const trigger = wrap.querySelector("[data-split-dl-trigger]");
      const menu = wrap.querySelector("[data-split-dl-menu]");
      if (!trigger || !menu) return;

      let isOpen = false;
      const getVisibleItems = () =>
        Array.from(menu.querySelectorAll('a[href], button:not([disabled])')).filter((el) => !el.hidden);

      const entry = {
        container: wrap,
        isOpen: () => isOpen,
        close,
      };
      registerDropdown(entry);

      function open() {
        if (isOpen) return;
        closeAllDropdowns(entry, false);
        isOpen = true;
        wrap.classList.add("is-open");
        menu.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
      }

      function close(restoreFocus = false) {
        if (!isOpen) return;
        isOpen = false;
        wrap.classList.remove("is-open");
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        if (restoreFocus) trigger.focus({ preventScroll: true });
      }

      trigger.addEventListener("click", () => {
        if (isOpen) close(false);
        else open();
      });

      trigger.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          open();
          const items = getVisibleItems();
          (e.key === "ArrowDown" ? items[0] : items[items.length - 1])?.focus();
        }
      });

      menu.addEventListener("keydown", (e) => {
        const items = getVisibleItems();
        if (items.length === 0) return;
        const curIdx = items.indexOf(document.activeElement);
        if (e.key === "ArrowDown") {
          e.preventDefault();
          items[(curIdx + 1 + items.length) % items.length]?.focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          items[(curIdx - 1 + items.length) % items.length]?.focus();
        } else if (e.key === "Home") {
          e.preventDefault();
          items[0]?.focus();
        } else if (e.key === "End") {
          e.preventDefault();
          items[items.length - 1]?.focus();
        }
      });

      menu.addEventListener("click", (e) => {
        if (e.target.closest("a")) close(false);
      });

      wrap.addEventListener("focusout", (e) => {
        // 仅当焦点明确移至容器外另一个元素时收起（relatedTarget 为 null 时由全局 click 负责，防止 Safari 点按钮或点标签误关）
        if (isOpen && e.relatedTarget && !wrap.contains(e.relatedTarget)) close(false);
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. 移动端抽屉与文档底部目录抽屉（接入统一模态栈 + 链接事件委托关闭）
     ------------------------------------------------------------------------ */
  function initDrawerPair(id, openSel, closeSel, modalSel, panelSel) {
    const modal = document.querySelector(modalSel);
    const openBtn = document.querySelector(openSel);
    if (!modal || !openBtn) return;

    const panel = modal.querySelector(panelSel) || modal;
    const closeBtns = modal.querySelectorAll(closeSel);
    let restoreOnClose = false;

    function close(shouldRestore = true) {
      if (modal.hidden) return;
      modal.hidden = true;
      openBtn.setAttribute("aria-expanded", "false");
      popModal(id);
      if (shouldRestore && restoreOnClose) openBtn.focus({ preventScroll: true });
    }

    function open() {
      restoreOnClose = true;
      modal.hidden = false;
      openBtn.setAttribute("aria-expanded", "true");
      pushModal({ id, container: panel, close });
      modal.querySelector(`button${closeSel}`)?.focus({ preventScroll: true });
    }

    openBtn.addEventListener("click", open);
    closeBtns.forEach((btn) => btn.addEventListener("click", () => close(true)));
    // 事件委托：同时覆盖静态链接与移动端 TOC 首次打开后懒克隆的目录链接
    modal.addEventListener("click", (e) => {
      if (e.target.closest("a")) close(false);
    });
  }

  /* ------------------------------------------------------------------------
     6. 全屏高清截图灯箱（按钮零吞点 + 10px 水平轴锁定滑切 + 键盘左右键与恢复聚焦）
     ------------------------------------------------------------------------ */
  function initLightbox() {
    const modal = document.querySelector("[data-lightbox]");
    const dialog = modal?.querySelector(".lightbox__dialog");
    const imgEl = modal?.querySelector("[data-lb-img]");
    const titleEl = modal?.querySelector("[data-lb-title]");
    const countEl = modal?.querySelector("[data-lb-count]");
    const capEl = modal?.querySelector("[data-lb-caption]");
    const prevBtn = modal?.querySelector("[data-lb-prev]");
    const nextBtn = modal?.querySelector("[data-lb-next]");
    const stageEl = modal?.querySelector("[data-lb-stage]");
    if (!modal || !dialog || !imgEl) return () => {};

    let items = [];
    let idx = 0;
    let triggerEl = null;

    let swipeId = null;
    let swipeCaptured = false;
    let swipeAxis = "";
    let swipeX = 0;
    let swipeY = 0;

    function clearSwipe(e) {
      if (swipeId !== null && (!e || e.pointerId === swipeId)) {
        if (swipeCaptured) {
          try {
            stageEl?.releasePointerCapture?.(swipeId);
          } catch {
            // 指针已自然释放时忽略
          }
        }
        swipeId = null;
        swipeCaptured = false;
        swipeAxis = "";
      }
    }

    function render() {
      const cur = items[idx];
      if (!cur) return;
      imgEl.src = cur.src;
      imgEl.alt = cur.title;
      if (titleEl) titleEl.textContent = cur.title;
      if (countEl) countEl.textContent = `${idx + 1} / ${items.length}`;
      if (capEl) capEl.textContent = cur.caption || "";
    }

    function step(delta) {
      if (items.length < 2) return;
      idx = (idx + delta + items.length) % items.length;
      render();
    }

    function close(restore = true) {
      if (modal.hidden) return;
      clearSwipe();
      modal.hidden = true;
      popModal("lightbox");
      if (restore && triggerEl && typeof triggerEl.focus === "function") {
        triggerEl.focus({ preventScroll: true });
      }
    }

    function open(nextItems, startIdx, origin) {
      if (!Array.isArray(nextItems) || nextItems.length === 0) return;
      items = nextItems;
      idx = ((startIdx % items.length) + items.length) % items.length;
      triggerEl = origin || document.activeElement;
      render();
      modal.hidden = false;
      pushModal({
        id: "lightbox",
        container: dialog,
        close,
        onKey: (e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            step(-1);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            step(1);
          }
        },
      });
      modal.querySelector("button[data-lb-close]")?.focus({ preventScroll: true });
    }

    modal.querySelectorAll("[data-lb-close]").forEach((b) => b.addEventListener("click", () => close(true)));
    prevBtn?.addEventListener("click", () => step(-1));
    nextBtn?.addEventListener("click", () => step(1));

    // 仅在非子按钮左键按下且满足 10px 水平轴锁定后才 capture，杜绝吞掉上下张按钮点击或竖滑误切
    stageEl?.addEventListener("pointerdown", (e) => {
      if (swipeId !== null) return;
      if (e.button && e.button !== 0) return;
      if (e.target.closest("button")) return;
      swipeId = e.pointerId;
      swipeCaptured = false;
      swipeAxis = "";
      swipeX = e.clientX;
      swipeY = e.clientY;
    });
    stageEl?.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId !== swipeId || swipeAxis) return;
        const dx = e.clientX - swipeX;
        const dy = e.clientY - swipeY;
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        if (absX <= 10 && absY <= 10) return;
        if (absX > absY) {
          swipeAxis = "x";
          try {
            stageEl.setPointerCapture?.(e.pointerId);
            swipeCaptured = true;
          } catch {
            swipeCaptured = false;
          }
        } else {
          clearSwipe(e);
        }
      },
      { passive: true },
    );
    stageEl?.addEventListener("pointerup", (e) => {
      if (e.pointerId !== swipeId) return;
      const wasHorizontal = swipeAxis === "x";
      const dx = e.clientX - swipeX;
      clearSwipe(e);
      if (wasHorizontal && Math.abs(dx) > 48) step(dx < 0 ? 1 : -1);
    });
    stageEl?.addEventListener("pointercancel", clearSwipe);
    stageEl?.addEventListener("lostpointercapture", clearSwipe);

    return open;
  }

  /* ------------------------------------------------------------------------
     7. 全局锚点折叠块自动展开助手（覆盖更新日志历史组、README 折叠表与速查卡）
     ------------------------------------------------------------------------ */
  let anchorFlashTimer = 0;
  let lastAnchorEl = null;

  function expandAndRevealHash(rawHash, shouldScroll = true) {
    if (!rawHash || rawHash === "#") return;
    let id = "";
    try {
      id = decodeURIComponent(rawHash.replace(/^#/, ""));
    } catch {
      return;
    }
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;

    let openedDetails = false;
    let node = target;
    while (node && node !== document.body) {
      if (node.tagName === "DETAILS" && !node.open) {
        node.open = true;
        openedDetails = true;
      }
      node = node.parentElement;
    }

    if (shouldScroll || openedDetails) {
      requestAnimationFrame(() => {
        target.scrollIntoView({
          behavior: reducedMotion.matches ? "auto" : "smooth",
          block: "start",
        });
        if (lastAnchorEl && lastAnchorEl !== target) {
          lastAnchorEl.classList.remove("is-anchor-flash");
        }
        target.classList.add("is-anchor-flash");
        lastAnchorEl = target;
        clearTimeout(anchorFlashTimer);
        anchorFlashTimer = window.setTimeout(() => {
          target.classList.remove("is-anchor-flash");
          if (lastAnchorEl === target) lastAnchorEl = null;
        }, 1800);
      });
    }
  }

  function initHashDetailsOpener() {
    if (window.location.hash) {
      expandAndRevealHash(window.location.hash, false);
    }
    window.addEventListener("hashchange", () => expandAndRevealHash(window.location.hash, true));
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const hash = a.getAttribute("href");
      if (hash && hash.length > 1) {
        window.setTimeout(() => expandAndRevealHash(hash, true), 0);
      }
    });
  }

  /* ------------------------------------------------------------------------
     8. 全局全文加权高亮搜索弹窗（分类过滤 / 拼音别名 / 错码置顶 / <mark> ±70 字窗口）
     ------------------------------------------------------------------------ */
  const SEARCH_KIND_LABELS = isEn
    ? {
        error: "Error",
        task: "Task",
        option: "Option",
        guide: "Guide",
        doc: "Doc",
        changelog: "Log",
      }
    : {
        error: "故障码",
        task: "任务",
        option: "参数",
        guide: "引导",
        doc: "文档",
        changelog: "日志",
      };

  function matchesSearchCategory(kind, filter) {
    if (filter === "all") return true;
    if (filter === "error") return kind === "error";
    if (filter === "task_option") return kind === "task" || kind === "option";
    if (filter === "guide_doc") return kind === "guide" || kind === "doc";
    if (filter === "changelog") return kind === "changelog";
    return true;
  }

  function countBoundedHits(haystack, needle, maxHits = 5) {
    if (!haystack || !needle) return 0;
    let count = 0;
    let pos = 0;
    while (count < maxHits) {
      const idx = haystack.indexOf(needle, pos);
      if (idx === -1) break;
      count++;
      pos = idx + needle.length;
    }
    return count;
  }

  function appendHighlightedText(parentEl, rawText, tokens) {
    const text = String(rawText || "");
    if (!text) return;
    if (!tokens || tokens.length === 0) {
      parentEl.appendChild(document.createTextNode(text));
      return;
    }
    const lower = text.toLowerCase();
    const spans = [];
    for (const tk of tokens) {
      if (!tk) continue;
      let pos = 0;
      let guard = 0;
      while (guard < 16) {
        const idx = lower.indexOf(tk, pos);
        if (idx === -1) break;
        spans.push([idx, idx + tk.length]);
        pos = idx + tk.length;
        guard++;
      }
    }
    if (spans.length === 0) {
      parentEl.appendChild(document.createTextNode(text));
      return;
    }
    spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [spans[0]];
    for (let i = 1; i < spans.length; i++) {
      const prev = merged[merged.length - 1];
      const cur = spans[i];
      if (cur[0] <= prev[1]) {
        if (cur[1] > prev[1]) prev[1] = cur[1];
      } else {
        merged.push(cur);
      }
    }
    let cursor = 0;
    for (const [start, end] of merged) {
      if (start > cursor) {
        parentEl.appendChild(document.createTextNode(text.slice(cursor, start)));
      }
      const mark = document.createElement("mark");
      mark.textContent = text.slice(start, end);
      parentEl.appendChild(mark);
      cursor = end;
    }
    if (cursor < text.length) {
      parentEl.appendChild(document.createTextNode(text.slice(cursor)));
    }
  }

  function buildContextWindow(bodyText, tokens, radius = 70) {
    const text = String(bodyText || "");
    if (!text) return "";
    const lower = text.toLowerCase();
    let bestIdx = -1;
    let bestLen = 0;
    for (const tk of tokens) {
      if (!tk) continue;
      const idx = lower.indexOf(tk);
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
        bestLen = tk.length;
      }
    }
    if (bestIdx === -1) {
      return text.length > radius * 2 ? `${text.slice(0, radius * 2).trim()}…` : text;
    }
    const start = Math.max(0, bestIdx - radius);
    const end = Math.min(text.length, bestIdx + bestLen + radius);
    const prefix = start > 0 ? "…" : "";
    const suffix = end < text.length ? "…" : "";
    return `${prefix}${text.slice(start, end).trim()}${suffix}`;
  }

  function normalizeSearchItem(raw) {
    const title = String(raw.t || raw.title || "");
    const pageTitle = String(raw.p || raw.pageTitle || "");
    const url = String(raw.u || raw.url || "/");
    const kind = String(raw.k || "doc");
    const id = String(raw.id || "");
    const body = String(raw.b || raw.excerpt || "");
    const kw = String(raw.kw || "");
    return {
      title,
      pageTitle,
      url,
      kind,
      id,
      body,
      kw,
      idL: id.toLowerCase(),
      titleL: title.toLowerCase(),
      pageL: pageTitle.toLowerCase(),
      kwL: kw.toLowerCase(),
      bodyL: body.toLowerCase(),
    };
  }

  function rankSearchItems(entries, rawQuery, filter = "all") {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q || !Array.isArray(entries)) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const item of entries) {
      if (!matchesSearchCategory(item.kind, filter)) continue;

      let allMatched = true;
      let score = 0;
      const exactId = Boolean(item.idL && item.idL === q);
      let idScored = exactId;
      if (exactId) score += 30;

      for (const tk of tokens) {
        const hitId = item.idL ? item.idL.includes(tk) : false;
        const hitTitle = item.titleL.includes(tk);
        const hitKw = item.kwL ? item.kwL.includes(tk) : false;
        const hitPage = item.pageL.includes(tk);
        const bodyHits = countBoundedHits(item.bodyL, tk, 5);

        if (!hitId && !hitTitle && !hitKw && !hitPage && bodyHits === 0) {
          allMatched = false;
          break;
        }

        // id 仅计分一次，彻底避免单 token 子串二次叠加反超精确 ID 命中
        if (hitId && !idScored) {
          score += item.idL === tk ? 30 : 14;
          idScored = true;
        }
        if (hitTitle) {
          score += 10;
          if (item.titleL.startsWith(tk)) score += 4;
        }
        if (hitKw) score += 6;
        if (hitPage) score += 3;
        if (bodyHits > 0) score += bodyHits * 2;
      }

      if (!allMatched) continue;

      // changelog 条目统一乘 0.25 降权，避免历史日志淹没排障码与正文手册
      if (item.kind === "changelog") {
        score *= 0.25;
      }
      scored.push({ item, score, exactId });
    }

    scored.sort((a, b) => Number(b.exactId) - Number(a.exactId) || b.score - a.score);
    return scored;
  }

  function initSearchModal() {
    const modal = document.querySelector("[data-search-modal]");
    const dialog = modal?.querySelector(".search-modal__dialog");
    const input = document.querySelector("[data-search-input]");
    const resultsEl = document.querySelector("[data-search-results]");
    if (!modal || !dialog || !input || !resultsEl) return;

    const openBtns = document.querySelectorAll("[data-search-open]");
    const closeBtns = modal.querySelectorAll("[data-search-close]");
    const filterBtns = Array.from(modal.querySelectorAll("[data-search-filter]"));
    const chipsWrap = modal.querySelector("[data-search-chips]");
    const chipBtns = Array.from(modal.querySelectorAll("[data-search-chip]"));
    const emptyEl = modal.querySelector("[data-search-empty]");
    const emptyText = resultsEl.dataset.emptyText || emptyEl?.textContent?.trim() || "";
    const noResultText = resultsEl.dataset.noresultText || "";
    const loadingText = isEn ? "Loading search index…" : "正在加载搜索索引…";
    const loadErrorText = isEn
      ? "Failed to load search index. Type again to retry."
      : "搜索索引加载失败，请重新输入重试。";

    let indexData = null;
    let indexPromise = null;
    let activeFilter = "all";
    let selectedIndex = -1;
    let lastTrigger = null;
    let closeTimer = 0;
    let isSearchOpen = false;

    if (emptyEl && resultsEl.childElementCount === 0) {
      resultsEl.hidden = true;
    }

    function ensureIndex() {
      if (indexData) return Promise.resolve(indexData);
      if (indexPromise) return indexPromise;
      const indexUrl =
        window.__PM_ASSETS__?.searchIndex ||
        (isEn ? "/assets/search-en.json" : "/assets/search-zh.json");
      indexPromise = fetch(indexUrl)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          if (!Array.isArray(data)) throw new Error("Invalid search index");
          indexData = data.map(normalizeSearchItem);
          return indexData;
        })
        .catch(() => {
          // 瞬态断网或 5xx 时重置 Promise，确保用户下次输入或重开可重试
          indexPromise = null;
          return null;
        });
      return indexPromise;
    }

    function clearResults(message) {
      resultsEl.textContent = "";
      if (emptyEl) {
        emptyEl.textContent = message;
        emptyEl.hidden = false;
        resultsEl.hidden = true;
      } else {
        const p = document.createElement("p");
        p.className = "search-modal__empty";
        p.textContent = message;
        resultsEl.appendChild(p);
      }
      selectedIndex = -1;
      if (chipsWrap) chipsWrap.hidden = Boolean(input.value.trim());
    }

    function updateSelection(nextIdx, shouldScroll = true) {
      const items = resultsEl.querySelectorAll(".search-result");
      if (items.length === 0) return;
      selectedIndex = (nextIdx + items.length) % items.length;
      items.forEach((el, idx) => {
        const selected = idx === selectedIndex;
        el.classList.toggle("is-selected", selected);
        el.setAttribute("aria-selected", String(selected));
        if (shouldScroll && selected) el.scrollIntoView({ block: "nearest" });
      });
    }

    function renderMatches(query) {
      const q = query.trim().toLowerCase();
      if (chipsWrap) chipsWrap.hidden = Boolean(q);
      if (!q) {
        clearResults(emptyText);
        return;
      }
      if (!indexData) {
        clearResults(loadingText);
        ensureIndex().then((loaded) => {
          if (!isSearchOpen) return;
          if (loaded) renderMatches(input.value);
          else if (input.value.trim()) clearResults(loadErrorText);
        });
        return;
      }
      const tokens = q.split(/\s+/).filter(Boolean);
      const scored = rankSearchItems(indexData, q, activeFilter);
      const top = scored.slice(0, 18);
      if (top.length === 0) {
        clearResults(noResultText);
        return;
      }

      const frag = document.createDocumentFragment();
      top.forEach(({ item }, idx) => {
        const a = document.createElement("a");
        const isFirst = idx === 0;
        a.className = isFirst ? "search-result is-selected" : "search-result";
        a.style.setProperty("--sr-i", String(idx));
        a.dataset.srIdx = String(idx);
        a.href = item.url;
        a.setAttribute("role", "option");
        a.setAttribute("aria-selected", String(isFirst));

        const head = document.createElement("div");
        head.className = "search-result__head";
        const titleSpan = document.createElement("span");
        titleSpan.className = "search-result__title";
        appendHighlightedText(titleSpan, item.title, tokens);

        const metaWrap = document.createElement("span");
        metaWrap.className = "search-result__meta";
        const badge = document.createElement("span");
        badge.className = `search-result__badge search-result__badge--${item.kind}`;
        badge.textContent = SEARCH_KIND_LABELS[item.kind] || item.kind;
        const pageSpan = document.createElement("span");
        pageSpan.className = "search-result__page";
        pageSpan.textContent = item.pageTitle;
        metaWrap.append(badge, pageSpan);

        head.append(titleSpan, metaWrap);

        const exc = document.createElement("p");
        exc.className = "search-result__excerpt";
        const snippet = buildContextWindow(item.body, tokens, 70);
        appendHighlightedText(exc, snippet, tokens);

        a.append(head, exc);
        frag.appendChild(a);
      });
      if (emptyEl) emptyEl.hidden = true;
      resultsEl.hidden = false;
      resultsEl.replaceChildren(frag);
      selectedIndex = 0;
    }

    function navigateToSearchHref(href) {
      if (!href) return;
      try {
        const dest = new URL(href, window.location.origin);
        if (dest.origin === window.location.origin && dest.pathname === window.location.pathname && dest.hash) {
          history.pushState(null, "", dest.hash);
          expandAndRevealHash(dest.hash, true);
          window.dispatchEvent(new HashChangeEvent("hashchange"));
          return;
        }
      } catch {
        // 回退标准跳转
      }
      window.location.href = href;
    }

    function closeSearch(restoreFocus = true) {
      if (!isSearchOpen) return;
      isSearchOpen = false;
      clearTimeout(closeTimer);
      modal.classList.remove("is-open");
      popModal("search");
      if (restoreFocus && lastTrigger && typeof lastTrigger.focus === "function") {
        lastTrigger.focus({ preventScroll: true });
      }
      if (reducedMotion.matches) {
        modal.hidden = true;
      } else {
        closeTimer = window.setTimeout(() => {
          if (!isSearchOpen) modal.hidden = true;
        }, 160);
      }
    }

    async function openSearch(triggerEl, openedBySlash = false) {
      if (isSearchOpen) return;
      clearTimeout(closeTimer);
      isSearchOpen = true;
      lastTrigger = triggerEl || document.activeElement;
      modal.hidden = false;
      pushModal({ id: "search", container: dialog, close: closeSearch });
      requestAnimationFrame(() => {
        if (!isSearchOpen) return;
        modal.classList.add("is-open");
        if (openedBySlash && input.value === "/") {
          input.value = "";
          clearResults(emptyText);
        }
        if (chipsWrap) chipsWrap.hidden = Boolean(input.value.trim());
        input.focus();
        input.select();
      });
      const loaded = await ensureIndex();
      if (!isSearchOpen) return;
      if (input.value.trim()) {
        if (loaded) renderMatches(input.value);
        else clearResults(loadErrorText);
      }
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFilter = btn.dataset.searchFilter || "all";
        filterBtns.forEach((b) => {
          const on = (b.dataset.searchFilter || "all") === activeFilter;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-pressed", String(on));
        });
        if (input.value.trim()) renderMatches(input.value);
        input.focus();
      });
    });

    resultsEl.addEventListener("pointerover", (e) => {
      if (!finePointer.matches) return;
      const item = e.target.closest(".search-result");
      if (!item || !resultsEl.contains(item)) return;
      const idx = Number(item.dataset.srIdx);
      if (Number.isInteger(idx) && idx !== selectedIndex) {
        updateSelection(idx, false);
      }
    });
    resultsEl.addEventListener("click", (e) => {
      const link = e.target.closest(".search-result");
      if (!link) return;
      const href = link.getAttribute("href");
      closeSearch(false);
      if (href && href.includes("#")) {
        try {
          const dest = new URL(href, window.location.origin);
          if (dest.origin === window.location.origin && dest.pathname === window.location.pathname) {
            e.preventDefault();
            navigateToSearchHref(href);
          }
        } catch {
          // 交由浏览器默认跳转处理
        }
      }
    });

    openBtns.forEach((btn) => btn.addEventListener("click", () => openSearch(btn)));
    closeBtns.forEach((btn) => btn.addEventListener("click", () => closeSearch(true)));
    chipBtns.forEach((chip) => {
      chip.addEventListener("click", () => {
        input.value = chip.dataset.searchChip || "";
        renderMatches(input.value);
        input.focus();
      });
    });

    input.addEventListener("input", () => renderMatches(input.value));
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        updateSelection(selectedIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updateSelection(selectedIndex - 1);
      } else if (e.key === "Enter") {
        const selected = resultsEl.querySelector(".search-result.is-selected");
        if (selected) {
          e.preventDefault();
          const href = selected.getAttribute("href");
          // 跳转前必须先关弹窗与解锁滚动，杜绝同页 #hash 锚点锁死正文
          closeSearch(false);
          navigateToSearchHref(href);
        }
      }
    });

    document.addEventListener(
      "keydown",
      (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (modalStack.length > 0 && !isSearchOpen) return;
        const tag = (e.target && e.target.tagName) || "";
        const editable = tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable);

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          if (!isSearchOpen) openSearch(document.activeElement, false);
          else closeSearch(true);
          return;
        }
        if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !editable && !isSearchOpen) {
          e.preventDefault();
          e.stopPropagation();
          openSearch(document.activeElement, true);
        }
      },
      { capture: true },
    );
  }

  const openLightbox = initLightbox();
  window.__PM__ = {
    isEn,
    reducedMotion,
    showToast,
    openLightbox,
    setUseIcon,
    expandAndRevealHash,
    normalizeSearchItem,
    rankSearchItems,
  };

  initThemeToggle();
  initSplitDownload();
  initDrawerPair("nav-drawer", "[data-drawer-open]", "[data-drawer-close]", "[data-drawer]", ".mobile-drawer__panel");
  initDrawerPair("docs-nav-sheet", "[data-mobile-docs-nav-open]", "[data-mobile-docs-nav-close]", "[data-mobile-docs-nav]", ".mobile-toc-sheet__panel");
  initDrawerPair("toc-sheet", "[data-mobile-toc-open]", "[data-mobile-toc-close]", "[data-mobile-toc]", ".mobile-toc-sheet__panel");
  initHashDetailsOpener();
  initSearchModal();
})();
