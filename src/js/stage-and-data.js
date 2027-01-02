/**
 * PetitMeow 官网前端核心交互模块（二）：
 * - 5 张真机实拍竖屏手机双机叠放舞台（1:1 阻尼跟手拖拽、10px 方向滞回锁定、Apple flick 切张、out<->stack 无残影瞬移、灯箱）；
 * - 首页 L2 舞台透明底「缇卡」可中断 WAAPI 弹跳 + 气泡原点轻弹（自动遵循 reduced-motion）；
 * - 零强制同步布局（FSL）单 rAF 滚动驱动：吸顶毛玻璃、底部 Scroll Cue 滚离淡出、ResizeObserver 缓存进度的返回顶部环；
 * - 防留白滚动逐层展开（IO + 轻量 rAF passive scroll 兜底 + 全部展开即解绑 + beforeprint 全展开）；
 * - 读写分离的滑动胶囊 Tab、纯 GPU scaleX 核对清单进度条、FAQ、外置 Sprite 复制按钮、TOC 高亮。
 * （实时 GitHub Star 与 Release 全字段水合已拆分至 release-sync.js）
 */

(() => {
  "use strict";

  const PM = window.__PM__ || {};
  const isEn = Boolean(PM.isEn);
  const reducedMotion = PM.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)");
  const showToast = PM.showToast || (() => {});
  const openLightbox = PM.openLightbox || (() => {});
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

  /* ------------------------------------------------------------------------
     1. 真机 5 屏竖屏手机展示舞台（1:1 阻尼拖拽 + out<->stack 瞬移防残影 + 灯箱）
     ------------------------------------------------------------------------ */
  function initRealPhoneStage() {
    const stage = document.querySelector("[data-triptych]");
    const world = document.querySelector("[data-trip-world]");
    const rig = document.querySelector("[data-trip-rig]");
    const cards = Array.from(document.querySelectorAll("[data-trip-card]"));
    const dots = Array.from(document.querySelectorAll("[data-trip-go]"));
    const thumbEl = document.querySelector("[data-trip-thumb]");
    const prevBtns = Array.from(document.querySelectorAll("[data-trip-prev]"));
    const nextBtns = Array.from(document.querySelectorAll("[data-trip-next]"));
    if (!stage || !world || !rig || cards.length === 0) return;

    const N = cards.length;
    let activeIdx = 0;

    const lbItems = cards.map((c) => ({
      src: c.dataset.src || c.querySelector("img")?.getAttribute("src") || "",
      title: c.dataset.title || "",
      caption: c.dataset.caption || "",
    }));

    function updateMeta() {
      dots.forEach((d, i) => {
        const on = i === activeIdx;
        d.classList.toggle("is-active", on);
        d.setAttribute("aria-selected", String(on));
        d.tabIndex = on ? 0 : -1;
      });
      if (thumbEl) {
        thumbEl.style.transform = `translate3d(${activeIdx * 100}%, 0, 0)`;
      }
    }

    // 防残影瞬移状态：追踪 out <-> stack 跳变卡，双 rAF 后安全清除 .is-instant（零 FSL）
    const pendingInstant = new Set();
    let instantRaf1 = 0;
    let instantRaf2 = 0;

    function clearPendingInstantSchedule() {
      if (instantRaf1) {
        cancelAnimationFrame(instantRaf1);
        instantRaf1 = 0;
      }
      if (instantRaf2) {
        cancelAnimationFrame(instantRaf2);
        instantRaf2 = 0;
      }
    }

    function applySlots(allowInstantWrap = true) {
      clearPendingInstantSchedule();

      cards.forEach((card, idx) => {
        const prevSlot = card.dataset.slot || "";
        const dist = (idx - activeIdx + N) % N;
        const slot =
          dist === 0
            ? "center"
            : dist === 1
              ? "peek"
              : dist === N - 1
                ? "out"
                : "stack";
        const isWrapJump =
          allowInstantWrap &&
          ((prevSlot === "out" && slot === "stack") || (prevSlot === "stack" && slot === "out"));

        if (isWrapJump) {
          card.classList.add("is-instant");
          pendingInstant.add(card);
        } else if (pendingInstant.delete(card)) {
          // 连续快切时若该卡重新进入可见过渡槽位，立刻恢复 CSS transition
          card.classList.remove("is-instant");
        }

        card.dataset.slot = slot;
        const visible = dist === 0 || dist === 1;
        card.setAttribute("aria-hidden", String(!visible));
      });

      if (pendingInstant.size > 0) {
        instantRaf1 = requestAnimationFrame(() => {
          instantRaf1 = 0;
          instantRaf2 = requestAnimationFrame(() => {
            instantRaf2 = 0;
            pendingInstant.forEach((card) => card.classList.remove("is-instant"));
            pendingInstant.clear();
          });
        });
      }

      updateMeta();
    }

    function goTo(next) {
      activeIdx = ((next % N) + N) % N;
      applySlots(true);
    }

    prevBtns.forEach((b) => b.addEventListener("click", () => goTo(activeIdx - 1)));
    nextBtns.forEach((b) => b.addEventListener("click", () => goTo(activeIdx + 1)));

    dots.forEach((dot, i) => {
      dot.addEventListener("click", () => goTo(i));
      dot.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          goTo(i + 1);
          dots[(i + 1) % N]?.focus({ preventScroll: true });
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          goTo(i - 1);
          dots[(i - 1 + N) % N]?.focus({ preventScroll: true });
        }
      });
    });

    // Apple 级 1:1 阻尼跟手拖拽：10px 方向滞回锁定，仅在锁定水平拖拽时 capture，绝不抢占纵向滚屏或破坏卡片 click
    const LOCK_THRESHOLD = 10;
    const FLIP_DIST = 45;
    const FLICK_VELOCITY = 0.15;
    const MAX_DRAG_OFFSET = 56;

    let activePointerId = null;
    let hasCapture = false;
    let dragAxis = "";
    let dragStartX = 0;
    let dragStartY = 0;
    let lastMoveX = 0;
    let lastMoveTime = 0;
    let velocity = 0;
    let dragOffset = 0;
    let dragRaf = 0;
    let didDrag = false;
    let didDragResetTimer = 0;

    function rubberband(dx) {
      const abs = Math.abs(dx);
      const damped = (MAX_DRAG_OFFSET * (abs * 0.36)) / (MAX_DRAG_OFFSET + abs * 0.36);
      return dx < 0 ? -damped : damped;
    }

    function paintDragOffset() {
      dragRaf = 0;
      if (dragAxis !== "x" || reducedMotion.matches) return;
      rig.style.transform = `translate3d(${dragOffset.toFixed(1)}px, 0, 0)`;
    }

    function releaseDragState(pointerId, dx, commit) {
      if (dragRaf) {
        cancelAnimationFrame(dragRaf);
        dragRaf = 0;
      }

      const wasHorizontal = dragAxis === "x";
      const captured = hasCapture;
      const now = performance.now();
      const recentFlick = wasHorizontal && Math.abs(velocity) > FLICK_VELOCITY && now - lastMoveTime < 100;

      activePointerId = null;
      hasCapture = false;
      dragAxis = "";
      dragOffset = 0;

      if (captured) {
        try {
          world.releasePointerCapture?.(pointerId);
        } catch {
          // 指针已自然释放时忽略
        }
      }

      if (wasHorizontal) {
        rig.classList.remove("is-dragging");
        rig.style.transform = "";
        rig.style.willChange = "";

        // 宏任务末尾自动复位 didDrag，避免拖出容器未触发 click 时误吞下一次点击
        clearTimeout(didDragResetTimer);
        didDragResetTimer = window.setTimeout(() => {
          didDrag = false;
        }, 0);

        if (commit && (Math.abs(dx) > FLIP_DIST || recentFlick)) {
          const step = recentFlick ? (velocity < 0 ? 1 : -1) : dx < 0 ? 1 : -1;
          goTo(activeIdx + step);
        }
      }

      velocity = 0;
    }

    world.addEventListener("pointerdown", (e) => {
      if (activePointerId !== null) return;
      if (e.button && e.button !== 0) return;
      if (e.target.closest("button")) return;
      activePointerId = e.pointerId;
      hasCapture = false;
      dragAxis = "";
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastMoveX = e.clientX;
      lastMoveTime = performance.now();
      velocity = 0;
      dragOffset = 0;
      didDrag = false;
      clearTimeout(didDragResetTimer);
    });

    world.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId !== activePointerId) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;

        if (!dragAxis) {
          const absX = Math.abs(dx);
          const absY = Math.abs(dy);
          if (absX <= LOCK_THRESHOLD && absY <= LOCK_THRESHOLD) return;
          if (absY >= absX) {
            // 纵向滚屏意图优先：立即让出本次手势
            activePointerId = null;
            return;
          }
          dragAxis = "x";
          didDrag = true;
          try {
            world.setPointerCapture?.(e.pointerId);
            hasCapture = true;
          } catch {
            hasCapture = false;
          }
          rig.classList.add("is-dragging");
          if (!reducedMotion.matches) {
            rig.style.willChange = "transform";
          }
        }

        if (dragAxis !== "x") return;

        const now = performance.now();
        const dt = now - lastMoveTime;
        if (dt > 0) {
          const instantV = (e.clientX - lastMoveX) / dt;
          velocity = velocity * 0.35 + instantV * 0.65;
          lastMoveX = e.clientX;
          lastMoveTime = now;
        }

        if (!reducedMotion.matches) {
          dragOffset = rubberband(dx);
          if (!dragRaf) dragRaf = requestAnimationFrame(paintDragOffset);
        }
      },
      { passive: true },
    );

    world.addEventListener("pointerup", (e) => {
      if (e.pointerId !== activePointerId) return;
      releaseDragState(e.pointerId, e.clientX - dragStartX, true);
    });
    world.addEventListener("pointercancel", (e) => {
      if (e.pointerId !== activePointerId) return;
      releaseDragState(e.pointerId, 0, false);
    });
    world.addEventListener("lostpointercapture", (e) => {
      if (e.pointerId !== activePointerId) return;
      releaseDragState(e.pointerId, e.clientX - dragStartX, false);
    });
    // 未进入 capture 前若指针移出 world 后松手，兜底回收状态避免悬挂
    window.addEventListener("pointerup", (e) => {
      if (e.pointerId === activePointerId && !hasCapture) {
        releaseDragState(e.pointerId, e.clientX - dragStartX, true);
      }
    });
    window.addEventListener("pointercancel", (e) => {
      if (e.pointerId === activePointerId && !hasCapture) {
        releaseDragState(e.pointerId, 0, false);
      }
    });

    // 只响应可见槽位卡片：直接按 dataset.slot 判断，杜绝同步样式计算
    world.addEventListener("click", (e) => {
      if (didDrag) {
        didDrag = false;
        clearTimeout(didDragResetTimer);
        return;
      }
      const hitCard = e.target.closest("[data-trip-card]");
      if (!hitCard) return;
      const slot = hitCard.dataset.slot;
      if (slot === "peek") goTo(activeIdx + 1);
      else if (slot === "center") {
        openLightbox(lbItems, activeIdx, hitCard);
      }
    });

    applySlots(false);
  }

  /* ------------------------------------------------------------------------
     2. 首页 L2 舞台透明底「缇卡」互动气泡（可中断 WAAPI 弹跳 + 气泡原点轻弹）
     ------------------------------------------------------------------------ */
  function initTikaWidget() {
    const widget = document.querySelector("[data-tika-widget]");
    if (!widget) return;
    const btn = widget.querySelector("[data-tika-btn]");
    const bubble = widget.querySelector("[data-tika-bubble]");
    if (!btn || !bubble) return;

    const artEl = btn.querySelector(".art-figure") || btn;

    let phrases = [];
    try {
      const parsed = JSON.parse(widget.dataset.tikaPhrases || "[]");
      if (Array.isArray(parsed)) {
        phrases = parsed.filter((s) => typeof s === "string" && s.trim().length > 0);
      }
    } catch {
      phrases = [];
    }
    if (phrases.length === 0) return;

    const currentText = (bubble.textContent || "").trim();
    let idx = phrases.indexOf(currentText);
    if (idx < 0) idx = 0;

    let activeHopAnim = null;
    let activeBubbleAnim = null;

    function cancelActiveAnims() {
      activeHopAnim?.cancel();
      activeBubbleAnim?.cancel();
      activeHopAnim = null;
      activeBubbleAnim = null;
    }

    function cyclePhrase() {
      idx = (idx + 1) % phrases.length;
      bubble.textContent = phrases[idx];
      if (reducedMotion.matches) return;

      cancelActiveAnims();

      if (typeof artEl.animate === "function") {
        activeHopAnim = artEl.animate(
          [
            { transform: "translate3d(0,0,0) rotate(0deg) scale(1)" },
            { transform: "translate3d(0,-10px,0) rotate(-3deg) scale(1.04)", offset: 0.38 },
            { transform: "translate3d(0,0,0) rotate(0deg) scale(1)" },
          ],
          { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }

      if (typeof bubble.animate === "function") {
        activeBubbleAnim = bubble.animate(
          [
            { opacity: 0.35, transform: "scale(0.95) translate3d(0,4px,0)" },
            { opacity: 1, transform: "scale(1) translate3d(0,0,0)" },
          ],
          { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
        );
      }
    }

    btn.addEventListener("click", cyclePhrase);
    bubble.addEventListener("click", cyclePhrase);
    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches) cancelActiveAnims();
    });
  }

  /* ------------------------------------------------------------------------
     3. 吸顶顶栏毛玻璃、底部 Scroll Cue 淡出 & 返回顶部进度环（单 rAF，零 FSL）
     ------------------------------------------------------------------------ */
  function initScrollChrome() {
    const header = document.querySelector("[data-site-header]");
    const scrollCue = document.querySelector("[data-scroll-cue]");
    const bttBtn = document.querySelector("[data-back-to-top]");
    const ring = bttBtn?.querySelector(".btt-btn__progress");
    const CIRC = 125.66;
    let queued = false;
    let cachedMaxScroll = 1;

    function refreshMaxScroll() {
      cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    }

    function scheduleUpdate() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    }

    function update() {
      queued = false;
      // rAF 内只读 window.scrollY 并统一写入，绝不在修改 classList 后读 scrollHeight
      const y = window.scrollY;
      header?.classList.toggle("is-scrolled", y > 16);
      scrollCue?.classList.toggle("is-hidden", y > 72);
      if (bttBtn) {
        const ratio = Math.min(1, Math.max(0, y / cachedMaxScroll));
        bttBtn.classList.toggle("is-visible", y > 280);
        if (ring) ring.style.strokeDashoffset = (CIRC * (1 - ratio)).toFixed(2);
      }
    }

    refreshMaxScroll();
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => {
        refreshMaxScroll();
        scheduleUpdate();
      });
      ro.observe(document.documentElement);
    }
    window.addEventListener(
      "resize",
      () => {
        refreshMaxScroll();
        scheduleUpdate();
      },
      { passive: true },
    );
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    bttBtn?.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
    });
    update();
  }

  /* ------------------------------------------------------------------------
     4. 防留白滚动内容展开（IO + 轻量 rAF scroll 兜底 + beforeprint 全展开）
     ------------------------------------------------------------------------ */
  function initScrollReveal() {
    const nodes = Array.from(document.querySelectorAll("[data-reveal]"));
    if (nodes.length === 0) return;

    const pending = new Set();
    let io = null;
    let scrollRaf = 0;
    let scrollBound = false;
    let anchorBound = false;

    const detachPendingListeners = () => {
      if (scrollBound) {
        window.removeEventListener("scroll", onScrollFallback);
        scrollBound = false;
      }
      if (anchorBound) {
        document.removeEventListener("click", onAnchorClick);
        window.removeEventListener("hashchange", onHashChange);
        anchorBound = false;
      }
      if (scrollRaf) {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    };

    const markRevealed = (node) => {
      node.classList.add("is-revealed");
      if (pending.delete(node)) {
        io?.unobserve(node);
        if (pending.size === 0) detachPendingListeners();
      }
    };

    const revealAll = () => {
      nodes.forEach((n) => n.classList.add("is-revealed"));
      pending.clear();
      io?.disconnect();
      detachPendingListeners();
    };

    const checkPendingOnScroll = () => {
      scrollRaf = 0;
      if (pending.size === 0) {
        detachPendingListeners();
        return;
      }
      const cutoff = window.innerHeight * 1.05;
      const ready = [];
      pending.forEach((node) => {
        if (node.getBoundingClientRect().top <= cutoff) ready.push(node);
      });
      ready.forEach(markRevealed);
    };

    function onScrollFallback() {
      if (scrollRaf || pending.size === 0) return;
      scrollRaf = requestAnimationFrame(checkPendingOnScroll);
    }

    const revealUpToTarget = (hash) => {
      if (pending.size === 0 || !hash) return;
      let id = "";
      try {
        id = decodeURIComponent(hash.replace(/^#/, ""));
      } catch {
        revealAll();
        return;
      }
      const target = id ? document.getElementById(id) : null;
      if (!target) {
        revealAll();
        return;
      }
      const targetTop = target.getBoundingClientRect().top + window.scrollY + 120;
      const toReveal = [];
      pending.forEach((n) => {
        const top = n.getBoundingClientRect().top + window.scrollY;
        if (top <= targetTop || target.contains(n) || n.contains(target)) {
          toReveal.push(n);
        }
      });
      toReveal.forEach(markRevealed);
    };

    function onAnchorClick(e) {
      const a = e.target.closest('a[href^="#"]');
      if (a) revealUpToTarget(a.getAttribute("href"));
    }

    function onHashChange() {
      revealUpToTarget(window.location.hash);
    }

    if (reducedMotion.matches || !("IntersectionObserver" in window)) {
      revealAll();
      return;
    }

    document.documentElement.classList.add("js-reveal");

    io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          markRevealed(entry.target);
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px 40px 0px" },
    );

    // 读写分离：先批量读取首屏位置，再统一写入 class 或加入观察
    const initialCutoff = window.innerHeight * 0.98;
    const initialVisible = [];
    const toObserve = [];
    nodes.forEach((node) => {
      if (node.classList.contains("is-revealed")) return;
      if (node.getBoundingClientRect().top < initialCutoff) {
        initialVisible.push(node);
      } else {
        toObserve.push(node);
      }
    });
    initialVisible.forEach((node) => node.classList.add("is-revealed"));
    toObserve.forEach((node) => {
      pending.add(node);
      io.observe(node);
    });

    if (window.location.hash && pending.size > 0) {
      revealUpToTarget(window.location.hash);
    }

    // 仅当仍有待展开节点时挂兜底 scroll 与锚点监听，全部展开后立即自动解绑
    if (pending.size > 0) {
      window.addEventListener("scroll", onScrollFallback, { passive: true });
      scrollBound = true;
      document.addEventListener("click", onAnchorClick);
      window.addEventListener("hashchange", onHashChange);
      anchorBound = true;
    }

    window.addEventListener("beforeprint", revealAll);
    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches) revealAll();
    });
  }

  /* ------------------------------------------------------------------------
     5. 硬件加速滑动激活胶囊 Tab（读写分离 + translate3d 位移 + 漫游 tabIndex 与键盘导航）
     ------------------------------------------------------------------------ */
  function initPillTabGroup(rootSel, tabAttr, panelAttr) {
    const rootEl = document.querySelector(rootSel);
    if (!rootEl) return;
    const tabsWrap = rootEl.querySelector("[data-pill-tabs]");
    const indicator = tabsWrap?.querySelector("[data-tab-indicator]");
    const tabs = Array.from(rootEl.querySelectorAll(`[data-${tabAttr}]`));
    const panels = Array.from(rootEl.querySelectorAll(`[data-${panelAttr}]`));
    if (tabs.length === 0) return;

    const tabKey = tabAttr.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const panelKey = panelAttr.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    let moveRaf = 0;
    let lastW = -1;
    let lastH = -1;

    function moveIndicator() {
      moveRaf = 0;
      if (!tabsWrap || !indicator) return;
      const active = tabs.find((t) => t.classList.contains("is-active"));
      if (!active) return;
      // 先批量读取全部布局几何，再一次性写入样式，杜绝读写交错
      const width = active.offsetWidth;
      const height = active.offsetHeight;
      const left = active.offsetLeft;
      const top = active.offsetTop;

      if (width !== lastW) {
        indicator.style.width = `${width}px`;
        lastW = width;
      }
      if (height !== lastH) {
        indicator.style.height = `${height}px`;
        lastH = height;
      }
      indicator.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      indicator.classList.add("is-ready");
    }

    function scheduleIndicator() {
      if (moveRaf) return;
      moveRaf = requestAnimationFrame(moveIndicator);
    }

    function activateTab(tab, moveFocus = false) {
      const target = tab.dataset[tabKey];
      tabs.forEach((t) => {
        const on = t.dataset[tabKey] === target;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
      });
      panels.forEach((p) => {
        p.hidden = p.dataset[panelKey] !== target;
      });
      if (moveFocus) tab.focus({ preventScroll: true });
      scheduleIndicator();
    }

    // 同步初始漫游 tabIndex
    const initialActive = tabs.find((t) => t.classList.contains("is-active")) || tabs[0];
    tabs.forEach((t) => {
      t.tabIndex = t === initialActive ? 0 : -1;
    });

    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => activateTab(tab, false));
      tab.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          activateTab(tabs[(idx + 1) % tabs.length], true);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          activateTab(tabs[(idx - 1 + tabs.length) % tabs.length], true);
        } else if (e.key === "Home") {
          e.preventDefault();
          activateTab(tabs[0], true);
        } else if (e.key === "End") {
          e.preventDefault();
          activateTab(tabs[tabs.length - 1], true);
        }
      });
    });

    scheduleIndicator();
    window.addEventListener("resize", scheduleIndicator, { passive: true });
    document.fonts?.ready?.then(scheduleIndicator).catch(() => {});
  }

  /* ------------------------------------------------------------------------
     6. 首次启动核对清单（纯 GPU scaleX 进度条）& FAQ 折叠手风琴
     ------------------------------------------------------------------------ */
  function initChecklist() {
    const list = document.querySelector("[data-checklist]");
    if (!list) return;
    const KEY = "pm_checklist_v1";
    const inputs = Array.from(list.querySelectorAll("[data-check-input]"));
    const countEl = document.querySelector("[data-checklist-count]");
    const barEl = document.querySelector("[data-checklist-bar]");
    const fillEl = document.querySelector("[data-checklist-fill]");
    const resetBtn = document.querySelector("[data-checklist-reset]");

    let state = {};
    try {
      state = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    } catch {
      state = {};
    }

    function sync() {
      const checked = inputs.filter((i) => i.checked).length;
      const total = inputs.length;
      const ratio = total > 0 ? checked / total : 0;
      if (countEl) countEl.textContent = `${checked} / ${total}`;
      if (barEl) barEl.setAttribute("aria-valuenow", String(checked));
      if (fillEl) fillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    function persist() {
      const next = {};
      inputs.forEach((i) => {
        if (i.checked) next[i.dataset.checkInput] = true;
      });
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // 存储不可用时仅更新当前页面视图
      }
      sync();
    }

    inputs.forEach((input) => {
      input.checked = Boolean(state[input.dataset.checkInput]);
      input.addEventListener("change", persist);
    });
    resetBtn?.addEventListener("click", () => {
      inputs.forEach((i) => {
        i.checked = false;
      });
      persist();
    });
    sync();
  }

  function initFaq() {
    document.querySelectorAll("[data-faq-item]").forEach((item) => {
      const trigger = item.querySelector("[data-faq-trigger]");
      const panel = item.querySelector("[data-faq-panel]");
      if (!trigger || !panel) return;
      trigger.addEventListener("click", () => {
        const expanded = trigger.getAttribute("aria-expanded") === "true";
        trigger.setAttribute("aria-expanded", String(!expanded));
        panel.hidden = expanded;
      });
    });
  }

  /* ------------------------------------------------------------------------
     7. 剪贴板复制（WebView 权限回退 + 失败 Toast）& 文档 TOC 双向 Scroll-Spy 与懒克隆
     ------------------------------------------------------------------------ */
  async function writeClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // QQ/微信内置浏览器等 WebView 拒绝异步剪贴板时回退 textarea 同步复制
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } finally {
      ta.remove();
    }
    if (!ok) throw new Error("execCommand copy returned false");
  }

  function flashCopied(btn) {
    const labelEl = btn.querySelector(".copy-label");
    const useEl = btn.querySelector("use");
    if (!btn.dataset.origLabel && labelEl) btn.dataset.origLabel = labelEl.textContent;
    if (!btn.dataset.origIcon && useEl) btn.dataset.origIcon = useEl.getAttribute("href");

    btn.classList.add("is-copied");
    if (labelEl) labelEl.textContent = isEn ? "Copied" : "已复制";
    if (useEl) setUseIcon(useEl, "check");
    showToast(btn.dataset.copyToast || (isEn ? "Copied to clipboard" : "已复制到剪贴板"));

    clearTimeout(btn._copyTimer);
    btn._copyTimer = window.setTimeout(() => {
      btn.classList.remove("is-copied");
      if (labelEl && btn.dataset.origLabel) labelEl.textContent = btn.dataset.origLabel;
      if (useEl && btn.dataset.origIcon) setUseIcon(useEl, btn.dataset.origIcon);
    }, 1600);
  }

  function initCopyHandlers() {
    const copyFailedMsg = isEn ? "Copy failed — please copy manually" : "复制失败，请手动选中复制";

    document.addEventListener("click", async (e) => {
      const textBtn = e.target.closest("[data-copy-text]");
      if (textBtn) {
        const val = textBtn.dataset.copyText || "";
        if (!val) return;
        try {
          await writeClipboard(val);
          flashCopied(textBtn);
        } catch {
          showToast(copyFailedMsg);
        }
        return;
      }
      const codeBtn = e.target.closest("[data-copy-code]");
      if (codeBtn) {
        const codeEl = codeBtn.closest(".code-block")?.querySelector("pre code");
        if (!codeEl) return;
        try {
          await writeClipboard(codeEl.textContent || "");
          flashCopied(codeBtn);
        } catch {
          showToast(copyFailedMsg);
        }
        return;
      }
      const anchorBtn = e.target.closest("[data-copy-anchor]");
      if (anchorBtn) {
        const hash = anchorBtn.dataset.copyAnchor || "";
        if (!hash) return;
        try {
          await writeClipboard(`${window.location.origin}${window.location.pathname}${hash}`);
          history.replaceState(null, "", hash);
          flashCopied(anchorBtn);
        } catch {
          showToast(copyFailedMsg);
        }
      }
    });
  }

  function initTocScrollSpy() {
    const desktopList = document.querySelector("[data-toc-list]");
    if (!desktopList) return;
    const desktopLinks = Array.from(desktopList.querySelectorAll("[data-toc-link]"));
    if (desktopLinks.length === 0) return;

    const entries = desktopLinks
      .map((a) => ({ id: a.dataset.tocLink, el: document.getElementById(a.dataset.tocLink) }))
      .filter((item) => item.id && item.el);
    if (entries.length === 0) return;

    const mobileOpenBtn = document.querySelector("[data-mobile-toc-open]");
    const mobileList = document.querySelector("[data-mobile-toc-list]");
    let allTocLinks = Array.from(document.querySelectorAll("[data-toc-link]"));
    let activeHeadingId = "";
    let spyRaf = 0;

    function applyActiveToc(id) {
      allTocLinks.forEach((a) => {
        a.classList.toggle("is-active", a.dataset.tocLink === id);
      });
    }

    // 移动端目录抽屉首次点开时懒克隆桌面目录，省去全站文档页双份重复 HTML DOM
    function ensureMobileTocCloned() {
      if (!mobileList || mobileList.childElementCount > 0) return;
      const frag = document.createDocumentFragment();
      Array.from(desktopList.children).forEach((child) => {
        frag.appendChild(child.cloneNode(true));
      });
      mobileList.appendChild(frag);
      allTocLinks = Array.from(document.querySelectorAll("[data-toc-link]"));
      if (activeHeadingId) applyActiveToc(activeHeadingId);
    }

    mobileOpenBtn?.addEventListener("click", ensureMobileTocCloned);

    // 基于 passive scroll + 单 rAF 定位最后一个进入顶部 112px 线的标题，触底保底高亮末尾短章节
    function updateActiveHeading() {
      spyRaf = 0;
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;
      let nextId = entries[0].id;
      if (atBottom) {
        nextId = entries[entries.length - 1].id;
      } else {
        for (let i = 0; i < entries.length; i++) {
          if (entries[i].el.getBoundingClientRect().top <= 112) {
            nextId = entries[i].id;
          } else {
            break;
          }
        }
      }
      if (nextId !== activeHeadingId) {
        activeHeadingId = nextId;
        applyActiveToc(nextId);
      }
    }

    function scheduleSpy() {
      if (spyRaf) return;
      spyRaf = requestAnimationFrame(updateActiveHeading);
    }

    window.addEventListener("scroll", scheduleSpy, { passive: true });
    window.addEventListener("resize", scheduleSpy, { passive: true });
    updateActiveHeading();
  }

  function initMobileDocsNav() {
    const openBtn = document.querySelector("[data-mobile-docs-nav-open]");
    const bodyEl = document.querySelector("[data-mobile-docs-nav-body]");
    const sidebar = document.querySelector(".docs-sidebar");
    if (!openBtn || !bodyEl || !sidebar) return;

    openBtn.addEventListener("click", () => {
      if (bodyEl.childElementCount === 0) {
        const frag = document.createDocumentFragment();
        Array.from(sidebar.children).forEach((child) => {
          frag.appendChild(child.cloneNode(true));
        });
        bodyEl.appendChild(frag);
      }
      requestAnimationFrame(() => {
        bodyEl.querySelector(".docs-nav-link.is-current")?.scrollIntoView({ block: "nearest" });
      });
    });
  }

  initRealPhoneStage();
  initTikaWidget();
  initScrollChrome();
  initScrollReveal();
  initPillTabGroup("[data-backend-wizard]", "wizard-tab", "wizard-panel");
  initChecklist();
  initFaq();
  initCopyHandlers();
  initMobileDocsNav();
  initTocScrollSpy();
})();
