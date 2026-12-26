/**
 * PetitMeow 官网前端核心交互模块（一）：
 * - 统一模态栈（独占 Tab 焦点陷阱 / Esc / 滚动锁，防止多模态冲突与 `/` 叠加搜索）；
 * - 同步 targetTheme View Transitions 圆心扩散换肤（C1 午后暖燕麦 #FDFBF5 / 暖松星夜 #151814）；
 * - 5 档多字体按需切换（未选字体 0 字节加载，顶栏下拉与移动抽屉全站同步）；
 * - 首页 L2 Hero 分裂下载胶囊（3-ABI 架构下拉菜单）；
 * - 桌面安全三角形双栏文档菜单（兼顾 >768px 粗指针触控点击展开）；
 * - 全屏高清真机截图灯箱（支持键盘左右键、触摸滑切与 Esc 恢复聚焦）；
 * - 全局搜索弹窗（第一时间 preventDefault 彻底杜绝 `/` 渗入搜索框）。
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
     1. 统一最顶层模态栈（Tab 焦点陷阱 + Esc + 滚动锁）
     ------------------------------------------------------------------------ */
  const modalStack = [];

  function syncBodyScrollLock() {
    document.body.style.overflow = modalStack.length > 0 ? "hidden" : "";
  }

  function pushModal(entry) {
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

  document.addEventListener("keydown", (e) => {
    const top = modalStack[modalStack.length - 1];
    if (!top) return;
    if (e.key === "Escape") {
      e.preventDefault();
      top.close(true);
    } else if (e.key === "Tab") {
      trapTabKey(top.container, e);
    } else if (typeof top.onKey === "function") {
      top.onKey(e);
    }
  });

  /* ------------------------------------------------------------------------
     2. 轻提示 Toast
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
     4. 顶栏 & 移动抽屉 5 档多字体按需切换（未选字体保持 0 字节加载）
     ------------------------------------------------------------------------ */
  function initFontPicker() {
    const picker = document.querySelector("[data-font-picker]");
    const trigger = picker?.querySelector("[data-font-trigger]");
    const menu = picker?.querySelector("[data-font-menu]");
    const currentLabels = Array.from(document.querySelectorAll("[data-font-current]"));
    const choiceBtns = Array.from(document.querySelectorAll("[data-font-choice]"));
    if (!picker && choiceBtns.length === 0) return;

    const SAFE_FONT_ID_RE = /^[a-z0-9-]+$/i;
    let isOpen = false;

    function openMenu() {
      if (!picker || !trigger || !menu || isOpen) return;
      isOpen = true;
      picker.classList.add("is-open");
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    }

    function closeMenu(restoreFocus = false) {
      if (!picker || !trigger || !menu || !isOpen) return;
      isOpen = false;
      picker.classList.remove("is-open");
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      if (restoreFocus) trigger.focus({ preventScroll: true });
    }

    function ensureFontStylesheet(fontId) {
      if (!fontId || fontId === "system" || !SAFE_FONT_ID_RE.test(fontId)) return;
      if (document.head.querySelector(`link[data-pm-font="${fontId}"]`)) return;
      const href = window.__PM_ASSETS__?.fonts?.[fontId];
      if (!href) return;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.pmFont = fontId;
      document.head.appendChild(link);
    }

    function syncFontUI(fontId) {
      let shortLabel = "";
      choiceBtns.forEach((btn) => {
        const active = btn.dataset.fontChoice === fontId;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-checked", String(active));
        if (active && !shortLabel && btn.dataset.fontShort) {
          shortLabel = btn.dataset.fontShort;
        }
      });
      if (shortLabel) {
        currentLabels.forEach((el) => {
          el.textContent = shortLabel;
        });
      }
    }

    function applyFont(fontId, sourceBtn) {
      if (!fontId || !SAFE_FONT_ID_RE.test(fontId)) return;
      ensureFontStylesheet(fontId);
      root.dataset.font = fontId;
      try {
        localStorage.setItem("pm_font", fontId);
      } catch {
        // 隐私模式或存储受限时退化为当前会话生效
      }
      syncFontUI(fontId);
      closeMenu(false);

      const fullTitle = choiceBtns
        .find((b) => b.dataset.fontChoice === fontId)
        ?.querySelector(".font-opt__title")
        ?.textContent?.trim();
      const displayName = fullTitle || sourceBtn?.dataset.fontShort || fontId;
      showToast(isEn ? `Font switched: ${displayName}` : `已切换字体：${displayName}`);
    }

    // 刷新页面恢复用户记忆字体时，立即同步顶栏和移动抽屉的选中状态与短标签
    syncFontUI(root.dataset.font || "kuaile");

    if (picker && trigger && menu) {
      const menuChoices = Array.from(menu.querySelectorAll("[data-font-choice]"));

      trigger.addEventListener("click", () => {
        if (isOpen) closeMenu(false);
        else openMenu();
      });

      trigger.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          openMenu();
          (menuChoices.find((b) => b.classList.contains("is-active")) || menuChoices[0])?.focus();
        }
      });

      menu.addEventListener("keydown", (e) => {
        if (menuChoices.length === 0) return;
        const curIdx = menuChoices.indexOf(document.activeElement);
        if (e.key === "ArrowDown") {
          e.preventDefault();
          menuChoices[(curIdx + 1 + menuChoices.length) % menuChoices.length]?.focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          menuChoices[(curIdx - 1 + menuChoices.length) % menuChoices.length]?.focus();
        }
      });

      document.addEventListener("click", (e) => {
        if (isOpen && !picker.contains(e.target)) closeMenu(false);
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen && modalStack.length === 0) {
          e.preventDefault();
          closeMenu(true);
        }
      });
    }

    choiceBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        applyFont(btn.dataset.fontChoice || "", btn);
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. 首页 L2 Hero 分裂下载胶囊（3-ABI 架构快速下拉）
     ------------------------------------------------------------------------ */
  function initSplitDownload() {
    const wraps = Array.from(document.querySelectorAll("[data-split-dl]"));
    if (wraps.length === 0) return;

    wraps.forEach((wrap) => {
      const trigger = wrap.querySelector("[data-split-dl-trigger]");
      const menu = wrap.querySelector("[data-split-dl-menu]");
      if (!trigger || !menu) return;

      let isOpen = false;

      function open() {
        if (isOpen) return;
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

      menu.querySelectorAll("a").forEach((a) => {
        a.addEventListener("click", () => close(false));
      });

      document.addEventListener("click", (e) => {
        if (isOpen && !wrap.contains(e.target)) close(false);
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen && modalStack.length === 0) {
          e.preventDefault();
          close(true);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     6. 桌面双栏多级菜单（安全三角形 + 键盘导航 + >768px 触控点击展开 + 视口钳制）
     ------------------------------------------------------------------------ */
  function pointInTriangle(p, a, b, c) {
    const sign = (p1, p2, p3) => (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
    const d1 = sign(p, a, b);
    const d2 = sign(p, b, c);
    const d3 = sign(p, c, a);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  }

  function initMegaMenu() {
    const rootEl = document.querySelector("[data-mega-root]");
    if (!rootEl) return;
    const trigger = rootEl.querySelector("[data-mega-trigger]");
    const panel = rootEl.querySelector("[data-mega-panel]");
    const leftCol = rootEl.querySelector("[data-mega-left]");
    const rightCol = rootEl.querySelector("[data-mega-right]");
    if (!trigger || !panel || !leftCol || !rightCol) return;

    const cats = Array.from(leftCol.querySelectorAll("[data-mega-cat]"));
    const panes = Array.from(rightCol.querySelectorAll("[data-mega-pane]"));

    const OPEN_DELAY = 120;
    const CLOSE_DELAY = 240;
    const TRIANGLE_HOLD_MS = 220;

    let openTimer = 0;
    let closeTimer = 0;
    let switchTimer = 0;
    let isOpen = false;
    let hoveredCat = null;
    const pointerTrail = [];

    function resetPending() {
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      clearTimeout(switchTimer);
      pointerTrail.length = 0;
      hoveredCat = null;
    }

    function clampPanelPosition() {
      panel.style.left = "-120px";
      const rect = panel.getBoundingClientRect();
      const margin = 16;
      let shift = 0;
      if (rect.right > window.innerWidth - margin) shift = window.innerWidth - margin - rect.right;
      if (rect.left + shift < margin) shift += margin - (rect.left + shift);
      if (shift !== 0) panel.style.left = `${Math.round(-120 + shift)}px`;
    }

    function openMenu() {
      clearTimeout(closeTimer);
      if (isOpen) return;
      pointerTrail.length = 0;
      clearTimeout(switchTimer);
      isOpen = true;
      rootEl.classList.add("is-open");
      panel.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      clampPanelPosition();
    }

    function closeMenu(restoreTrigger = false) {
      resetPending();
      if (!isOpen) return;
      isOpen = false;
      rootEl.classList.remove("is-open");
      panel.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      if (restoreTrigger) trigger.focus({ preventScroll: true });
    }

    function activateCategory(catId) {
      clearTimeout(switchTimer);
      cats.forEach((btn) => {
        const active = btn.dataset.megaCat === catId;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-expanded", active ? "true" : "false");
      });
      panes.forEach((pane) => {
        pane.classList.toggle("is-active", pane.dataset.megaPane === catId);
      });
    }

    // >768px 粗指针触控设备（如平板横屏）首次点击展开双栏菜单，再次点击直达文档页
    trigger.addEventListener("click", (e) => {
      if (!finePointer.matches && window.innerWidth > 768 && !isOpen) {
        e.preventDefault();
        openMenu();
      }
    });

    rootEl.addEventListener("pointermove", (e) => {
      if (!isOpen || !finePointer.matches) return;
      pointerTrail.push({ x: e.clientX, y: e.clientY });
      if (pointerTrail.length > 4) pointerTrail.shift();
    });

    rootEl.addEventListener("pointerenter", () => {
      if (!finePointer.matches) return;
      clearTimeout(closeTimer);
      if (isOpen) return;
      clearTimeout(openTimer);
      openTimer = window.setTimeout(openMenu, OPEN_DELAY);
    });

    rootEl.addEventListener("pointerleave", () => {
      if (!finePointer.matches) return;
      clearTimeout(openTimer);
      clearTimeout(switchTimer);
      hoveredCat = null;
      pointerTrail.length = 0;
      clearTimeout(closeTimer);
      closeTimer = window.setTimeout(() => closeMenu(false), CLOSE_DELAY);
    });

    cats.forEach((catBtn, idx) => {
      catBtn.addEventListener("pointerenter", (e) => {
        if (!finePointer.matches) return;
        const targetId = catBtn.dataset.megaCat;
        hoveredCat = targetId;
        clearTimeout(switchTimer);

        const prev = pointerTrail.length >= 2 ? pointerTrail[0] : null;
        const curr = { x: e.clientX, y: e.clientY };
        const rect = rightCol.getBoundingClientRect();

        if (prev && curr.x >= prev.x && rect.width > 0) {
          const topV = { x: rect.left, y: rect.top - 12 };
          const botV = { x: rect.left, y: rect.bottom + 12 };
          if (pointInTriangle(curr, prev, topV, botV)) {
            switchTimer = window.setTimeout(() => {
              if (isOpen && hoveredCat === targetId) activateCategory(targetId);
            }, TRIANGLE_HOLD_MS);
            return;
          }
        }
        activateCategory(targetId);
      });

      catBtn.addEventListener("pointerleave", () => {
        if (hoveredCat === catBtn.dataset.megaCat) hoveredCat = null;
      });
      catBtn.addEventListener("focus", () => {
        openMenu();
        activateCategory(catBtn.dataset.megaCat);
      });
      catBtn.addEventListener("click", () => activateCategory(catBtn.dataset.megaCat));

      catBtn.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          const next = cats[(idx + 1) % cats.length];
          activateCategory(next.dataset.megaCat);
          next.focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          const prev = cats[(idx - 1 + cats.length) % cats.length];
          activateCategory(prev.dataset.megaCat);
          prev.focus();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          activateCategory(catBtn.dataset.megaCat);
          rightCol.querySelector(".mega-pane.is-active a, .mega-pane.is-active button")?.focus();
        }
      });
    });

    rightCol.addEventListener("pointerenter", () => {
      clearTimeout(switchTimer);
      clearTimeout(closeTimer);
      hoveredCat = null;
    });
    rightCol.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        leftCol.querySelector(".mega-cat.is-active")?.focus();
      }
    });

    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        openMenu();
        cats[0]?.focus();
      }
    });

    document.addEventListener("click", (e) => {
      if (isOpen && !rootEl.contains(e.target)) closeMenu(false);
    });
    rootEl.addEventListener("focusout", (e) => {
      if (!rootEl.contains(e.relatedTarget)) closeMenu(false);
    });
    window.addEventListener("resize", () => {
      if (isOpen) clampPanelPosition();
    }, { passive: true });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isOpen && modalStack.length === 0) closeMenu(true);
    });
  }

  /* ------------------------------------------------------------------------
     7. 移动端抽屉与文档底部目录抽屉（接入统一模态栈）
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
    modal.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => close(false)));
  }

  /* ------------------------------------------------------------------------
     8. 全屏高清截图灯箱（支持键盘左右键、触摸滑切与恢复聚焦）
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
      swipeId = null;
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

    let swipeId = null;
    let swipeX = 0;
    const clearSwipe = (e) => {
      if (swipeId !== null && (!e || e.pointerId === swipeId)) {
        try {
          stageEl?.releasePointerCapture?.(swipeId);
        } catch {}
        swipeId = null;
      }
    };
    stageEl?.addEventListener("pointerdown", (e) => {
      if (swipeId !== null) return;
      swipeId = e.pointerId;
      swipeX = e.clientX;
      try {
        stageEl.setPointerCapture?.(e.pointerId);
      } catch {}
    });
    stageEl?.addEventListener("pointerup", (e) => {
      if (e.pointerId !== swipeId) return;
      const dx = e.clientX - swipeX;
      clearSwipe(e);
      if (Math.abs(dx) > 48) step(dx < 0 ? 1 : -1);
    });
    stageEl?.addEventListener("pointercancel", clearSwipe);
    stageEl?.addEventListener("lostpointercapture", clearSwipe);

    return open;
  }

  /* ------------------------------------------------------------------------
     9. 全局搜索弹窗（第一时间 preventDefault 防 `/` 渗入，且仅栈空时响应 `/`）
     ------------------------------------------------------------------------ */
  function initSearchModal() {
    const modal = document.querySelector("[data-search-modal]");
    const dialog = modal?.querySelector(".search-modal__dialog");
    const input = document.querySelector("[data-search-input]");
    const resultsEl = document.querySelector("[data-search-results]");
    if (!modal || !dialog || !input || !resultsEl) return;

    const openBtns = document.querySelectorAll("[data-search-open]");
    const closeBtns = modal.querySelectorAll("[data-search-close]");
    const emptyText = resultsEl.dataset.emptyText || "";
    const noResultText = resultsEl.dataset.noresultText || "";

    let indexData = null;
    let selectedIndex = -1;
    let lastTrigger = null;

    async function ensureIndex() {
      if (indexData) return indexData;
      try {
        const res = await fetch(isEn ? "/search-en.json" : "/search-zh.json");
        if (res.ok) indexData = await res.json();
      } catch {
        indexData = [];
      }
      return indexData || [];
    }

    function clearResults(message) {
      resultsEl.textContent = "";
      const p = document.createElement("p");
      p.className = "search-modal__empty";
      p.textContent = message;
      resultsEl.appendChild(p);
      selectedIndex = -1;
    }

    function updateSelection(nextIdx) {
      const items = resultsEl.querySelectorAll(".search-result");
      if (items.length === 0) return;
      selectedIndex = (nextIdx + items.length) % items.length;
      items.forEach((el, idx) => {
        el.classList.toggle("is-selected", idx === selectedIndex);
        if (idx === selectedIndex) el.scrollIntoView({ block: "nearest" });
      });
    }

    function renderMatches(query) {
      const q = query.trim().toLowerCase();
      if (!q) {
        clearResults(emptyText);
        return;
      }
      const tokens = q.split(/\s+/).filter(Boolean);
      const scored = [];
      for (const item of indexData || []) {
        const titleL = (item.title || "").toLowerCase();
        const pageL = (item.pageTitle || "").toLowerCase();
        const excL = (item.excerpt || "").toLowerCase();
        const combined = `${titleL} ${pageL} ${excL}`;
        if (!tokens.every((tk) => combined.includes(tk))) continue;
        let score = 0;
        for (const tk of tokens) {
          if (titleL.includes(tk)) score += 6;
          if (pageL.includes(tk)) score += 3;
          if (excL.includes(tk)) score += 1;
        }
        scored.push({ item, score });
      }
      scored.sort((a, b) => b.score - a.score);
      const top = scored.slice(0, 14);
      if (top.length === 0) {
        clearResults(noResultText);
        return;
      }

      resultsEl.textContent = "";
      top.forEach(({ item }, idx) => {
        const a = document.createElement("a");
        a.className = idx === 0 ? "search-result is-selected" : "search-result";
        a.href = item.url;
        a.setAttribute("role", "option");

        const head = document.createElement("div");
        head.className = "search-result__head";
        const titleSpan = document.createElement("span");
        titleSpan.className = "search-result__title";
        titleSpan.textContent = item.title;
        const pageSpan = document.createElement("span");
        pageSpan.className = "search-result__page";
        pageSpan.textContent = item.pageTitle;
        head.append(titleSpan, pageSpan);

        const exc = document.createElement("p");
        exc.className = "search-result__excerpt";
        exc.textContent = item.excerpt;

        a.append(head, exc);
        a.addEventListener("click", () => closeSearch(false));
        resultsEl.appendChild(a);
      });
      selectedIndex = 0;
    }

    function closeSearch(restoreFocus = true) {
      if (modal.hidden) return;
      modal.hidden = true;
      popModal("search");
      if (restoreFocus && lastTrigger && typeof lastTrigger.focus === "function") {
        lastTrigger.focus({ preventScroll: true });
      }
    }

    async function openSearch(triggerEl, openedBySlash = false) {
      if (!modal.hidden) return;
      lastTrigger = triggerEl || document.activeElement;
      modal.hidden = false;
      pushModal({ id: "search", container: dialog, close: closeSearch });
      // 在下一帧聚焦输入框，并在 `/` 唤起时清掉任何偶发渗入的前导 `/`
      requestAnimationFrame(() => {
        if (openedBySlash && input.value === "/") {
          input.value = "";
          clearResults(emptyText);
        }
        input.focus();
        if (!openedBySlash) input.select();
      });
      await ensureIndex();
      if (input.value.trim()) renderMatches(input.value);
    }

    openBtns.forEach((btn) => btn.addEventListener("click", () => openSearch(btn)));
    closeBtns.forEach((btn) => btn.addEventListener("click", () => closeSearch(true)));

    input.addEventListener("input", () => renderMatches(input.value));
    input.addEventListener("keydown", (e) => {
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
          window.location.href = selected.getAttribute("href");
        }
      }
    });

    document.addEventListener(
      "keydown",
      (e) => {
        if (modalStack.length > 0 && modal.hidden) return;
        const tag = (e.target && e.target.tagName) || "";
        const editable = tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable);

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          if (modal.hidden) openSearch(document.activeElement, false);
          else closeSearch(true);
          return;
        }
        if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !editable && modal.hidden) {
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
    root,
    lang,
    isEn,
    reducedMotion,
    finePointer,
    showToast,
    openLightbox,
  };

  initThemeToggle();
  initFontPicker();
  initSplitDownload();
  initMegaMenu();
  initDrawerPair("nav-drawer", "[data-drawer-open]", "[data-drawer-close]", "[data-drawer]", ".mobile-drawer__panel");
  initDrawerPair("toc-sheet", "[data-mobile-toc-open]", "[data-mobile-toc-close]", "[data-mobile-toc]", ".mobile-toc-sheet__panel");
  initSearchModal();
})();
