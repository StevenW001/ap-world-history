/* ==========================================================================
   AP History · 账号、协议阅读与 Star 提示
   - 密码只在浏览器里做 PBKDF2-SHA256 派生，服务器只收到派生值并再加盐哈希。
   - 首次注册/首次登录必须先滚动阅读完整协议，最底部出现可点击的同意按钮。
   - 每次成功登录或注册后，都会弹出一次点的 Star 提醒（可通过跳过关闭）。
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  const { $, esc } = A;

  const AGREEMENT = window.APH_AGREEMENT || { version: 1, updated: "", title: "使用协议与隐私说明", intro: "", sections: [], closing: "" };
  const REPO_URL = "https://github.com/StevenW001/ap-world-history";
  const ISSUES_URL = REPO_URL + "/issues";
  const PBKDF2_ITERATIONS = 210000;
  const PBKDF2_SALT_PREFIX = "ap-history:password:v1:";
  const USERNAME_RE = /^[\p{L}\p{N}_-]{3,24}$/u;

  const T = (zh, en) => (A.EN() ? en : zh);

  const ICON = {
    user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.9-4.6 4.6 1.1 6.5L12 17.6l-5.7 3.1 1.1-6.5L2.8 9.6l6.4-.9z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v12H9l-5 3z"/><path d="M8 9h8M8 13h5"/></svg>',
    logout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 4.6-3.2 7.8-8 9-4.8-1.2-8-4.4-8-9V6z"/><path d="M8.5 12l2.4 2.4 4.6-4.8"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/></svg>',
  };

  const state = {
    user: null,
    view: null,
    mode: "login",
    form: { username: "", password: "", confirm: "" },
    pending: null,
    busy: false,
    agreementRead: false,
    error: "",
    lastFocus: null,
  };
  // 会话恢复是异步的：登录守卫、落地页和 boot 都等到这里完成后再决定
  // 当前用户是否已登录，避免刷新时先闪一下登录弹窗。
  let resolveReady;
  let readyResolved = false;
  const ready = new Promise((resolve) => { resolveReady = resolve; });

  function authEvent(type, detail) {
    try {
      window.dispatchEvent(new CustomEvent("aph:auth", { detail: Object.assign({ type }, detail || {}) }));
    } catch (_) { /* CustomEvent is always available in supported browsers. */ }
  }

  function ensureLayer() {
    let layer = $("#authLayer");
    if (layer) return layer;
    layer = document.createElement("div");
    layer.id = "authLayer";
    layer.className = "auth-layer";
    layer.hidden = true;
    // #authDialog is only a mount point: each view supplies its own
    // .auth-dialog element (form, agreement, star, account).
    layer.innerHTML = '<div id="authDialog"></div>';
    document.body.appendChild(layer);
    layer.addEventListener("click", onLayerClick);
    layer.addEventListener("input", onLayerInput);
    layer.addEventListener("submit", onLayerSubmit);
    layer.addEventListener("change", onLayerChange);
    layer.addEventListener("scroll", onLayerScroll, true);
    layer.addEventListener("keydown", onLayerKeydown);
    return layer;
  }

  /* ---------------------------- 顶栏账号入口 ---------------------------- */
  function renderSlot() {
    const slot = $("#authSlot");
    if (!slot) return;
    if (state.user) {
      const name = String(state.user.username || "learner");
      const initial = Array.from(name)[0].toUpperCase();
      const isAdmin = state.user.role === "admin";
      slot.innerHTML = `<div class="auth-slot-inner">
        <button type="button" class="auth-trigger auth-user-btn" data-auth-menu aria-haspopup="menu" aria-expanded="false" title="${T("账户菜单", "Account menu")}">
          <span class="auth-avatar" aria-hidden="true">${esc(initial)}</span><span class="auth-name">${esc(name)}</span><span class="caret">▾</span>
        </button>
        <div class="auth-menu" id="authMenu" role="menu" hidden>
          <div class="auth-menu-head">
            <span class="auth-menu-avatar" aria-hidden="true">${esc(initial)}</span>
            <div><b>${esc(name)}</b><small>${T("已登录 · 专注学习中", "Signed in · keep learning")}</small></div>
          </div>
          <button type="button" role="menuitem" data-auth-account>${ICON.user}<span>${T("账户与协议", "Account & terms")}</span></button>
          ${isAdmin ? `<a class="auth-admin-link" role="menuitem" href="#/admin" data-auth-admin>${ICON.shield}<span>${T("🛡 管理后台", "🛡 Admin desk")}</span></a>` : ""}
          <a role="menuitem" href="${ISSUES_URL}" target="_blank" rel="noopener">${ICON.chat}<span>${T("💬 反馈与建议", "💬 Feedback")}</span></a>
          <a role="menuitem" href="${REPO_URL}" target="_blank" rel="noopener">${ICON.star}<span>${T("⭐ 给项目点 Star", "⭐ Star this project")}</span></a>
          <button type="button" role="menuitem" data-auth-logout>${ICON.logout}<span>${T("退出登录", "Sign out")}</span></button>
        </div>
      </div>`;
    } else {
      slot.innerHTML = `<button type="button" class="auth-trigger auth-login-btn" data-auth-open="login" aria-haspopup="dialog">
        ${ICON.user}<span>${T("登录 / 注册", "Sign in / Join")}</span>
      </button>`;
    }
  }

  function closeAuthMenu() {
    const menu = $("#authMenu");
    if (menu) menu.hidden = true;
    const btn = $("[data-auth-menu]");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  /* ------------------------------ 视图模板 ------------------------------ */
  function asideHTML() {
    return `<aside class="auth-aside" aria-hidden="true">
      <div class="auth-aside-grain"></div>
      <div class="auth-aside-orbit o1"></div><div class="auth-aside-orbit o2"></div><div class="auth-aside-orbit o3"></div>
      <div class="auth-aside-top"><span class="auth-seal">A</span><span>AP HISTORY <i>·</i> STUDY DESK</span></div>
      <div class="auth-aside-copy">
        <span class="auth-aside-kicker">${T("学习者手记 · MEMBER NOTE", "MEMBER NOTE")}</span>
        <h2>${T("把浩繁的世界史，<br>读成你的<em>地图。</em>", "Turn a vast history<br>into your <em>own map.</em>")}</h2>
        <p>${T("登录只用于保存你的学习者身份与协议同意记录。你的学习进度，依然只安静地留在当前浏览器里。", "Signing in saves your learner identity and agreement record. Your study progress stays quietly in this browser.")}</p>
      </div>
      <ul class="auth-aside-points">
        <li><span>01</span><div><b>${T("免费，没有广告", "Free, no ads")}</b><small>${T("只为认真学历史的人而做", "Built for people who care about history")}</small></div></li>
        <li><span>02</span><div><b>${T("最小化收集", "Minimal data")}</b><small>${T("不收集邮箱、手机号或真实姓名", "No email, phone or real name")}</small></div></li>
        <li><span>03</span><div><b>${T("本地优先", "Local-first study")}</b><small>${T("学习进度不会被上传到账号", "Progress is never uploaded to your account")}</small></div></li>
      </ul>
      <div class="auth-aside-foot"><span>1200 — PRESENT</span><span>10 UNITS · 74 TOPICS</span></div>
    </aside>`;
  }

  function fieldHTML(opts) {
    return `<label class="auth-field">
      <span class="auth-field-label">${opts.label}</span>
      <span class="auth-control">
        <span class="auth-control-icon">${opts.icon}</span>
        <input id="${opts.id}" name="${opts.name}" type="${opts.type}" ${opts.autocomplete ? `autocomplete="${opts.autocomplete}"` : ""} maxlength="${opts.maxlength || 128}" placeholder="${esc(opts.placeholder)}" value="${esc(opts.value || "")}" ${state.busy ? "disabled" : ""} spellcheck="false" required>
        ${opts.toggle ? `<button type="button" class="auth-eye" data-pw-toggle="${opts.id}" aria-label="${T("显示或隐藏密码", "Show or hide password")}" ${state.busy ? "disabled" : ""}>${T("显示", "Show")}</button>` : ""}
      </span>
      ${opts.hint ? `<small class="auth-hint">${opts.hint}</small>` : ""}
    </label>`;
  }

  function formHTML(mode) {
    const isReg = mode === "register";
    const title = isReg ? T("创建你的学习账号", "Create your learner account") : T("欢迎回来，继续学习", "Welcome back, keep going");
    const eyebrow = isReg ? T("加入 AP HISTORY", "JOIN AP HISTORY") : T("登录 AP HISTORY", "SIGN IN TO AP HISTORY");
    const lead = isReg
      ? T("用户名和密码就够。注册前需要完整阅读并同意使用协议。", "Just a username and a password. You'll read and accept the full terms before joining.")
      : T("用你的用户名和密码登录。每次登录后都会有一个小小的请求。", "Use your username and password. After each sign-in, one small favour is asked.");
    const submitLabel = state.busy
      ? (isReg ? T("正在创建账号…", "Creating account…") : T("正在验证身份…", "Signing you in…"))
      : (isReg ? T("创建账号", "Create account") : T("登录", "Sign in"));
    return `<div class="auth-dialog auth-dialog--form" role="dialog" aria-modal="true" aria-labelledby="authTitle">
      ${asideHTML()}
      <div class="auth-main">
        <button type="button" class="auth-close" data-auth-close aria-label="${T("关闭", "Close")}" ${state.busy ? "disabled" : ""}>${ICON.close}</button>
        <div class="auth-tabs" role="tablist" aria-label="${T("登录或注册", "Sign in or register")}">
          <button type="button" role="tab" aria-selected="${!isReg}" class="${!isReg ? "active" : ""}" data-auth-tab="login">${T("登录", "Sign in")}</button>
          <button type="button" role="tab" aria-selected="${isReg}" class="${isReg ? "active" : ""}" data-auth-tab="register">${T("注册", "Register")}</button>
        </div>
        <div class="auth-head">
          <span class="auth-eyebrow">${eyebrow}</span>
          <h2 id="authTitle">${title}</h2>
          <p>${lead}</p>
        </div>
        <form id="authForm" novalidate>
          ${fieldHTML({ id: "authUsername", name: "username", type: "text", autocomplete: "username", label: T("用户名", "Username"), icon: ICON.user, placeholder: T("3–24 位中文、字母、数字、_ 或 -", "3–24 letters, numbers, _ or -"), value: state.form.username, maxlength: 24, hint: T("这是你的学习身份，也是登录时使用的名字。", "This is your learning identity and the name you sign in with.") })}
          ${fieldHTML({ id: "authPassword", name: "password", type: "password", autocomplete: isReg ? "new-password" : "current-password", label: T("密码", "Password"), icon: ICON.lock, placeholder: T("至少 8 位，包含字母和数字", "At least 8 characters, with letters and numbers"), value: state.form.password, maxlength: 128, toggle: true, hint: isReg ? T("建议使用只在这里使用的独特密码；请勿使用其他网站的密码。", "Use a unique password you don't reuse elsewhere.") : "" })}
          ${isReg ? fieldHTML({ id: "authConfirm", name: "confirm", type: "password", autocomplete: "new-password", label: T("确认密码", "Confirm password"), icon: ICON.lock, placeholder: T("再输入一次密码", "Type your password again"), value: state.form.confirm, maxlength: 128, toggle: true }) : ""}
          <div class="auth-error" id="authError" role="alert" ${state.error ? "" : "hidden"}>${esc(state.error)}</div>
          <button type="submit" class="auth-submit" ${state.busy ? "disabled" : ""}>
            <span>${submitLabel}</span>${state.busy ? '<span class="auth-spinner" aria-hidden="true"></span>' : ICON.arrow}
          </button>
        </form>
        <div class="auth-alt">
          ${isReg
            ? `${T("已经有账号了？", "Already have an account?")} <button type="button" data-auth-tab="login">${T("直接登录", "Sign in")}</button>`
            : `${T("还没有账号？", "New to AP History?")} <button type="button" data-auth-tab="register">${T("免费注册一个", "Create one for free")}</button>`}
        </div>
        <div class="auth-trust">${ICON.shield}<span>${T("密码在浏览器中做单向派生，不会以明文发送或保存。", "Your password is derived in your browser and is never sent or stored in plaintext.")}</span></div>
      </div>
    </div>`;
  }

  function agreementBodyHTML() {
    const sections = (AGREEMENT.sections || []).map((section) => `<section class="agreement-section">
      <h3>${esc(section.title)}</h3>
      ${section.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
    </section>`).join("");
    return `<p class="agreement-intro">${esc(AGREEMENT.intro)}</p>
      ${sections}
      <p class="agreement-closing">${esc(AGREEMENT.closing || "")}</p>
      <div class="agreement-end">— ${T("文末 · 感谢认真阅读", "END · THANK YOU FOR READING")} —</div>`;
  }

  function agreementHTML() {
    const isReadonly = state.view === "legal";
    return `<div class="auth-dialog auth-dialog--wide auth-dialog--agreement" role="dialog" aria-modal="true" aria-labelledby="authTitle">
      <div class="auth-main">
        <button type="button" class="auth-close" data-auth-close aria-label="${T("关闭", "Close")}" ${state.busy ? "disabled" : ""}>${ICON.close}</button>
        <header class="agreement-head">
          <span class="auth-eyebrow">${isReadonly ? "TERMS & PRIVACY" : T("注册前请先阅读", "PLEASE READ BEFORE JOINING")}</span>
          <h2 id="authTitle">${esc(AGREEMENT.title)}</h2>
          <div class="agreement-meta">
            <span>${T("版本", "Version")} ${esc(String(AGREEMENT.version))}</span>
            <span>${T("更新于", "Updated")} ${esc(AGREEMENT.updated)}</span>
            <span>${T("中文文本为准", "Chinese version governs")}</span>
          </div>
        </header>
        <div class="agreement-scroll" id="agreementScroll" tabindex="0" aria-label="${esc(AGREEMENT.title)}">
          ${agreementBodyHTML()}
        </div>
        ${isReadonly
          ? `<div class="agreement-footer agreement-footer--readonly">
              <span class="agreement-version-note">${T("如有疑问，欢迎在 GitHub 仓库留言。", "Questions are welcome in the GitHub repository.")}</span>
              <button type="button" class="auth-submit" data-auth-close>${T("读完了，关闭", "Close")}</button>
            </div>`
          : `<div class="agreement-progress" aria-hidden="true"><div class="agreement-progress-track"><i id="agreeBar"></i></div><span id="agreePct">0%</span></div>
            <div class="agreement-footer">
              <button type="button" class="agreement-back" data-agreement-back ${state.busy ? "disabled" : ""}>← ${T("返回修改", "Back")}</button>
              <div class="agreement-hint-wrap">
                <div class="agreement-hint" id="agreeHint">${T("请向下滚动，读完至文末后即可同意", "Scroll down and read to the end to agree")}</div>
                <div class="agreement-version-note">${T("版本", "Version")} ${esc(String(AGREEMENT.version))} · ${T("更新于", "Updated")} ${esc(AGREEMENT.updated)}</div>
              </div>
              <button type="button" class="auth-submit agree-btn" id="agreeBtn" disabled>${state.busy ? T("正在验证…", "Verifying…") : T("我已读完，同意并继续", "I've read it — agree & continue")}</button>
            </div>`}
      </div>
    </div>`;
  }

  function starHTML() {
    const name = state.user ? state.user.username : "";
    return `<div class="auth-dialog auth-dialog--star" role="dialog" aria-modal="true" aria-labelledby="authTitle">
      <div class="auth-main">
        <button type="button" class="auth-close" data-auth-close aria-label="${T("关闭", "Close")}">${ICON.close}</button>
        <div class="star-glow" aria-hidden="true"></div>
        <div class="star-burst" aria-hidden="true"><span>✦</span><span>✧</span><span>★</span><span>✧</span><span>✦</span></div>
        <span class="auth-eyebrow">${T("登录成功 · ONE SMALL FAVOR", "SIGNED IN · ONE SMALL FAVOR")}</span>
        <h2 id="authTitle">${T("嗨", "Hi")}${name ? " " + esc(name) : ""}${T("，喜欢这个学习台吗？", ", enjoy learning here?")}</h2>
        <p class="star-lead">${T("这是一个免费、独立的个人项目。去 GitHub 给仓库点一颗 Star ⭐，能让更多正在学 AP World History 的同学找到它。", "This is a free, independent project. A Star ⭐ on GitHub helps more AP World History students find it.")}</p>
        <div class="star-repo-card">
          <span class="star-repo-icon">${ICON.star}</span>
          <div><b>StevenW001/ap-world-history</b><small>${T("AP World History 互动学习站 · GitHub 仓库", "AP World History interactive study site · GitHub repository")}</small></div>
        </div>
        <div class="star-actions">
          <a class="auth-submit star-primary" href="${REPO_URL}" target="_blank" rel="noopener" data-star-link>${ICON.star}<span>${T("去 GitHub 点亮 Star", "Star on GitHub")}</span></a>
          <button type="button" class="star-skip" data-auth-close>${T("好的，先继续学习", "Maybe later — keep studying")}</button>
        </div>
        <p class="star-foot">${T("发现内容问题或有建议？欢迎在仓库 Issues 留言 💬", "Spotted an issue or have an idea? Feedback is welcome in the repo Issues 💬")}</p>
      </div>
    </div>`;
  }

  function fmtDate(seconds) {
    if (!seconds) return "—";
    try { return new Date(seconds * 1000).toLocaleDateString(A.EN() ? "en-US" : "zh-CN", { year: "numeric", month: "long", day: "numeric" }); } catch (_) { return "—"; }
  }

  function accountHTML() {
    if (!state.user) return formHTML("login");
    const name = state.user.username || "";
    const initial = Array.from(name)[0].toUpperCase();
    const isAdmin = state.user.role === "admin";
    return `<div class="auth-dialog auth-dialog--wide auth-dialog--account" role="dialog" aria-modal="true" aria-labelledby="authTitle">
      <div class="auth-main">
        <button type="button" class="auth-close" data-auth-close aria-label="${T("关闭", "Close")}">${ICON.close}</button>
        <span class="auth-eyebrow">${T("我的账号", "MY ACCOUNT")}</span>
        <h2 id="authTitle">${T("账户与协议", "Account & terms")}</h2>
        <div class="account-card">
          <span class="account-avatar">${esc(initial)}</span>
          <div class="account-id"><b>${esc(name)}</b><span>@${esc(name)} · ${T("加入于", "Joined")} ${esc(fmtDate(state.user.createdAt))}</span></div>
          <span class="account-badge${isAdmin ? " account-badge--admin" : ""}">${isAdmin ? T("管理员", "Admin") : T("已登录", "Signed in")}</span>
        </div>
        <div class="account-grid">
          <div class="account-fact"><span>${T("协议版本", "Agreement")}</span><b>v${esc(String(state.user.agreementVersion || AGREEMENT.version))} · ${T("已阅读并同意", "Read & accepted")}</b></div>
          <div class="account-fact"><span>${T("学习进度", "Study progress")}</span><b>${T("保存在当前浏览器", "Stored in this browser")}</b></div>
          <div class="account-fact"><span>${T("账号用途", "Account use")}</span><b>${T("登录与同意记录", "Sign-in & agreement record")}</b></div>
        </div>
        <div class="account-actions">
          ${isAdmin ? `<a class="account-link account-link-admin" href="#/admin" data-auth-admin>${ICON.shield}<span>${T("🛡 进入管理后台 · 账号与访问统计", "🛡 Open admin desk · accounts & traffic")}</span></a>` : ""}
          <button type="button" class="account-link" data-auth-legal>${ICON.shield}<span>${T("查看完整《使用协议与隐私说明》", "Read the full Terms & Privacy")}</span></button>
          <a class="account-link" href="${ISSUES_URL}" target="_blank" rel="noopener">${ICON.chat}<span>${T("💬 去仓库留言反馈", "💬 Leave feedback in the repo")}</span></a>
          <a class="account-link" href="${REPO_URL}" target="_blank" rel="noopener">${ICON.star}<span>${T("⭐ 给项目点一颗 Star", "⭐ Star this project")}</span></a>
        </div>
        <div class="account-foot">
          <span>${T("退出登录会结束当前会话，但不会删除学习进度或账号。", "Signing out ends this session; it does not erase your progress or account.")}</span>
          <button type="button" class="account-logout" data-auth-logout>${ICON.logout}<span>${T("退出登录", "Sign out")}</span></button>
        </div>
      </div>
    </div>`;
  }

  function renderLayer() {
    const layer = ensureLayer();
    const dialog = $("#authDialog");
    if (!dialog || !state.view) return;
    if (state.view === "login" || state.view === "register") dialog.innerHTML = formHTML(state.view);
    else if (state.view === "agreement" || state.view === "legal") dialog.innerHTML = agreementHTML();
    else if (state.view === "star") dialog.innerHTML = starHTML();
    else if (state.view === "account") dialog.innerHTML = accountHTML();
    layer.hidden = false;
    document.body.classList.add("auth-lock");
    requestAnimationFrame(() => {
      if (state.view === "agreement") {
        const scroll = $("#agreementScroll");
        if (scroll) scroll.focus({ preventScroll: true });
        updateAgreementProgress();
      } else if (state.view === "login" || state.view === "register") {
        const input = $("#authUsername");
        if (input && !state.busy) input.focus({ preventScroll: true });
      } else if (state.view === "star") {
        const btn = $("[data-star-link]", dialog);
        if (btn) btn.focus({ preventScroll: true });
      } else if (state.view === "account") {
        const btn = $(".auth-close", dialog);
        if (btn) btn.focus({ preventScroll: true });
      }
    });
  }

  function openAuth(view) {
    closeAuthMenu();
    state.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    state.view = view || "login";
    state.mode = state.view === "register" ? "register" : "login";
    state.error = "";
    state.busy = false;
    if (state.view === "agreement") state.agreementRead = false;
    ensureLayer().hidden = false;
    document.body.classList.add("auth-lock");
    renderLayer();
  }

  function closeAuth(force) {
    if (state.busy && !force) return;
    const previousView = state.view;
    const layer = $("#authLayer");
    if (layer) layer.hidden = true;
    document.body.classList.remove("auth-lock");
    state.view = null;
    state.mode = "login";
    state.pending = null;
    state.busy = false;
    state.agreementRead = false;
    state.error = "";
    state.form = { username: "", password: "", confirm: "" };
    closeAuthMenu();
    const menuBtn = $("[data-auth-menu]");
    if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
    const target = state.user ? ($("[data-auth-menu]") || $("#authSlot .auth-trigger")) : state.lastFocus;
    if (target && document.contains(target) && typeof target.focus === "function") {
      try { target.focus({ preventScroll: true }); } catch (_) {}
    }
    if (previousView === "star") {
      try {
        window.dispatchEvent(new CustomEvent("aph:auth-closed", { detail: { view: "star" } }));
      } catch (_) {}
    }
  }

  /* ------------------------------ 协议滚动 ------------------------------ */
  function updateAgreementProgress() {
    const scroll = $("#agreementScroll");
    if (!scroll) return;
    const max = Math.max(1, scroll.scrollHeight - scroll.clientHeight);
    const ratio = Math.min(1, Math.max(0, scroll.scrollTop / max));
    const pct = Math.round(ratio * 100);
    const bar = $("#agreeBar"), pctEl = $("#agreePct"), hint = $("#agreeHint"), btn = $("#agreeBtn");
    if (bar) bar.style.width = pct + "%";
    if (pctEl) pctEl.textContent = pct + "%";
    if (ratio >= 0.99 || scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 10) state.agreementRead = true;
    if (btn) {
      btn.disabled = !state.agreementRead || state.busy;
      btn.classList.toggle("ready", state.agreementRead && !state.busy);
    }
    if (state.agreementRead) {
      if (hint) { hint.textContent = T("已读至文末，可以点击同意并继续", "You reached the end — you can agree and continue"); hint.classList.add("done"); }
    } else if (hint) {
      hint.textContent = T("请向下滚动，读完至文末后即可同意", "Scroll down and read to the end to agree");
      hint.classList.remove("done");
    }
  }

  function onLayerScroll(e) {
    if (e.target && e.target.id === "agreementScroll") updateAgreementProgress();
  }

  /* ------------------------------ 密码派生 ------------------------------ */
  function bytesToBase64Url(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  async function deriveSecret(username, password) {
    if (!window.crypto || !window.crypto.subtle) {
      const err = new Error("CRYPTO_UNAVAILABLE"); err.code = "CRYPTO_UNAVAILABLE"; throw err;
    }
    const key = String(username).normalize("NFC").trim().toLowerCase();
    const enc = new TextEncoder();
    const salt = enc.encode(PBKDF2_SALT_PREFIX + key);
    const material = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" }, material, 256);
    return bytesToBase64Url(new Uint8Array(bits));
  }

  /* ------------------------------ API 请求 ------------------------------ */
  async function apiPost(path, payload) {
    let res;
    try {
      res = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (_) {
      const err = new Error("NETWORK"); err.code = "NETWORK"; throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data || data.ok === false) {
      const err = new Error((data && data.error) || `HTTP_${res.status}`);
      err.code = (data && data.error) || `HTTP_${res.status}`;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function errorMessage(err) {
    const code = (err && (err.code || err.message)) || "";
    switch (code) {
      case "ACCOUNT_BANNED": return T("这个账号已被管理员封禁，暂时无法登录或使用社区。如有疑问，请通过 GitHub Issues 联系我们。", "This account has been suspended by the administrator and cannot sign in or use the community right now.");
      case "INVALID_CREDENTIALS": return T("用户名或密码不正确，请重新输入。", "That username or password doesn't look right. Please try again.");
      case "USERNAME_TAKEN": return T("这个用户名已经被注册了，换一个试试。", "That username is already taken — try another one.");
      case "RATE_LIMITED": return T("尝试次数有点多，请稍等一会儿再试。", "Too many attempts. Please wait a little and try again.");
      case "INVALID_USERNAME": return T("用户名需为 3–24 位中文、字母、数字、下划线或短横线。", "Username must be 3–24 letters, numbers, Chinese characters, _ or -.");
      case "INVALID_PASSWORD": return T("密码不符合安全要求，请重新设置。", "That password does not meet the security requirements.");
      case "INVALID_INPUT": return T("请检查用户名和密码是否正确填写。", "Please check your username and password.");
      case "AGREEMENT_NOT_ACCEPTED": return T("请完整阅读并同意使用协议后再继续。", "Please read and accept the full terms before continuing.");
      case "CRYPTO_UNAVAILABLE": return T("当前浏览环境不支持安全加密，请通过 HTTPS 网站地址访问并使用新版浏览器。", "Secure cryptography is unavailable here. Please use the HTTPS site in a modern browser.");
      case "DB_NOT_CONFIGURED":
      case "SERVER_ERROR":
        return T("登录服务暂时不可用，请稍后重试。", "Sign-in service is temporarily unavailable. Please try again later.");
      case "NETWORK":
        return T("无法连接登录服务。请检查网络，或通过本站的正式网址访问。", "Could not reach the sign-in service. Check your connection or use the site's official HTTPS address.");
      default: return T("网络开小差了，请稍后重试。", "Something went wrong. Please try again in a moment.");
    }
  }

  /* ------------------------------ 表单校验 ------------------------------ */
  function validateForm(username, password, confirm) {
    const normalized = String(username || "").normalize("NFC").trim();
    if (!normalized) return T("请输入用户名。", "Please enter a username.");
    if (!USERNAME_RE.test(normalized.toLowerCase())) return T("用户名需为 3–24 位中文、字母、数字、下划线或短横线。", "Username must be 3–24 letters, numbers, Chinese characters, _ or -.");
    if (!password) return T("请输入密码。", "Please enter your password.");
    if (state.mode === "register") {
      if (password.length < 8) return T("密码至少需要 8 位。", "Password must be at least 8 characters.");
      if (password.length > 128) return T("密码太长了，请控制在 128 位以内。", "Password must be 128 characters or fewer.");
      if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return T("密码需要同时包含字母和数字。", "Password must include both letters and numbers.");
      if (password !== confirm) return T("两次输入的密码不一致，请重新确认。", "The two passwords do not match.");
    }
    return "";
  }

  function validateLogin(username, password) {
    const normalized = String(username || "").normalize("NFC").trim();
    if (!normalized) return T("请输入用户名。", "Please enter a username.");
    if (!password) return T("请输入密码。", "Please enter your password.");
    return "";
  }

  /* ------------------------------ 登录与注册流程 ------------------------------ */
  function onAuthSuccess(user) {
    state.user = user;
    state.pending = null;
    state.busy = false;
    state.error = "";
    state.agreementRead = false;
    state.form = { username: "", password: "", confirm: "" };
    renderSlot();
    state.view = "star";
    renderLayer();
    authEvent("login", { user });
  }

  async function submitLogin(username, password) {
    state.busy = true;
    state.error = "";
    renderLayer();
    let secret;
    try {
      secret = await deriveSecret(username, password);
    } catch (err) {
      state.busy = false;
      state.error = errorMessage(err);
      renderLayer();
      return;
    }
    state.form.password = "";
    state.form.confirm = "";
    try {
      const data = await apiPost("/api/auth/login", { username, secret, agreementAccepted: false, agreementVersion: AGREEMENT.version });
      if (data.requiresAgreement) {
        state.busy = false;
        state.pending = { mode: "login", username, secret };
        state.agreementRead = false;
        state.view = "agreement";
        renderLayer();
        return;
      }
      onAuthSuccess(data.user);
    } catch (err) {
      state.busy = false;
      state.pending = null;
      state.form.password = "";
      state.form.confirm = "";
      state.error = errorMessage(err);
      renderLayer();
    }
  }

  async function handleFormSubmit() {
    const mode = state.mode;
    const username = ($("#authUsername") && $("#authUsername").value) || "";
    const password = ($("#authPassword") && $("#authPassword").value) || "";
    const confirm = ($("#authConfirm") && $("#authConfirm").value) || "";
    state.form.username = username;
    state.form.password = password;
    state.form.confirm = confirm;
    const err = mode === "register" ? validateForm(username, password, confirm) : validateLogin(username, password);
    if (err) { state.error = err; renderLayer(); return; }
    state.error = "";
    if (mode === "register") {
      state.pending = { mode: "register", username: username.normalize("NFC").trim() };
      state.agreementRead = false;
      state.view = "agreement";
      renderLayer();
      return;
    }
    await submitLogin(username.normalize("NFC").trim(), password);
  }

  async function handleAgreementAgree() {
    if (!state.agreementRead || state.busy || !state.pending) return;
    const pending = state.pending;
    state.busy = true;
    state.error = "";
    renderLayer();
    let secret;
    try {
      if (pending.mode === "register") {
        secret = await deriveSecret(pending.username, state.form.password);
        state.form.password = "";
        state.form.confirm = "";
      } else {
        secret = pending.secret;
      }
    } catch (err) {
      state.busy = false;
      state.pending = null;
      state.agreementRead = false;
      state.view = pending.mode;
      state.mode = pending.mode;
      state.error = errorMessage(err);
      renderLayer();
      return;
    }
    try {
      const payload = { username: pending.username, secret, agreementAccepted: true, agreementVersion: AGREEMENT.version };
      const data = await apiPost(pending.mode === "register" ? "/api/auth/register" : "/api/auth/login", payload);
      onAuthSuccess(data.user);
    } catch (err) {
      state.busy = false;
      state.pending = null;
      state.agreementRead = false;
      state.view = pending.mode;
      state.mode = pending.mode;
      state.error = errorMessage(err);
      renderLayer();
    }
  }

  async function doLogout() {
    if (state.busy) return;
    closeAuthMenu();
    state.busy = true;
    try {
      await apiPost("/api/auth/logout", {});
      state.busy = false;
      state.user = null;
      renderSlot();
      if (state.view) closeAuth(true);
      A.toast(T("已退出登录，期待下次见。", "Signed out. See you soon."));
      authEvent("logout");
    } catch (err) {
      state.busy = false;
      A.toast(errorMessage(err));
    }
  }

  /* ------------------------------ 事件处理 ------------------------------ */
  function onLayerClick(e) {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (target === $("#authLayer")) { closeAuth(); return; }
    if (target.closest("[data-auth-close]")) { closeAuth(); return; }
    const tab = target.closest("[data-auth-tab]");
    if (tab) {
      if (state.busy) return;
      const next = tab.dataset.authTab === "register" ? "register" : "login";
      state.mode = next;
      state.view = next;
      state.error = "";
      state.form.password = "";
      state.form.confirm = "";
      renderLayer();
      return;
    }
    const pw = target.closest("[data-pw-toggle]");
    if (pw) {
      const input = document.getElementById(pw.dataset.pwToggle);
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      pw.textContent = showing ? T("显示", "Show") : T("隐藏", "Hide");
      pw.setAttribute("aria-pressed", String(!showing));
      return;
    }
    if (target.closest("[data-agreement-back]")) {
      if (state.busy) return;
      const back = (state.pending && state.pending.mode) || state.mode || "login";
      state.pending = null;
      state.agreementRead = false;
      state.view = back;
      state.mode = back;
      state.error = "";
      renderLayer();
      return;
    }
    if (target.closest("#agreeBtn")) { handleAgreementAgree(); return; }
    if (target.closest("[data-auth-legal]")) {
      state.view = "legal";
      state.error = "";
      state.agreementRead = false;
      renderLayer();
      return;
    }
    if (target.closest("[data-star-link]")) {
      setTimeout(() => { if (state.view === "star") closeAuth(); }, 120);
      return;
    }
  }

  function onLayerInput(e) {
    const t = e.target;
    if (!t) return;
    if (t.id === "authUsername") state.form.username = t.value;
    else if (t.id === "authPassword") state.form.password = t.value;
    else if (t.id === "authConfirm") state.form.confirm = t.value;
  }

  function onLayerSubmit(e) {
    if (e.target && e.target.id === "authForm") {
      e.preventDefault();
      if (!state.busy) handleFormSubmit();
    }
  }

  function onLayerChange() {}

  function onLayerKeydown(e) {
    if (e.key !== "Tab") return;
    const dialog = $("#authDialog");
    if (!dialog) return;
    const items = Array.from(dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]'))
      .filter((el) => !el.hidden && el.getClientRects().length > 0);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onDocumentClick(e) {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const opener = target.closest("[data-auth-open]");
    if (opener) {
      e.preventDefault();
      openAuth(opener.dataset.authOpen || "login");
      return;
    }
    const menuBtn = target.closest("[data-auth-menu]");
    if (menuBtn) {
      e.preventDefault();
      const menu = $("#authMenu");
      if (!menu) return;
      const open = menu.hidden;
      menu.hidden = !open;
      menuBtn.setAttribute("aria-expanded", String(open));
      return;
    }
    if (target.closest("[data-auth-account]")) {
      e.preventDefault();
      openAuth("account");
      return;
    }
    if (target.closest("[data-auth-admin]")) {
      closeAuthMenu();
      return;
    }
    if (target.closest("[data-auth-logout]")) {
      e.preventDefault();
      doLogout();
      return;
    }
    if (!target.closest(".auth-slot")) closeAuthMenu();
  }

  function onDocumentKeydown(e) {
    if (e.key === "Escape" && state.view) {
      e.preventDefault();
      closeAuth();
    }
  }

  async function loadSession() {
    try {
      const res = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
      const data = await res.json();
      if (data && data.authenticated && data.user) state.user = data.user;
    } catch (_) { /* Static preview or offline: stay signed out; forms explain errors on submit. */ }
    renderSlot();
    if (!readyResolved) {
      readyResolved = true;
      resolveReady();
    }
  }

  function watchLang() {
    let last = A.lang();
    const obs = new MutationObserver(() => {
      if (A.lang() === last) return;
      last = A.lang();
      closeAuthMenu();
      renderSlot();
      if (state.view) renderLayer();
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-lang"] });
  }

  function init() {
    ensureLayer();
    renderSlot();
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onDocumentKeydown);
    watchLang();
    loadSession();
  }

  A.auth = {
    open: openAuth,
    close: closeAuth,
    sync: renderSlot,
    getUser: () => state.user,
    isAuthed: () => !!state.user,
    isAdmin: () => !!(state.user && state.user.role === "admin"),
    isReady: () => readyResolved,
    isOpen: () => !!state.view || !!($("#authLayer") && !$("#authLayer").hidden),
    ready,
    API: { REPO_URL, ISSUES_URL },
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
