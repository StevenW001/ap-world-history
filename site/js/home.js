/* ==========================================================================
   AP History · 典藏首页（2026.12）
   「把八个世纪摊开成一座可漫游的星盘」
   只负责首页的呈现与轻量交互；全部学习数据仍由 core.js / pages.js 提供。
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  if (!A) return;
  const { $, $$, esc, pct, Store } = A;

  const ERA_NAMES_EN = { 0: "Bronze", 1: "Kiln Green", 2: "Ultramarine", 3: "Ochre Red", 4: "Violet Night" };
  const ERA_DESC = {
    0: ["人类文明的黎明与前现代世界", "From the first cities to the post-classical world"],
    1: ["宋朝、伊斯兰世界与蒙古世纪", "Song China, the Islamic world and the Mongol century"],
    2: ["丝绸之路、印度洋与黑死病", "Silk Roads, the Indian Ocean and the Black Death"],
    3: ["火药帝国与集权君主", "Gunpowder empires and centralizing monarchs"],
    4: ["大航海、哥伦布交换与全球贸易", "Ocean crossings, the Columbian Exchange and global trade"],
    5: ["大西洋革命、启蒙与工业化", "Atlantic revolutions, Enlightenment and industrialization"],
    6: ["帝国扩张、移民与工业社会", "Imperial expansion, migration and industrial society"],
    7: ["两次世界大战与全球秩序重塑", "The world wars and the remaking of global order"],
    8: ["冷战、非殖民化与独立浪潮", "The Cold War, decolonization and independence"],
    9: ["全球化、科技革命与当下", "Globalization, technology and the present"],
  };
  const SPICE = [
    { key: "social", letter: "S", en: "Social", zh: "社会", desc: "阶层 · 性别 · 家庭 · 人口", descEn: "Class · gender · family · population" },
    { key: "political", letter: "P", en: "Political", zh: "政治", desc: "国家 · 统治 · 战争 · 外交", descEn: "States · rule · war · diplomacy" },
    { key: "interaction", letter: "I", en: "Interaction", zh: "环境互动", desc: "地理 · 疾病 · 迁徙 · 技术", descEn: "Geography · disease · migration · technology" },
    { key: "cultural", letter: "C", en: "Cultural", zh: "文化", desc: "宗教 · 思想 · 艺术 · 语言", descEn: "Religion · ideas · art · language" },
    { key: "economic", letter: "E", en: "Economic", zh: "经济", desc: "贸易 · 农业 · 工业 · 货币", descEn: "Trade · agriculture · industry · money" },
  ];
  const TOOL_ICONS = {
    study: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 7.5C7.3 5.6 10.8 5.6 14 7.5v18c-3.2-1.9-6.7-1.9-10 0zM28 7.5c-3.3-1.9-6.8-1.9-10 0v18c3.2-1.9 6.7-1.9 10 0z"/><path d="M8 11.5c1.6-.6 3.2-.6 4.8-.1M8 16c1.6-.6 3.2-.6 4.8-.1M19.2 11.4c1.6-.5 3.2-.5 4.8.1M19.2 15.9c1.6-.5 3.2-.5 4.8.1"/></svg>',
    vocab: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="4" width="22" height="24" rx="3"/><path d="M10 10h12M10 15h12M10 20h7"/><path d="M20 22.5l2 2 4-4.5"/></svg>',
    quiz: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 6h20v20H6z"/><path d="M10 12h12M10 17h7"/><path d="M18 22l2.1 2.1 4.2-4.4"/></svg>',
    frq: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M25.5 5.5l3 3L13 24l-5 1.5L9.5 20z"/><path d="M21.8 9.2l3 3M6 27h20"/></svg>',
    wrong: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 16a10 10 0 0 1 17.4-6.7L26 12M26 6v6h-6M26 16a10 10 0 0 1-17.4 6.7L6 20M6 26v-6h6"/><path d="M12.5 16l2.4 2.4 4.8-5"/></svg>',
    arrow: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4l4 4-4 4"/></svg>',
  };

  let revealObserver = null;

  function eraName(e) {
    return A.EN() ? (e.nameEn || ERA_NAMES_EN[e.id] || e.name) : e.name;
  }

  /* 公告数据支持 {zh, en} 双语对象；也兼容纯字符串。 */
  function localized(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return A.EN() ? (value.en || value.zh || "") : (value.zh || value.en || "");
  }

  /* 彩色编号的单元速览：首页和学习页共用。 */
  function unitDirectoryHTML() {
    const units = A.data.units.slice().sort((a, b) => Number(a.id) - Number(b.id));
    const items = units.map((u, i) => {
      const era = A.eraOf(u.id);
      const isPrologue = String(u.id) === "0";
      const num = isPrologue ? "序" : String(u.id).padStart(2, "0");
      const zh = u.titleZh || A.unitZhLabel(u);
      const name = A.EN() ? (u.short || "Unit " + u.id) : (zh || u.title || "");
      return `<a class="ud-item era-${era}${isPrologue ? " is-prologue" : ""}" href="#/unit/${encodeURIComponent(u.id)}" style="--era:var(--era-${era});--i:${i}" aria-label="${esc(A.L("进入", "Open") + " " + (isPrologue ? "Prologue" : "Unit " + u.id) + " · " + (u.title || "") + (zh ? " · " + zh : ""))}">
        <span class="ud-num" aria-hidden="true">${esc(num)}</span>
        <span class="ud-text"><b>${esc(name)}</b><small>${esc(u.period || "")}</small></span>
        <span class="ud-go" aria-hidden="true">${TOOL_ICONS.arrow}</span>
      </a>`;
    }).join("");
    return `<nav class="unit-directory" aria-label="${esc(A.L("单元速览", "Unit directory"))}">
      <div class="ud-head">
        <span class="ud-label"><i aria-hidden="true">✦</i> ${A.L("单元速览", "UNIT DIRECTORY")}</span>
        <span class="ud-hint">${A.L("点选任意单元，直接进入", "Pick a unit to jump straight in")} <b aria-hidden="true">→</b></span>
      </div>
      <div class="ud-grid">${items}</div>
    </nav>`;
  }

  function noticeCardHTML(n, isLatest) {
    const items = Array.isArray(n.items) ? n.items : [];
    return `<article class="notice-card${isLatest ? " is-latest" : ""}">
      <div class="notice-meta">
        <span class="notice-tag">${esc(localized(n.tag))}</span>
        ${n.version ? `<span class="notice-ver">${esc(n.version)}</span>` : ""}
        <time datetime="${esc(n.date || "")}">${esc(n.date || "")}</time>
        ${isLatest ? `<span class="notice-new">${A.L("最新", "NEW")}</span>` : ""}
      </div>
      <h3>${esc(localized(n.title))}</h3>
      ${n.intro ? `<p class="notice-intro">${esc(localized(n.intro))}</p>` : ""}
      <ul class="notice-list">${items.map((it) => `<li>${esc(localized(it))}</li>`).join("")}</ul>
    </article>`;
  }

  function noticeboardHTML() {
    const list = Array.isArray(A.announcements) ? A.announcements.filter(Boolean) : [];
    if (!list.length) return "";
    const latest = list[0];
    const archive = list.slice(1);
    return `<section class="prem-section prem-notice" id="home-notice" aria-labelledby="noticeTitle">
      <header class="prem-sec-head" data-reveal>
        <div>
          <span class="prem-kicker"><i>01</i> ${A.L("公告栏", "THE NOTICEBOARD")}</span>
          <h2 id="noticeTitle">${A.L("更新了什么？", "What’s new?")}</h2>
          <p>${A.L("每次更新都会在这里逐条写明具体改动。最新公告置顶，往期公告可展开回看。", "Every release is logged here with the exact changes. The latest notice is pinned above; earlier ones can be expanded.")}</p>
        </div>
        <span class="prem-sec-aside">${A.L(`共 ${list.length} 条公告`, `${list.length} notices`)}</span>
      </header>
      <div class="notice-board" data-reveal>
        ${noticeCardHTML(latest, true)}
        ${archive.length ? `<details class="notice-archive"><summary><span>${A.L("往期公告", "Previous notices")}</span><em>${archive.length}</em><i aria-hidden="true">⌄</i></summary><div class="notice-archive-list">${archive.map((n) => noticeCardHTML(n, false)).join("")}</div></details>` : ""}
      </div>
    </section>`;
  }

  function unitCard(u, index) {
    const era = A.eraOf(u.id);
    const st = A.stats.unitStats(u.id);
    const isPrologue = String(u.id) === "0";
    const num = isPrologue ? "序" : String(u.id).padStart(2, "0");
    const zh = u.titleZh || A.unitZhLabel(u);
    const tagline = ERA_DESC[era] || ["", ""];
    return `<a class="prem-unit era-${era}${isPrologue ? " is-prologue" : ""}" href="#/unit/${encodeURIComponent(u.id)}" style="--era:var(--era-${era});--i:${index}" aria-label="${esc((isPrologue ? "Prologue" : "Unit " + u.id) + " · " + u.title + (zh ? " · " + zh : ""))}">
      <span class="pu-ghost" aria-hidden="true">${isPrologue ? "0" : esc(String(u.id))}</span>
      <span class="pu-rule" aria-hidden="true"></span>
      <div class="pu-top">
        <span class="pu-badge" aria-hidden="true">${isPrologue ? "序" : esc(num)}</span>
        <span class="pu-num">${isPrologue ? "PROLOGUE · 序章" : "UNIT " + esc(String(u.id))}</span>
        <span class="pu-period">${esc(u.period || "")}</span>
        <span class="pu-arrow" aria-hidden="true">${TOOL_ICONS.arrow}</span>
      </div>
      <h3>${esc(u.title || "")}</h3>
      ${zh && zh !== u.title ? `<p class="pu-zh">${esc(zh)}</p>` : ""}
      <p class="pu-tag">${esc(A.EN() ? tagline[1] : tagline[0])}</p>
      <div class="pu-foot">
        <div class="pu-progress" title="${esc(A.L("阅读进度", "Reading progress"))}: ${st.pct}%"><i style="width:${st.pct}%"></i></div>
        <div class="pu-meta">
          <span><b>${st.topics}</b> ${A.L("小节", "topics")}</span>
          <span><b>${st.q}</b> ${A.L("题", "Qs")}</span>
          <span><b>${st.terms}</b> ${A.L("词条", "terms")}</span>
          <em>${A.L("已学", "read")} ${st.read}/${st.topics}</em>
        </div>
      </div>
    </a>`;
  }

  function buildHTML() {
    const { units, topics, terms, questions } = A.data;
    const allUnits = units.slice().sort((a, b) => Number(a.id) - Number(b.id));
    const nTopics = topics.length;
    const nTerms = terms.length;
    const nQ = questions.length;
    const readCount = topics.filter((t) => Store.isRead(t.id)).length;
    const readPct = pct(readCount, nTopics);
    const firstUnread = topics.find((t) => !Store.isRead(t.id)) || topics[0];
    const wrongCount = Store.wrongCount();

    const eraSections = A.ERAS.map((e, idx) => {
      const us = allUnits.filter((u) => A.eraOf(u.id) === e.id);
      if (!us.length) return "";
      return `<section class="prem-era" id="home-era-${e.id}" data-era="${e.id}" style="--era:var(--era-${e.id})" data-reveal>
        <header class="prem-era-head">
          <div class="peh-roman">${A.EN() && e.id === 0 ? "P" : e.roman}</div>
          <div class="peh-text">
            <span class="peh-kicker">${A.L("第", "CHAPTER")} ${String(idx).padStart(2, "0")} ${A.L("章", "")} <i>·</i> ${esc(eraName(e))}</span>
            <h3>${esc(A.EN() ? e.years : e.label)} <small>${esc(e.years)}</small></h3>
          </div>
          <span class="peh-line" aria-hidden="true"></span>
          <span class="peh-count">${String(us.length).padStart(2, "0")} ${A.L("个单元", us.length > 1 ? "UNITS" : "UNIT")}</span>
        </header>
        <div class="prem-unit-grid">${us.map((u, i) => unitCard(u, i)).join("")}</div>
      </section>`;
    }).join("");

    const spiceHTML = SPICE.map((s, i) => `<a class="prem-spice-col ${s.key}" href="#/study" style="--i:${i}">
      <span class="ps-letter" aria-hidden="true">${s.letter}</span>
      <div class="ps-body">
        <span class="ps-idx">0${i + 1}</span>
        <b>${s.en}</b>
        <span class="ps-zh">${s.zh}</span>
        <span class="ps-desc">${esc(A.EN() ? s.descEn : s.desc)}</span>
      </div>
      <span class="ps-arrow" aria-hidden="true">${TOOL_ICONS.arrow}</span>
    </a>`).join("");

    const tools = [
      { key: "study", href: "#/study", kicker: "READ", title: A.L("循着时间读书", "Read through time"), desc: A.L("按单元与小节精读，每一节用 SPICE 五重视角拆解，配上考试要点与可拖拽的关系图谱。", "Read topic by topic through five SPICE lenses, key exam points and an interactive relationship graph."), meta: A.L(`${allUnits.length} 单元 · ${nTopics} 小节`, `${allUnits.length} units · ${nTopics} topics`) },
      { key: "vocab", href: "#/vocab", kicker: "VOCAB", title: A.L("词条与闪卡", "Terms & flashcards"), desc: A.L("中英对照的百科式词条，翻卡记忆、按单元筛选。", "Bilingual glossary entries with flashcard mode and unit filters."), meta: A.L(`${nTerms} 个词条`, `${nTerms} terms`) },
      { key: "quiz", href: "#/quiz", kicker: "PRACTICE", title: A.L("测试中心", "Practice center"), desc: A.L("小节、单元、整卷或自定义组卷，中英双语解析。", "Topic, unit, full or custom sets with bilingual explanations."), meta: A.L(`${nQ} 道选择题`, `${nQ} multiple-choice questions`) },
      { key: "frq", href: "#/frq", kicker: "WRITE", title: A.L("SAQ / DBQ 训练", "SAQ & DBQ studio"), desc: A.L("动笔作答，对照参考要点与关键词反馈。", "Write your response and compare it with scoring points."), meta: A.L(`${A.frq.saq.length} SAQ · ${A.frq.dbq.length} DBQ`, `${A.frq.saq.length} SAQ · ${A.frq.dbq.length} DBQ`) },
      { key: "wrong", href: "#/wrong", kicker: "REVIEW", title: A.L("错题集", "Mistake bank"), desc: A.L("做错的题自动归集，重做直到真正掌握。", "Wrong answers are collected automatically for focused review."), meta: wrongCount ? A.L(`${wrongCount} 道待复习`, `${wrongCount} to review`) : A.L("暂时没有错题", "All clear for now") },
    ];
    const toolHTML = tools.map((t, i) => `<a class="prem-tool ${t.key}" href="${t.href}" data-reveal style="--i:${i}">
      <span class="pt-icon">${TOOL_ICONS[t.key]}</span>
      <div class="pt-body">
        <span class="pt-kicker">${t.kicker}</span>
        <h3>${esc(t.title)}</h3>
        <p>${esc(t.desc)}</p>
      </div>
      <div class="pt-foot"><span>${esc(t.meta)}</span><i aria-hidden="true">${TOOL_ICONS.arrow}</i></div>
    </a>`).join("");

    const continueHref = firstUnread ? `#/topic/${encodeURIComponent(firstUnread.id)}` : "#/study";
    const startLabel = readCount > 0 ? A.L("继续学习", "Continue learning") : A.L("开始学习", "Start learning");

    return `<div class="prem-home">
      <section class="prem-hero" aria-labelledby="premTitle">
        <div class="prem-aurora a1" aria-hidden="true"></div>
        <div class="prem-aurora a2" aria-hidden="true"></div>
        <div class="prem-grain" aria-hidden="true"></div>
        <div class="prem-hero-copy">
          <div class="prem-eyebrow"><span class="pe-dot"></span><span>A DIGITAL ATLAS OF WORLD HISTORY</span><span class="pe-rule"></span><span>1200 — PRESENT</span></div>
          <h1 id="premTitle" class="prem-title"><span class="pt-ap">AP</span> <em>History</em></h1>
          <div class="prem-subline"><span class="ps-zh-title">世界历史 · 典藏学习台</span><span class="ps-dot">✦</span><span>AP World History: Modern</span></div>
          <p class="prem-lede">从 <em>1200</em> 年出发，穿越帝国、海洋与革命。<br class="desk-break">用 <strong>SPICE</strong> 的五种目光，读懂一部仍在继续的世界史。</p>
          <div class="prem-cta">
            <a class="prem-btn primary" href="${continueHref}"><span>${startLabel}</span><i aria-hidden="true">${TOOL_ICONS.arrow}</i></a>
            <a class="prem-btn ghost" href="#/quiz"><span>${A.L("去测一测", "Take a quiz")}</span><i aria-hidden="true">${TOOL_ICONS.arrow}</i></a>
            <span class="prem-cta-note">${readCount ? A.L(`已学 ${readCount}/${nTopics} 节`, `${readCount}/${nTopics} topics read`) : A.L("免费开放 · 无需登录即可开始", "Free & open · no sign-in needed")}</span>
          </div>
          <div class="prem-metrics" aria-label="${esc(A.L("课程规模", "Course at a glance"))}">
            <div class="pm-item"><b><span>${allUnits.length}</span></b><small>${A.L("单元", "UNITS")}</small></div>
            <div class="pm-item"><b><span>${nTopics}</span></b><small>${A.L("小节", "TOPICS")}</small></div>
            <div class="pm-item"><b><span>${nTerms.toLocaleString("en-US")}</span></b><small>${A.L("词条", "KEY TERMS")}</small></div>
            <div class="pm-item"><b><span>${nQ}</span></b><small>${A.L("题目", "QUESTIONS")}</small></div>
            <div class="pm-progress">
              <div class="pmp-ring" style="--p:${readPct}"><span>${readPct}<small>%</small></span></div>
              <div class="pmp-text"><b>${A.L("学习旅程", "YOUR JOURNEY")}</b><small>${readCount}/${nTopics} ${A.L("节已读", "read")}</small></div>
            </div>
          </div>
        </div>

        <div class="prem-orrery" aria-hidden="true">
          <div class="orr-haze"></div>
          <div class="orr-ring orr-outer"><i class="orr-gem g1"></i><i class="orr-gem g2"></i></div>
          <div class="orr-ring orr-mid"><i class="orr-gem g3"></i><i class="orr-gem g4"></i><i class="orr-gem g5"></i></div>
          <div class="orr-ring orr-inner"><i class="orr-gem g6"></i></div>
          <svg class="orr-svg" viewBox="0 0 500 500" aria-hidden="true">
            <defs>
              <linearGradient id="orrArc" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#d9b46f" stop-opacity="0.85"/>
                <stop offset="0.5" stop-color="#e7d4a9" stop-opacity="0.25"/>
                <stop offset="1" stop-color="#8fb7b4" stop-opacity="0.6"/>
              </linearGradient>
            </defs>
            <g class="orr-axes">
              <line x1="250" y1="8" x2="250" y2="492"/><line x1="8" y1="250" x2="492" y2="250"/>
              <line x1="80" y1="80" x2="420" y2="420" opacity="0.45"/><line x1="420" y1="80" x2="80" y2="420" opacity="0.45"/>
            </g>
            <circle cx="250" cy="250" r="224" fill="none" stroke="rgba(236,214,166,.3)" stroke-width="1" stroke-dasharray="2 9"/>
            <path class="orr-arc" d="M 68 326 C 162 257, 257 343, 340 246 C 390 190, 405 155, 432 119" fill="none" stroke="url(#orrArc)" stroke-width="1.4" stroke-dasharray="5 7"/>
            <g class="orr-stars">
              <circle cx="68" cy="326" r="3.5"/><circle cx="143" cy="288" r="2"/><circle cx="205" cy="300" r="2.5"/>
              <circle cx="282" cy="300" r="2"/><circle cx="340" cy="246" r="3.5"/><circle cx="369" cy="187" r="2"/>
              <circle cx="432" cy="119" r="4"/><circle cx="158" cy="133" r="1.8"/><circle cx="298" cy="102" r="2.3"/>
              <circle cx="391" cy="362" r="1.8"/><circle cx="111" cy="387" r="2.4"/>
            </g>
          </svg>
          <div class="orr-tag tag-a"><span>Ⅰ</span><div><b>1200–1450</b><small>${A.L("窑青", "Kiln Green")}</small></div></div>
          <div class="orr-tag tag-b"><span>Ⅱ</span><div><b>1450–1750</b><small>${A.L("群青", "Ultramarine")}</small></div></div>
          <div class="orr-tag tag-c"><span>Ⅲ</span><div><b>1750–1900</b><small>${A.L("赭红", "Ochre Red")}</small></div></div>
          <div class="orr-tag tag-d"><span>Ⅳ</span><div><b>1900 →</b><small>${A.L("紫夜", "Violet Night")}</small></div></div>
          <div class="orr-core">
            <span class="oc-overline">ANNO DOMINI</span>
            <strong>1200</strong>
            <span class="oc-rule"><i></i><b>✦</b><i></i></span>
            <span class="oc-present">PRESENT</span>
            <span class="oc-label">${A.L("世界史 · 八个世纪的相遇", "WORLD HISTORY · 800 YEARS")}</span>
          </div>
          <span class="orr-caption">FIG. 01 — <b>${A.L("时间星盘", "THE CHRONOMETER")}</b></span>
        </div>
        <a class="prem-scrollcue" href="#home-course" data-home-jump="home-course" aria-label="${esc(A.L("浏览课程地图", "Browse the course map"))}"><span>${A.L("向下展开", "Explore")}</span><i></i></a>
      </section>

      <div class="prem-stat-band" data-reveal>
        <span class="psb-mark">✦</span>
        <p>${A.L("一部为 AP® World History 学习者整理的数字地图册", "A digital atlas built for AP® World History learners")}</p>
        <span class="psb-meta">${A.L("按 AMSCO 教材单元编排", "Organized by AMSCO units")}</span>
      </div>

      ${noticeboardHTML()}

      <section class="prem-section prem-course" id="home-course" aria-labelledby="courseTitle">
        <header class="prem-sec-head" data-reveal>
          <div>
            <span class="prem-kicker"><i>02</i> THE JOURNEY</span>
            <h2 id="courseTitle">${A.L("十个单元，一条时间轴", "Ten units. One timeline.")}</h2>
            <p>${A.L("从青铜时代的序章，到全球化进行时的当下。先在上方彩色目录里点选任意单元直达，或沿时间轴逐章浏览——每个单元都有专属的色族与清晰编号。", "From the Bronze Age prologue to globalization in the present. Jump straight to any unit in the colour-coded directory above, or scroll through the timeline — every unit has its own colour and clear number.")}</p>
          </div>
          <span class="prem-sec-aside">1200 <i>→</i> PRESENT</span>
        </header>
        <div data-reveal>${unitDirectoryHTML()}</div>
        <div class="prem-eras">${eraSections}</div>
      </section>

      <section class="prem-section prem-spice" aria-labelledby="spiceTitle">
        <div class="prem-spice-panel">
          <header class="prem-sec-head light" data-reveal>
            <div>
              <span class="prem-kicker"><i>03</i> THE LENS</span>
              <h2 id="spiceTitle">${A.L("用五种目光，读懂一个时代", "Five lenses. One era.")}</h2>
              <p>${A.L("每个小节都沿着 SPICE 五个视角展开：社会、政治、环境互动、文化与经济。把散落的事件放回它们的结构里，历史就会变得清晰。", "Every topic unfolds through SPICE: Social, Political, Interaction, Cultural and Economic. Put events back into their structures, and history comes into focus.")}</p>
            </div>
            <a class="prem-textlink" href="#/study">${A.L("进入学习总览", "Open study guide")}<span>${TOOL_ICONS.arrow}</span></a>
          </header>
          <div class="prem-spice-cols">${spiceHTML}</div>
          <div class="prem-spice-foot" data-reveal><span>SPICE</span><i></i><span>SOCIAL · POLITICAL · INTERACTION · CULTURAL · ECONOMIC</span><i></i><span>五重视角</span></div>
        </div>
      </section>

      <section class="prem-section prem-toolkit" aria-labelledby="toolkitTitle">
        <header class="prem-sec-head" data-reveal>
          <div>
            <span class="prem-kicker"><i>04</i> THE INSTRUMENTS</span>
            <h2 id="toolkitTitle">${A.L("你的学习装备", "Your study instruments")}</h2>
            <p>${A.L("读懂，记住，练会。一套为这场长途旅行准备的工具，全部免费开放。", "Read it, remember it, practice it. A complete kit for the journey — all free to use.")}</p>
          </div>
          <span class="prem-sec-aside">${A.L("一站式学习台", "ALL-IN-ONE")}</span>
        </header>
        <div class="prem-tool-grid">${toolHTML}</div>
      </section>

      <section class="prem-coda" data-reveal>
        <span class="coda-ornament" aria-hidden="true">✦</span>
        <p class="coda-quote">${A.L("历史不是记忆的负担，<br>而是理解世界的坐标系。", "History is not a burden to memorise,<br>but a compass for understanding the world.")}</p>
        <span class="coda-rule" aria-hidden="true"></span>
        <div class="coda-actions">
          <a class="prem-btn primary" href="${continueHref}"><span>${startLabel}</span><i aria-hidden="true">${TOOL_ICONS.arrow}</i></a>
          <a class="prem-btn ghost-dark" href="https://github.com/StevenW001/ap-world-history" target="_blank" rel="noopener noreferrer"><span>${A.L("在 GitHub 查看这个项目", "View this project on GitHub")}</span><i aria-hidden="true">↗</i></a>
        </div>
        <span class="coda-foot">${A.L("AP® 是 College Board 的注册商标；本站为独立学习项目，与 College Board 无关。", "AP® is a trademark of the College Board; this is an independent study project, not affiliated with the College Board.")}</span>
      </section>
    </div>`;
  }

  function shouldReduceMotion() {
    try {
      if (/[?&]anim=0/.test(location.search)) return true;
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) { return false; }
  }

  function setupReveal(root) {
    if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
    if (shouldReduceMotion() || typeof IntersectionObserver === "undefined") return;
    const els = $$("[data-reveal]", root);
    const vh = window.innerHeight || 800;
    const pending = [];
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      // 首屏以内的元素直接显示；下面的元素等待进入视口的轻缓上浮
      if (r.top > vh * 0.92) {
        el.classList.add("await-reveal");
        pending.push(el);
      }
    });
    if (!pending.length) return;
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add("is-in");
          revealObserver && revealObserver.unobserve(en.target);
        }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
    pending.forEach((el) => revealObserver.observe(el));
    // 兜底：打印、快速跳转或 IO 未触发时也能看到内容
    setTimeout(() => pending.forEach((el) => {
      if (el.getBoundingClientRect().top < (window.innerHeight || 800) * 0.96) el.classList.add("is-in");
    }), 900);
  }

  function mount(root) {
    if (!root) return;
    // 时代快捷条：平滑滚到对应章节（不使用 #，避免和 hash 路由冲突）
    $$("[data-home-jump]", root).forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        const el = document.getElementById(btn.dataset.homeJump);
        if (!el) return;
        el.scrollIntoView({ behavior: shouldReduceMotion() ? "auto" : "smooth", block: "start" });
        const pills = $$(".prem-era-pill", root);
        pills.forEach((p) => p.classList.toggle("is-active", p === btn));
      });
    });
    // 星盘轻微视差：只在有精确指针的桌面端、且未开启减弱动效时启用
    const hero = $(".prem-hero", root);
    const orrery = $(".prem-orrery", root);
    if (hero && orrery && !shouldReduceMotion() && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0;
      const apply = () => {
        raf = 0;
        cx += (tx - cx) * 0.14;
        cy += (ty - cy) * 0.14;
        orrery.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
        if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.15) raf = requestAnimationFrame(apply);
      };
      hero.addEventListener("pointermove", (e) => {
        const r = hero.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 18;
        ty = ((e.clientY - r.top) / r.height - 0.5) * 14;
        if (!raf) raf = requestAnimationFrame(apply);
      });
      hero.addEventListener("pointerleave", () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(apply); });
    }
    setupReveal(root);
  }

  A.home = {
    render(app) {
      app.innerHTML = buildHTML();
      mount(app);
    },
  };
  A.unitDirectoryHTML = unitDirectoryHTML;
})();
