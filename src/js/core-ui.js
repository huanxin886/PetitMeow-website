/**
 * PetitMeow 官网前端核心交互模块（一）：
 * - 统一模态栈（独占 Tab 焦点陷阱 / IME 安全 Esc / 零抖动滚动锁）与统一浮层关闭注册表；
 * - 同步 targetTheme View Transitions 圆心扩散换肤（C1 午后暖燕麦 #FDFBF5 / 暖松星夜 #151814）；
 * - 首页 L2 Hero 分裂下载胶囊（3-ABI 架构与预览通道下拉、键盘导航与 focusout 自动收起）；
 * - 桌面安全三角形双栏文档菜单（纯数学防越界钳制零 FSL + 全键盘导航 + >768px 触控展开）；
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
        if (isOpen && !wrap.contains(e.relatedTarget)) close(false);
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. 桌面双栏多级菜单（安全三角形 + 全键盘导航 + >768px 触控展开 + 零 FSL 视口钳制）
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
    let resizeRaf = 0;
    let isOpen = false;
    let hoveredCat = null;
    const pointerTrail = [];

    const entry = {
      container: rootEl,
      isOpen: () => isOpen,
      close: closeMenu,
    };
    registerDropdown(entry);

    function resetPending() {
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      clearTimeout(switchTimer);
      pointerTrail.length = 0;
      hoveredCat = null;
    }

    // 纯数学按静态父锚点与视口宽度计算偏移，杜绝先写 left 再读 getBoundingClientRect() 的 FSL
    function clampPanelPosition() {
      const margin = 16;
      const vw = window.innerWidth;
      const panelWidth = Math.min(640, vw - margin * 2);
      const anchorLeft = rootEl.getBoundingClientRect().left;
      let desiredLeft = -120;
      const screenRight = anchorLeft + desiredLeft + panelWidth;
      if (screenRight > vw - margin) {
        desiredLeft -= screenRight - (vw - margin);
      }
      if (anchorLeft + desiredLeft < margin) {
        desiredLeft = margin - anchorLeft;
      }
      panel.style.left = `${Math.round(desiredLeft)}px`;
    }

    function openMenu() {
      clearTimeout(closeTimer);
      if (isOpen) return;
      closeAllDropdowns(entry, false);
      pointerTrail.length = 0;
      clearTimeout(switchTimer);
      clampPanelPosition();
      isOpen = true;
      rootEl.classList.add("is-open");
      panel.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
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

    function getRightFocusables() {
      const paneLinks = Array.from(rightCol.querySelectorAll(".mega-pane.is-active a, .mega-pane.is-active button"));
      const footLinks = Array.from(rightCol.querySelectorAll(".mega-panel__foot a"));
      return paneLinks.concat(footLinks);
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
          getRightFocusables()[0]?.focus();
        }
      });
    });

    rightCol.addEventListener("pointerenter", () => {
      clearTimeout(switchTimer);
      clearTimeout(closeTimer);
      hoveredCat = null;
    });
    rightCol.addEventListener("click", (e) => {
      if (e.target.closest("a")) closeMenu(false);
    });
    rightCol.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        leftCol.querySelector(".mega-cat.is-active")?.focus();
        return;
      }
      const items = getRightFocusables();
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

    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        openMenu();
        cats[0]?.focus();
      }
    });

    rootEl.addEventListener("focusout", (e) => {
      if (!rootEl.contains(e.relatedTarget)) closeMenu(false);
    });
    window.addEventListener(
      "resize",
      () => {
        if (!isOpen || resizeRaf) return;
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          if (isOpen) clampPanelPosition();
        });
      },
      { passive: true },
    );
  }

  /* ------------------------------------------------------------------------
     6. 移动端抽屉与文档底部目录抽屉（接入统一模态栈 + 链接事件委托关闭）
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
     7. 全屏高清截图灯箱（按钮零吞点 + 10px 水平轴锁定滑切 + 键盘左右键与恢复聚焦）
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
     8. 全局搜索弹窗（IME 保护、可重试索引、Enter 关窗防锁滚、事件委托与 ARIA 同步）
     ------------------------------------------------------------------------ */
  function initSearchModal() {
    const modal = document.querySelector("[data-search-modal]");
    const dialog = modal?.querySelector(".search-modal__dialog");
    const input = document.querySelector("[data-search-input]");
    const resultsEl = document.querySelector("[data-search-results]");
    if (!modal || !dialog || !input || !resultsEl) return;

    const openBtns = document.querySelectorAll("[data-search-open]");
    const closeBtns = modal.querySelectorAll("[data-search-close]");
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
      indexPromise = fetch(isEn ? "/search-en.json" : "/search-zh.json")
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          if (!Array.isArray(data)) throw new Error("Invalid search index");
          indexData = data;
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
      const scored = [];
      for (const item of indexData) {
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
        titleSpan.textContent = item.title;
        const pageSpan = document.createElement("span");
        pageSpan.className = "search-result__page";
        pageSpan.textContent = item.pageTitle;
        head.append(titleSpan, pageSpan);

        const exc = document.createElement("p");
        exc.className = "search-result__excerpt";
        exc.textContent = item.excerpt;

        a.append(head, exc);
        frag.appendChild(a);
      });
      if (emptyEl) emptyEl.hidden = true;
      resultsEl.hidden = false;
      resultsEl.replaceChildren(frag);
      selectedIndex = 0;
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
      // 在下一帧同步激活入场过渡、聚焦并全选旧词方便连续检索，同时清除偶发前导 `/`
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

    // 单一事件委托替代每次按键为结果项逐个绑定闭包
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
      if (e.target.closest(".search-result")) closeSearch(false);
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
          if (href) window.location.href = href;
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
  };

  initThemeToggle();
  initSplitDownload();
  initMegaMenu();
  initDrawerPair("nav-drawer", "[data-drawer-open]", "[data-drawer-close]", "[data-drawer]", ".mobile-drawer__panel");
  initDrawerPair("toc-sheet", "[data-mobile-toc-open]", "[data-mobile-toc-close]", "[data-mobile-toc]", ".mobile-toc-sheet__panel");
  initSearchModal();
})();
