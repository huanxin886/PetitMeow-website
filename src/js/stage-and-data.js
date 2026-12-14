/**
 * PetitMeow 官网前端核心交互模块（二）：
 * - 5 张真机实拍竖屏手机三台扇面舞台（单 pointerId 拖拽、可见侧翼点击、中央点击全屏灯箱、离屏禁用焦点）；
 * - 明显丝滑的向下滚动逐层展开（[data-reveal]，threshold 0.12，rootMargin -48px，锚点跳转与 reduced-motion 即时显现）；
 * - 唯一 64px 顶栏滚动毛玻璃 + 返回顶部进度环（动态响应 prefers-reduced-motion）；
 * - 滑动激活胶囊 Tab（6 预设 & 3 后端向导）、持久化核对清单、FAQ、非空复制按钮、TOC 高亮；
 * - 实时 GitHub Star（严守 null 语义不误写 0）与 Release 全字段原子水合。
 */

(() => {
  "use strict";

  const PM = window.__PM__ || {};
  const isEn = Boolean(PM.isEn);
  const reducedMotion = PM.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = PM.finePointer || window.matchMedia("(hover: hover) and (pointer: fine)");
  const showToast = PM.showToast || (() => {});
  const openLightbox = PM.openLightbox || (() => {});

  /* ------------------------------------------------------------------------
     1. 真机 5 屏竖屏手机展示舞台（单 pointerId 拖拽 + 零空转 rAF + 灯箱）
     ------------------------------------------------------------------------ */
  function initRealPhoneStage() {
    const stage = document.querySelector("[data-triptych]");
    const world = document.querySelector("[data-trip-world]");
    const rig = document.querySelector("[data-trip-rig]");
    const cards = Array.from(document.querySelectorAll("[data-trip-card]"));
    const dots = Array.from(document.querySelectorAll("[data-trip-go]"));
    const titleEl = document.querySelector("[data-trip-title]");
    const countEl = document.querySelector("[data-trip-count]");
    const capEl = document.querySelector("[data-trip-caption]");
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
      const cur = cards[activeIdx];
      if (countEl) countEl.textContent = `${activeIdx + 1} / ${N}`;
      if (titleEl && cur.dataset.title) titleEl.textContent = cur.dataset.title;
      if (capEl && cur.dataset.caption) capEl.textContent = cur.dataset.caption;
      dots.forEach((d, i) => {
        const on = i === activeIdx;
        d.classList.toggle("is-active", on);
        d.setAttribute("aria-selected", String(on));
        d.tabIndex = on ? 0 : -1;
      });
    }

    function applySlots() {
      cards.forEach((card, idx) => {
        let diff = (idx - activeIdx + N) % N;
        if (diff > N / 2) diff -= N;
        const slot =
          diff === 0
            ? "center"
            : diff === -1
              ? "left"
              : diff === 1
                ? "right"
                : diff === -2
                  ? "far-left"
                  : "far-right";
        card.dataset.slot = slot;
        const visible = Math.abs(diff) <= 1;
        card.setAttribute("aria-hidden", String(!visible));
        // 离屏及非中央卡片内的交互控件禁止获焦
        const zoomBtn = card.querySelector("[data-phone-zoom]");
        if (zoomBtn) zoomBtn.tabIndex = slot === "center" ? 0 : -1;
      });
      updateMeta();
    }

    function goTo(next) {
      activeIdx = ((next % N) + N) % N;
      applySlots();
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

    // 绑定单一 pointerId 处理水平拖拽，配合 pointercancel 防多指/系统手势冲突
    let activePointerId = null;
    let dragStartX = 0;
    let didDrag = false;

    world.addEventListener("pointerdown", (e) => {
      if (activePointerId !== null) return;
      if (e.button && e.button !== 0) return;
      if (e.target.closest("button")) return;
      activePointerId = e.pointerId;
      dragStartX = e.clientX;
      didDrag = false;
    });
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId !== activePointerId) return;
        if (Math.abs(e.clientX - dragStartX) > 12) didDrag = true;
      },
      { passive: true },
    );
    const endDrag = (e, commit) => {
      if (e.pointerId !== activePointerId) return;
      const dx = e.clientX - dragStartX;
      activePointerId = null;
      if (commit && Math.abs(dx) > 45) goTo(activeIdx + (dx < 0 ? 1 : -1));
    };
    window.addEventListener("pointerup", (e) => endDrag(e, true));
    window.addEventListener("pointercancel", (e) => {
      endDrag(e, false);
      didDrag = false;
    });

    // 只响应实际命中的可见卡片：点击侧翼切换，点击中央手机打开高清灯箱
    world.addEventListener("click", (e) => {
      if (didDrag) {
        didDrag = false;
        return;
      }
      const zoomBtn = e.target.closest("[data-phone-zoom]");
      if (zoomBtn) {
        openLightbox(lbItems, activeIdx, zoomBtn);
        return;
      }
      const hitCard = e.target.closest("[data-trip-card]");
      if (!hitCard || getComputedStyle(hitCard).pointerEvents === "none") return;
      const slot = hitCard.dataset.slot;
      if (slot === "left") goTo(activeIdx - 1);
      else if (slot === "right") goTo(activeIdx + 1);
      else if (slot === "center") openLightbox(lbItems, activeIdx, hitCard.querySelector("[data-phone-zoom]") || hitCard);
    });

    // 事件驱动极轻 3D 微倾（上限 ±1.5° Y / ±1.0° X），动态响应 reduced-motion 变化立即归位
    let tiltRaf = 0;
    let nextRx = 0;
    let nextRy = 0;
    const applyTilt = () => {
      tiltRaf = 0;
      if (reducedMotion.matches) {
        rig.style.transform = "";
        return;
      }
      rig.style.transform =
        nextRx === 0 && nextRy === 0
          ? ""
          : `rotateX(${nextRx.toFixed(2)}deg) rotateY(${nextRy.toFixed(2)}deg)`;
    };

    stage.addEventListener(
      "pointermove",
      (e) => {
        if (!finePointer.matches || reducedMotion.matches) return;
        const rect = stage.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        nextRy = Math.max(-1.5, Math.min(1.5, nx * 1.5));
        nextRx = Math.max(-1.0, Math.min(1.0, -ny * 1.0));
        if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTilt);
      },
      { passive: true },
    );
    stage.addEventListener("pointerleave", () => {
      nextRx = 0;
      nextRy = 0;
      if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTilt);
    });
    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches) {
        nextRx = 0;
        nextRy = 0;
        rig.style.transform = "";
      }
    });

    applySlots();
  }

  /* ------------------------------------------------------------------------
     2. 唯一吸顶顶栏滚动毛玻璃 & 返回顶部进度环
     ------------------------------------------------------------------------ */
  function initScrollChrome() {
    const header = document.querySelector("[data-site-header]");
    const bttBtn = document.querySelector("[data-back-to-top]");
    const ring = bttBtn?.querySelector(".btt-btn__progress");
    const CIRC = 125.66;
    let queued = false;

    function update() {
      queued = false;
      const y = window.scrollY || document.documentElement.scrollTop;
      header?.classList.toggle("is-scrolled", y > 16);
      if (bttBtn) {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const ratio = Math.min(1, Math.max(0, y / maxScroll));
        bttBtn.classList.toggle("is-visible", y > 280);
        if (ring) ring.style.strokeDashoffset = (CIRC * (1 - ratio)).toFixed(2);
      }
    }

    window.addEventListener(
      "scroll",
      () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(update);
      },
      { passive: true },
    );
    bttBtn?.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
    });
    update();
  }

  /* ------------------------------------------------------------------------
     3. 明显丝滑的向下滚动内容展开（[data-reveal] + --stagger-i）
     ------------------------------------------------------------------------ */
  function initScrollReveal() {
    const nodes = Array.from(document.querySelectorAll("[data-reveal]"));
    if (nodes.length === 0) return;

    const revealAll = () => {
      nodes.forEach((n) => n.classList.add("is-revealed"));
    };

    const revealUpToTarget = (hash) => {
      if (!hash) return;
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
      nodes.forEach((n) => {
        const top = n.getBoundingClientRect().top + window.scrollY;
        if (top <= targetTop || target.contains(n) || n.contains(target)) {
          n.classList.add("is-revealed");
        }
      });
    };

    if (reducedMotion.matches || !("IntersectionObserver" in window)) {
      revealAll();
      return;
    }

    document.documentElement.classList.add("js-reveal");

    if (window.location.hash) {
      revealUpToTarget(window.location.hash);
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-revealed");
          io.unobserve(entry.target);
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -48px 0px" },
    );

    nodes.forEach((node) => {
      if (node.classList.contains("is-revealed")) return;
      const rect = node.getBoundingClientRect();
      // 仅立即可见节点直接呈现；视口下方节点留待用户下滚时清晰展开
      if (rect.top < window.innerHeight * 0.9) {
        node.classList.add("is-revealed");
      } else {
        io.observe(node);
      }
    });

    // 页内锚点点击与 hash 变化时立即展开目标及上方区块，杜绝跳转留白
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (a) revealUpToTarget(a.getAttribute("href"));
    });
    window.addEventListener("hashchange", () => revealUpToTarget(window.location.hash));
    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches) revealAll();
    });
  }

  /* ------------------------------------------------------------------------
     4. 硬件加速滑动激活胶囊 Tab（6 预设 & 3 后端向导）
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

    function moveIndicator() {
      if (!tabsWrap || !indicator) return;
      const active = tabs.find((t) => t.classList.contains("is-active"));
      if (!active) return;
      indicator.style.width = `${active.offsetWidth}px`;
      indicator.style.height = `${active.offsetHeight}px`;
      indicator.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
      indicator.classList.add("is-ready");
    }

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset[tabKey];
        tabs.forEach((t) => {
          const on = t.dataset[tabKey] === target;
          t.classList.toggle("is-active", on);
          t.setAttribute("aria-selected", String(on));
        });
        panels.forEach((p) => {
          p.hidden = p.dataset[panelKey] !== target;
        });
        moveIndicator();
      });
    });

    requestAnimationFrame(moveIndicator);
    window.addEventListener("resize", moveIndicator, { passive: true });
  }

  /* ------------------------------------------------------------------------
     5. 首次启动核对清单（localStorage 持久化）& FAQ 折叠手风琴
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
      const pct = total > 0 ? Math.round((checked / total) * 100) : 0;
      if (countEl) countEl.textContent = `${checked} / ${total}`;
      if (barEl) barEl.setAttribute("aria-valuenow", String(checked));
      if (fillEl) fillEl.style.width = `${pct}%`;
    }

    function persist() {
      const next = {};
      inputs.forEach((i) => {
        if (i.checked) next[i.dataset.checkInput] = true;
      });
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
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
     6. 清晰非空剪贴板复制（Copy <-> Check 同步切换）& 文档 TOC 高亮
     ------------------------------------------------------------------------ */
  async function writeClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }

  function flashCopied(btn) {
    const labelEl = btn.querySelector(".copy-label");
    const useEl = btn.querySelector("use");
    if (!btn.dataset.origLabel && labelEl) btn.dataset.origLabel = labelEl.textContent;
    if (!btn.dataset.origIcon && useEl) btn.dataset.origIcon = useEl.getAttribute("href");

    btn.classList.add("is-copied");
    if (labelEl) labelEl.textContent = isEn ? "Copied" : "已复制";
    if (useEl) useEl.setAttribute("href", "#icon-check");
    showToast(btn.dataset.copyToast || (isEn ? "Copied to clipboard" : "已复制到剪贴板"));

    clearTimeout(btn._copyTimer);
    btn._copyTimer = window.setTimeout(() => {
      btn.classList.remove("is-copied");
      if (labelEl && btn.dataset.origLabel) labelEl.textContent = btn.dataset.origLabel;
      if (useEl && btn.dataset.origIcon) useEl.setAttribute("href", btn.dataset.origIcon);
    }, 1600);
  }

  function initCopyHandlers() {
    document.addEventListener("click", async (e) => {
      const textBtn = e.target.closest("[data-copy-text]");
      if (textBtn) {
        const val = textBtn.dataset.copyText || "";
        if (!val) return;
        try {
          await writeClipboard(val);
          flashCopied(textBtn);
          const popPanel = textBtn.closest(".dock-popover");
          if (popPanel) {
            const popKey = popPanel.dataset.popPanel;
            const popTrigger = popKey ? document.querySelector(`[data-pop-trigger="${popKey}"]`) : null;
            window.setTimeout(() => {
              popPanel.hidden = true;
              if (popTrigger) popTrigger.setAttribute("aria-expanded", "false");
            }, 280);
          }
        } catch {}
        return;
      }
      const codeBtn = e.target.closest("[data-copy-code]");
      if (codeBtn) {
        const codeEl = codeBtn.closest(".code-block")?.querySelector("pre code");
        if (!codeEl) return;
        try {
          await writeClipboard(codeEl.textContent || "");
          flashCopied(codeBtn);
        } catch {}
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
        } catch {}
      }
    });
  }

  function initTocScrollSpy() {
    const tocLinks = Array.from(document.querySelectorAll("[data-toc-list] [data-toc-link]"));
    if (tocLinks.length === 0) return;
    const headings = tocLinks.map((a) => document.getElementById(a.dataset.tocLink)).filter(Boolean);
    if (headings.length === 0) return;

    const setActive = (id) => {
      document.querySelectorAll("[data-toc-link]").forEach((a) => {
        a.classList.toggle("is-active", a.dataset.tocLink === id);
      });
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: "-80px 0px -70% 0px", threshold: 0 },
    );
    headings.forEach((h) => io.observe(h));
    setActive(headings[0].id);
  }

  /* ------------------------------------------------------------------------
     7. 实时 GitHub Star（严守 null 语义）与全字段原子 Release 水合
     ------------------------------------------------------------------------ */
  function formatBytesClient(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
  }

  function isSafeRepoUrl(url) {
    return typeof url === "string" && /^https:\/\/github\.com\/huanxin886\/PetitMeow\/[^\s"'<>]+$/.test(url);
  }

  function animateStarNodes(targetStars) {
    if (typeof targetStars !== "number" || !Number.isFinite(targetStars) || targetStars < 0) return;
    const nodes = Array.from(document.querySelectorAll("[data-gh-stars-prefix]"));
    if (nodes.length === 0) return;

    const firstNumMatch = (nodes[0].textContent || "").match(/(\d+)\s*$/);
    const startStars = firstNumMatch ? Number(firstNumMatch[1]) : 0;
    const setVal = (val) => {
      nodes.forEach((el) => {
        el.textContent = `${el.dataset.ghStarsPrefix || "★ "}${val}`;
      });
    };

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
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function syncResourcePackNode(asset, linkSel, labelSel, fallbackSel) {
    const links = document.querySelectorAll(linkSel);
    const labels = document.querySelectorAll(labelSel);
    const fallbacks = document.querySelectorAll(fallbackSel);
    if (asset && isSafeRepoUrl(asset.url)) {
      const sizeStr = formatBytesClient(asset.size);
      links.forEach((a) => {
        a.setAttribute("href", asset.url);
        a.hidden = false;
      });
      labels.forEach((el) => {
        el.textContent = sizeStr ? `${asset.name} (${sizeStr})` : asset.name;
      });
      fallbacks.forEach((fb) => {
        fb.hidden = true;
      });
    } else {
      // 新版无独立资源包时主动隐藏旧直链并露出 Releases 回退链接
      links.forEach((a) => {
        a.setAttribute("href", "https://github.com/huanxin886/PetitMeow/releases");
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

  function applyReleaseHydration(data) {
    if (!data || typeof data !== "object") return;
    // 严格校验 typeof === 'number'，绝不将 null 误写成 0
    if (typeof data.stars === "number" && Number.isFinite(data.stars)) {
      animateStarNodes(data.stars);
    }

    const latest = data.latest;
    const apk = latest?.apk;
    if (!latest || !apk || !isSafeRepoUrl(apk.url)) return;

    const sizeStr = formatBytesClient(apk.size);
    const dateStr = (latest.publishedAt || "").slice(0, 10);
    const metaStr = sizeStr ? `${latest.tag} · ${sizeStr}` : latest.tag;

    document.querySelectorAll("[data-release-apk-link]").forEach((a) => a.setAttribute("href", apk.url));
    document.querySelectorAll("[data-release-apk-meta]").forEach((el) => {
      el.textContent = metaStr;
    });
    document.querySelectorAll("[data-release-apk-name]").forEach((el) => {
      el.textContent = apk.name;
    });
    document.querySelectorAll("[data-release-apk-sub]").forEach((el) => {
      el.textContent = [latest.tag, sizeStr, dateStr].filter(Boolean).join(" · ");
    });
    document.querySelectorAll("[data-release-summary]").forEach((el) => {
      el.textContent = isEn
        ? `Current build ${latest.tag}${dateStr ? ` · Published ${dateStr}` : ""} · Synced directly with GitHub Releases.`
        : `当前最新构建 ${latest.tag}${dateStr ? ` · 发布于 ${dateStr}` : ""} · 自动同步自 GitHub Releases。`;
    });
    document.querySelectorAll("[data-release-ps-cmd]").forEach((el) => {
      el.textContent = `Get-FileHash .\\${apk.name} -Algorithm SHA256`;
    });
    document.querySelectorAll("[data-release-mac-cmd]").forEach((el) => {
      el.textContent = `shasum -a 256 ${apk.name}`;
    });
    document.querySelectorAll("[data-release-linux-cmd]").forEach((el) => {
      el.textContent = `sha256sum ${apk.name}`;
    });
    document.querySelectorAll("[data-release-apksigner-cmd]").forEach((el) => {
      el.textContent = `apksigner verify --print-certs ${apk.name}`;
    });

    const validSha =
      typeof apk.sha256 === "string" && /^[a-f0-9]{64}$/i.test(apk.sha256)
        ? apk.sha256.toLowerCase()
        : "";
    document.querySelectorAll("[data-release-sha-row]").forEach((row) => {
      row.hidden = !validSha;
    });
    document.querySelectorAll("[data-release-sha-val]").forEach((el) => {
      el.textContent = validSha;
    });
    document.querySelectorAll("[data-release-sha-copy]").forEach((btn) => {
      btn.dataset.copyText = validSha;
    });

    if (isSafeRepoUrl(latest.shaSumsUrl)) {
      document.querySelectorAll("[data-release-shasums-link]").forEach((a) => {
        a.setAttribute("href", latest.shaSumsUrl);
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

    // 同步 universal / x86_64 可选架构 APK 链接
    const hasUniversal = Boolean(latest.apkUniversal && isSafeRepoUrl(latest.apkUniversal.url));
    const hasX86 = Boolean(latest.apkX86_64 && isSafeRepoUrl(latest.apkX86_64.url));
    document.querySelectorAll("[data-release-variants-wrap]").forEach((el) => {
      el.hidden = !hasUniversal && !hasX86;
    });
    document.querySelectorAll("[data-release-universal-link]").forEach((a) => {
      if (hasUniversal) {
        a.setAttribute("href", latest.apkUniversal.url);
        a.hidden = false;
      } else {
        a.hidden = true;
      }
    });
    document.querySelectorAll("[data-release-universal-label]").forEach((el) => {
      if (hasUniversal) {
        const s = formatBytesClient(latest.apkUniversal.size);
        el.textContent = s ? `universal APK (${s})` : "universal APK";
      }
    });
    document.querySelectorAll("[data-release-x86_64-link]").forEach((a) => {
      if (hasX86) {
        a.setAttribute("href", latest.apkX86_64.url);
        a.hidden = false;
      } else {
        a.hidden = true;
      }
    });
    document.querySelectorAll("[data-release-x86_64-label]").forEach((el) => {
      if (hasX86) {
        const s = formatBytesClient(latest.apkX86_64.size);
        el.textContent = s ? `x86_64 APK (${s})` : "x86_64 APK";
      }
    });

    // 同步双通道最新预发布版（当存在且不同于主正式版时展示）
    const pre =
      data.latestPrerelease &&
      data.latestPrerelease.tag !== latest.tag &&
      data.latestPrerelease.apk &&
      isSafeRepoUrl(data.latestPrerelease.apk.url)
        ? data.latestPrerelease
        : null;
    document.querySelectorAll("[data-release-pre-wrap]").forEach((el) => {
      el.hidden = !pre;
    });
    if (pre) {
      const preSize = formatBytesClient(pre.apk.size);
      const preDate = (pre.publishedAt || "").slice(0, 10);
      const preMeta = [pre.tag, preSize].filter(Boolean).join(" · ");
      const preSub = [pre.tag, preSize, preDate].filter(Boolean).join(" · ");
      document.querySelectorAll("[data-release-pre-link]").forEach((a) => {
        a.setAttribute("href", pre.apk.url);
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
    }
  }

  async function hydrateGithubLive() {
    let gotLiveStars = false;
    try {
      const res = await fetch("/api/github-live.json", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        applyReleaseHydration(data);
        if (
          (data?.source === "worker-github-live" || data?.source === "worker-partial-live") &&
          typeof data.stars === "number"
        ) {
          gotLiveStars = true;
        }
      }
    } catch {}

    if (!gotLiveStars) {
      try {
        const res = await fetch("https://api.github.com/repos/huanxin886/PetitMeow", {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (res.ok) {
          const repo = await res.json();
          if (typeof repo?.stargazers_count === "number") {
            animateStarNodes(repo.stargazers_count);
          }
        }
      } catch {}
    }
  }

  initRealPhoneStage();
  initScrollChrome();
  initScrollReveal();
  initPillTabGroup("[data-preset-explorer]", "preset-tab", "preset-panel");
  initPillTabGroup("[data-backend-wizard]", "wizard-tab", "wizard-panel");
  initChecklist();
  initFaq();
  initCopyHandlers();
  initTocScrollSpy();
  hydrateGithubLive();
})();
