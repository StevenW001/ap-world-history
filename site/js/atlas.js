/* ==========================================================================
   ATLAS · 2026 桌面端改版交互层
   只做「装饰性 & 阅读体验」增强：数字滚动、阅读进度、目录 scrollspy、
   结果页折叠 / 题号导航。不改变任何数据与路由逻辑。
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  if (!A) return;

  const reduceMotion = () => {
    try {
      if (/[?&]anim=0/.test(location.search)) return true;
      return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) { return false; }
  };
  try { if (/[?&]anim=0/.test(location.search)) document.documentElement.classList.add("no-anim"); } catch (e) {}
  let scrollHandler = null;
  let rafPending = false;

  /* ---------- 1. 首页数字滚动 ---------- */
  function countUp() {
    const els = document.querySelectorAll("[data-count]");
    if (!els.length) return;
    els.forEach((el) => {
      const target = parseInt(el.dataset.count, 10);
      if (!isFinite(target) || target <= 0) { el.textContent = String(isFinite(target) ? target : 0); return; }
      if (reduceMotion() || el.dataset.counted === "1") { el.textContent = String(target); return; }
      el.dataset.counted = "1";
      const dur = 820;
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(target * eased));
        if (p < 1) requestAnimationFrame(tick);
        else el.textContent = String(target);
      };
      el.textContent = "0";
      requestAnimationFrame(tick);
      // 兜底：某些环境（后台标签页 / 截图工具）rAF 被暂停时也能落到最终值
      setTimeout(() => { el.textContent = String(target); }, dur + 300);
    });
  }

  /* ---------- 2. 小节页阅读进度条 + 目录 scrollspy ---------- */
  function bindTopicReading() {
    const prog = document.getElementById("readProgress");
    const toc = document.querySelector(".toc-card");
    if (!prog && !toc) return;

    const links = toc ? Array.from(toc.querySelectorAll("a[data-jump]")) : [];
    const secs = links.map((a) => document.getElementById(a.dataset.jump)).filter(Boolean);
    let lastActive = null;

    const onScroll = () => {
      const doc = document.documentElement;
      if (prog) {
        const max = Math.max(1, doc.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (window.scrollY || doc.scrollTop || 0) / max * 100));
        const bar = prog.querySelector("i");
        if (bar) bar.style.width = pct.toFixed(1) + "%";
      }
      const vis = secs.filter((el) => el && el.offsetParent !== null);
      if (vis.length) {
        let active = vis[0];
        for (const el of vis) {
          const top = el.getBoundingClientRect().top;
          if (top <= 132) active = el;
        }
        // 页面到底时，若「教材结构」等尾部锚点在视口内，则高亮最后一个
        if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) active = vis[vis.length - 1];
        if (active && active !== lastActive) {
          lastActive = active;
          links.forEach((a) => a.classList.toggle("is-active", a.dataset.jump === active.id));
        }
      }
    };
    scrollHandler = onScroll;
    window.addEventListener("scroll", () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => { rafPending = false; if (scrollHandler) scrollHandler(); });
    }, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- 3. 结果页：答对题折叠 + 题号导航 ---------- */
  function bindResult() {
    const items = Array.from(document.querySelectorAll(".review-item"));
    if (!items.length) return;
    const reviewList = document.querySelector(".review-list");
    const nav = document.querySelector(".review-nav");
    if (!reviewList) return;

    items.forEach((it) => {
      if (!it.classList.contains("ok")) return;
      const head = it.querySelector(".review-head");
      if (!head) return;
      it.classList.add("is-collapsed");
      if (head.querySelector(".rev-toggle")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rev-toggle";
      btn.dataset.revToggle = "1";
      btn.setAttribute("aria-expanded", "false");
      btn.textContent = A.EN() ? "Show explanation" : "展开解析";
      head.appendChild(btn);
    });

    if (reviewList.dataset.atlasBound === "1") return;
    reviewList.dataset.atlasBound = "1";

    reviewList.addEventListener("click", (e) => {
      const t = e.target.closest("[data-rev-toggle]");
      if (t) {
        const it = t.closest(".review-item");
        if (!it) return;
        const collapsed = it.classList.toggle("is-collapsed");
        t.setAttribute("aria-expanded", collapsed ? "false" : "true");
        t.textContent = collapsed ? (A.EN() ? "Show explanation" : "展开解析") : (A.EN() ? "Collapse" : "收起解析");
        return;
      }
      const dot = e.target.closest("[data-rnav]");
      if (dot) {
        const target = document.getElementById(dot.dataset.rnav);
        if (!target) return;
        if (target.classList.contains("is-collapsed")) {
          target.classList.remove("is-collapsed");
          const t = target.querySelector("[data-rev-toggle]");
          if (t) { t.setAttribute("aria-expanded", "true"); t.textContent = A.EN() ? "Collapse" : "收起解析"; }
        }
        target.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
        target.classList.remove("rn-flash");
        void target.offsetWidth;
        target.classList.add("rn-flash");
        setTimeout(() => target.classList.remove("rn-flash"), 1100);
      }
    });

    const expandAll = document.getElementById("expandAllReview");
    if (expandAll) {
      expandAll.addEventListener("click", () => {
        const okItems = items.filter((it) => it.classList.contains("ok"));
        const anyCollapsed = okItems.some((it) => it.classList.contains("is-collapsed"));
        okItems.forEach((it) => {
          it.classList.toggle("is-collapsed", !anyCollapsed);
          const t = it.querySelector("[data-rev-toggle]");
          if (t) {
            t.setAttribute("aria-expanded", anyCollapsed ? "true" : "false");
            t.textContent = anyCollapsed ? (A.EN() ? "Collapse" : "收起解析") : (A.EN() ? "Show explanation" : "展开解析");
          }
        });
        expandAll.textContent = anyCollapsed ? (A.EN() ? "Collapse all" : "全部收起") : (A.EN() ? "Expand all" : "全部展开");
      });
    }

    // 题号导航吸顶高度：若正文很短，避免遮挡
    if (nav) nav.style.top = "88px";
  }

  /* ---------- 4. 细节：跳转到折叠区时自动展开 ---------- */
  function bindDetailsJump() {
    if (document.documentElement.dataset.atlasDetails === "1") return;
    document.documentElement.dataset.atlasDetails = "1";
    document.addEventListener("click", (e) => {
      const j = e.target.closest("[data-jump]");
      if (!j) return;
      const el = document.getElementById(j.dataset.jump);
      if (el && el.tagName === "DETAILS" && !el.open) el.open = true;
    }, true);
  }

  /* ---------- 5. 统一的装饰入口 ---------- */
  function decorate() {
    countUp();
    bindTopicReading();
    bindResult();
    // 小细节：给卡片加 stagger 序号（CSS 未强制，仅方便未来扩展）
    document.querySelectorAll(".vc-grid .vcard").forEach((c, i) => {
      if (i < 24) c.style.setProperty("--i", String(i));
    });
  }

  function schedule() {
    requestAnimationFrame(() => {
      // 让路由内容先挂载完毕
      requestAnimationFrame(decorate);
    });
  }

  const origRender = A.render;
  if (typeof origRender === "function") {
    A.render = function () {
      const r = origRender.apply(this, arguments);
      schedule();
      return r;
    };
  }
  bindDetailsJump();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", schedule);
  else schedule();
  window.addEventListener("hashchange", schedule);
})();
