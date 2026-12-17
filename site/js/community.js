/* ==========================================================================
   AP History · 社区
   - 实名区 / 匿名区；登录用户均可发帖、评论。
   - 匿名区不向普通同学展示用户名；管理员为维护秩序能看到实际账号并封禁。
   - 首次进入弹社区公约；管理员可删除帖子、评论，封禁 / 解封账号。
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  if (!A) return;
  const { esc, Store, toast } = A;
  const T = (zh, en) => (A.EN() ? en : zh);

  const GUIDE_VERSION = "v1";
  const guideKey = (u) => "aph.community.guide." + String(u.id) + "." + GUIDE_VERSION;

  const S = {
    zone: "all",
    posts: [],
    loaded: false,
    loading: false,
    error: "",
    reqSeq: 0,
    composerOpen: false,
    composerBusy: false,
    guideOpen: false,
    guideTimer: null,
    guideRetries: 0,
    guideLastFocus: null,
    guideHideTimer: null,
  };

  function me() {
    try { return A.auth && A.auth.getUser ? A.auth.getUser() : null; } catch (_) { return null; }
  }
  function hasSeenGuide(u) {
    return !!(u && Store.get(guideKey(u), false) === true);
  }
  function markGuideSeen(u) {
    if (u) Store.set(guideKey(u), true);
  }

  /* ------------------------------ 通用请求与错误文案 ------------------------------ */
  async function request(path, method, payload) {
    const opts = { method: method || "GET", credentials: "same-origin", cache: "no-store", headers: {} };
    if (payload !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(payload);
    }
    let res;
    try { res = await fetch(path, opts); }
    catch (_) { const e = new Error("NETWORK"); e.code = "NETWORK"; throw e; }
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data || data.ok === false) {
      const err = new Error((data && data.error) || ("HTTP " + res.status));
      err.code = (data && data.error) || "HTTP_" + res.status;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function errText(err) {
    const code = (err && (err.code || err.message)) || "ERROR";
    const map = {
      NETWORK: T("网络好像断开了，请稍后再试。", "The network seems unavailable. Please try again."),
      AUTH_REQUIRED: T("请先登录后再使用社区。", "Please sign in to use the community."),
      LOGIN_REQUIRED: T("登录状态已过期，请重新登录。", "Your session has expired. Please sign in again."),
      BANNED: T("账号已被封禁，暂时不能使用社区。", "This account is banned from the community."),
      ACCOUNT_BANNED: T("账号已被封禁，暂时不能使用社区。", "This account is banned from the community."),
      FORBIDDEN: T("没有权限执行这个操作。", "You do not have permission to do that."),
      ADMIN_ONLY: T("只有管理员可以进行这个操作。", "Only the administrator can do that."),
      RATE_LIMITED: T("操作太频繁了，休息一会儿再试。", "Too many actions in a short time. Please wait a moment."),
      INVALID_INPUT: T("填写的内容不符合要求，请检查后再试。", "Please check your input and try again."),
      INVALID_ZONE: T("请选择实名区或匿名区。", "Please choose a section."),
      CONTENT_REQUIRED: T("正文不能为空。", "The content cannot be empty."),
      CONTENT_TOO_LONG: T("内容超过长度上限了，请精简一些。", "The content is too long."),
      TITLE_TOO_LONG: T("标题最多 60 个字。", "The title can be at most 60 characters."),
      COMMENT_TOO_LONG: T("评论最多 400 个字。", "A comment can be at most 400 characters."),
      POST_NOT_FOUND: T("这条帖子不存在或已经被删除。", "This post no longer exists."),
      COMMENT_NOT_FOUND: T("这条评论不存在或已经被删除。", "This comment no longer exists."),
      CANNOT_BAN_SELF: T("不能封禁自己的管理员账号。", "You cannot ban your own administrator account."),
      ALREADY_BANNED: T("这个账号已经处于封禁状态。", "This account is already banned."),
      NOT_BANNED: T("这个账号目前没有被封禁。", "This account is not banned."),
      UNSUPPORTED_MEDIA_TYPE: T("请求格式不正确，请刷新页面后再试。", "Request format error. Please refresh and try again."),
      BAD_ORIGIN: T("请求来源校验失败，请刷新页面后再试。", "Request origin check failed. Please refresh."),
    };
    return map[code] || T("操作没有成功，请稍后再试。", "Something went wrong. Please try again.");
  }

  /* ------------------------------ 社区公约弹窗 ------------------------------ */
  function ensureGuideLayer() {
    let layer = document.getElementById("communityGuideLayer");
    if (layer) return layer;
    layer = document.createElement("div");
    layer.id = "communityGuideLayer";
    layer.className = "community-guide-layer";
    layer.hidden = true;
    layer.innerHTML = `
      <div class="community-guide" role="dialog" aria-modal="true" aria-labelledby="communityGuideTitle" aria-describedby="communityGuideLead">
        <button type="button" class="cg-close" data-cg-close aria-label="${T("关闭社区公约", "Close community guidelines")}">✕</button>
        <div class="cg-emoji" aria-hidden="true">🕊️</div>
        <div class="cg-eyebrow">COMMUNITY · ${T("社区公约", "COMMUNITY GUIDELINES")}</div>
        <h2 id="communityGuideTitle">${T("请文明用语，带着善意交流。", "Be kind. Speak with respect.")}</h2>
        <p class="cg-lead" id="communityGuideLead">${T(
          "欢迎来到 AP History 社区。这里可以聊历史、问问题，也可以分享你的学习方法和今天的小发现。",
          "Welcome to the AP History community — a place to talk history, ask questions, and share what you are learning."
        )}</p>
        <ul class="cg-rules">
          <li><b>${T("尊重彼此", "Respect each other")}</b><span>${T("对观点可以认真讨论，对人不攻击、不歧视、不骚扰。", "Challenge ideas, never people. No attacks, discrimination or harassment.")}</span></li>
          <li><b>${T("文明用语", "Mind your language")}</b><span>${T("不辱骂、不引战、不刷屏；遇到分歧，先试着把道理讲清楚。", "No insults, baiting or spam. When you disagree, explain why.")}</span></li>
          <li><b>${T("保护隐私", "Protect privacy")}</b><span>${T("不要公开自己或他人的真实姓名、学校、联系方式等隐私信息。", "Do not share personal information about yourself or anyone else.")}</span></li>
          <li><b>${T("实名与匿名都要负责", "Real or anonymous, stay responsible")}</b><span>${T("匿名区不向其他同学显示用户名，但管理员为维护秩序仍能看到实际账号。", "Anonymous posts hide your username from peers. The administrator can still see the account to keep the community safe.")}</span></li>
        </ul>
        <p class="cg-warn">${T("广告、违法或侵权内容会被删除；屡次违规的账号会被管理员封禁。", "Ads, illegal or infringing content will be removed, and repeat offenders may be banned.")}</p>
        <p class="cg-note">${T("点击下方按钮即表示你已阅读并愿意遵守以上约定。", "By continuing, you agree to follow these guidelines.")}</p>
        <button type="button" class="btn primary cg-btn" data-cg-accept>${T("我已知晓，文明交流 →", "I understand — let’s talk with respect →")}</button>
      </div>`;
    document.body.appendChild(layer);
    layer.addEventListener("click", (e) => {
      if (e.target === layer || e.target.closest("[data-cg-accept]") || e.target.closest("[data-cg-close]")) {
        e.preventDefault();
        closeGuide(true);
      }
    });
    return layer;
  }

  function openGuide() {
    const layer = ensureGuideLayer();
    if (S.guideHideTimer) { clearTimeout(S.guideHideTimer); S.guideHideTimer = null; }
    S.guideLastFocus = document.activeElement;
    S.guideOpen = true;
    layer.hidden = false;
    document.body.classList.add("community-guide-open");
    requestAnimationFrame(() => layer.classList.add("is-open"));
    const accept = layer.querySelector("[data-cg-accept]");
    if (accept) setTimeout(() => { try { accept.focus({ preventScroll: true }); } catch (_) {} }, 40);
  }

  function closeGuide(markSeen) {
    const layer = document.getElementById("communityGuideLayer");
    if (!S.guideOpen) return;
    S.guideOpen = false;
    document.body.classList.remove("community-guide-open");
    if (markSeen) markGuideSeen(me());
    if (layer) {
      layer.classList.remove("is-open");
      if (S.guideHideTimer) clearTimeout(S.guideHideTimer);
      S.guideHideTimer = setTimeout(() => { layer.hidden = true; S.guideHideTimer = null; }, 210);
    }
    const prev = S.guideLastFocus;
    S.guideLastFocus = null;
    if (prev && document.contains(prev) && typeof prev.focus === "function") {
      try { prev.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function maybeScheduleGuide(attempt) {
    clearTimeout(S.guideTimer);
    S.guideTimer = null;
    if (A.currentPath !== "/community" || S.guideOpen) return;
    const u = me();
    if (!u || hasSeenGuide(u)) return;
    const folio = document.getElementById("folioLayer");
    if (folio && !folio.hidden) {
      if (attempt < 48) S.guideTimer = setTimeout(() => maybeScheduleGuide(attempt + 1), 250);
      return;
    }
    S.guideTimer = setTimeout(() => {
      S.guideTimer = null;
      if (A.currentPath !== "/community" || S.guideOpen) return;
      const cur = me();
      if (!cur || hasSeenGuide(cur)) return;
      openGuide();
    }, attempt === 0 ? 420 : 160);
  }

  /* ------------------------------ 页面骨架与渲染 ------------------------------ */
  function pageHTML() {
    return `
      <div class="community-page">
        ${A.breadcrumbs([{ label: T("总览", "Overview"), href: "#/home" }, { label: T("社区", "Community") }])}
        <header class="community-head">
          <div class="community-head-copy">
            <div class="eyebrow">COMMUNITY · ${T("学习社区", "STUDY COMMUNITY")}</div>
            <h1>${T("一起，把历史聊明白。", "Let’s make sense of history, together.")}</h1>
            <p>${T(
              "在实名区亮出你的观点，或者去匿名区说说还在犹豫的想法。提问、讨论、分享方法，都欢迎。",
              "Share your take under your name, or speak more freely in the anonymous section. Questions, discussions and study tips are all welcome."
            )}</p>
          </div>
          <div class="community-head-side">
            <button type="button" class="btn ghost small" id="communityRulesBtn">🕊️ ${T("查看社区公约", "Community guidelines")}</button>
            <div class="community-rule-chips" aria-hidden="true">
              <span>${T("尊重", "Respect")}</span><i>·</i><span>${T("文明", "Kindness")}</span><i>·</i><span>${T("不泄露隐私", "Privacy")}</span>
            </div>
          </div>
        </header>

        <div class="community-bar">
          <div class="community-zones" id="communityZones" role="tablist" aria-label="${T("社区分区", "Community sections")}"></div>
          <div class="community-bar-actions">
            <button type="button" class="community-icon-btn" id="communityRefresh" title="${T("刷新帖子", "Refresh posts")}" aria-label="${T("刷新帖子", "Refresh posts")}">↻</button>
            <button type="button" class="btn primary community-new-btn" id="communityNewPost">＋ ${T("写一个新帖子", "New post")}</button>
          </div>
        </div>

        <div id="communityComposer" class="community-composer" hidden></div>
        <div class="community-feed-head">
          <div><b id="communityFeedTitle">${T("全部帖子", "All posts")}</b><span id="communityFeedSub"></span></div>
          <span class="community-order">${T("按最新发布排序", "Newest first")}</span>
        </div>
        <div id="communityFeed" class="community-feed" aria-live="polite"></div>
      </div>`;
  }

  function zoneName(z) {
    return z === "anonymous" ? T("匿名区", "Anonymous") : T("实名区", "Real name");
  }

  function renderZones() {
    const box = document.getElementById("communityZones");
    if (!box) return;
    const counts = { all: S.posts.length, real: 0, anonymous: 0 };
    S.posts.forEach((p) => { if (p.zone === "anonymous") counts.anonymous += 1; else counts.real += 1; });
    const tabs = [
      { id: "all", label: T("全部", "All"), icon: "✦", num: counts.all },
      { id: "real", label: T("实名区", "Real name"), icon: "🪪", num: counts.real },
      { id: "anonymous", label: T("匿名区", "Anonymous"), icon: "🎭", num: counts.anonymous },
    ];
    box.innerHTML = tabs.map((t) => `
      <button type="button" role="tab" aria-selected="${S.zone === t.id}" class="community-zone${S.zone === t.id ? " is-active" : ""}" data-zone-tab="${t.id}">
        <span class="cz-icon" aria-hidden="true">${t.icon}</span>
        <span class="cz-label">${t.label}</span>
        <span class="cz-count">${S.loaded ? t.num : "…"}</span>
      </button>`).join("");
    const titles = {
      all: [T("全部帖子", "All posts"), T("看看大家最近在聊什么。", "See what everyone is talking about.")],
      real: [T("实名区", "Real-name section"), T("以你的用户名发声，观点有迹可循。", "Speak under your name — ideas with a person behind them.")],
      anonymous: [T("匿名区", "Anonymous section"), T("不显示用户名，但依然要对自己的话负责。", "Your username stays hidden, but your words still matter.")],
    };
    const ft = document.getElementById("communityFeedTitle");
    const fs = document.getElementById("communityFeedSub");
    if (ft) ft.textContent = titles[S.zone][0];
    if (fs) fs.textContent = " " + titles[S.zone][1];
  }

  function composerHTML() {
    return `
      <form id="communityComposerForm" class="cc-form" novalidate>
        <div class="cc-head">
          <div>
            <div class="eyebrow">NEW POST</div>
            <h2>${T("写一个新帖子", "Write a new post")}</h2>
          </div>
          <button type="button" class="cc-close" data-cc-close aria-label="${T("收起发帖框", "Close composer")}">✕</button>
        </div>
        <fieldset class="cc-zone-choice">
          <legend>${T("发到哪里？", "Where would you like to post?")}</legend>
          <label class="cc-radio">
            <input type="radio" name="communityZone" value="real" checked>
            <span class="cc-radio-card"><b>🪪 ${T("实名区", "Real name")}</b><small>${T("将以 @", "Posts as @")}${esc(me() ? me().username : "")} ${T("发布，适合认真讨论、提问和分享干货。", "— good for thoughtful discussion and study tips.")}</small></span>
          </label>
          <label class="cc-radio">
            <input type="radio" name="communityZone" value="anonymous">
            <span class="cc-radio-card"><b>🎭 ${T("匿名区", "Anonymous")}</b><small>${T("显示为「匿名同学」，不向其他同学展示用户名。", "Shown as “Anonymous student”; your username stays hidden from peers.")}</small></span>
          </label>
        </fieldset>
        <label class="cc-field">
          <span>${T("标题", "Title")}<small>${T("选填 · 最多 60 字", "Optional · up to 60 characters")}</small></span>
          <input type="text" id="communityTitle" maxlength="60" autocomplete="off" placeholder="${T("用一句话概括你想聊的内容…", "Sum up your post in one line…")}">
        </label>
        <label class="cc-field">
          <span>${T("正文", "Content")}<small>${T("必填 · 最多 1000 字", "Required · up to 1000 characters")}</small><em id="communityCount">0 / 1000</em></span>
          <textarea id="communityContent" rows="5" maxlength="1000" required placeholder="${T("写下你的问题、观点或想分享的内容…", "Share your question, idea or something you found interesting…")}"></textarea>
        </label>
        <div class="cc-foot">
          <span class="cc-hint" id="communityComposerHint">${T("友好一点：对观点犀利，对同学温柔。", "A small reminder: challenge ideas, not people.")}</span>
          <button type="submit" class="btn primary" id="communitySubmit">${T("发布帖子 →", "Publish post →")}</button>
        </div>
      </form>`;
  }

  function renderComposer() {
    const box = document.getElementById("communityComposer");
    if (!box) return;
    box.hidden = !S.composerOpen;
    box.innerHTML = S.composerOpen ? composerHTML() : "";
    if (S.composerOpen) {
      const content = box.querySelector("#communityContent");
      if (content) setTimeout(() => { try { content.focus({ preventScroll: true }); box.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (_) {} }, 50);
    }
  }
  function toggleComposer(force) {
    S.composerOpen = typeof force === "boolean" ? force : !S.composerOpen;
    renderComposer();
  }

  function avatarChar(p) {
    if (p.zone === "anonymous") return "匿";
    const name = (p.author && p.author.name) || "?";
    return Array.from(name)[0] || "?";
  }
  function initials(name) { return Array.from(String(name || "?"))[0] || "?"; }

  function commentHTML(c, postId) {
    const a = c.author || {};
    return `
      <div class="cp-comment" data-comment-id="${esc(c.id)}">
        <span class="cp-comment-avatar" aria-hidden="true">${esc(initials(a.name))}</span>
        <div class="cp-comment-body">
          <div class="cp-comment-meta">
            <b>${esc(a.name || T("匿名同学", "Anonymous"))}</b>
            ${a.role === "admin" ? `<span class="cp-mini-badge">${T("管理员", "Admin")}</span>` : ""}
            ${a.own ? `<span class="cp-mini-badge is-own">${T("我", "Me")}</span>` : ""}
            <span class="cp-time">${esc(A.dateStr(c.createdAt * 1000))}</span>
            ${c.canDelete ? `<button type="button" class="cp-link cp-link-danger" data-community-delete data-type="comment" data-id="${esc(c.id)}">${T("删除", "Delete")}</button>` : ""}
            ${c.canBan ? `<button type="button" class="cp-link cp-link-admin" data-community-ban data-user-id="${esc(a.id)}" data-username="${esc(a.username || "")}" data-banned="${a.banned ? "1" : "0"}">${a.banned ? T("解除封禁", "Unban") : T("封禁账号", "Ban")}</button>` : ""}
          </div>
          <p class="cp-comment-text">${esc(c.content)}</p>
        </div>
      </div>`;
  }

  function postHTML(p) {
    const a = p.author || {};
    const isAnon = p.zone === "anonymous";
    const title = p.title || (isAnon ? T("匿名树洞 · 无标题", "Anonymous note · untitled") : T("无标题帖子", "Untitled post"));
    return `
      <article class="community-post ${isAnon ? "is-anon" : "is-real"}" data-post-id="${esc(p.id)}">
        <div class="cp-head">
          <div class="cp-avatar ${isAnon ? "is-anon" : ""} ${a.role === "admin" ? "is-admin" : ""}" aria-hidden="true">${esc(avatarChar(p))}</div>
          <div class="cp-meta">
            <div class="cp-author-row">
              <strong class="cp-author">${esc(a.name || (isAnon ? T("匿名同学", "Anonymous student") : "?"))}</strong>
              ${a.role === "admin" ? `<span class="cp-badge is-admin">${T("管理员", "Admin")}</span>` : ""}
              ${a.own ? `<span class="cp-badge is-own">${T("我的帖子", "My post")}</span>` : ""}
              ${a.banned ? `<span class="cp-badge is-banned">${T("已封禁", "Banned")}</span>` : ""}
            </div>
            <div class="cp-sub">
              <span class="cp-zone-badge ${isAnon ? "is-anon" : "is-real"}">${isAnon ? "🎭" : "🪪"} ${zoneName(p.zone)}</span>
              <time>${esc(A.dateStr(p.createdAt * 1000))}</time>
              ${p.updatedAt && p.updatedAt !== p.createdAt ? `<span class="cp-edited">${T("已编辑", "Edited")}</span>` : ""}
            </div>
          </div>
          <div class="cp-post-actions">
            ${p.canDelete ? `<button type="button" class="cp-link cp-link-danger" data-community-delete data-type="post" data-id="${esc(p.id)}">${T("删除帖子", "Delete post")}</button>` : ""}
            ${p.canBan ? `<button type="button" class="cp-link cp-link-admin" data-community-ban data-user-id="${esc(a.id)}" data-username="${esc(a.username || "")}" data-banned="${a.banned ? "1" : "0"}">${a.banned ? T("解除封禁", "Unban account") : T("封禁账号", "Ban account")}</button>` : ""}
          </div>
        </div>
        <h2 class="cp-title">${esc(title)}</h2>
        <p class="cp-content">${esc(p.content)}</p>
        <div class="cp-comments">
          <div class="cp-comments-head"><span>${T("评论", "Comments")} · ${p.comments.length}</span></div>
          ${p.comments.length ? `<div class="cp-comments-list">${p.comments.map((c) => commentHTML(c, p.id)).join("")}</div>` : `<div class="cp-no-comments">${T("还没有评论，来说第一句吧。", "No comments yet — be the first to reply.")}</div>`}
          <form class="cp-comment-form" data-comment-post="${esc(p.id)}" novalidate>
            <input type="text" name="comment" maxlength="400" autocomplete="off" placeholder="${T("写下你的评论…", "Write a comment…")}" aria-label="${T("写下评论", "Write a comment")}" required>
            <button type="submit" class="btn small">${T("发送", "Send")}</button>
          </form>
        </div>
      </article>`;
  }

  function skeletonHTML() {
    return `<div class="community-skeleton" aria-label="${T("正在加载帖子", "Loading posts")}">
      ${[0, 1, 2].map(() => `<div class="cs-card"><span></span><i></i><i></i><i class="short"></i></div>`).join("")}
    </div>`;
  }

  function renderFeed() {
    const box = document.getElementById("communityFeed");
    if (!box) return;
    if (S.loading) { box.innerHTML = skeletonHTML(); return; }
    if (S.error) {
      box.innerHTML = `<div class="community-state"><div class="cst-icon">📡</div><h3>${T("帖子暂时没有加载出来", "Posts could not be loaded")}</h3><p>${esc(S.error)}</p><button type="button" class="btn" data-feed-retry>${T("再试一次", "Try again")}</button></div>`;
      return;
    }
    const list = S.zone === "all" ? S.posts : S.posts.filter((p) => p.zone === S.zone);
    if (!list.length) {
      const isFiltered = S.zone !== "all";
      box.innerHTML = `<div class="community-state"><div class="cst-icon">${isFiltered ? "🌱" : "💬"}</div><h3>${isFiltered ? T(S.zone === "anonymous" ? "匿名区还没有帖子" : "实名区还没有帖子", "No posts in this section yet") : T("社区还没有帖子", "No posts yet")}</h3><p>${isFiltered ? T("成为第一个在这里发言的人吧。", "Be the first to start the conversation here.") : T("把第一个问题或想法留在这里，让讨论从你开始。", "Leave the first question or thought here and start the conversation.")}</p><button type="button" class="btn primary" id="communityEmptyNew">＋ ${T("写第一个帖子", "Write the first post")}</button></div>`;
      return;
    }
    box.innerHTML = list.map(postHTML).join("");
  }

  async function loadPosts(silent) {
    const seq = ++S.reqSeq;
    if (!silent) {
      S.loading = true;
      S.error = "";
      renderZones();
      renderFeed();
    }
    try {
      const data = await request("/api/community/posts");
      if (seq !== S.reqSeq || A.currentPath !== "/community") return;
      S.posts = Array.isArray(data.posts) ? data.posts : [];
      S.loaded = true;
      S.loading = false;
      S.error = "";
      renderZones();
      renderFeed();
    } catch (err) {
      if (seq !== S.reqSeq || A.currentPath !== "/community") return;
      S.loading = false;
      S.error = errText(err);
      renderFeed();
      if (err.status === 401 || err.status === 403) {
        try { if (A.auth && A.auth.sync) await A.auth.sync(); } catch (_) {}
        if (err.status === 401) { toast(errText(err)); A.navigate("/"); }
      }
    }
  }

  /* ------------------------------ 写帖 / 评论 / 管理操作 ------------------------------ */
  async function submitPost(form) {
    if (S.composerBusy) return;
    const hint = form.querySelector("#communityComposerHint");
    const titleEl = form.querySelector("#communityTitle");
    const contentEl = form.querySelector("#communityContent");
    const zoneEl = form.querySelector('input[name="communityZone"]:checked');
    const zone = zoneEl ? zoneEl.value : "real";
    const title = titleEl ? titleEl.value.trim() : "";
    const content = contentEl ? contentEl.value.trim() : "";
    if (!content) {
      if (hint) hint.textContent = T("正文不能为空，写点什么再发布吧。", "Please write something before publishing.");
      if (contentEl) contentEl.focus();
      return;
    }
    S.composerBusy = true;
    const btn = form.querySelector("#communitySubmit");
    if (btn) { btn.disabled = true; btn.textContent = T("发布中…", "Publishing…"); }
    try {
      await request("/api/community/posts", "POST", { zone, title, content });
      S.composerBusy = false;
      S.composerOpen = false;
      renderComposer();
      toast(T("帖子发布成功。", "Post published."));
      await loadPosts(true);
    } catch (err) {
      S.composerBusy = false;
      if (btn) { btn.disabled = false; btn.textContent = T("发布帖子 →", "Publish post →"); }
      if (hint) hint.textContent = errText(err);
    }
  }

  function updateComposerHint(form) {
    const zone = form.querySelector('input[name="communityZone"]:checked');
    const hint = form.querySelector("#communityComposerHint");
    if (!zone || !hint) return;
    hint.textContent = zone.value === "anonymous"
      ? T("匿名是让表达更自由，不是让伤害更容易。", "Anonymous gives you room to speak — not room to hurt.")
      : T("实名发布：你的用户名会显示在这条帖子上。", "Real-name post: your username will be shown on this post.");
  }

  async function submitComment(form) {
    const postId = form.dataset.commentPost;
    const input = form.querySelector('input[name="comment"]');
    const text = input ? input.value.trim() : "";
    if (!text) { if (input) input.focus(); return; }
    const btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = T("发送中…", "Sending…"); }
    try {
      await request("/api/community/comments", "POST", { postId, content: text });
      toast(T("评论已发送。", "Comment posted."));
      await loadPosts(true);
    } catch (err) {
      toast(errText(err));
      if (btn) { btn.disabled = false; btn.textContent = T("发送", "Send"); }
      if (input) input.value = text;
    }
  }

  async function deleteItem(type, id, btn) {
    const isPost = type === "post";
    const ok = window.confirm(isPost
      ? T("确定删除这条帖子吗？帖子和它的评论都会从社区中消失，且不可恢复。", "Delete this post? It and all its comments will be removed permanently.")
      : T("确定删除这条评论吗？删除后不可恢复。", "Delete this comment? This cannot be undone."));
    if (!ok) return;
    if (btn) btn.disabled = true;
    try {
      await request("/api/community/delete", "POST", { type, id });
      toast(isPost ? T("帖子已删除。", "Post deleted.") : T("评论已删除。", "Comment deleted."));
      await loadPosts(true);
    } catch (err) {
      toast(errText(err));
      if (btn) btn.disabled = false;
    }
  }

  async function banUser(btn) {
    const id = btn.dataset.userId;
    const username = btn.dataset.username || T("该账号", "this account");
    const banned = btn.dataset.banned === "1";
    let reason = "";
    if (banned) {
      if (!window.confirm(T("确定解除对 @" + username + " 的封禁吗？对方将可以重新登录和使用社区。", "Unban @" + username + "? They will be able to sign in and use the community again."))) return;
    } else {
      const input = window.prompt(T("确定封禁 @" + username + " 吗？封禁后对方会立即退出登录，无法再登录、发帖或评论。\n\n请输入封禁原因（选填，最多 100 字）：", "Ban @" + username + "? They will be signed out immediately and unable to sign in, post or comment.\n\nReason (optional, up to 100 characters):"), T("违反社区规范", "Violation of community guidelines"));
      if (input === null) return;
      reason = String(input).trim().slice(0, 100);
    }
    if (btn) btn.disabled = true;
    try {
      await request("/api/admin/users/" + encodeURIComponent(id) + "/ban", "POST", banned ? { banned: false } : { banned: true, reason });
      toast(banned ? T("已解除对 @" + username + " 的封禁。", "Unbanned @" + username + ".") : T("已封禁 @" + username + "，其登录会话已失效。", "Banned @" + username + ". Their sessions have been revoked."));
      await loadPosts(true);
    } catch (err) {
      toast(errText(err));
      if (btn) btn.disabled = false;
    }
  }

  /* ------------------------------ 路由与事件 ------------------------------ */
  function mount(app) {
    clearTimeout(S.guideTimer);
    S.guideTimer = null;
    S.zone = "all";
    S.posts = [];
    S.loaded = false;
    S.loading = true;
    S.error = "";
    S.composerOpen = false;
    S.composerBusy = false;
    S.reqSeq += 1;
    app.innerHTML = pageHTML();
    renderZones();
    renderComposer();
    renderFeed();
    loadPosts(true);
  }

  function afterRender(path) {
    if (path !== "/community") {
      clearTimeout(S.guideTimer);
      S.guideTimer = null;
      if (S.guideOpen) closeGuide(false);
      return;
    }
    maybeScheduleGuide(0);
  }

  document.addEventListener("click", (e) => {
    if (A.currentPath !== "/community") return;
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (target.closest("#communityRulesBtn")) { e.preventDefault(); openGuide(); return; }
    if (target.closest("#communityNewPost") || target.closest("#communityEmptyNew")) {
      e.preventDefault();
      if (!S.composerOpen) toggleComposer(true);
      else { const c = document.getElementById("communityContent"); if (c) c.focus(); }
      return;
    }
    if (target.closest("[data-cc-close]")) { e.preventDefault(); toggleComposer(false); return; }
    if (target.closest("#communityRefresh")) { e.preventDefault(); loadPosts(false); return; }
    const tab = target.closest("[data-zone-tab]");
    if (tab) { e.preventDefault(); S.zone = tab.dataset.zoneTab; renderZones(); renderFeed(); return; }
    if (target.closest("[data-feed-retry]")) { e.preventDefault(); loadPosts(false); return; }
    const del = target.closest("[data-community-delete]");
    if (del) { e.preventDefault(); deleteItem(del.dataset.type, del.dataset.id, del); return; }
    const ban = target.closest("[data-community-ban]");
    if (ban) { e.preventDefault(); banUser(ban); return; }
  });

  document.addEventListener("change", (e) => {
    if (A.currentPath !== "/community") return;
    const form = e.target.closest && e.target.closest("#communityComposerForm");
    if (form) updateComposerHint(form);
  });

  document.addEventListener("input", (e) => {
    if (A.currentPath !== "/community") return;
    if (e.target && e.target.id === "communityContent") {
      const count = document.getElementById("communityCount");
      if (count) count.textContent = String(e.target.value.length) + " / 1000";
    }
  });

  document.addEventListener("submit", (e) => {
    if (A.currentPath !== "/community") return;
    const composer = e.target.closest("#communityComposerForm");
    if (composer) { e.preventDefault(); submitPost(composer); return; }
    const comment = e.target.closest(".cp-comment-form");
    if (comment) { e.preventDefault(); submitComment(comment); return; }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.guideOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeGuide(true);
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && A.currentPath === "/community") {
      const form = e.target.closest && e.target.closest("#communityComposerForm");
      if (form) { e.preventDefault(); submitPost(form); }
    }
  }, true);

  window.addEventListener("aph:folio-closed", () => {
    if (A.currentPath === "/community" && !S.guideOpen) maybeScheduleGuide(0);
  });

  A.route("/community", mount);
  A.community = { afterRender, openGuide, refresh: () => loadPosts(false) };
})();
