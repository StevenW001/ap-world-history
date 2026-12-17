/* ==========================================================================
   AP World History 学习台 · 启动与全局交互
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  const { $, $$, Store, updateWrongBadge } = A;

  /* ---------- 全局点击：词条链接 / 关闭浮层 / 目录跳转 ---------- */
  document.addEventListener("click", (e) => {
    const termEl = e.target.closest("[data-term]");
    if (termEl) {
      e.preventDefault();
      A.openTermSheet(termEl.dataset.term);
      return;
    }
    const closeTerm = e.target.closest("[data-close-term]");
    if (closeTerm) {
      A.closeTermSheet();
      return;
    }
    const jump = e.target.closest("[data-jump]");
    if (jump) {
      e.preventDefault();
      const el = document.getElementById(jump.dataset.jump);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const overlay = e.target.closest("#termOverlay");
    if (overlay && e.target === overlay) {
      A.closeTermSheet();
      return;
    }
  });

  /* 词条抽屉里的“标记掌握” */
  document.addEventListener("click", (e) => {
    const mb = e.target.closest("[data-master]");
    if (!mb) return;
    const on = Store.toggleMastered(mb.dataset.master);
    mb.textContent = on ? A.L("✓ 已掌握（点击取消）", "✓ Mastered (click to undo)") : A.L("标记为已掌握", "Mark as mastered");
    mb.classList.toggle("primary", !on);
    A.toast(on ? A.L("已标记掌握", "Marked as mastered") : A.L("已取消掌握", "Unmarked"));
  });

  /* Esc 关闭浮层 */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      A.closeTermSheet();
      const m = $("#modalOverlay");
      if (m) m.hidden = true;
      const tm = $("#themeMenu");
      if (tm) tm.hidden = true;
      const lm = $("#langMenu");
      if (lm) lm.hidden = true;
    }
  });

  /* ---------- 主题切换 ---------- */
  function syncThemeUI() {
    const id = A.currentTheme();
    const meta = A.THEMES.find((t) => t.id === id) || A.THEMES[0];
    const dot = $("#themeDot"), name = $("#themeName");
    if (dot) dot.style.background = meta.dot || "#f1ead8";
    if (name) name.textContent = meta.name;
    $$("[data-theme-pick]").forEach((b) => b.classList.toggle("active", b.dataset.themePick === id));
  }
  const themeToggle = $("#themeToggle");
  const themeMenu = $("#themeMenu");
  if (themeToggle && themeMenu) {
    themeToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      themeMenu.hidden = !themeMenu.hidden;
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".theme-box")) themeMenu.hidden = true;
    });
    $$("[data-theme-pick]").forEach((b) => b.addEventListener("click", () => {
      A.applyTheme(b.dataset.themePick);
      syncThemeUI();
      themeMenu.hidden = true;
      A.toast(`已切换到「${(A.THEMES.find((t) => t.id === b.dataset.themePick) || {}).name || ""}」主题`);
    }));
  }
  syncThemeUI();

  /* ---------- 语言切换 ---------- */
  function syncLangUI() {
    const cur = A.lang();
    const name = $("#langName");
    if (name) name.textContent = cur === "en" ? "EN" : "中文";
    $$("[data-lang-pick]").forEach((b) => b.classList.toggle("active", b.dataset.langPick === cur));
    const t = $("#langToggle");
    if (t) t.title = cur === "en" ? "Switch language / 切换语言" : "切换语言 / Switch language";
  }
  const langToggle = $("#langToggle");
  const langMenu = $("#langMenu");
  if (langToggle && langMenu) {
    langToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      langMenu.hidden = !langMenu.hidden;
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".lang-box")) langMenu.hidden = true;
    });
    $$("[data-lang-pick]").forEach((b) => b.addEventListener("click", () => {
      langMenu.hidden = true;
      if (b.dataset.langPick === A.lang()) return;
      A.setLang(b.dataset.langPick);
      syncLangUI();
      A.toast(b.dataset.langPick === "en" ? "Language: English" : "界面语言：中文");
    }));
  }
  syncLangUI();

  /* ---------- 路由启动 ---------- */
  let started = false;
  function start() {
    if (started) return;
    started = true;
    updateWrongBadge();
    if (!location.hash) {
      try { history.replaceState(null, "", "#/"); } catch (_) { location.replace("#/"); }
    }
    const afterSession = () => {
      A.render();
      A.translateDom(document.body);
    };
    if (A.auth && A.auth.ready) A.auth.ready.then(afterSession);
    else afterSession();
  }
  window.addEventListener("hashchange", () => {
    if (!started) return;
    if (A.auth && A.auth.ready) A.auth.ready.then(() => A.render());
    else A.render();
  });
  document.addEventListener("DOMContentLoaded", start);
  // 若 DOM 已就绪（脚本在 body 末尾）
  if (document.readyState !== "loading") start();
})();
