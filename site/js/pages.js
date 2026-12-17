/* ==========================================================================
   AP World History 学习台 · 页面渲染
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  const { $, $$, esc, fmt, clamp, shuffle, sample, pct, dateStr, Store, navigate,
    linkTerms, breadcrumbs, emptyState, SPICE_DEF, CAT_ZH, updateWrongBadge } = A;

  const UNIT_ZH = {
    "0": "前 1200 年的世界", "1": "全球文明画卷", "2": "交换网络", "3": "陆地帝国",
    "4": "跨洋联系", "5": "革命时代", "6": "工业化的后果", "7": "全球冲突",
    "8": "冷战与非殖民化", "9": "全球化",
  };
  const unitTitleZh = (u) => UNIT_ZH[String(u)] || "";
  const termNames = (ids) => ids.map((id) => A.idx.termById.get(id)).filter(Boolean);
  const CAT_EN = { social: "Social", political: "Political", interaction: "Interaction", cultural: "Cultural", economic: "Economic" };
  const catName = (k) => (k ? (A.EN() ? (CAT_EN[k] || k) : (CAT_ZH[k] || k)) : "");
  const topicTitle = (tp) => (tp ? (A.EN() ? tp.title : (tp.titleZh || tp.title)) : "");

  /* ================= 改版：时代色族与公共组件（atlas） ================= */
  const ERAS = A.ERAS;
  const eraOf = A.eraOf;
  const SPICE_ICON = {
    social: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.4"/><path d="M16 14.2c2.9.2 5 2.6 5 5.8"/></svg>',
    political: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M3 10h18L12 3z"/></svg>',
    interaction: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c5-4 8-7.2 8-11a8 8 0 1 0-16 0c0 3.8 3 7 8 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
    cultural: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6c-2.2-2-5.2-2.2-8-1v14c2.8-1.2 5.8-1 8 1 2.2-2 5.2-2.2 8-1V5c-2.8-1.2-5.8-1-8 1z"/><path d="M12 6v14"/></svg>',
    economic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v12H3zM3 7l3-3h12l3 3M8 12h8"/></svg>',
  };
  const SPICE_DESC = {
    social: ["社会结构、阶层、性别、家庭与人口", "Social structure, class, gender, family and population"],
    political: ["国家、政府、统治、战争与外交", "States, government, rule, war and diplomacy"],
    interaction: ["人类与环境的互动：地理、疾病、迁移、技术", "People and environment: geography, disease, migration, technology"],
    cultural: ["宗教、思想、艺术、语言与教育", "Religion, ideas, art, language and education"],
    economic: ["贸易、农业、工业、货币与劳动制度", "Trade, agriculture, industry, money and labor"],
  };
  const QUICK_ICON = {
    vocab: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5C6.5 4 9.3 4 12 5.5 14.7 4 17.5 4 20 5.5V19c-2.5-1.5-5.3-1.5-8 0-2.7-1.5-5.5-1.5-8 0z"/><path d="M12 5.5V19M7 9h2.5M14.5 9H17"/></svg>',
    quiz: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"/><path d="M15.5 16.5l1.8 1.8 3-3.4"/></svg>',
    frq: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l3.5-.8L19 7.7l-2.7-2.7L4.8 16.5z"/><path d="M14.5 6.8l2.7 2.7M4 20h7"/></svg>',
    wrong: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 17H3z"/><path d="M12 9v5M12 17h.01"/></svg>',
  };

  function deepParagraphs(text) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    let parts = raw.split(/\n{2,}|\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (parts.length < 2) {
      const sents = raw.match(/[^。！？!?\.]+[。！？!?\.]+["”』」]?|[^。！？!?\.]+$/g) || [raw];
      parts = []; let cur = "";
      for (const sn of sents) { if (cur && (cur + sn).length > 230) { parts.push(cur); cur = sn; } else cur += sn; }
      if (cur) parts.push(cur);
    }
    return parts.map((p) => `<p>${linkTerms(esc(p), { max: 6 })}</p>`).join("");
  }

  function unitCardHTML(u, opts) {
    opts = opts || {};
    const ts = A.idx.topicsByUnit.get(String(u.id)) || [];
    const st = A.stats.unitStats(u.id);
    const era = eraOf(u.id);
    const num = String(u.id) === "0" ? "00" : String(u.id).padStart(2, "0");
    const indexNum = String(u.id) === "0" ? "序" : String(u.id).padStart(2, "0");
    return `<a class="unit-card era-${era}${String(u.id) === "0" ? " prologue" : ""}" data-era="${era}" href="#/unit/${encodeURIComponent(u.id)}">
      <span class="u-index" aria-hidden="true">${esc(indexNum)}</span>
      <div class="u-num">${String(u.id) === "0" ? "PROLOGUE" : "UNIT " + esc(String(u.id))}${opts.hidePeriod ? "" : ` <i>·</i> ${esc(u.period || "")}`}</div>
      <h3>${esc(u.title || "")}</h3>
      ${A.EN() ? "" : `<div class="u-zh">${esc(u.titleZh || unitTitleZh(u.id))}</div>`}
      <div class="u-foot">
        <div class="u-progress"><i style="width:${st.pct}%"></i></div>
        <div class="u-meta"><span>${A.L("已学", "Read")} ${st.read}/${st.topics}</span><span>${st.q} ${A.L("题", "MCQ")}</span><span>${st.terms} ${A.L("词条", "terms")}</span><b>${st.pct}%</b></div>
      </div>
    </a>`;
  }

  function eraBlockHTML(units, opts) {
    opts = opts || {};
    return `<div class="era-book">${ERAS.map((e) => {
      const us = units.filter((u) => eraOf(u.id) === e.id);
      if (!us.length) return "";
      return `<section class="era-block" data-era="${e.id}">
        <div class="era-head">
          <span class="era-roman">${A.EN() && e.id === 0 ? "P" : e.roman}</span>
          <div class="era-title"><b>${A.EN() ? esc(e.labelEn) : esc(e.label)}</b><span>${esc(e.years)}</span></div>
          <i class="era-line"></i>
          <em>${us.length} ${A.L("个单元", us.length > 1 ? "units" : "unit")}</em>
        </div>
        <div class="unit-grid">${us.map((u) => unitCardHTML(u, opts)).join("")}${opts.extra && e.id === 0 ? opts.extra : ""}</div>
      </section>`;
    }).join("")}</div>`;
  }

  /* ======================================================================
     首页（atlas 改版）
     ====================================================================== */
  A.route("/home", () => {
    const app = $("#app");
    if (A.home && typeof A.home.render === "function") {
      A.home.render(app);
      return;
    }
    const nTerms = A.data.terms.length;
    const nQ = A.data.questions.length;
    const nTopics = A.data.topics.length;
    const readCount = A.data.topics.filter((t) => Store.isRead(t.id)).length;
    const readPct = pct(readCount, nTopics);
    const allUnits = A.data.units.slice().sort((a, b) => Number(a.id) - Number(b.id));
    const firstUnread = A.data.topics.find((t) => !Store.isRead(t.id)) || A.data.topics[0];

    const timeline = ERAS.map((e) => {
      const us = allUnits.filter((u) => eraOf(u.id) === e.id);
      const read = us.reduce((s, u) => s + A.stats.unitStats(u.id).read, 0);
      const total = us.reduce((s, u) => s + (A.idx.topicsByUnit.get(String(u.id)) || []).length, 0);
      const target = us[0] ? us[0].id : "0";
      return `<a class="tl-era" data-era="${e.id}" href="#/unit/${encodeURIComponent(target)}">
        <span class="tl-roman">${A.EN() && e.id === 0 ? "P" : e.roman}</span>
        <span class="tl-body"><b>${A.EN() ? esc(e.labelEn) : esc(e.label)}</b><i>${read}/${total}</i></span>
        <span class="tl-dots">${us.map((u) => `<i></i>`).join("")}</span>
      </a>`;
    }).join("");

    const continueCard = firstUnread ? `<a class="unit-card continue-card" data-era="0" href="#/topic/${encodeURIComponent(firstUnread.id)}">
      <div class="u-num">${A.L("继续学习", "CONTINUE")}</div>
      <h3>${esc(firstUnread.title)}</h3>
      <div class="u-zh">${esc(firstUnread.id)}${A.EN() ? " · " + (String(firstUnread.unit) === "0" ? "Prologue" : "Unit " + esc(firstUnread.unit)) : " · " + esc(firstUnread.titleZh || "")}</div>
      <div class="cc-go">${A.L("进入本节", "Open topic")} <span>→</span></div>
    </a>` : "";

    const quick = [
      ["vocab", "#/vocab", A.L("词汇页", "Vocabulary"), A.L(`全部 ${nTerms} 个词条，中英对照 + 背单词模式`, `All ${nTerms} terms: English & Chinese, definitions, flashcards`)],
      ["quiz", "#/quiz", A.L("测试中心", "Practice"), A.L(`${nQ} 道选择题，小节 / 单元 / 整卷 / 自定义`, `${nQ} multiple-choice questions: by topic, unit, full or custom`)],
      ["frq", "#/frq", A.L("问答训练", "SAQ & DBQ"), A.L(`SAQ ${A.frq.saq.length} 题 · DBQ ${A.frq.dbq.length} 题，提交后对照参考答案关键词`, `SAQ ${A.frq.saq.length} · DBQ ${A.frq.dbq.length}: compare your writing with scoring points`)],
      ["wrong", "#/wrong", A.L("错题集", "Mistake bank"), A.L(`${Store.wrongCount()} 道错题待复习，可重做与看解析`, `${Store.wrongCount()} questions to review: redo or read explanations`)],
    ];

    app.innerHTML = `
      <section class="hero atlas-hero">
        <div class="hero-main">
          <div class="hero-kicker"><span>AP WORLD HISTORY</span><span>1200 — PRESENT</span></div>
          <h1>AP History</h1>
          <div class="hero-actions">
            <a class="btn solid" href="#/study">${A.L("开始学习", "Start studying")} <span class="arr">→</span></a>
            <a class="btn ghost-hero" href="#/quiz">${A.L("去做题", "Practice questions")}</a>
            <a class="btn ghost-hero" href="#/vocab">${A.L("背单词", "Flashcards")}</a>
          </div>
          <div class="hero-stats">
            <div class="hero-stat"><b data-count="${allUnits.length}">${allUnits.length}</b><span>${A.L("单元", "UNITS")}</span></div>
            <div class="hero-stat"><b data-count="${nTopics}">${nTopics}</b><span>${A.L("小节", "TOPICS")}</span></div>
            <div class="hero-stat"><b data-count="${nTerms}">${nTerms}</b><span>${A.L("词条", "KEY TERMS")}</span></div>
            <div class="hero-stat"><b data-count="${nQ}">${nQ}</b><span>${A.L("题目", "QUESTIONS")}</span></div>
            <div class="hero-stat ring" style="--p:${readPct}"><b><span data-count="${readPct}">${readPct}</span>%</b><span>${A.L("已学进度", "PROGRESS")}</span></div>
          </div>
        </div>
        <aside class="hero-side" aria-label="${A.L("时代时间轴", "Era timeline")}">
          <div class="hs-head"><span>${A.L("时代", "ERAS")}</span></div>
          ${timeline}
        </aside>
      </section>

      <div class="section-title atlas-sec"><h2>${A.L("SPICE 是什么？", "What is SPICE?")}</h2><span class="hint">${A.L("每个小节都按这五个视角整理", "Every topic is organized through these five lenses")}</span></div>
      <div class="spice-prism">
        ${SPICE_DEF.map((s) => `<a class="prism-col ${s.key}" href="#/study">
          <span class="prism-letter">${s.icon}</span>
          <div class="prism-names"><b>${s.en}</b>${A.EN() ? "" : `<span>${s.zh}</span>`}</div>
          <p>${A.EN() ? SPICE_DESC[s.key][1] : SPICE_DESC[s.key][0]}</p>
        </a>`).join("")}
      </div>

      <div class="section-title atlas-sec"><h2>${A.L("九大单元", "Nine Units")}</h2><span class="hint">${A.L("按时代编排 · 点击单元进入小节", "Chronological · click a unit to open its topics")}</span></div>
      ${eraBlockHTML(allUnits, { extra: continueCard })}

      <div class="section-title atlas-sec"><h2>${A.L("快捷入口", "Quick links")}</h2></div>
      <div class="quick-grid atlas-quick">
        ${quick.map(([k, href, title, desc]) => `<a class="quick-card" href="${href}"><span class="q-icon">${QUICK_ICON[k]}</span><div class="qc-txt"><b>${esc(title)}</b><span>${esc(desc)}</span></div><span class="qc-arr">→</span></a>`).join("")}
      </div>`;
  });

  /* ======================================================================
     学习总览（atlas 改版）
     ====================================================================== */
  A.route("/study", () => {
    const app = $("#app");
    const units = A.data.units.slice().sort((a, b) => Number(a.id) - Number(b.id));
    app.innerHTML = `
      ${breadcrumbs([{ label: A.L("总览", "Home"), href: "#/home" }, { label: A.L("学习", "Study") }])}
      <div class="page-head atlas-head">
        <h1>${A.L("按单元学习", "Study by Unit")}</h1>
        <div class="sub">${A.L("共 9 个单元 + Prologue · 每个小节按 SPICE 五个视角整理。", "9 units + Prologue · every topic is organized through five SPICE lenses.")}</div>
      </div>
      ${A.unitDirectoryHTML ? A.unitDirectoryHTML() : ""}
      ${eraBlockHTML(units)}

      <section class="graph-section atlas-graph" id="all-graph-section">
        <div class="graph-head">
          <div>
            <h3>${A.L("全球史关系网络", "Global Relationship Network")}</h3>
            <div class="muted small">${A.L("把 1200 年以来的关键人物、事件与帝国连成一张网：拖动节点查看它们如何互相影响、结盟或冲突；点击节点可以看细节。", "Key people, events and empires since 1200, linked together. Drag the nodes to see how they influenced, allied with or fought one another; click a node for details.")}</div>
          </div>
          <span class="pill" id="allGraphCount"></span>
        </div>
        <div class="graph-host tall" id="allGraph"></div>
      </section>`;

    const aHost = $("#allGraph");
    if (aHost) {
      const g = A.graphFor("all");
      const cnt = $("#allGraphCount");
      if (g && g.nodes && g.nodes.length) {
        if (cnt) cnt.textContent = A.L(`${g.nodes.length} 个节点 · ${g.edges.length} 条关系`, `${g.nodes.length} nodes · ${g.edges.length} relationships`);
        if (A.graph && A.graph.mount) A.graph.mount(aHost, g, { scope: "all" });
      } else {
        aHost.innerHTML = `<div class="graph-empty">${A.L("关系图谱还在整理中。", "The relationship graph is still being prepared.")}</div>`;
      }
    }
  });

  /* ======================================================================
     单元页
     ====================================================================== */
  A.route("/unit/:id", (app, params) => {
    const u = A.idx.unitById.get(String(params.id));
    if (!u) { app.innerHTML = emptyState("找不到这个单元", "请从学习总览进入。"); return; }
    const ts = A.idx.topicsByUnit.get(String(u.id)) || [];
    const st = A.stats.unitStats(u.id);
    const unitQs = A.idx.qByUnit.get(String(u.id)) || [];
    const firstUnread = ts.find((t) => !Store.isRead(t.id)) || ts[0];
    app.innerHTML = `
      ${breadcrumbs([{ label: A.L("总览", "Home"), href: "#/home" }, { label: A.L("学习", "Study"), href: "#/study" }, { label: String(u.id) === "0" ? "Prologue" : "Unit " + u.id }])}
      <section class="unit-hero" data-num="${esc(String(u.id))}" data-era="${eraOf(u.id)}">
        <div class="u-tag">${String(u.id) === "0" ? "PROLOGUE" : "UNIT " + esc(String(u.id))}</div>
        <h1>${esc(u.title || "")}</h1>
        <div class="u-zh">${A.EN() ? "" : `${esc(u.titleZh || unitTitleZh(u.id))} · `}${esc(u.period || "")}</div>
        ${A.summaryOf(u) ? `<p class="u-sum">${esc(A.summaryOf(u))}</p>` : ""}
        <div class="u-actions">
          ${firstUnread ? `<a class="btn solid" href="#/topic/${encodeURIComponent(firstUnread.id)}">${st.read ? A.L("继续学习", "Continue learning") : A.L("开始学习", "Start learning")} · ${esc(firstUnread.id)}</a>` : ""}
          ${unitQs.length ? `<a class="btn" href="#/quiz?unit=${encodeURIComponent(u.id)}">${A.L(`单元测试（${unitQs.length} 题）`, `Unit test (${unitQs.length} Qs)`)}</a>` : ""}
          <a class="btn" href="#/vocab?unit=${encodeURIComponent(u.id)}">${A.L("本单元词条", "Unit terms")}</a>
        </div>
        <div class="unit-facts">
          <span><b>${ts.length}</b> ${A.L("小节", "topics")}</span>
          <span><b>${st.q}</b> ${A.L("模考选择题", "practice MCQs")}</span>
          <span><b>${st.terms}</b> ${A.L("词条", "terms")}</span>
          <span><b>${st.pct}%</b> ${A.L("已学", "read")}</span>
        </div>
      </section>
      <div class="section-title"><h2>${A.L("小节列表", "Topics")}</h2><span class="hint">${A.L(`已学 ${st.read}/${st.topics} · 本单元 ${st.q} 题`, `Read ${st.read}/${st.topics} · ${st.q} questions`)}</span></div>
      <div class="topic-list">
        ${ts.map((t) => {
          const sts = A.stats.topicStats(t.id);
          const isStart = firstUnread && t.id === firstUnread.id;
          return `<a class="topic-row${isStart ? " is-start" : ""}${sts.read ? " is-read" : ""}" href="#/topic/${encodeURIComponent(t.id)}">
            <div class="t-id">${esc(t.id)}</div>
            <div class="t-main">
              <b>${esc(t.title)}</b>
              <span>${esc(A.EN() ? "" : (t.titleZh || ""))}</span>
            </div>
            <div class="t-state">
              <span>${A.L(`${sts.termCount} 词条 · ${sts.qCount} 题`, `${sts.termCount} terms · ${sts.qCount} Qs`)}</span>
              ${sts.read ? `<span class="done">✓ ${A.L("已学", "Read")}</span>` : `<span class="muted">${A.L("未学", "Not read")}</span>`}
            </div>
          </a>`;
        }).join("")}
      </div>
      <div class="topic-nav">
        ${Number(u.id) > 0 ? `<a href="#/unit/${Number(u.id) - 1}" class="prev"><span>${A.L("上一单元", "Previous unit")}</span><b>Unit ${Number(u.id) - 1}</b></a>` : "<span></span>"}
        ${Number(u.id) < 9 ? `<a href="#/unit/${Number(u.id) + 1}" class="next"><span>${A.L("下一单元", "Next unit")}</span><b>Unit ${Number(u.id) + 1}</b></a>` : `<a href="#/unit/0" class="next"><span>${A.L("背景", "Background")}</span><b>Prologue</b></a>`}
      </div>

      <section class="graph-section" id="unit-graph-section">
        <div class="graph-head">
          <div>
            <h3>${A.L("单元关系网络", "Unit Relationship Network")}</h3>
            <div class="muted small">${A.L("本单元的人物、事件、帝国，以及它们之间「成因 → 影响 → 结果」的关系。拖动节点或空白处移动，滚轮缩放，点击节点看细节。", "People, events and empires in this unit, and the cause → effect → result links between them. Drag to move, scroll to zoom, click a node for details.")}</div>
          </div>
          <span class="pill" id="unitGraphCount"></span>
        </div>
        <div class="graph-host" id="unitGraph"></div>
      </section>`;

    const ugHost = $("#unitGraph");
    if (ugHost) {
      const g = A.graphFor("unit", String(u.id));
      const cnt = $("#unitGraphCount");
      if (g && g.nodes && g.nodes.length) {
        if (cnt) cnt.textContent = A.L(`${g.nodes.length} 个节点 · ${g.edges.length} 条关系`, `${g.nodes.length} nodes · ${g.edges.length} relationships`);
        if (A.graph && A.graph.mount) A.graph.mount(ugHost, g, { scope: "unit" });
      } else {
        ugHost.innerHTML = `<div class="graph-empty">${A.L("这个单元的关系图还在整理中。", "The graph for this unit is still being prepared.")}</div>`;
      }
    }
  });

  /* ======================================================================
     小节学习页
     ====================================================================== */
  A.route("/topic/:id", (app, params) => {
    const t = A.idx.topicById.get(params.id);
    if (!t) { app.innerHTML = emptyState("找不到这个小节", "请从单元页进入。"); return; }
    const u = A.idx.unitById.get(String(t.unit)) || {};
    const ts = A.idx.topicsByUnit.get(String(t.unit)) || [];
    const idxInUnit = ts.findIndex((x) => x.id === t.id);
    const prev = ts[idxInUnit - 1], next = ts[idxInUnit + 1];
    const read = Store.isRead(t.id);
    const termIds = A.idx.termsByTopic.get(t.id) || [];
    const tq = A.idx.qByTopic.get(t.id) || [];
    const spice = t.spice || {};

    const tocLinks = SPICE_DEF.map((s) => `<a href="#spice-${s.key}" data-jump="spice-${s.key}" data-study-target="spice">${s.en}${A.EN() ? "" : " · " + s.zh}</a>`).join("");
    const deepRaw = (A.deepOf(t) || "").trim();

    app.innerHTML = `
      ${breadcrumbs([{ label: A.L("总览", "Home"), href: "#/home" }, { label: A.L("学习", "Study"), href: "#/study" },
        { label: String(t.unit) === "0" ? "Prologue" : "Unit " + t.unit, href: "#/unit/" + encodeURIComponent(t.unit) },
        { label: t.id }])}
      <article class="topic-article" data-era="${eraOf(t.unit)}">
        <div class="read-progress" id="readProgress" aria-hidden="true"><i></i></div>
        <header class="topic-head">
          <div class="t-no">Topic ${esc(t.id)} · ${String(t.unit) === "0" ? "PROLOGUE" : "UNIT " + esc(String(t.unit))} · ${esc(u.period || "")}</div>
          <h1>${esc(t.title)}</h1>
          ${A.EN() ? "" : `<div class="t-zh">${esc(t.titleZh || "")}</div>`}
          ${t.eq ? `<div class="eq">
            <b>${A.L("核心问题", "Essential Question")}</b>
            ${A.EN() ? "" : `<div>${esc(t.eqZh || "")}</div>`}
            <div class="eq-en">${linkTerms(esc(t.eq), { max: 3 })}</div>
          </div>` : ""}
        </header>

        <div class="topic-layout">
          <aside class="toc-card">
            <h4>${A.L("本页导航", "On this page")}</h4>
            <a href="#topic-summary" data-jump="topic-summary" data-study-target="summary">${A.L("章节总结", "Chapter summary")}</a>
            <a href="#topic-overview" data-jump="topic-overview" data-study-target="spice">${A.L("本节速览", "Overview")}</a>
            ${tocLinks}
            ${A.keyPointsOf(t).length ? `<a href="#topic-points" data-jump="topic-points">考试要点</a>` : ""}
            ${termIds.length ? `<a href="#topic-terms" data-jump="topic-terms">本节词条</a>` : ""}
            ${t.headings && t.headings.length ? `<a href="#topic-outline" data-jump="topic-outline">教材结构</a>` : ""}
            <div class="toc-term">
              <b>${A.L("单元词条", "Unit terms")}</b>
              <a href="#/vocab?unit=${encodeURIComponent(t.unit)}">${A.L("查看全部 →", "View all →")}</a>
            </div>
          </aside>

          <div class="topic-main">
            ${deepRaw ? `<div class="study-switch" role="tablist" aria-label="${A.L("学习视图", "Study view")}">
              <button type="button" role="tab" data-study-view="summary" class="active" aria-selected="true">${A.L("章节总结", "Chapter summary")}</button>
              <button type="button" role="tab" data-study-view="spice" aria-selected="false">${A.L("SPICE 五个视角", "SPICE lenses")}</button>
            </div>` : ""}

            <div class="study-view study-view-summary" data-study-pane="summary"${deepRaw ? "" : " hidden"}>
              <section class="deep-summary" id="topic-summary" aria-label="${A.L("章节总结", "Chapter summary")}">
                ${deepRaw ? deepParagraphs(deepRaw) : ""}
              </section>
            </div>

            <div class="study-view study-view-spice" data-study-pane="spice"${deepRaw ? " hidden" : ""}>
              <section id="topic-overview" class="summary-box">
                <span class="label" style="color:var(--accent)">${A.L("本节速览", "Overview")}</span>
                <div>${esc(A.summaryOf(t))}</div>
              </section>

              <div class="spice-grid">
                ${SPICE_DEF.map((s) => {
                  const detail = A.detailOf(t, s.key);
                  return `
                  <section class="spice-card ${s.key}" id="spice-${s.key}">
                    <span class="spice-letter" aria-hidden="true">${s.icon}</span>
                    <div class="spice-head">
                      <span class="spice-ico">${SPICE_ICON[s.key]}</span>
                      <span class="label"><b>${s.en}</b>${A.EN() ? "" : ` <span class="zh">${s.zh}</span>`}</span>
                    </div>
                    <div class="spice-text">${linkTerms(esc(A.spiceOf(t, s.key)), { max: 8 })}</div>
                    ${detail.length ? `
                    <div class="spice-detail" id="spice-detail-${s.key}" hidden>
                      <ul>${detail.map((d) => `<li>${linkTerms(esc(d), { max: 4 })}</li>`).join("")}</ul>
                    </div>
                    <button class="spice-more" data-spice-more="${s.key}" aria-expanded="false">${A.L("展开细节", "More details")} ▾</button>` : ""}
                  </section>`;
                }).join("")}
              </div>
            </div>

            ${A.keyPointsOf(t).length ? `<section id="topic-points" class="keypoints">
              <h3>${A.L("考试要点", "Exam focus")}</h3>
              <ul>${A.keyPointsOf(t).map((k) => `<li>${linkTerms(esc(k), { max: 4 })}</li>`).join("")}</ul>
            </section>` : ""}

            ${termIds.length ? `<section id="topic-terms" class="summary-box topic-terms">
              <div class="tt-head">
                <span class="label" style="color:var(--accent)">${A.L(`Key Terms · 本节词条（${termIds.length}）`, `Key Terms · ${termIds.length} terms`)}</span>
                ${termIds.length > 12 ? `<button class="btn small ghost" id="termsToggle" type="button">${A.L("展开全部 " + termIds.length + " 个词条", "Show all " + termIds.length + " terms")} ▾</button>` : ""}
              </div>
              <div class="term-related term-cards" style="margin-top:10px">
                ${termNames(termIds).map((term) => `<span class="term-chip term-tile" data-term="${esc(term.id)}" title="${esc(A.termDefOf(term) || "")}"><b>${esc(term.en)}</b>${A.EN() ? "" : `<i>${esc(term.zh || "")}</i>`}</span>`).join("")}
              </div>
            </section>` : ""}

            ${t.headings && t.headings.length ? `<details id="topic-outline" class="headings-box">
              <summary><span>${A.L("教材小节结构", "Textbook outline")}</span><em>${t.headings.length} ${A.L("个标题", "headings")} · ${A.L("点击展开", "click to open")}</em></summary>
              <ol>${t.headings.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>
            </details>` : ""}

            <div class="topic-cta">
              <div class="tc-txt"><b>${A.L("读完了？", "Finished reading?")}</b><span>${A.L("标记进度，或者马上做几道题巩固一下。", "Mark your progress, or test yourself right away.")}</span></div>
              <div class="row">
                <button class="btn ${read ? "" : "primary"}" id="markReadBtn">${read ? `✓ ${A.L("已标记为学完", "Marked as read")}` : A.L("标记本小节为已学", "Mark this topic as read")}</button>
                ${tq.length ? `<a class="btn" href="#/quiz?topic=${encodeURIComponent(t.id)}">${A.L(`本节小测（${tq.length} 题）`, `Topic quiz (${tq.length} Qs)`)}</a>` : ""}
              </div>
            </div>

            <section class="graph-section" id="topic-graph-section">
              <div class="graph-head">
                <div>
                  <h3>${A.L("关系网络", "Relationship Network")}</h3>
                  <div class="muted small">${A.L("拖动节点或空白处，查看与本小节相关的人物、事件、帝国，以及「成因 → 影响 → 结果」的关系链。点击节点可看它和谁相连。", "Drag nodes or empty space to explore the people, events and empires in this topic and their cause → effect → result links. Click a node to see its connections.")}</div>
                </div>
                <span class="pill" id="topicGraphCount"></span>
              </div>
              <div class="graph-host" id="topicGraph"></div>
            </section>

            <div class="topic-nav">
              ${prev ? `<a class="prev" href="#/topic/${encodeURIComponent(prev.id)}"><span>${A.L("上一节", "Previous topic")}</span><b>${esc(prev.id)} ${esc(topicTitle(prev))}</b></a>` : "<span></span>"}
              ${next ? `<a class="next" href="#/topic/${encodeURIComponent(next.id)}"><span>${A.L("下一节", "Next topic")}</span><b>${esc(next.id)} ${esc(topicTitle(next))}</b></a>` : "<span></span>"}
            </div>
          </div>
        </div>
      </article>`;

    // 学习视图：章节总结 / SPICE 五个视角（滑块切换）
    const setStudyView = (mode) => {
      $$("[data-study-view]").forEach((b) => { const on = b.dataset.studyView === mode; b.classList.toggle("active", on); b.setAttribute("aria-selected", String(on)); });
      $$("[data-study-pane]").forEach((p) => { p.hidden = p.dataset.studyPane !== mode; });
      try { Store.set("studyView", mode); } catch (e) {}
      try { window.dispatchEvent(new Event("scroll")); } catch (e) {}
    };
    if (deepRaw) {
      const savedView = Store.get("studyView", "summary");
      setStudyView(savedView === "spice" ? "spice" : "summary");
      $$("[data-study-view]").forEach((b) => b.addEventListener("click", () => setStudyView(b.dataset.studyView)));
      $$("[data-study-target]").forEach((a) => a.addEventListener("click", () => setStudyView(a.dataset.studyTarget)));
    }

    const btn = $("#markReadBtn");
    if (btn) btn.addEventListener("click", () => {
      const now = Store.isRead(t.id);
      Store.markRead(t.id, !now);
      btn.textContent = !now ? `✓ ${A.L("已标记为学完", "Marked as read")}` : A.L("标记本小节为已学", "Mark this topic as read");
      btn.classList.toggle("primary", now);
      A.toast(!now ? A.L("已标记为学完", "Marked as read") : A.L("已取消标记", "Mark removed"));
    });

    // SPICE 卡片：展开 / 收起延伸细节
    $$("[data-spice-more]").forEach((b) => b.addEventListener("click", () => {
      const key = b.dataset.spiceMore;
      const box = $("#spice-detail-" + key);
      if (!box) return;
      const open = box.hidden;
      box.hidden = !open;
      b.textContent = open ? A.L("收起细节 ▴", "Less ▴") : A.L("展开细节 ▾", "More details ▾");
      b.setAttribute("aria-expanded", String(open));
      b.classList.toggle("open", open);
    }));

    // 本节词条：默认只显示前 12 个，可展开全部
    const termBox = $("#topic-terms .term-cards");
    if (termBox) {
      const tiles = $$(".term-tile", termBox);
      const LIMIT = 12;
      if (tiles.length > LIMIT) {
        tiles.forEach((el, i) => { if (i >= LIMIT) el.classList.add("term-extra"); });
        const tg = $("#termsToggle");
        if (tg) tg.addEventListener("click", () => {
          const open = termBox.classList.toggle("terms-open");
          tg.textContent = open ? A.L("收起部分词条 ▴", "Show fewer ▴") : A.L("展开全部 " + tiles.length + " 个词条 ▾", "Show all " + tiles.length + " terms ▾");
        });
      }
    }

    // 本节关系网络
    const gHost = $("#topicGraph");
    if (gHost) {
      const g = A.graphFor("topic", t.id);
      const cnt = $("#topicGraphCount");
      if (g && g.nodes && g.nodes.length) {
        if (cnt) cnt.textContent = A.L(`${g.nodes.length} 个节点 · ${g.edges.length} 条关系`, `${g.nodes.length} nodes · ${g.edges.length} relationships`);
        if (A.graph && A.graph.mount) A.graph.mount(gHost, g, { scope: "topic" });
      } else {
        gHost.innerHTML = `<div class="graph-empty">${A.L("这一小节的关系图还在整理中。", "The graph for this topic is still being prepared.")}</div>`;
      }
    }
  });

  /* ======================================================================
     词条完整页
     ====================================================================== */
  A.route("/term/:id", (app, params) => {
    const t = A.idx.termById.get(params.id);
    if (!t) { app.innerHTML = emptyState("找不到这个词条", "它可能已被合并或删除。"); return; }
    const catName = A.EN() ? (CAT_EN[t.category] || t.category || "") : (CAT_ZH[t.category] || t.category || "");
    const occTopics = (t.topics || []).map((id) => A.idx.topicById.get(id)).filter(Boolean);
    const related = (t.related || []).map((x) => A.nameToTermId.get(String(x).toLowerCase())).filter(Boolean).map((id) => A.idx.termById.get(id));
    const master = Store.isMastered(t.id);
    // 相关题目（题干/解析中提到该词条）
    const relQs = A.data.questions.filter((q) => (q.stem + " " + (q.stimulus || "")).toLowerCase().includes(String(t.en).toLowerCase())).slice(0, 6);
    app.innerHTML = `
      ${breadcrumbs([{ label: "总览", href: "#/home" }, { label: "词汇", href: "#/vocab" }, { label: t.en }])}
      <div class="term-head">
        <div class="t-en">${esc(t.en)}</div>
        ${A.EN() ? "" : `<div class="t-zh">${esc(t.zh || "")}</div>`}
        <div class="t-badges">
          <span class="term-cat ${esc(t.category || "")}">${esc(catName)}</span>
          ${t.kind ? `<span class="kind-badge kind-${esc(t.kind)}">${esc(A.EN() ? (A.KIND_EN[t.kind] || t.kind) : (A.KIND_ZH[t.kind] || t.kind))}</span>` : ""}
          ${t.theme ? `<span class="pill">${esc(t.theme)}</span>` : ""}
          <span class="pill">${String(t.unit) === "0" ? "Prologue" : "Unit " + esc(String(t.unit))}</span>
          ${master ? '<span class="pill" style="color:var(--good)">✓ 已掌握</span>' : ""}
        </div>
      </div>
      <div class="term-body">
        <div class="term-def">${linkTerms(esc(A.termDefOf(t)), { exclude: t.id, max: 4 })}</div>
        <div class="term-section">
          <h3>词条详解</h3>
          <div>${linkTerms(esc(A.termArticleOf(t)), { exclude: t.id, max: 12 })}</div>
        </div>
        ${t.enDef && !A.EN() ? `<div class="term-section"><h3>English Definition</h3><div class="en">${linkTerms(esc(t.enDef), { exclude: t.id, max: 6 })}</div></div>` : ""}
        ${related.length ? `<div class="term-section"><h3>相关词条</h3><div class="term-related">${related.map((rt) => `<a class="term-chip" href="#/term/${encodeURIComponent(rt.id)}">${esc(rt.en)}</a>`).join("")}</div></div>` : ""}
        ${occTopics.length ? `<div class="term-section"><h3>出现在这些小节</h3><div class="term-occ">${occTopics.map((tp) => `<a href="#/topic/${encodeURIComponent(tp.id)}"><span><b>${esc(tp.id)}</b> ${esc(topicTitle(tp))}</span><span class="muted">${String(tp.unit) === "0" ? "Prologue" : "Unit " + tp.unit}</span></a>`).join("")}</div></div>` : ""}
        ${relQs.length ? `<div class="term-section"><h3>相关练习</h3><div class="term-occ">${relQs.map((q) => `<a href="#/quiz?review=${encodeURIComponent(q.id)}"><span>${esc(q.stem.slice(0, 60))}…</span><span class="muted">${esc(q.id)}</span></a>`).join("")}</div></div>` : ""}
      </div>
      <div class="row" style="margin-top:22px">
        <button class="btn ${master ? "" : "primary"}" id="termMasterBtn">${master ? A.L("✓ 已掌握（点击取消）", "✓ Mastered (click to undo)") : A.L("标记为已掌握", "Mark as mastered")}</button>
        <a class="btn" href="#/vocab">返回词汇页</a>
      </div>`;
    const mb = $("#termMasterBtn");
    if (mb) mb.addEventListener("click", () => {
      const now = Store.toggleMastered(t.id);
      mb.textContent = now ? A.L("✓ 已掌握（点击取消）", "✓ Mastered (click to undo)") : A.L("标记为已掌握", "Mark as mastered");
      mb.classList.toggle("primary", !now);
      A.toast(now ? A.L("已标记掌握", "Marked as mastered") : A.L("已取消", "Undone"));
    });
  });

  /* ======================================================================
     词汇页
     ====================================================================== */
  let vocabState = { unit: "", cat: "", q: "", kind: "", showMasteredOnly: false, page: 1, view: "cards" };
  const KIND_TABS = [["", "全部"], ["term", "术语"], ["person", "人物"], ["event", "事件"], ["other", "其他"]];
  const kindOf = (t) => t.kind || "term";
  A.route("/vocab", (app) => {
    const params = new URLSearchParams(location.hash.split("?")[1] || "");
    vocabState = {
      unit: params.get("unit") || "",
      cat: "",
      q: "",
      kind: params.get("kind") || "",
      showMasteredOnly: false,
      page: 1,
      view: vocabState.view === "dict" ? "dict" : "cards",
    };
    const units = A.data.units.slice().sort((a, b) => Number(a.id) - Number(b.id));
    const kindCount = { "": A.data.terms.length, term: 0, person: 0, event: 0, other: 0 };
    A.data.terms.forEach((t) => { const k = kindOf(t); if (kindCount[k] != null) kindCount[k] += 1; });

    app.innerHTML = `
      ${breadcrumbs([{ label: A.L("总览", "Home"), href: "#/home" }, { label: A.L("词汇", "Vocabulary") }])}
      <div class="vocab-shell">
        <aside class="vocab-side">
          <div class="vs-title">
            <div class="eyebrow">VOCABULARY · ${A.L("词汇册", "LEXICON")}</div>
            <h1>${A.L("历史词汇", "History Vocabulary")}</h1>
            <p>${A.L("按单元整理的关键术语：中英对照、释义与背景。点开词条可看维基式详解，也可以进入「背单词」模式自测。", "Key terms organized by unit: English and Chinese, definitions and background. Open any entry for a full article, or use flashcards to test yourself.")}</p>
          </div>
          <div class="vs-label">${A.L("按类别", "BY KIND")}</div>
          <div class="vocab-tabs" id="vocabTabs">
            ${KIND_TABS.map(([k, label]) => `<button type="button" class="vocab-tab ${vocabState.kind === k ? "active" : ""}" data-kind="${k}"><span>${A.EN() ? ({ "": "All", term: "Terms", person: "People", event: "Events", other: "Other" }[k] || label) : label}</span><span class="vt-count">${kindCount[k] || 0}</span></button>`).join("")}
          </div>
          <div class="vs-label">${A.L("筛选", "FILTERS")}</div>
          <label class="vs-field"><span>${A.L("单元", "Unit")}</span>
            <select class="filter" id="vocabUnit">
              <option value="">${A.L("全部单元", "All units")}</option>
              ${units.map((u) => `<option value="${esc(String(u.id))}">${String(u.id) === "0" ? "Prologue" : "Unit " + esc(String(u.id))} · ${esc(u.title)}</option>`).join("")}
            </select>
          </label>
          <label class="vs-field"><span>${A.L("SPICE 类别", "SPICE category")}</span>
            <select class="filter" id="vocabCat">
              <option value="">${A.L("全部类别", "All categories")}</option>
              ${SPICE_DEF.map((s) => `<option value="${s.key}">${s.en}${A.EN() ? "" : " · " + s.zh}</option>`).join("")}
            </select>
          </label>
          <label class="vs-check"><input type="checkbox" id="vocabMasteredOnly"> ${A.L("只看未掌握", "Unmastered only")}</label>
          <button class="btn solid accent vs-flash" id="flashBtn"><span class="vs-flash-ico">🃏</span> ${A.L("背单词 · 闪卡自测", "Flashcards")}</button>
          <div class="vs-note">${A.L("点选任意词条，打开右侧详解抽屉。", "Click any entry to open its details.")}</div>
        </aside>
        <div class="vocab-main">
          <div class="vocab-toolbar">
            <label class="searchbox"><span class="icon">⌕</span><input id="vocabSearch" placeholder="${A.L("搜索英文或中文词条…", "Search terms in English or Chinese…")}" value=""></label>
            <span class="vocab-count" id="vocabCount"></span>
            <div class="view-toggle" role="tablist">
              <button type="button" data-view="cards" class="${vocabState.view === "cards" ? "active" : ""}">▦ ${A.L("卡片", "Cards")}</button>
              <button type="button" data-view="dict" class="${vocabState.view === "dict" ? "active" : ""}">☰ ${A.L("字典", "Index")}</button>
            </div>
          </div>
          <div id="vocabBody"></div>
          <div class="pager" id="vocabPager"></div>
        </div>
      </div>`;

    const searchEl = $("#vocabSearch"), unitEl = $("#vocabUnit"), catEl = $("#vocabCat"), mEl = $("#vocabMasteredOnly");
    searchEl.value = vocabState.q;
    if (vocabState.unit) unitEl.value = vocabState.unit;

    function filtered() {
      const q = vocabState.q.trim().toLowerCase();
      return A.data.terms.filter((t) => {
        if (vocabState.unit && String(t.unit) !== vocabState.unit) return false;
        if (vocabState.cat && t.category !== vocabState.cat) return false;
        if (vocabState.kind && kindOf(t) !== vocabState.kind) return false;
        if (vocabState.showMasteredOnly && Store.isMastered(t.id)) return false;
        if (q) {
          const hay = (t.en + " " + t.zh + " " + (t.def || "") + " " + (t.article || "") + " " + (t.articleEn || "") + " " + (t.enDef || "")).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function topicCodeOf(t) {
      const tpList = t.topics || [];
      return tpList.find((code) => {
        const tpo = A.idx.topicById.get(code);
        return tpo && String(tpo.unit) === String(t.unit);
      }) || tpList[0] || "";
    }

    function htmlCard(t) {
      const m = Store.isMastered(t.id);
      const k = kindOf(t);
      return `<article class="vcard vocab-row ${m ? "mastered" : ""}" data-vterm="${esc(t.id)}" tabindex="0">
        <header class="vc-top">
          <span class="kind-badge ${esc(k)}">${esc(A.kindLabel(k))}</span>
          <span class="cat-dot ${esc(t.category || "")}" title="${esc(catName(t.category))}"></span>
          <span class="vc-cat">${esc(catName(t.category))}</span>
          <i class="vc-sp"></i>
          <span class="vc-code">${esc(topicCodeOf(t))}</span>
        </header>
        <h3 class="v-en">${esc(t.en)}</h3>
        ${A.EN() ? "" : `<div class="v-zh">${esc(t.zh || "")}</div>`}
        <p class="v-def">${linkTerms(esc(A.termDefOf(t)), { exclude: t.id, max: 3 })}</p>
        <footer class="vc-foot">
          ${m ? '<span class="vc-master">✓ 已掌握</span>' : "<span></span>"}
          <button type="button" class="vc-more" data-open-term="${esc(t.id)}">${A.L("查看词条", "Open entry")} →</button>
        </footer>
      </article>`;
    }

    function htmlDictRow(t) {
      const m = Store.isMastered(t.id);
      return `<div class="dict-row vocab-row ${m ? "mastered" : ""}" data-vterm="${esc(t.id)}">
        <span class="kind-badge ${esc(kindOf(t))}">${esc(A.kindLabel(kindOf(t)))}</span>
        <b class="v-en">${esc(t.en)}</b>
        ${A.EN() ? "" : `<span class="v-zh">${esc(t.zh || "")}</span>`}
        <span class="v-def">${linkTerms(esc(A.termDefOf(t)), { exclude: t.id, max: 2 })}</span>
        <button type="button" class="vc-more" data-open-term="${esc(t.id)}" aria-label="open">→</button>
      </div>`;
    }

    function pagerHTML(page, pages) {
      if (pages <= 1) return "";
      const nums = [];
      for (let n = 1; n <= pages; n++) {
        if (n === 1 || n === pages || Math.abs(n - page) <= 1) nums.push(n);
        else if (nums[nums.length - 1] !== "…") nums.push("…");
      }
      return `<button type="button" class="pg-btn pg-arrow" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>←</button>
        ${nums.map((n) => n === "…" ? `<span class="pg-gap">…</span>` : `<button type="button" class="pg-btn ${n === page ? "active" : ""}" data-page="${n}">${n}</button>`).join("")}
        <button type="button" class="pg-btn pg-arrow" data-page="${page + 1}" ${page === pages ? "disabled" : ""}>→</button>
        <span class="pg-info">${A.L(`第 ${page} / ${pages} 页`, `Page ${page} / ${pages}`)}</span>`;
    }

    function renderList() {
      const list = filtered();
      $("#vocabCount").textContent = A.L(list.length + " 个词条", list.length + " terms");
      const body = $("#vocabBody");
      const pager = $("#vocabPager");
      if (!list.length) {
        body.innerHTML = emptyState(A.L("没有匹配的词条", "No matching terms"), A.L("换个关键词或筛选条件试试。", "Try another keyword or filter."));
        pager.innerHTML = "";
        return;
      }
      const per = vocabState.view === "dict" ? 80 : 48;
      const pages = Math.max(1, Math.ceil(list.length / per));
      if (vocabState.page > pages) vocabState.page = pages;
      if (vocabState.page < 1) vocabState.page = 1;
      const page = vocabState.page;
      const chunk = list.slice((page - 1) * per, page * per);

      if (vocabState.view === "dict") {
        const groups = new Map();
        chunk.forEach((t) => {
          const L = (String(t.en || "?").trim()[0] || "#").toUpperCase();
          if (!groups.has(L)) groups.set(L, []);
          groups.get(L).push(t);
        });
        body.innerHTML = `<div class="dict">${Array.from(groups.entries()).map(([L, arr]) => `<section class="dict-sec">
          <div class="dict-letter"><span>${esc(L)}</span><i></i><em>${arr.length}</em></div>
          <div class="dict-rows">${arr.map(htmlDictRow).join("")}</div>
        </section>`).join("")}</div>`;
      } else {
        const byUnit = new Map();
        chunk.forEach((t) => {
          const u = String(t.unit);
          if (!byUnit.has(u)) byUnit.set(u, []);
          byUnit.get(u).push(t);
        });
        const order = units.map((u) => String(u.id)).filter((id) => byUnit.has(id));
        const unitTotals = {};
        list.forEach((t) => { const uu = String(t.unit); unitTotals[uu] = (unitTotals[uu] || 0) + 1; });
        body.innerHTML = order.map((uid) => {
          const u = A.idx.unitById.get(uid) || {};
          const ts = byUnit.get(uid);
          const total = unitTotals[uid] != null ? unitTotals[uid] : ts.length;
          return `<section class="vocab-unit" data-era="${eraOf(uid)}">
            <div class="vu-head">
              <span class="vu-code">${uid === "0" ? "PROLOGUE" : "UNIT " + esc(uid)}</span>
              <h2>${esc(u.title || "")}</h2>
              <span class="vu-zh">${esc(A.unitZhLabel(u))}</span>
              <i class="vu-line"></i>
              <span class="muted small">${A.L(total + " 词", total + " terms")}</span>
            </div>
            <div class="vc-grid">${ts.map(htmlCard).join("")}</div>
          </section>`;
        }).join("");
      }
      pager.innerHTML = pagerHTML(page, pages);
      $$("#vocabPager [data-page]").forEach((b) => b.addEventListener("click", () => {
        const p = Number(b.dataset.page);
        if (!p || p === vocabState.page) return;
        vocabState.page = p;
        renderList();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }));
    }

    function resetPage() { vocabState.page = 1; renderList(); }

    let timer = null;
    searchEl.addEventListener("input", () => { vocabState.q = searchEl.value; clearTimeout(timer); timer = setTimeout(resetPage, 120); });
    unitEl.addEventListener("change", () => { vocabState.unit = unitEl.value; resetPage(); });
    catEl.addEventListener("change", () => { vocabState.cat = catEl.value; resetPage(); });
    mEl.addEventListener("change", () => { vocabState.showMasteredOnly = mEl.checked; resetPage(); });
    $$("#vocabTabs .vocab-tab").forEach((tb) => tb.addEventListener("click", () => {
      vocabState.kind = tb.dataset.kind;
      $$("#vocabTabs .vocab-tab").forEach((x) => x.classList.toggle("active", x === tb));
      resetPage();
    }));
    $$(".view-toggle [data-view]").forEach((vb) => vb.addEventListener("click", () => {
      vocabState.view = vb.dataset.view;
      $$(".view-toggle [data-view]").forEach((x) => x.classList.toggle("active", x === vb));
      resetPage();
    }));
    $("#vocabBody").addEventListener("click", (e) => {
      const b = e.target.closest("[data-open-term]");
      const row = e.target.closest(".vocab-row");
      if (b) { e.stopPropagation(); A.openTermSheet(b.dataset.openTerm); return; }
      if (row) A.openTermSheet(row.dataset.vterm);
    });
    $("#vocabBody").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.classList && e.target.classList.contains("vocab-row")) A.openTermSheet(e.target.dataset.vterm);
    });
    $("#flashBtn").addEventListener("click", () => openFlashcards(filtered()));
    renderList();
  });

  /* -------- 闪卡背单词 -------- */
  let flashFrom = "vocab";
  function openFlashcards(list, startIndex) {
    if (!list || !list.length) { A.toast("没有可背的词条"); return; }
    list = list.slice();
    let i = startIndex || 0, revealed = false;
    const overlay = document.createElement("div");
    overlay.className = "flash-overlay";
    overlay.innerHTML = `<div class="flash-card">
      <div class="flash-top"><span id="fcProgress"></span><span>${A.L("点击卡片翻面 · 空格翻面 · ←/→ 切换", "Click the card to flip · Space to flip · ←/→ to switch")}</span></div>
      <div class="flash-progress"><i id="fcBar"></i></div>
      <div class="flash-main" id="fcMain"></div>
      <div class="flash-actions">
        <button class="btn small" data-fc="prev">← ${A.L("上一个", "Previous")}</button>
        <button class="btn small primary" data-fc="reveal">${A.L("翻面", "Flip")}</button>
        <button class="btn small" data-fc="next">${A.L("下一个", "Next")} →</button>
        <button class="btn small" data-fc="master">${A.L("标记掌握", "Mark mastered")}</button>
        <button class="btn small ghost" data-fc="close">${A.L("关闭", "Close")}</button>
      </div>
    </div>`;
    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";

    const main = $("#fcMain", overlay);
    function draw() {
      const t = list[i];
      $("#fcProgress", overlay).textContent = `${i + 1} / ${list.length} · Unit ${t.unit} · ${catName(t.category)}`;
      $("#fcBar", overlay).style.width = `${((i + 1) / list.length) * 100}%`;
      const mastered = Store.isMastered(t.id);
      if (!revealed) {
        main.innerHTML = `<div class="f-en">${esc(t.en)}</div><div class="f-hint">${A.L("点击卡片查看中文与释义", "Click the card to see the Chinese name and definition")}</div>`;
      } else {
        main.innerHTML = `<div class="f-en" style="font-size:24px">${esc(t.en)}</div>
          ${A.EN() ? "" : `<div class="f-zh">${esc(t.zh || "")}</div>`}
          <div class="f-def">${esc(A.termDefOf(t))}</div>
          <div class="f-hint">${esc((t.topics || []).join(" · "))} · ${mastered ? A.L("已掌握", "mastered") : A.L("未掌握", "not mastered")}</div>`;
      }
    }
    function move(d) { i = (i + d + list.length) % list.length; revealed = false; draw(); }
    function master() {
      const on = Store.toggleMastered(list[i].id);
      A.toast(on ? "已标记掌握" : "已取消掌握");
      draw();
    }
    main.addEventListener("click", () => { revealed = !revealed; draw(); });
    overlay.addEventListener("click", (e) => {
      const b = e.target.closest("[data-fc]");
      if (!b) { if (e.target === overlay) close(); return; }
      const act = b.dataset.fc;
      if (act === "prev") move(-1);
      else if (act === "next") move(1);
      else if (act === "reveal") { revealed = !revealed; draw(); }
      else if (act === "master") master();
      else if (act === "close") close();
    });
    function keyHandler(e) {
      if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "ArrowRight") move(1);
      else if (e.key === " ") { e.preventDefault(); revealed = !revealed; draw(); }
      else if (e.key === "Escape") close();
      else if (e.key.toLowerCase() === "m") master();
    }
    document.addEventListener("keydown", keyHandler);
    function close() {
      document.removeEventListener("keydown", keyHandler);
      overlay.remove();
      document.body.style.overflow = "";
    }
    draw();
  }
  A.openFlashcards = openFlashcards;

  /* ======================================================================
     测试中心
     ====================================================================== */
  const quizBuilder = { mode: "section", units: new Set(), topics: new Set(), count: 10 };
  let quizBuilderBound = false;

  A.route("/quiz", (app) => {
    // 支持从单元/小节页直接进入: #/quiz?unit=1 或 ?topic=1.1
    const params = new URLSearchParams(location.hash.split("?")[1] || "");
    const qpUnit = params.get("unit"), qpTopic = params.get("topic"), qpReview = params.get("review");
    if (qpReview) { renderQuizQuestionDirect(qpReview); return; }
    if (qpUnit) { quizBuilder.mode = "unit"; quizBuilder.units = new Set([qpUnit]); quizBuilder.topics = new Set(); quizBuilder.count = 20; }
    else if (qpTopic) { quizBuilder.mode = "section"; quizBuilder.units = new Set(); quizBuilder.topics = new Set([qpTopic]); quizBuilder.count = 10; }

    const units = A.data.units.slice().sort((a, b) => Number(a.id) - Number(b.id));
    const hist = Store.history();
    const prevSess = Store.session();
    const resumeCard = (() => {
      if (!prevSess || !prevSess.ids || !prevSess.ids.length) return "";
      const answered = Object.keys(prevSess.answers || {}).length;
      const idx = Math.min((prevSess.index || 0) + 1, prevSess.ids.length);
      return `<div class="quiz-resume">
        <div class="qr-info"><b>${A.L("继续上次测试：", "Continue last test: ")}${esc(prevSess.label || "")}</b>
          <span>${A.L(`第 ${idx}/${prevSess.ids.length} 题 · 已答 ${answered} 题`, `Question ${idx}/${prevSess.ids.length} · ${answered} answered`)}${prevSess.at ? " · " + esc(dateStr(prevSess.at)) : ""}</span></div>
        <div class="qr-actions"><button class="btn small primary" id="resumeQuiz">${A.L("继续作答", "Resume")}</button>
          <button class="btn small ghost" id="discardQuiz">${A.L("放弃进度", "Discard")}</button></div>
      </div>`;
    })();
    app.innerHTML = `
      ${breadcrumbs([{ label: "总览", href: "#/home" }, { label: "测试" }])}
      <div class="page-head">
        <div class="eyebrow">Practice</div>
        <h1>测试中心</h1>
        <div class="sub">共 ${A.data.questions.length} 道教材配套选择题。可以按小节、单元、整卷或自定义范围组卷；做错的题会自动进入错题集，并附中英双语解析。</div>
      </div>
      ${resumeCard}
      <div class="quiz-modes">
        ${[["section", "小节小测", "学完一节马上练习", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h7v14H4zM13 5h7v14h-7z"/><path d="M7.5 9h.01M16.5 9h.01"/></svg>'],
          ["unit", "单元测试", "整单元范围随机组卷", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>'],
          ["full", "整体大考", "所有单元混合模拟", '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>'],
          ["custom", "自定义", "自选单元+小节+题数", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>']].map(([k, b, s, ic]) => `
          <button class="mode-btn ${quizBuilder.mode === k ? "active" : ""}" data-mode="${k}">
            <span class="mode-ico">${ic}</span>
            <span class="mode-txt"><b>${b}</b><span>${s}</span></span>
          </button>`).join("")}
      </div>
      <div class="quiz-panel">
        <div class="spread"><h3 id="qpTitle">选择范围</h3><span class="pill" id="qpPool">已选 0 题</span></div>
        <div class="p-hint" id="qpHint"></div>
        <div class="unit-checks" id="unitChecks"></div>
        <div class="quiz-config-row">
          <label>题目数量
            <select id="quizCount">
              <option value="5">5 题</option><option value="10" selected>10 题</option>
              <option value="15">15 题</option><option value="20">20 题</option>
              <option value="30">30 题</option><option value="50">50 题</option>
              <option value="0">全部</option>
            </select>
          </label>
          <span class="small muted" id="countHint"></span>
        </div>
        <div class="quiz-start-row">
          <div class="q-summary" id="qSummary"></div>
          <div class="row">
            <button class="btn ghost small" id="clearSel">清空选择</button>
            <button class="btn primary" id="startQuiz" disabled>开始测试</button>
          </div>
        </div>
      </div>
      <div class="quiz-history">
        <h3>最近记录</h3>
        ${hist.length ? hist.slice(0, 8).map((h) => `<div class="history-row"><span>${esc(h.label || "")} <span class="muted">· ${esc(dateStr(h.at))}</span></span><span class="history-score">${h.correct}/${h.total} · ${h.score}%</span></div>`).join("") : '<div class="muted small">还没有测试记录，先来一组小测吧。</div>'}
      </div>`;

    if ($("#resumeQuiz")) $("#resumeQuiz").addEventListener("click", () => navigate("#/quiz/run"));
    if ($("#discardQuiz")) $("#discardQuiz").addEventListener("click", () => { Store.clearSession(); A.render(); });

    function renderChecks() {
      const box = $("#unitChecks");
      box.innerHTML = units.map((u) => {
        const ts = A.idx.topicsByUnit.get(String(u.id)) || [];
        const unitChecked = quizBuilder.units.has(String(u.id));
        return `<div class="unit-check ${unitChecked || (quizBuilder.mode === "section" && ts.some((t) => quizBuilder.topics.has(t.id))) ? "open" : ""}" data-u="${esc(String(u.id))}">
          <div class="unit-check-head">
            ${quizBuilder.mode !== "section" ? `<input type="checkbox" data-unit-check="${esc(String(u.id))}" ${unitChecked ? "checked" : ""}>` : `<span class="pill">U${esc(String(u.id))}</span>`}
            <b>${String(u.id) === "0" ? "Prologue" : "Unit " + esc(String(u.id))} · ${esc(u.title)}</b>
            <span>${ts.length} 节 · ${(A.idx.qByUnit.get(String(u.id)) || []).length} 题</span>
          </div>
          <div class="topic-checks">
            ${ts.map((t) => {
              const n = (A.idx.qByTopic.get(t.id) || []).length;
              return `<label class="topic-check"><input type="checkbox" data-topic-check="${esc(t.id)}" ${quizBuilder.topics.has(t.id) ? "checked" : ""} ${n === 0 ? "disabled" : ""}> ${esc(t.id)} ${esc(topicTitle(t))} <span class="muted">${n}</span></label>`;
            }).join("")}
          </div>
        </div>`;
      }).join("");
      box.querySelectorAll("[data-unit-check]").forEach((cb) => cb.addEventListener("change", (e) => {
        e.stopPropagation();
        const v = cb.dataset.unitCheck;
        if (cb.checked) quizBuilder.units.add(v); else quizBuilder.units.delete(v);
        updatePool();
      }));
      box.querySelectorAll("[data-topic-check]").forEach((cb) => cb.addEventListener("change", (e) => {
        e.stopPropagation();
        const v = cb.dataset.topicCheck;
        if (cb.checked) quizBuilder.topics.add(v); else quizBuilder.topics.delete(v);
        if (quizBuilder.mode === "unit" || quizBuilder.mode === "full") {
          // 单元模式忽略小节勾选
        }
        updatePool();
      }));
      box.querySelectorAll(".unit-check-head").forEach((hd) => hd.addEventListener("click", (e) => {
        if (e.target.closest("input")) return;
        hd.parentElement.classList.toggle("open");
      }));
    }

    function currentPool() {
      if (quizBuilder.mode === "full") return A.data.questions.slice();
      if (quizBuilder.mode === "unit") {
        let out = [];
        quizBuilder.units.forEach((u) => { out = out.concat(A.idx.qByUnit.get(String(u)) || []); });
        return out;
      }
      if (quizBuilder.mode === "section") {
        let out = [];
        quizBuilder.topics.forEach((tp) => { out = out.concat(A.idx.qByTopic.get(tp) || []); });
        return out;
      }
      // custom: 单元勾选 + 小节勾选
      const seen = new Set(); let out = [];
      quizBuilder.units.forEach((u) => { (A.idx.qByUnit.get(String(u)) || []).forEach((q) => { if (!seen.has(q.id)) { seen.add(q.id); out.push(q); } }); });
      quizBuilder.topics.forEach((tp) => { (A.idx.qByTopic.get(tp) || []).forEach((q) => { if (!seen.has(q.id)) { seen.add(q.id); out.push(q); } }); });
      return out;
    }

    function updatePool() {
      const pool = currentPool();
      $("#qpPool").textContent = A.L(`${pool.length} 题可选`, `${pool.length} questions`);
      const sel = $("#quizCount");
      const wantAll = sel.value === "0";
      // 更新可选题数上限
      const maxOpt = [5, 10, 15, 20, 30, 50].filter((n) => n <= pool.length);
      let opts = `<option value="0">全部（${pool.length} 题）</option>`;
      [5, 10, 15, 20, 30, 50].forEach((n) => { if (n <= pool.length) opts += `<option value="${n}">${n} 题</option>`; });
      const prev = Number(sel.value);
      sel.innerHTML = opts;
      if (maxOpt.includes(prev)) sel.value = String(prev);
      else if (pool.length >= 10) sel.value = String(Math.min(10, pool.length));
      else sel.value = "0";
      $("#startQuiz").disabled = pool.length === 0;
      const n = sel.value === "0" ? pool.length : Math.min(Number(sel.value), pool.length);
      $("#qSummary").innerHTML = pool.length ? `本次测试：<b>${n}</b> 题，从 <b>${pool.length}</b> 题中随机抽取` : "请先选择范围";
      $("#countHint").textContent = pool.length ? `范围共 ${pool.length} 题` : "";
    }

    function refreshModeUI() {
      $$(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === quizBuilder.mode));
      const titles = { section: "选择小节", unit: "选择单元", full: "整体范围", custom: "自定义范围" };
      $("#qpTitle").textContent = titles[quizBuilder.mode];
      $("#qpHint").textContent = {
        section: "勾选一个或多个小节；也可直接点单元标题展开。",
        unit: "勾选要考的单元，整套试卷从这些单元里抽题。",
        full: "范围 = 全部单元。适合考前整套模拟。",
        custom: "可以同时勾选单元和小节，范围取并集。",
      }[quizBuilder.mode];
      if (quizBuilder.mode === "full") { quizBuilder.units = new Set(A.data.units.map((u) => String(u.id))); }
      renderChecks();
      updatePool();
    }

    $$(".mode-btn").forEach((b) => b.addEventListener("click", () => {
      quizBuilder.mode = b.dataset.mode;
      refreshModeUI();
    }));
    $("#quizCount").addEventListener("change", updatePool);
    $("#clearSel").addEventListener("click", () => {
      quizBuilder.units.clear(); quizBuilder.topics.clear();
      refreshModeUI();
    });
    $("#startQuiz").addEventListener("click", () => {
      const pool = currentPool();
      if (!pool.length) return;
      const sel = $("#quizCount").value;
      const n = sel === "0" ? pool.length : Math.min(Number(sel), pool.length);
      const ids = sample(pool.map((q) => q.id), n);
      startQuizSession({
        ids, mode: quizBuilder.mode, label: modeLabel(),
        scope: { units: [...quizBuilder.units], topics: [...quizBuilder.topics] },
      });
    });
    function modeLabel() {
      if (quizBuilder.mode === "full") return "整体大考";
      if (quizBuilder.mode === "unit") return "单元测试 · " + [...quizBuilder.units].map((u) => (u === "0" ? "Prologue" : "Unit " + u)).join(" / ");
      if (quizBuilder.mode === "section") return "小节小测 · " + [...quizBuilder.topics].join(" / ");
      return "自定义测试";
    }

    refreshModeUI();
  });

  function renderQuizQuestionDirect(qid) {
    const q = A.idx.questionById.get(qid);
    if (!q) { $("#app").innerHTML = emptyState("找不到这道题"); return; }
    startQuizSession({ ids: [qid], mode: "review", label: "单题复习", scope: {} });
  }

  /* ======================================================================
     测试进行中
     ====================================================================== */
  function startQuizSession(cfg) {
    const session = {
      ids: cfg.ids, answers: {}, index: 0, mode: cfg.mode, label: cfg.label || "测试",
      scope: cfg.scope || {}, at: Date.now(),
    };
    Store.setSession(session);
    navigate("#/quiz/run");
  }
  A.startQuizSession = startQuizSession;

  A.route("/quiz/run", (app) => {
    let s = Store.session();
    if (!s || !s.ids || !s.ids.length) {
      app.innerHTML = emptyState("没有进行中的测试", "去测试中心组一套卷子吧。", '<div style="margin-top:14px"><a class="btn primary" href="#/quiz">前往测试中心</a></div>');
      return;
    }
    const qs = s.ids.map((id) => A.idx.questionById.get(id)).filter(Boolean);
    if (!qs.length) { app.innerHTML = emptyState("测试数据丢失", "请重新组卷。"); return; }
    s.index = clamp(s.index || 0, 0, qs.length - 1);
    Store.setSession(s);
    draw();

    function draw() {
      s = Store.session();
      const q = qs[s.index];
      const chosen = s.answers[q.id];
      const answeredCount = qs.filter((x) => s.answers[x.id]).length;
      const unitTitle = (u) => String(u) === "0" ? "Prologue" : "Unit " + u;
      app.innerHTML = `
        ${breadcrumbs([{ label: "测试", href: "#/quiz" }, { label: s.label }])}
        <div class="quiz-run-head">
          <div><div class="qr-title">${esc(s.label)}</div>
          <div class="qr-meta">第 ${s.index + 1} / ${qs.length} 题 · 已答 ${answeredCount} 题 · ${esc(unitTitle(q.unit))} · Topic ${esc(q.topic || "")}</div></div>
          <button class="btn small ghost" id="quitQuiz">退出测试</button>
        </div>
        <div class="q-progress"><i style="width:${((s.index + 1) / qs.length) * 100}%"></i></div>
        <div class="q-card">
          <div class="q-no">Question ${s.index + 1}</div>
          ${q.stimulus ? `<div class="q-stimulus">${linkTerms(esc(q.stimulus), { max: 4 })}</div>` : ""}
          ${(q.images || []).map((src) => `<img class="q-image" src="assets/quiz/${esc(src)}" alt="题目图片">`).join("")}
          <div class="q-stem">${linkTerms(esc(q.stem), { max: 4 })}</div>
          <div class="q-options" id="qOptions">
            ${Object.keys(q.options).map((k) => `<div class="q-option ${chosen === k ? "selected" : ""}" data-opt="${esc(k)}">
              <span class="opt-key">${esc(k)}</span>
              <span class="opt-text"><span class="en">${linkTerms(esc(q.options[k]), { max: 2 })}</span></span>
            </div>`).join("")}
          </div>
        </div>
        <div class="q-palette" id="qPalette">
          ${qs.map((x, i) => `<button data-idx="${i}" class="${s.answers[x.id] ? "answered" : ""} ${i === s.index ? "current" : ""}">${i + 1}</button>`).join("")}
        </div>
        <div class="q-run-actions">
          <button class="btn" id="prevQ" ${s.index === 0 ? "disabled" : ""}>← 上一题</button>
          <div class="row">
            <button class="btn ghost small" id="clearAns" ${chosen ? "" : "disabled"}>清除选择</button>
            ${s.index === qs.length - 1
        ? `<button class="btn accent" id="submitQuiz">提交试卷（${answeredCount}/${qs.length}）</button>`
        : `<button class="btn primary" id="nextQ">下一题 →</button>`}
          </div>
        </div>`;

      $$("#qOptions .q-option").forEach((el) => el.addEventListener("click", () => {
        s = Store.session();
        s.answers[q.id] = el.dataset.opt;
        Store.setSession(s);
        draw();
      }));
      $$("#qPalette button").forEach((b) => b.addEventListener("click", () => {
        s = Store.session(); s.index = Number(b.dataset.idx); Store.setSession(s); draw();
      }));
      $("#prevQ") && $("#prevQ").addEventListener("click", () => { s = Store.session(); s.index = Math.max(0, s.index - 1); Store.setSession(s); draw(); });
      $("#nextQ") && $("#nextQ").addEventListener("click", () => { s = Store.session(); s.index = Math.min(qs.length - 1, s.index + 1); Store.setSession(s); draw(); });
      $("#clearAns") && $("#clearAns").addEventListener("click", () => { s = Store.session(); delete s.answers[q.id]; Store.setSession(s); draw(); });
      $("#quitQuiz") && $("#quitQuiz").addEventListener("click", () => {
        Store.setSession(s);
        A.toast(A.L("已保存进度，可在测试中心继续", "Progress saved — continue from the practice center"));
        navigate("#/quiz");
      });
      $("#submitQuiz") && $("#submitQuiz").addEventListener("click", () => submitQuiz());
    }

    function submitQuiz() {
      s = Store.session();
      const unanswered = qs.filter((x) => !s.answers[x.id]);
      if (unanswered.length && !confirm(`还有 ${unanswered.length} 题没做，确定提交吗？`)) return;
      let correct = 0;
      const detail = qs.map((q) => {
        const chosen = s.answers[q.id] || null;
        const ok = chosen === q.answer;
        if (ok) correct++;
        if (!ok) Store.addWrong(q.id, chosen);
        else Store.removeWrong(q.id);
        return { id: q.id, chosen, ok };
      });
      const total = qs.length;
      const result = {
        ids: s.ids, answers: s.answers, label: s.label, mode: s.mode, at: Date.now(),
        correct, total, score: pct(correct, total), detail,
      };
      Store.addHistory({ label: s.label, at: result.at, total, correct, score: result.score });
      Store.set("lastResult", result);
      Store.clearSession();
      updateWrongBadge();
      navigate("#/quiz/result");
    }
  });

  /* ======================================================================
     测试结果
     ====================================================================== */
  A.route("/quiz/result", (app) => {
    const r = Store.get("lastResult", null);
    if (!r) { app.innerHTML = emptyState("还没有测试结果", "先去做一套题吧。", '<div style="margin-top:14px"><a class="btn primary" href="#/quiz">前往测试中心</a></div>'); return; }
    const qs = r.ids.map((id) => A.idx.questionById.get(id)).filter(Boolean);
    const wrongIds = r.detail.filter((d) => !d.ok).map((d) => d.id);
    app.innerHTML = `
      ${breadcrumbs([{ label: "测试", href: "#/quiz" }, { label: "结果" }])}
      <section class="result-hero">
        <div class="result-mark" aria-hidden="true">${r.score >= 80 ? "A" : r.score >= 70 ? "B" : r.score >= 60 ? "C" : "D"}</div>
        <div class="score-ring" style="--p:${r.score}"><b>${r.score}%</b><span>SCORE</span></div>
        <div class="grow">
          <h1>${r.score >= 80 ? "漂亮，继续保持！" : r.score >= 60 ? "不错，还能再稳一点" : "别急，错题就是提分点"}</h1>
          <div class="rh-sub">${esc(r.label)} · ${dateStr(r.at)}</div>
          <div class="result-stats">
            <div><b>${r.correct}</b><span>答对</span></div>
            <div><b>${r.total - r.correct}</b><span>答错</span></div>
            <div><b>${r.total}</b><span>总题数</span></div>
          </div>
        </div>
        <div class="row result-actions">
          <button class="btn solid" id="againSame">再做一次</button>
          ${wrongIds.length ? `<button class="btn" id="retryWrong">只做错题（${wrongIds.length}）</button>` : ""}
          <a class="btn" href="#/quiz">返回测试中心</a>
        </div>
      </section>
      <div class="section-title atlas-sec"><span class="sec-no">REVIEW</span><h2>逐题解析</h2><span class="hint">答对的题目已折叠 · 错题已自动加入错题集</span></div>
      <div class="review-wrap">
      <div class="review-list">
        ${qs.map((q, i) => {
          const d = r.detail[i] || {};
          const qid = q.id;
          return `<article class="review-item ${d.ok ? "ok" : "no"}" id="rev-${esc(qid)}">
            <div class="review-head">
              <span class="r-tag ${d.ok ? "ok" : "no"}">${d.ok ? "✓ 答对" : "✗ 答错"}</span>
              <span class="r-meta">第 ${i + 1} 题 · ${esc(q.unit === "0" ? "Prologue" : "Unit " + q.unit)} · Topic ${esc(q.topic || "")} · 你选 ${esc(d.chosen || "—")} · 正确 ${esc(q.answer)}</span>
            </div>
            ${q.stimulus ? `<div class="review-stim">${linkTerms(esc(q.stimulus), { max: 4 })}</div>` : ""}
            ${(q.images || []).map((src) => `<img class="q-image" src="assets/quiz/${esc(src)}" alt="题目图片">`).join("")}
            <div class="review-stem">${linkTerms(esc(q.stem), { max: 4 })}</div>
            <div class="review-opts">
              ${Object.keys(q.options).map((k) => {
            let cls = "";
            if (k === q.answer) cls = "correct";
            if (k === d.chosen && !d.ok) cls = "wrong";
            return `<div class="review-opt ${cls}"><span class="o-key">${esc(k)}</span><span>${linkTerms(esc(q.options[k]), { max: 2 })}</span></div>`;
          }).join("")}
            </div>
            <div class="review-exp">
              ${A.EN() ? "" : `<div class="exp-block"><span class="exp-label">解析 · 中文</span>${linkTerms(esc(q.explanationZh || ""), { max: 6 })}</div>`}
              <div class="exp-block exp-en"><span class="exp-label">Explanation · English</span>${linkTerms(esc(q.explanationEn || ""), { max: 6 })}</div>
            </div>
          </article>`;
        }).join("")}
      </div>
      <aside class="review-nav" aria-label="题号导航">
        <div class="rn-title">题号导航</div>
        <div class="rn-grid">
          ${qs.map((q, i) => { const d = r.detail[i] || {}; return `<button type="button" class="rn-dot ${d.ok ? "ok" : "no"}" data-rnav="rev-${esc(q.id)}">${i + 1}</button>`; }).join("")}
        </div>
        <div class="rn-legend"><span><i class="ok"></i>答对</span><span><i class="no"></i>答错</span></div>
        <button type="button" class="btn small ghost" id="expandAllReview">全部展开</button>
      </aside>
      </div>`;
    $("#againSame") && $("#againSame").addEventListener("click", () => {
      startQuizSession({ ids: shuffle(r.ids), mode: r.mode, label: r.label + "（重做）", scope: {} });
    });
    $("#retryWrong") && $("#retryWrong").addEventListener("click", () => {
      startQuizSession({ ids: shuffle(wrongIds), mode: "wrong", label: "错题重练（" + wrongIds.length + " 题）", scope: {} });
    });
  });

  /* ======================================================================
     错题集
     ====================================================================== */
  A.route("/wrong", (app) => {
    const wrong = Store.wrongMap();
    const entries = Object.keys(wrong).map((id) => {
      const q = A.idx.questionById.get(id);
      return q ? { q, meta: wrong[id] } : null;
    }).filter(Boolean).sort((a, b) => (b.meta.lastAt || 0) - (a.meta.lastAt || 0));

    app.innerHTML = `
      ${breadcrumbs([{ label: "总览", href: "#/home" }, { label: "错题集" }])}
      <div class="page-head">
        <div class="eyebrow">Mistake Bank</div>
        <h1>错题集</h1>
        <div class="sub">做错的选择题会自动收进这里。可以勾选重做、展开看中英解析，点词条还能继续查背景知识。</div>
      </div>
      <div class="wrong-stats">
        <div class="stat-card"><b>${entries.length}</b><span>待攻克错题</span></div>
        <div class="stat-card"><b>${entries.reduce((s, e) => s + (e.meta.count || 0), 0)}</b><span>累计做错次数</span></div>
        <div class="stat-card"><b>${new Set(entries.map((e) => e.q.topic)).size}</b><span>涉及小节</span></div>
        <div class="stat-card"><b>${new Set(entries.map((e) => String(e.q.unit))).size}</b><span>涉及单元</span></div>
      </div>
      ${entries.length ? `
      <div class="wrong-toolbar">
        <div class="row">
          <label class="small" style="display:flex;align-items:center;gap:7px"><input type="checkbox" id="selAll"> 全选</label>
          <span class="small muted" id="selCount">已选 0 题</span>
        </div>
        <div class="row">
          <button class="btn small" id="reviewSel" disabled>展开解析</button>
          <button class="btn small primary" id="retestSel" disabled>重做选中</button>
          <button class="btn small ghost" id="clearWrong">清空错题集</button>
        </div>
      </div>
      <div id="wrongList">
        ${entries.map(({ q, meta }) => `
          <div class="wrong-row" data-qid="${esc(q.id)}">
            <label style="padding-top:3px"><input type="checkbox" data-sel="${esc(q.id)}"></label>
            <div class="w-main">
              <div class="w-stem">${linkTerms(esc(q.stem), { max: 3 })}</div>
              <div class="w-meta"><span>${esc(q.unit === "0" ? "Prologue" : "Unit " + q.unit)} · Topic ${esc(q.topic || "")}</span><span>编号 ${esc(q.id)}</span><span>最近错于 ${esc(dateStr(meta.lastAt))}</span></div>
              <div class="wrong-detail" hidden>
                ${q.stimulus ? `<div class="review-stim">${linkTerms(esc(q.stimulus), { max: 3 })}</div>` : ""}
                ${(q.images || []).map((src) => `<img class="q-image" src="assets/quiz/${esc(src)}" alt="题目图片">`).join("")}
                <div class="review-opts">
                  ${Object.keys(q.options).map((k) => `<div class="review-opt ${k === q.answer ? "correct" : ""}"><span class="o-key">${esc(k)}</span><span>${linkTerms(esc(q.options[k]), { max: 2 })}</span></div>`).join("")}
                </div>
                <div class="review-exp">
                  ${A.EN() ? "" : `<div class="exp-block"><span class="exp-label">解析 · 中文</span>${linkTerms(esc(q.explanationZh || ""), { max: 6 })}</div>`}
                  <div class="exp-block exp-en"><span class="exp-label">Explanation · English</span>${linkTerms(esc(q.explanationEn || ""), { max: 6 })}</div>
                </div>
              </div>
            </div>
            <div class="w-side">
              <span class="w-count">错 ${meta.count || 1} 次</span>
              <button class="btn small ghost" data-detail="${esc(q.id)}">看解析</button>
              <button class="btn small ghost" data-remove="${esc(q.id)}">移除</button>
            </div>
          </div>`).join("")}
      </div>` : emptyState("错题集是空的", "做错的题会自动出现在这里。", '<div style="margin-top:14px"><a class="btn primary" href="#/quiz">去做题</a></div>')}`;

    if (!entries.length) return;

    const selected = new Set();
    function syncSel() {
      $("#selCount").textContent = `已选 ${selected.size} 题`;
      $("#retestSel").disabled = selected.size === 0;
      $("#reviewSel").disabled = selected.size === 0;
      $$("[data-sel]").forEach((cb) => { cb.checked = selected.has(cb.dataset.sel); });
      $$(".wrong-row").forEach((r) => r.classList.toggle("selected", selected.has(r.dataset.qid)));
    }
    $$("[data-sel]").forEach((cb) => cb.addEventListener("change", () => {
      if (cb.checked) selected.add(cb.dataset.sel); else selected.delete(cb.dataset.sel);
      syncSel();
    }));
    $("#selAll") && $("#selAll").addEventListener("change", (e) => {
      selected.clear();
      if (e.target.checked) entries.forEach(({ q }) => selected.add(q.id));
      syncSel();
    });
    $$("[data-detail]").forEach((b) => b.addEventListener("click", () => {
      const row = b.closest(".wrong-row");
      const d = row.querySelector(".wrong-detail");
      d.hidden = !d.hidden;
      b.textContent = d.hidden ? "看解析" : "收起解析";
    }));
    $$("[data-remove]").forEach((b) => b.addEventListener("click", () => {
      Store.removeWrong(b.dataset.remove);
      updateWrongBadge();
      A.navigate("#/wrong"); A.render();
    }));
    $("#reviewSel") && $("#reviewSel").addEventListener("click", () => {
      $$(".wrong-row").forEach((row) => {
        if (selected.has(row.dataset.qid)) {
          const d = row.querySelector(".wrong-detail");
          d.hidden = false;
          const btn = row.querySelector("[data-detail]");
          if (btn) btn.textContent = "收起解析";
        }
      });
      A.toast(`已展开 ${selected.size} 道题的解析`);
    });
    $("#retestSel") && $("#retestSel").addEventListener("click", () => {
      const ids = shuffle([...selected]);
      startQuizSession({ ids, mode: "wrong", label: `错题重练（${ids.length} 题）`, scope: {} });
    });
    $("#clearWrong") && $("#clearWrong").addEventListener("click", () => {
      if (!confirm("确定清空全部错题吗？此操作不可恢复。")) return;
      Store.clearWrong(); updateWrongBadge(); A.render();
    });
  });

  /* ======================================================================
     路由表初始化提示（boot.js 负责启动）
     ====================================================================== */
})();
