/* ==========================================================================
   AP History · 主页面、登录门禁与公告中心
   --------------------------------------------------------------------------
   这一份脚本负责三件事：
   1. `/` 的公开主页面（未登录可看；登录后也可从这里进入学习台）；
   2. 路由守卫：除 `/` 以外的页面都要求已登录；
   3. 应用内的公告小图标、首次进入新版本的更新弹窗、全部历史公告。
   所有主页面文案由 A.L()/T() 直接输出当前语言，避免被 translateDom 二次翻译。
   ========================================================================== */
(function () {
  const A = window.APP;
  if (!A) return;
  const { $, $$, esc, Store } = A;

  const REPO_URL = (A.auth && A.auth.API && A.auth.API.REPO_URL) || "https://github.com/StevenW001/ap-world-history";
  const ISSUES_URL = (A.auth && A.auth.API && A.auth.API.ISSUES_URL) || REPO_URL + "/issues";
  const NOTICE_STORE_PREFIX = "notice-seen:";
  const FOLIO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  let pendingRoute = null;
  let folioKind = null;
  let folioLastFocus = null;
  let folioHideTimer = null;
  let noticeEntryTimer = null;
  let landController = null;
  let revealObserver = null;
  let revealFallback = null;

  function T(zh, en) { return A.EN() ? en : zh; }
  function pick(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return A.EN() ? (value.en || value.zh || "") : (value.zh || value.en || "");
  }
  function announcements() {
    return Array.isArray(A.announcements) ? A.announcements.filter(Boolean) : [];
  }
  function latestNotice() { return announcements()[0] || null; }
  function authed() { return !!(A.auth && A.auth.isAuthed && A.auth.isAuthed()); }
  function noticeSeenKey() {
    const user = A.auth && A.auth.getUser && A.auth.getUser();
    return user && user.username ? NOTICE_STORE_PREFIX + String(user.username).toLowerCase() : null;
  }
  function isNoticeSeen() {
    const key = noticeSeenKey();
    const latest = latestNotice();
    return !!(key && latest && Store.get(key, null) === latest.id);
  }
  function markNoticeSeen() {
    const key = noticeSeenKey();
    const latest = latestNotice();
    if (key && latest) {
      const changed = Store.get(key, null) !== latest.id;
      Store.set(key, latest.id);
      if (changed) refreshNoticeUI();
    }
    syncNoticeBell();
  }

  /* ------------------------------ 公告铃 / 已读同步 ------------------------------ */
  function syncNoticeBell() {
    const bell = $("#noticeBell");
    if (!bell) return;
    const onLanding = A.currentPath === "/" || document.body.classList.contains("is-landing");
    const show = authed() && !onLanding;
    bell.hidden = !show;
    const dot = $("#noticeDot");
    if (dot) dot.hidden = !show || !latestNotice() || isNoticeSeen();
    const label = isNoticeSeen()
      ? T("更新公告：查看历次更新", "Announcements: view all updates")
      : T("更新公告：有新内容，点开查看", "Announcements: new updates available");
    bell.setAttribute("aria-label", label);
    bell.setAttribute("title", T("更新公告", "Announcements"));
    bell.setAttribute("aria-expanded", String(!!folioKind && folioKind.indexOf("notice") === 0));
  }

  function refreshNoticeUI() {
    if (folioKind === "changelog" || folioKind === "notice-all" || folioKind === "notice-latest") {
      // 已读点只需同步，不强制关闭当前弹窗。
      syncNoticeBell();
    }
    syncNoticeBell();
  }

  /* ------------------------------ 公告内容 ------------------------------ */
  function noticeTitleHTML(n) {
    // 中文复合词「门禁」不要在窄屏标题中间被折断（不影响英文与其他文案）。
    return esc(pick(n.title)).replace(/登录门禁/g, '<span class="nobr">登录门禁</span>');
  }

  function noticeCardHTML(n, isLatest) {
    const items = Array.isArray(n.items) ? n.items : [];
    return `<article class="folio-update${isLatest ? " is-latest" : ""}">
      <div class="fu-meta">
        <span class="fu-tag">${esc(pick(n.tag))}</span>
        ${n.version ? `<span class="fu-ver">${esc(n.version)}</span>` : ""}
        <time datetime="${esc(n.date || "")}">${esc(n.date || "")}</time>
        ${isLatest ? `<span class="fu-new">${T("最新", "LATEST")}</span>` : ""}
      </div>
      <h3>${noticeTitleHTML(n)}</h3>
      ${n.intro ? `<p class="fu-intro">${esc(pick(n.intro))}</p>` : ""}
      <ul class="fu-list">${items.map((item) => `<li>${esc(pick(item))}</li>`).join("")}</ul>
    </article>`;
  }

  function noticeLatestHTML(n) {
    const items = Array.isArray(n.items) ? n.items : [];
    return `<div class="notice-entry">
      <div class="notice-entry-emoji" aria-hidden="true"><span>📣</span></div>
      <span class="folio-kicker">${T("WHAT’S NEW", "WHAT’S NEW")} · ${T("更新公告", "UPDATE")}</span>
      <div class="fu-meta notice-entry-meta">
        <span class="fu-tag">${esc(pick(n.tag))}</span>
        ${n.version ? `<span class="fu-ver">${esc(n.version)}</span>` : ""}
        <time datetime="${esc(n.date || "")}">${esc(n.date || "")}</time>
        <span class="fu-new">${T("最新", "LATEST")}</span>
      </div>
      <h2 id="folioTitle">${noticeTitleHTML(n)}</h2>
      ${n.intro ? `<p class="notice-entry-lede">${esc(pick(n.intro))}</p>` : ""}
      <ul class="fu-list notice-entry-list">${items.map((item) => `<li>${esc(pick(item))}</li>`).join("")}</ul>
      <div class="notice-entry-actions">
        <button type="button" class="land-btn land-btn-gold" data-folio-close>${T("知道了，继续学习", "Got it — keep learning")}<span aria-hidden="true">→</span></button>
        <button type="button" class="folio-textbtn" data-folio-kind="notice-all">${T("查看全部历史公告", "View all past updates")}<span aria-hidden="true">↗</span></button>
      </div>
      <p class="folio-fine">${T("这个提示每个新版本只会出现一次，之后可随时点右下角的 📣 回看。", "This notice appears once per release. You can reopen all updates anytime with the 📣 button.")}</p>
    </div>`;
  }

  function aboutHTML() {
    return `<div class="folio-page folio-about">
      <span class="folio-kicker">ABOUT US · ${T("关于我们", "ABOUT US")}</span>
      <h2 id="folioTitle">${T("一本独立、免费，<br><em>为学习者而做</em>的数字地图册。", "An independent, free<br><em>digital atlas</em> made for learners.")}</h2>
      <p class="folio-lede">${T("AP History 是一个由 StevenW001 发起和维护的个人、非商业学习项目。它始于一个朴素的想法：如果世界史的线索能像地图一样被看见，记忆就不再只是负担。", "AP History is a personal, non-commercial study project started and maintained by StevenW001. It began with a simple thought: if the threads of world history could be seen like a map, remembering would feel less like a burden.")}</p>
      <div class="folio-rule"><span>✦</span></div>
      <p>${T("我们与 College Board、AP 项目、任何学校或教材出版社均无关联，也未获其赞助或背书。网站内容根据公开资料与 AMSCO 教材的单元结构整理、翻译和归纳，仅供个人学习与复习参考；如与你的课程或教材有出入，请以课程教师与官方大纲为准。", "We are not affiliated with, sponsored by, or endorsed by College Board, the AP program, any school, or any textbook publisher. Content is organized, translated, and summarized from public references and the AMSCO unit structure for personal study and review. Where it differs from your course, follow your teacher and the official course guide.")}</p>
      <p>${T("网站不投放广告，也不收集邮箱、手机号或真实姓名。你只需要一个用户名和密码来保存学习者身份与协议同意记录；学习进度依然只保存在当前浏览器里。", "No ads, no email or phone collection, and no real-name requirement. You only need a username and password to keep your learner identity and agreement record. Your study progress stays in this browser.")}</p>
      <div class="folio-values">
        <div><span>01</span><b>${T("免费", "Free")}</b><small>${T("全部学习工具开放使用", "Every study tool is open to every learner")}</small></div>
        <div><span>02</span><b>${T("无广告", "No ads")}</b><small>${T("不卖数据，不打扰专注", "No data selling, no distractions")}</small></div>
        <div><span>03</span><b>${T("本地优先", "Local-first")}</b><small>${T("学习进度只存在当前浏览器", "Progress stays in your current browser")}</small></div>
      </div>
      <div class="folio-links">
        <a href="${esc(REPO_URL)}" target="_blank" rel="noopener">GitHub ${T("仓库", "repository")} <span aria-hidden="true">↗</span></a>
        <a href="${esc(ISSUES_URL)}" target="_blank" rel="noopener">💬 ${T("在仓库留言反馈", "Leave feedback")} <span aria-hidden="true">↗</span></a>
        <button type="button" class="folio-textbtn" data-folio-kind="intro">${T("网站介绍", "About the site")} <span aria-hidden="true">→</span></button>
      </div>
      <p class="folio-fine">AP® ${T("是 College Board 的注册商标；本站为独立非官方学习项目，与 College Board 无关联。", "is a trademark of College Board. This is an independent, unofficial study project.")}</p>
    </div>`;
  }

  function introHTML() {
    const units = A.data.units.length;
    const topics = A.data.topics.length;
    const terms = A.data.terms.length;
    const questions = A.data.questions.length;
    const features = [
      { no: "01", title: T("单元与章节", "Units & chapters"), text: T("按 AMSCO 教材顺序编排，十个单元、七十四节。每节先给核心问题，再用中文叙述和 SPICE 五种视角把来龙去脉讲清楚。", "Arranged in AMSCO order across ten units and seventy-four topics. Each begins with a focus question, then unfolds through narrative and the five SPICE lenses."), meta: `${units} ${T("个单元", "UNITS")} · ${topics} ${T("个小节", "TOPICS")}` },
      { no: "02", title: T("历史词汇", "Glossary"), text: T("中英对照的一千七百余个词条。正文里遇到不熟悉的词，点一下就能看释义、背景与相关小节，也可以进入闪卡模式自测。", "More than 1,700 bilingual entries. Tap an unfamiliar term in the reading for definitions and context, or switch to flashcards to test yourself."), meta: `${A.fmt(terms)} ${T("个词条", "TERMS")}` },
      { no: "03", title: T("测试与错题", "Quizzes & mistakes"), text: T("八百余道选择题，支持按小节、单元、整卷或自定义范围组卷。每道题带中英双语解析，做错的题会自动收进错题集。", "Over 800 multiple-choice questions by topic, unit, full exam, or custom range. Every question has bilingual explanations and mistakes are collected automatically."), meta: `${questions} ${T("道选择题", "QUESTIONS")}` },
      { no: "04", title: T("SAQ / DBQ 训练", "SAQ / DBQ practice"), text: T("自由作答题按单元练习。用英文写下答案后提交，系统会标出你写到的参考答案要点，并列出可以补充的关键词。", "Free-response practice organized by unit. Write your answer in English, submit, and see which scoring points you hit and which key terms to add."), meta: `28 SAQ · 7 DBQ` },
      { no: "05", title: T("关系图谱", "Knowledge graph"), text: T("把 1200 年以来的关键人物、事件与帝国连成一张网。拖动、缩放、点击节点，看看它们如何彼此影响、结盟或冲突。", "A network of people, events, and empires since 1200. Drag, zoom, and tap a node to see how they influenced, allied with, or clashed against one another."), meta: `319 ${T("个节点", "NODES")} · 471 ${T("条关系", "LINKS")}` },
      { no: "06", title: T("学习台与公告", "Study desk & updates"), text: T("登录后拥有自己的学习台。每次更新的内容都会写进公告，首次进入新版本会看到摘要，右下角 📣 随时可以回看全部历史更新。", "Sign in to your own study desk. Every release is documented in the announcements; first entry after an update shows a summary, and 📣 keeps the full history one tap away."), meta: T("免费账号 · 本地进度", "FREE ACCOUNT · LOCAL PROGRESS") },
    ];
    return `<div class="folio-page folio-intro">
      <span class="folio-kicker">THE ATLAS · ${T("网站介绍", "ABOUT THE SITE")}</span>
      <h2 id="folioTitle">${T("从 1200 年到今天，<br><em>一张可以漫步的星图。</em>", "From 1200 to today —<br><em>a star map you can wander.</em>")}</h2>
      <p class="folio-lede">${T("AP History 是一本为 AP World History 学习者整理的数字地图册。十个单元沿时间轴展开，每个小节用 SPICE 五种视角拆解，再用词汇、导图、测试与问答把知识连成自己的地图。", "AP History is a digital atlas made for AP World History learners. Ten units unfold along a timeline; each topic is examined through five SPICE lenses and connected through vocabulary, graphs, quizzes, and written practice.")}</p>
      <div class="folio-features">${features.map((f) => `<article class="folio-feature"><div class="ff-top"><span class="ff-no">${f.no}</span><small>${esc(f.meta)}</small></div><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p></article>`).join("")}</div>
      <div class="folio-note"><span aria-hidden="true">✦</span><p>${T("登录后解锁全部学习工具。账号只用来保存学习者身份与协议记录；学习进度保存在当前浏览器，不需要邮箱或手机号。", "Signing in unlocks every study tool. Your account only keeps your learner identity and agreement record; progress stays in this browser, and no email or phone is needed.")}</p></div>
      <div class="folio-links">
        <button type="button" class="folio-textbtn" data-folio-kind="changelog">${T("看看更新日志", "Read the changelog")} <span aria-hidden="true">→</span></button>
        <button type="button" class="folio-textbtn" data-folio-kind="about">${T("关于我们", "About us")} <span aria-hidden="true">→</span></button>
      </div>
    </div>`;
  }

  function changelogHTML() {
    const list = announcements();
    return `<div class="folio-page folio-changelog">
      <span class="folio-kicker">CHANGELOG · ${T("更新日志", "UPDATE LOG")}</span>
      <h2 id="folioTitle">${T("每一次更新，<br><em>都写清楚做了什么。</em>", "Every release,<br><em>spelled out in full.</em>")}</h2>
      <p class="folio-lede">${T("最新版本在最上面，旧版本按时间倒序排列。学习台右下角的 📣 随时都可以回到这里。", "The latest release sits on top, with older ones in reverse order. The 📣 button in the study desk brings you back here anytime.")}</p>
      <div class="folio-updates">${list.map((n, i) => noticeCardHTML(n, i === 0)).join("")}</div>
      <p class="folio-fine">${T(`共 ${list.length} 次更新。更早的版本会一直保留在这里。`, `${list.length} releases so far — older versions stay here for good.`)}</p>
    </div>`;
  }

  function folioContent(kind) {
    const list = announcements();
    const latest = list[0];
    if (kind === "about") return aboutHTML();
    if (kind === "intro") return introHTML();
    if (kind === "changelog") return changelogHTML();
    if (kind === "notice-latest") {
      if (!latest) return changelogHTML();
      return noticeLatestHTML(latest);
    }
    if (kind === "notice-all") {
      return `<div class="folio-page folio-changelog folio-notice-all">
        <span class="folio-kicker">NOTICE CENTER · ${T("更新公告", "ANNOUNCEMENTS")}</span>
        <h2 id="folioTitle">${T("每一次更新，<br><em>都在这里。</em>", "Every update,<br><em>all in one place.</em>")}</h2>
        <p class="folio-lede">${T("从 2026 年 12 月的第一版开始，逐条写明每个版本具体改了什么。", "Since the first release in December 2026, every version lists exactly what changed.")}</p>
        <div class="folio-updates">${list.map((n, i) => noticeCardHTML(n, i === 0)).join("")}</div>
        <p class="folio-fine">${T(`共 ${list.length} 次更新。`, `${list.length} releases so far.`)}</p>
      </div>`;
    }
    return aboutHTML();
  }

  /* ------------------------------ 信息 / 公告弹层 ------------------------------ */
  function ensureFolio() {
    let layer = $("#folioLayer");
    if (layer) return layer;
    layer = document.createElement("div");
    layer.id = "folioLayer";
    layer.className = "folio-layer";
    layer.hidden = true;
    layer.innerHTML = `<div class="folio-backdrop" data-folio-close></div>
      <section class="folio-shell" role="dialog" aria-modal="true" aria-labelledby="folioTitle" tabindex="-1">
        <button type="button" class="folio-close" data-folio-close aria-label="${T("关闭", "Close")}">${FOLIO_ICON}</button>
        <div class="folio-scroll" id="folioScroll"></div>
      </section>`;
    document.body.appendChild(layer);
    layer.addEventListener("click", (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest("[data-folio-kind]")) {
        const next = target.closest("[data-folio-kind]").dataset.folioKind;
        openFolio(next);
        return;
      }
      if (target.closest("[data-folio-close]")) closeFolio();
    });
    return layer;
  }

  function openFolio(kind, opts) {
    const map = { about: 1, intro: 1, changelog: 1, "notice-latest": 1, "notice-all": 1 };
    if (!map[kind]) kind = "about";
    const layer = ensureFolio();
    if (!folioKind) {
      folioLastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    if (authed() && (kind === "notice-latest" || kind === "notice-all" || kind === "changelog")) markNoticeSeen();
    folioKind = kind;
    const shell = $(".folio-shell", layer);
    const scroller = $("#folioScroll", layer);
    if (shell) {
      shell.className = "folio-shell" + (kind.indexOf("notice") === 0 ? " is-notice" : " is-info") + (kind === "notice-latest" ? " is-latest" : "");
    }
    if (scroller) {
      scroller.innerHTML = folioContent(kind);
      scroller.scrollTop = 0;
    }
    if (folioHideTimer) { clearTimeout(folioHideTimer); folioHideTimer = null; }
    layer.hidden = false;
    document.body.classList.add("folio-lock");
    requestAnimationFrame(() => layer.classList.add("is-open"));
    const closeBtn = $(".folio-close", layer);
    if (closeBtn) setTimeout(() => { try { closeBtn.focus({ preventScroll: true }); } catch (_) {} }, 30);
    syncNoticeBell();
    if (opts && opts.pushHistory) {
      // 预留：当前弹层不进入路由历史，关闭后仍停留原页面。
    }
  }

  function closeFolio() {
    const layer = $("#folioLayer");
    if (!layer || layer.hidden) { folioKind = null; return; }
    folioKind = null;
    layer.classList.remove("is-open");
    document.body.classList.remove("folio-lock");
    syncNoticeBell();
    if (folioLastFocus && document.contains(folioLastFocus) && typeof folioLastFocus.focus === "function") {
      try { folioLastFocus.focus({ preventScroll: true }); } catch (_) {}
    }
    folioLastFocus = null;
    if (folioHideTimer) clearTimeout(folioHideTimer);
    folioHideTimer = setTimeout(() => { layer.hidden = true; folioHideTimer = null; }, 230);
    try { window.dispatchEvent(new CustomEvent("aph:folio-closed")); } catch (_) {}
  }

  function onDocumentKeydown(e) {
    if (e.key !== "Escape") return;
    if (!folioKind) return;
    if (A.auth && A.auth.isOpen && A.auth.isOpen()) return;
    e.preventDefault();
    e.stopPropagation();
    closeFolio();
  }

  function onFolioKeydown(e) {
    if (e.key !== "Tab" || !folioKind) return;
    const layer = $("#folioLayer");
    if (!layer) return;
    const focusable = $$('a[href], button:not([disabled]):not([hidden]), [tabindex]:not([tabindex="-1"])', layer).filter((el) => el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || !layer.contains(document.activeElement))) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  }

  /* ------------------------------ 首次进入：版本更新弹窗 ------------------------------ */
  function scheduleNoticeEntry(delay) {
    if (noticeEntryTimer) clearTimeout(noticeEntryTimer);
    noticeEntryTimer = setTimeout(function () {
      noticeEntryTimer = null;
      if (!authed()) return;
      if (A.currentPath === "/" || document.body.classList.contains("is-landing")) return;
      if (A.auth && A.auth.isOpen && A.auth.isOpen()) return;
      if (folioKind) return;
      if (!latestNotice()) { syncNoticeBell(); return; }
      if (isNoticeSeen()) { syncNoticeBell(); return; }
      openFolio("notice-latest");
    }, typeof delay === "number" ? delay : 180);
  }

  /* ------------------------------ 主页面 ------------------------------ */
  function starField() {
    let seed = 12072026;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    let out = "";
    for (let i = 0; i < 52; i += 1) {
      const x = (rnd() * 100).toFixed(2);
      const y = (rnd() * 100).toFixed(2);
      const size = (0.8 + rnd() * 2.2).toFixed(2);
      const delay = (rnd() * 6).toFixed(2);
      const dur = (3.2 + rnd() * 4.5).toFixed(2);
      out += `<i style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-delay:-${delay}s;animation-duration:${dur}s"></i>`;
    }
    return out;
  }

  function astroMarkup() {
    // 同心轨道与经线均用 SVG 画；整张图缓慢自转，核心文字另行覆盖。
    let ticks = "";
    for (let i = 0; i < 72; i += 1) {
      const angle = (i / 72) * Math.PI * 2;
      const long = i % 6 === 0;
      const r1 = long ? 226 : 232;
      const r2 = 244;
      const x1 = (310 + Math.cos(angle) * r1).toFixed(2);
      const y1 = (310 + Math.sin(angle) * r1).toFixed(2);
      const x2 = (310 + Math.cos(angle) * r2).toFixed(2);
      const y2 = (310 + Math.sin(angle) * r2).toFixed(2);
      ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`;
    }
    return `<div class="land-astro" aria-hidden="true">
      <div class="land-astro-aura"></div>
      <svg class="land-rig" viewBox="0 0 620 620" role="presentation">
        <defs>
          <radialGradient id="landCoreGrad" cx="44%" cy="36%" r="72%">
            <stop offset="0" stop-color="#244b48"/><stop offset="0.58" stop-color="#102d31"/><stop offset="1" stop-color="#07191e"/>
          </radialGradient>
          <linearGradient id="landGoldLine" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#f6e4bc" stop-opacity=".85"/><stop offset=".5" stop-color="#c9a064" stop-opacity=".28"/><stop offset="1" stop-color="#f7e8c9" stop-opacity=".62"/>
          </linearGradient>
        </defs>
        <circle cx="310" cy="310" r="288" fill="none" stroke="url(#landGoldLine)" stroke-width="1" stroke-dasharray="1 10" opacity=".8"/>
        <circle cx="310" cy="310" r="264" fill="none" stroke="url(#landGoldLine)" stroke-width="1"/>
        <circle cx="310" cy="310" r="246" fill="none" stroke="#e9d7b1" stroke-width="1" opacity=".22"/>
        <g stroke="#e7d4ac" stroke-width="1" opacity=".48">${ticks}</g>
        <ellipse cx="310" cy="310" rx="274" ry="122" transform="rotate(-25 310 310)" fill="none" stroke="#d8bb85" stroke-width="1" opacity=".34"/>
        <ellipse cx="310" cy="310" rx="248" ry="92" transform="rotate(34 310 310)" fill="none" stroke="#8eb4a7" stroke-width="1" opacity=".26" stroke-dasharray="3 7"/>
        <ellipse cx="310" cy="310" rx="164" ry="294" transform="rotate(18 310 310)" fill="none" stroke="#f1deba" stroke-width="1" opacity=".13"/>
        <line x1="22" y1="310" x2="598" y2="310" stroke="#e8d2a8" stroke-width="1" opacity=".10"/>
        <line x1="310" y1="22" x2="310" y2="598" stroke="#e8d2a8" stroke-width="1" opacity=".10"/>
        <circle cx="310" cy="310" r="196" fill="none" stroke="#d4b47b" stroke-width="1" opacity=".24"/>
        <circle cx="310" cy="310" r="162" fill="none" stroke="#d4b47b" stroke-width="1" opacity=".18" stroke-dasharray="2 9"/>
        <circle cx="310" cy="310" r="99" fill="url(#landCoreGrad)" stroke="#d8b77f" stroke-width="1.4"/>
        <circle cx="310" cy="310" r="89" fill="none" stroke="#f0d4a1" stroke-width="1" opacity=".26"/>
        <circle cx="78" cy="224" r="5.4" fill="#f7dfac"/><circle cx="78" cy="224" r="13" fill="none" stroke="#f6dfaa" opacity=".32"/>
        <circle cx="514" cy="185" r="3.6" fill="#d5a25b"/><circle cx="514" cy="185" r="9" fill="none" stroke="#e4bd80" opacity=".34"/>
        <circle cx="497" cy="448" r="5.2" fill="#9ac2b5"/><circle cx="497" cy="448" r="12" fill="none" stroke="#9ac2b5" opacity=".3"/>
        <circle cx="154" cy="462" r="3.4" fill="#efcc93"/><circle cx="154" cy="462" r="9" fill="none" stroke="#efcc93" opacity=".3"/>
        <circle cx="310" cy="80" r="2.6" fill="#f6e8cb"/><circle cx="557" cy="308" r="2.3" fill="#f6e8cb"/><circle cx="115" cy="329" r="2.2" fill="#f6e8cb"/>
        <g opacity=".42" fill="#f4e2bf">
          <path d="M438 94l2.3 7.2 7.2 2.3-7.2 2.3-2.3 7.2-2.3-7.2-7.2-2.3 7.2-2.3z"/>
          <path d="M126 133l1.5 4.7 4.7 1.5-4.7 1.5-1.5 4.7-1.5-4.7-4.7-1.5 4.7-1.5z"/>
          <path d="M529 519l1.3 4 4 1.3-4 1.3-1.3 4-1.3-4-4-1.3 4-1.3z"/>
        </g>
      </svg>
      <div class="land-orbit-tag t1"><i>Ⅰ</i><div><b>1200–1450</b><small>${T("窑青", "Kiln Green")}</small></div></div>
      <div class="land-orbit-tag t2"><i>Ⅱ</i><div><b>1450–1750</b><small>${T("群青", "Ultramarine")}</small></div></div>
      <div class="land-orbit-tag t3"><i>Ⅲ</i><div><b>1750–1900</b><small>${T("赭红", "Ochre Red")}</small></div></div>
      <div class="land-orbit-tag t4"><i>Ⅳ</i><div><b>1900 →</b><small>${T("紫夜", "Violet Night")}</small></div></div>
      <div class="land-core">
        <span class="lc-kicker">ANNO DOMINI</span>
        <strong>1200</strong>
        <span class="lc-rule"><i></i><b>✦</b><i></i></span>
        <span class="lc-present">PRESENT</span>
        <span class="lc-note">${T("世界史 · 八个世纪的相遇", "WORLD HISTORY · 800 YEARS")}</span>
      </div>
    </div>`;
  }

  function eraTiles() {
    const eras = Array.isArray(A.ERAS) ? A.ERAS : [];
    return eras.map((era) => {
      const count = Array.isArray(era.units) ? era.units.length : 0;
      const roman = era.roman || "";
      const name = A.EN() ? (era.nameEn || era.name) : era.name;
      const label = A.EN() ? (era.labelEn || era.label) : era.label;
      return `<article class="land-era-card land-era-${era.id}" aria-label="${esc(name + " " + label)}">
        <div class="lec-top"><span>${esc(label)}</span><span class="lec-roman">${esc(roman)}</span></div>
        <div class="lec-ghost" aria-hidden="true">${esc(roman)}</div>
        <div class="lec-body">
          <h3>${esc(name)}</h3>
          <p>${esc(era.years || "")}</p>
        </div>
        <div class="lec-foot"><span>${count} ${T("个单元", count === 1 ? "UNIT" : "UNITS")}</span><i aria-hidden="true">✦</i></div>
      </article>`;
    }).join("");
  }

  function landingHTML() {
    const user = A.auth && A.auth.getUser ? A.auth.getUser() : null;
    const logged = !!user;
    const latest = latestNotice();
    const totalTerms = A.fmt(A.data.terms.length);
    const statItems = [
      [String(A.data.units.length).padStart(2, "0"), T("单元", "UNITS")],
      [String(A.data.topics.length).padStart(2, "0"), T("小节", "TOPICS")],
      [totalTerms, T("词条", "TERMS")],
      [String(A.data.questions.length), T("选择题", "QUESTIONS")],
    ];
    const heroPrimary = logged
      ? `<a class="land-btn land-btn-gold" href="#/home">${T("进入学习台", "Enter your study desk")}<span aria-hidden="true">→</span></a>`
      : `<button type="button" class="land-btn land-btn-gold" data-auth-open="login">${T("开始学习", "Start learning")}<span aria-hidden="true">→</span></button>`;
    const heroSecondary = `<button type="button" class="land-btn land-btn-ghost" data-land-scroll="landDetails">${T("探索这本星图", "Explore the atlas")}<span aria-hidden="true">↓</span></button>`;
    const finalPrimary = logged
      ? `<a class="land-btn land-btn-gold" href="#/home">${T("进入学习台", "Enter your study desk")}<span aria-hidden="true">→</span></a>`
      : `<button type="button" class="land-btn land-btn-gold" data-auth-open="login">${T("开启学习台", "Open your study desk")}<span aria-hidden="true">→</span></button>`;
    const finalSecondary = logged
      ? `<button type="button" class="land-btn land-btn-ghost-light" data-folio-kind="changelog">${T("查看更新日志", "Read the changelog")}<span aria-hidden="true">↗</span></button>`
      : `<button type="button" class="land-btn land-btn-ghost-light" data-folio-kind="changelog">${T("查看更新日志", "Read the changelog")}<span aria-hidden="true">↗</span></button>`;
    const optionBtn = (kind, no, zhTitle, enTitle, zhDesc, enDesc, extra) => `<button type="button" class="land-option" data-folio-kind="${kind}">
        <span class="lo-no">${no}</span>
        <span class="lo-body">
          <span class="lo-title-row"><span class="lo-title">${T(zhTitle, enTitle)}</span><small>${extra}</small></span>
          <span class="lo-desc">${T(zhDesc, enDesc)}</span>
        </span>
        <span class="lo-arrow" aria-hidden="true">↗</span>
      </button>`;
    return `<div class="land">
      <section class="land-hero" id="landHero" aria-labelledby="landTitle">
        <div class="land-sky" aria-hidden="true">
          <div class="land-glow g1"></div><div class="land-glow g2"></div><div class="land-glow g3"></div>
          <div class="land-stars">${starField()}</div>
          <div class="land-horizon"></div>
        </div>
        <div class="land-wrap land-hero-inner">
          <div class="land-copy">
            <p class="land-kicker hero-anim ae1"><span class="lk-star" aria-hidden="true">✦</span> A DIGITAL ATLAS OF WORLD HISTORY <span class="lk-sep">/</span> 1200 — PRESENT</p>
            <h1 class="land-title hero-anim ae2" id="landTitle"><span class="lt-ap">AP</span> <span class="lt-word">History</span></h1>
            <p class="land-sub hero-anim ae3">${T("八百年的世界史，", "Eight centuries of world history.")}<br><em>${T("一张星图。", "One star map.")}</em></p>
            <p class="land-lede hero-anim ae4">${T("从 1200 年的第一声驼铃，到今日仍在书写的世界——把十个单元、七十四节笔记与一千七百余个词条，收进一张可以漫步的星图。", "From the first caravan bells of 1200 to the world still being written today — ten units, seventy-four chapters, and more than 1,700 terms, gathered into a star map you can wander.")}</p>
            <div class="land-cta hero-anim ae5">${heroPrimary}${heroSecondary}</div>
            <p class="land-micro hero-anim ae6">${logged ? T(`欢迎回来，${user.username} · 学习台已为你准备好`, `Welcome back, ${user.username} — your study desk is ready`) : T("免费 · 仅需一个用户名 · 无广告", "Free · just a username · no ads")}</p>
          </div>
          <div class="land-stage hero-anim ae3">${astroMarkup()}</div>
        </div>
        <div class="land-hero-foot">
          <div class="land-wrap land-hero-foot-inner">
            <span class="land-scroll-cue"><i class="land-scroll-line" aria-hidden="true"></i>${T("向下，展开这本星图", "Scroll to unfold the atlas")}</span>
            <span class="land-hero-fig">FIG. 01 — <b>${T("时间星盘", "THE CHRONOMETER")}</b></span>
          </div>
        </div>
      </section>

      <div class="land-marquee" aria-hidden="true"><div class="land-marquee-track">${[0, 1].map(() => `<span>TEN UNITS</span><i>✦</i><span>SEVENTY-FOUR TOPICS</span><i>✦</i><span>${esc(totalTerms)} TERMS</span><i>✦</i><span>${A.data.questions.length} QUESTIONS</span><i>✦</i><span>1200 — PRESENT</span><i>✦</i>`).join("")}</div></div>

      <section class="land-manifesto" data-land-reveal>
        <div class="land-wrap">
          <span class="land-eyebrow"><i>01</i> ${T("THE PREMISE · 写在前面", "THE PREMISE")}</span>
          <p class="land-quote">${T("历史不是需要背下来的年份，", "History is not a list of years to memorise.")}<br>${T("而是值得走进去的", "It is a world worth stepping into —")}<span class="land-em">${T("世界", "a world")}</span>${T("。", ".")}</p>
          <div class="land-manifesto-foot">
            <p>${T("AP History 是一本为 AP World History 学习者整理的数字地图册。十个单元沿时间轴展开，每个小节用 SPICE 五种视角拆解，再以词汇、导图、测试与问答，把知识连成属于你自己的地图。", "AP History is a digital atlas for AP World History learners. Ten units unfold along a timeline; each topic is examined through the five SPICE lenses, then linked through vocabulary, graphs, quizzes, and written practice so the knowledge becomes your own map.")}</p>
            <a class="land-inline-link" href="#/home"${logged ? "" : ' data-auth-open="login"'}>${logged ? T("进入学习台", "Enter your study desk") : T("登录后开始探索", "Sign in to start exploring")}<span aria-hidden="true">↗</span></a>
          </div>
          <div class="land-counts">${statItems.map((it) => `<div><b>${esc(it[0])}</b><small>${esc(it[1])}</small></div>`).join("")}<span class="land-counts-note">${T("全部免费开放", "ALL FREE TO EXPLORE")}</span></div>
        </div>
      </section>

      <section class="land-eras" data-land-reveal>
        <div class="land-wrap">
          <header class="land-sec-head">
            <div>
              <span class="land-eyebrow"><i>02</i> ${T("FIVE VOLUMES · 五卷篇章", "FIVE VOLUMES")}</span>
              <h2>${T("八个世纪，<em>五重底色。</em>", "Eight centuries,<br><em>five hues.</em>")}</h2>
            </div>
            <p>${T("从青铜时代的序章，到仍在展开的全球化——每一卷都有自己的颜色。登录后，可在学习台按单元逐章进入。", "From the Bronze Age prologue to globalization still unfolding — every volume has its own colour. Sign in to enter each unit from your study desk.")}</p>
          </header>
          <div class="land-era-scroller"><div class="land-era-grid">${eraTiles()}</div></div>
          <p class="land-era-hint" aria-hidden="true">${T("← 左右滑动，走进五卷 →", "← swipe through the five volumes →")}</p>
        </div>
      </section>

      <section class="land-details" id="landDetails" data-land-reveal>
        <div class="land-wrap">
          <span class="land-eyebrow"><i>03</i> ${T("GO A LITTLE DEEPER · 小而重要的几页", "SMALL PAGES, BIG CONTEXT")}</span>
          <div class="land-details-head">
            <h2>${T("关于这本星图，<em>再读三页。</em>", "About the atlas,<br><em>in three small pages.</em>")}</h2>
            <p>${T("它们不占太多地方。但如果你愿意多了解一点，点开看看。", "They take up very little room. But if you would like to know a little more, open one.")}</p>
          </div>
          <div class="land-options">
            ${optionBtn("about", "01", "关于我们", "About us", "一个独立、免费、非商业的个人学习项目。", "An independent, free, non-commercial study project.", "ABOUT US")}
            ${optionBtn("intro", "02", "网站介绍", "About the site", "从单元章节到关系图谱，这本星图里有什么。", "From units and chapters to the knowledge graph — what lives inside.", "THE ATLAS")}
            ${optionBtn("changelog", "03", "更新日志", "Changelog", latest ? T(`最新 ${latest.version || ""} · ${latest.date || ""}。每一次更新，都写清楚做了什么。`, `Latest ${latest.version || ""} · ${latest.date || ""}. Every release, spelled out in full.`) : "每一次更新，都写清楚做了什么。", "Every release, spelled out in full.", latest ? `<span class="lo-live"><b>${esc(latest.version || "")}</b> · ${esc(latest.date || "")}</span>` : "CHANGELOG")}
          </div>
          <p class="land-details-note">${T("点开即看，不跳页；关掉之后，仍在这里。", "Open in place — close it and you are still right here.")}</p>
        </div>
      </section>

      <section class="land-final" data-land-reveal>
        <div class="land-final-glow" aria-hidden="true"></div>
        <div class="land-wrap land-final-inner">
          <span class="land-final-star" aria-hidden="true">✦</span>
          <span class="land-eyebrow">YOUR NEXT CHAPTER</span>
          <h2>${T("世界很大，<br>从 <em>1200</em> 年开始读。", "The world is wide.<br>Start reading in <em>1200</em>.")}</h2>
          <p>${logged ? T(`欢迎回来，${user.username}。学习台已为你打开。`, `Welcome back, ${user.username}. Your study desk is open.`) : T("免费注册，只需一个用户名与密码。登录之后，你的学习台会向你打开。", "Free to join — all you need is a username and password. Sign in and your study desk opens.")}</p>
          <div class="land-cta">${finalPrimary}${finalSecondary}</div>
          <p class="land-final-note">${T("无需邮箱 · 无广告 · 学习进度只保存在当前浏览器", "No email · No ads · Study progress stays in this browser")}</p>
        </div>
      </section>

      <footer class="land-footer">
        <div class="land-wrap land-footer-inner">
          <div><b>AP History</b><span>${T("一本为 AP World History 学习者整理的数字地图册。", "A digital atlas made for AP World History learners.")}</span></div>
          <div class="land-footer-meta"><span>© 2026 StevenW001</span><a href="${esc(REPO_URL)}" target="_blank" rel="noopener">GitHub <span aria-hidden="true">↗</span></a><a href="${esc(ISSUES_URL)}" target="_blank" rel="noopener">${T("反馈", "Feedback")}</a><button type="button" class="land-footer-link" data-folio-kind="changelog">${T("更新日志", "Changelog")}</button></div>
        </div>
        <div class="land-wrap land-footer-fine">${T("AP® 是 College Board 的注册商标。本站为非官方独立学习项目，与 College Board 无关联。内容整理自公开资料与 AMSCO 教材单元，仅供个人学习参考。", "AP® is a trademark of College Board. This is an independent, unofficial study site and is not affiliated with College Board. Content is summarised from public references and AMSCO units for personal study.")}</div>
      </footer>
    </div>`;
  }

  function scrollToSection(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const bar = document.getElementById("topbar");
    const offset = (bar ? bar.getBoundingClientRect().height : 0) + 14;
    const top = Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - offset);
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try { window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" }); } catch (_) { window.scrollTo(0, top); }
  }

  function initLanding(root) {
    cleanupLanding();
    if (typeof AbortController !== "undefined") landController = new AbortController();
    const signal = landController ? landController.signal : undefined;
    const reveals = $$("[data-land-reveal]", root);
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") {
      reveals.forEach((el) => el.classList.add("is-in"));
    } else {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            if (revealObserver) revealObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
      reveals.forEach((el) => revealObserver.observe(el));
      // 安全兜底：即便页面没有滚动，内容也不会一直隐身。
      revealFallback = setTimeout(() => reveals.forEach((el) => el.classList.add("is-in")), 950);
    }
    const hero = $(".land-hero", root);
    const astro = $(".land-astro", root);
    const hover = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (hero && astro && hover && !reduce) {
      hero.addEventListener("pointermove", (ev) => {
        const r = hero.getBoundingClientRect();
        const px = (ev.clientX - r.left) / Math.max(1, r.width) - 0.5;
        const py = (ev.clientY - r.top) / Math.max(1, r.height) - 0.5;
        astro.style.setProperty("--mx", (px * 12).toFixed(2) + "px");
        astro.style.setProperty("--my", (py * 10).toFixed(2) + "px");
      }, signal ? { signal } : false);
      hero.addEventListener("pointerleave", () => {
        astro.style.setProperty("--mx", "0px");
        astro.style.setProperty("--my", "0px");
      }, signal ? { signal } : false);
    }
  }

  function cleanupLanding() {
    if (landController) { try { landController.abort(); } catch (_) {} landController = null; }
    if (revealObserver) { try { revealObserver.disconnect(); } catch (_) {} revealObserver = null; }
    if (revealFallback) { clearTimeout(revealFallback); revealFallback = null; }
  }

  /* ------------------------------ 事件与路由 ------------------------------ */
  function onDocumentClick(e) {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (A.currentPath === "/") {
      const scrollBtn = target.closest("[data-land-scroll]");
      if (scrollBtn) { scrollToSection(scrollBtn.dataset.landScroll); return; }
      // 从主页面点「登录 / 注册」时，默认登录后直接进入学习台；若刚刚
      // 是被某条受保护路由挡回来的，则保留那个目标路由。
      if (target.closest("[data-auth-open]")) pendingRoute = "/home";
    }
    const opener = target.closest("[data-folio-kind]");
    if (opener && !target.closest("#folioLayer")) {
      e.preventDefault();
      openFolio(opener.dataset.folioKind);
    }
  }

  function onAuthEvent(e) {
    const detail = e && e.detail ? e.detail : {};
    if (detail.type === "logout") {
      pendingRoute = null;
      if (noticeEntryTimer) { clearTimeout(noticeEntryTimer); noticeEntryTimer = null; }
      closeFolio();
      if (A.currentPath !== "/") A.navigate("#/");
      else A.render();
      syncNoticeBell();
    }
    // 登录成功后先展示 Star 提示；等它关闭再进入目标页面并检查公告。
  }

  function onAuthClosed(e) {
    const detail = e && e.detail ? e.detail : {};
    if (detail.view !== "star") return;
    if (!authed()) return;
    if (A.currentPath === "/") {
      let target = pendingRoute || "/home";
      pendingRoute = null;
      if (target.charAt(0) !== "/") target = "/" + target;
      A.navigate("#" + target);
    } else {
      scheduleNoticeEntry(80);
    }
  }

  A.routeGuard = function (path) {
    if (path === "/") return true;
    if (authed()) return true;
    // 记住用户原本想去的地址（含 query），登录并关闭 Star 提示后送回。
    pendingRoute = location.hash && location.hash !== "#/" ? location.hash.replace(/^#/, "") : null;
    try { history.replaceState(null, "", location.pathname + location.search + "#/"); }
    catch (_) { location.replace("#/"); }
    setTimeout(function () {
      if (A.currentPath !== "/") A.render();
      if (A.auth && !authed()) {
        if (A.auth.isOpen && A.auth.isOpen()) return;
        A.auth.open("login");
      }
    }, 30);
    return false;
  };

  A.consumePendingRoute = function () {
    const target = pendingRoute || "/home";
    pendingRoute = null;
    return target;
  };

  A.afterRender = function (path) {
    // 供样式按当前路由微调悬浮层位置（例如测试组卷页底部有粘性操作条）。
    document.body.dataset.route = path;
    if (path === "/") {
      if (noticeEntryTimer) { clearTimeout(noticeEntryTimer); noticeEntryTimer = null; }
      syncNoticeBell();
    } else {
      cleanupLanding();
      syncNoticeBell();
      if (authed()) scheduleNoticeEntry(180);
    }
    try { if (A.activity && A.activity.afterRender) A.activity.afterRender(path); } catch (e) { console.error(e); }
    try { if (A.community && A.community.afterRender) A.community.afterRender(path); } catch (e) { console.error(e); }
    try { if (A.admin && A.admin.afterRender) A.admin.afterRender(path); } catch (e) { console.error(e); }
  };

  A.route("/", function (app) {
    app.innerHTML = landingHTML();
    initLanding(app);
    syncNoticeBell();
  });

  A.notices = {
    latest: latestNotice,
    isSeen: isNoticeSeen,
    markSeen: markNoticeSeen,
    open: function () { openFolio("notice-all"); },
    openLatest: function () { openFolio("notice-latest"); },
    close: closeFolio,
    sync: syncNoticeBell,
    checkOnEntry: function () { scheduleNoticeEntry(0); },
  };
  A.landing = {
    openInfo: openFolio,
    closeInfo: closeFolio,
    scrollTo: scrollToSection,
    get pendingRoute() { return pendingRoute; },
  };

  function initChrome() {
    const bell = $("#noticeBell");
    if (bell) bell.addEventListener("click", () => openFolio("notice-all"));
    document.addEventListener("keydown", onDocumentKeydown, true);
    document.addEventListener("keydown", onFolioKeydown);
    document.addEventListener("click", onDocumentClick);
    window.addEventListener("aph:auth", onAuthEvent);
    window.addEventListener("aph:auth-closed", onAuthClosed);
    window.addEventListener("hashchange", syncNoticeBell);
    // 首次载入时如果脚本晚于 boot 完成（通常不会），补一次同步。
    if (A.auth && A.auth.ready) A.auth.ready.then(syncNoticeBell);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initChrome);
  else initChrome();
})();
