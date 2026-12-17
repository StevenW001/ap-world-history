/* ==========================================================================
   AP World History 学习台 · SAQ / DBQ 问答训练
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  const { $, $$, esc, Store, breadcrumbs, linkTerms, toast } = A;

  const UNIT_ZH = {
    "0": "前 1200 年的世界", "1": "全球文明画卷", "2": "交换网络", "3": "陆地帝国",
    "4": "跨洋联系", "5": "革命时代", "6": "工业化的后果", "7": "全球冲突",
    "8": "冷战与非殖民化", "9": "全球化",
  };
  const unitLabel = (u) => `Unit ${u}`;
  const unitZh = (u) => UNIT_ZH[String(u)] || "";

  /* ---------------- 文本比较：关键词重合 ---------------- */
  const STOP = new Set(("the a an and or of to in on for from with by as at is are was were be been being " +
    "that this these those their they them it its into during between among about than then also which who " +
    "whom whose what when where why how not no but if because while other others more most less least such " +
    "can could may might must should would will shall do does did done have has had having i you we our us " +
    "one two some any all both each either neither there here very well just only even still yet another").split(" "));

  function stem(w) {
    let x = String(w || "").toLowerCase().replace(/[^a-z0-9'-]/g, "");
    if (x.length > 4) {
      if (/ies$/.test(x)) return x.slice(0, -3) + "y";
      if (/ses$/.test(x) && !/sses$/.test(x)) return x.slice(0, -2);
      if (/s$/.test(x) && !/ss$/.test(x)) return x.slice(0, -1);
      if (/ing$/.test(x) && x.length > 6) return x.slice(0, -3);
      if (/ed$/.test(x) && x.length > 5) return x.slice(0, -2);
    }
    return x;
  }
  function tokens(s) {
    return String(s || "").toLowerCase().replace(/[’‘]/g, "'").split(/[^a-z0-9'-]+/)
      .filter((w) => w && w.length > 1 && !STOP.has(w)).map(stem).filter((w) => w.length > 1);
  }
  function refKeys(answers) {
    const s = new Set();
    (answers || []).forEach((a) => tokens(a).forEach((w) => { if (w.length >= 3) s.add(w); }));
    return s;
  }
  function compare(userText, answers) {
    const keys = refKeys(answers);
    const ut = new Set(tokens(userText));
    const matched = [...keys].filter((k) => ut.has(k));
    const missed = [...keys].filter((k) => !ut.has(k));
    const cov = keys.size ? Math.round((matched.length / keys.size) * 100) : 0;
    // 逐条参考答案命中率
    const per = (answers || []).map((a) => {
      const k = refKeys([a]);
      const hit = [...k].filter((x) => ut.has(x)).length;
      return { text: a, pct: k.size ? Math.round((hit / k.size) * 100) : 0, hit, total: k.size };
    });
    return { cov, matched, missed, per, keys };
  }
  /* 高亮用户答案：命中参考答案关键词的部分标绿 */
  function highlight(text, keys) {
    if (!text) return "";
    let out = "", last = 0;
    const re = /[A-Za-z][A-Za-z'’-]*/g;
    let m;
    while ((m = re.exec(text))) {
      out += esc(text.slice(last, m.index));
      const hit = keys && keys.has(stem(m[0]));
      out += hit ? `<mark class="frq-hit">${esc(m[0])}</mark>` : esc(m[0]);
      last = m.index + m[0].length;
    }
    out += esc(text.slice(last));
    return out;
  }
  const pctColor = (p) => (p >= 70 ? "good" : p >= 40 ? "mid" : "low");
  const chip = (w) => `<span class="kw-chip">${esc(w)}</span>`;

  /* ---------------- 详情页 SAQ ---------------- */
  A.route("/saq/:id", (app, params) => {
    const s = A.frq.saqById.get(params.id);
    if (!s) { app.innerHTML = A.emptyState("找不到这道 SAQ", "可能地址有误。"); return; }
    const ansMap = Store.get("frqAns", {}) || {};
    const saved = ansMap[s.id] || {};
    const st = s.stimulus;
    app.innerHTML = `
      ${breadcrumbs([{ label: "总览", href: "#/home" }, { label: "问答", href: "#/frq" }, { label: A.L("SAQ · " + s.titleZh, "SAQ · " + s.title) }])}
      <div class="page-head frq-head">
        <div class="eyebrow">SHORT ANSWER QUESTION · ${esc(s.year)} ${esc(String(s.set || "").replace("set", "Set "))}</div>
        <h1>${esc(s.title)}</h1>
        ${A.EN() ? "" : `<div class="frq-sub">${esc(s.titleZh)}</div>`}
        <div class="frq-badges">
          <span class="pill">${esc(unitLabel(s.unit))}${A.EN() ? "" : " · " + esc(unitZh(s.unit))}</span>
          <span class="pill">${A.L("SAQ · 3 部分 · 建议 12 分钟", "SAQ · 3 parts · 12 min suggested")}</span>
          <span class="pill">参考答案来自 College Board Scoring Guidelines</span>
        </div>
      </div>
      ${st ? `<div class="frq-stimulus">
        <div class="st-eyebrow">STIMULUS · 材料</div>
        ${st.caption ? `<div class="st-caption">🖼 ${esc(st.caption)}${A.L("（原题为图片材料）", " (the original stimulus was an image)")}</div>` : ""}
        ${st.quote ? `<blockquote class="st-quote">${esc(st.quote)}</blockquote>` : ""}
        ${st.source ? `<div class="st-source">— ${esc(st.source)}</div>` : ""}
      </div>` : `<div class="frq-nostim">本题无材料，直接作答。</div>`}
      <div class="frq-toolbar">
        <span class="hint">用英文作答；提交后会标出你写到的参考答案关键词，其余列为可补充要点。</span>
        <button class="btn small ghost" id="frqClear">清空本题</button>
      </div>
      <div class="frq-parts" id="frqParts">
        ${s.parts.map((p) => `
          <section class="frq-part" data-part="${esc(p.label)}">
            <div class="fp-head"><span class="fp-label">${esc(p.label)}</span><div class="fp-q">${linkTerms(esc(p.text), { max: 8 })}</div></div>
            <textarea class="frq-input" rows="4" data-ans="${esc(p.label)}" placeholder="用英文写下你的回答（一两句话即可）…">${esc(saved[p.label] || "")}</textarea>
            <div class="fp-result" data-result="${esc(p.label)}"></div>
            <details class="fp-ref"><summary>${A.L(`查看参考答案（${p.answers.length} 条 acceptable responses）`, `View acceptable answers (${p.answers.length})`)}</summary>
              <ul>${p.answers.map((a) => `<li>${linkTerms(esc(a), { max: 6 })}</li>`).join("")}</ul>
            </details>
          </section>`).join("")}
      </div>
      <div class="frq-actions">
        <button class="btn primary" id="frqCheck">对照参考答案</button>
        <button class="btn" id="frqSave">保存作答</button>
        <a class="btn ghost" href="#/frq">返回问答列表</a>
      </div>`;

    const collect = () => {
      const o = {};
      $$("#frqParts .frq-input").forEach((t) => { o[t.dataset.ans] = t.value.trim(); });
      return o;
    };
    const save = (silent) => {
      const all = Store.get("frqAns", {}) || {};
      all[s.id] = collect();
      Store.set("frqAns", all);
      const done = Store.get("frqDone", {}) || {};
      if (Object.values(all[s.id]).some((v) => v.length > 3)) done[s.id] = Date.now();
      Store.set("frqDone", done);
      if (!silent) toast("已保存作答");
    };
    $("#frqSave") && $("#frqSave").addEventListener("click", () => save(false));
    $("#frqClear") && $("#frqClear").addEventListener("click", () => {
      if (!confirm("清空本题所有作答？")) return;
      $$("#frqParts .frq-input").forEach((t) => { t.value = ""; });
      save(true);
      $$("#frqParts .fp-result").forEach((d) => { d.innerHTML = ""; });
      toast("已清空");
    });
    $("#frqCheck") && $("#frqCheck").addEventListener("click", () => {
      const answers = collect();
      save(true);
      let total = 0, n = 0;
      s.parts.forEach((p) => {
        const box = $(`[data-result="${p.label}"]`);
        const r = compare(answers[p.label] || "", p.answers);
        total += r.cov; n++;
        box.innerHTML = r.cov === 0 && !(answers[p.label] || "").trim()
          ? `<div class="fr-empty">还没有写这一部分。</div>`
          : `<div class="fr-bar"><i class="fr-fill ${pctColor(r.cov)}" style="width:${r.cov}%"></i><b>${r.cov}%</b><span>关键词覆盖</span></div>
             ${r.matched.length ? `<div class="fr-row"><span class="fr-lab good">写到的要点</span><div class="kw-list">${r.matched.map(chip).join("")}</div></div>` : ""}
             ${r.missed.length ? `<div class="fr-row"><span class="fr-lab low">可补充</span><div class="kw-list">${r.missed.slice(0, 26).map(chip).join("")}${r.missed.length > 26 ? `<span class="kw-more">…共 ${r.missed.length} 个</span>` : ""}</div></div>` : ""}
             ${r.per.some((x) => x.pct > 0) ? `<div class="fr-per">${r.per.map((x) => `<span class="per-pill ${pctColor(x.pct)}" title="${esc(x.text.slice(0, 160))}">${x.pct}%</span>`).join("")}<span class="muted">每条参考答案的覆盖度</span></div>` : ""}`;
        // 在 textarea 下方给出一份高亮版本
        const hi = $(`[data-hi="${p.label}"]`);
        if (hi) hi.innerHTML = highlight(answers[p.label] || "", r.keys);
      });
      toast(`已对照：平均关键词覆盖 ${Math.round(total / n)}%`);
    });
    // 高亮层：为每个部分准备
    $$("#frqParts .fp-result").forEach((d) => {
      const lab = d.dataset.result;
      const h = document.createElement("div");
      h.className = "frq-hl";
      h.dataset.hi = lab;
      d.parentNode.insertBefore(h, d.nextSibling);
    });
  });

  /* ---------------- 详情页 DBQ ---------------- */
  A.route("/dbq/:id", (app, params) => {
    const b = A.frq.dbqById.get(params.id);
    if (!b) { app.innerHTML = A.emptyState("找不到这道 DBQ", "可能地址有误。"); return; }
    const ansMap = Store.get("frqAns", {}) || {};
    const saved = ansMap[b.id] || { essay: "" };
    const rub = b.rubric || {};
    app.innerHTML = `
      ${breadcrumbs([{ label: "总览", href: "#/home" }, { label: "问答", href: "#/frq" }, { label: A.L("DBQ · " + b.titleZh, "DBQ · " + b.title) }])}
      <div class="page-head frq-head">
        <div class="eyebrow">DOCUMENT-BASED QUESTION · ${esc(b.year)} ${esc(String(b.set || "").replace("set", "Set "))}</div>
        <h1>${esc(b.title)}</h1>
        ${A.EN() ? "" : `<div class="frq-sub">${esc(b.titleZh)}</div>`}
        <div class="frq-badges">
          <span class="pill">${esc(unitLabel(b.unit))}${A.EN() ? "" : " · " + esc(unitZh(b.unit))}</span>
          <span class="pill">${A.L(`DBQ · ${b.docs.length} 份材料 · 建议 60 分钟`, `DBQ · ${b.docs.length} documents · 60 min suggested`)}</span>
          <span class="pill">评分要点来自 College Board Scoring Guidelines</span>
        </div>
      </div>
      <div class="frq-prompt">
        <div class="st-eyebrow">PROMPT · 题目</div>
        <p>${linkTerms(esc(b.prompt), { max: 10 })}</p>
        <div class="st-source">用英文写一篇包含论点（thesis）、情境化（contextualization）、材料引用与论证的短文。</div>
      </div>
      <div class="frq-toolbar">
        <span class="hint">建议：明确论点 → 交代历史背景 → 至少引用 6 份材料 → 说明材料如何支持论点。</span>
        <button class="btn small ghost" id="frqClear">清空作文</button>
      </div>
      <section class="dbq-docs">
        <div class="section-title"><h2>材料 Documents</h2><span class="hint">点击展开原文</span></div>
        ${b.docs.map((d) => `<details class="doc-item">
          <summary><span class="doc-num">Document ${d.num}</span><span class="doc-src">${esc(d.source || "")}</span></summary>
          <blockquote>${esc(d.text)}</blockquote>
        </details>`).join("")}
      </section>
      <section class="frq-part dbq-essay">
        <div class="fp-head"><span class="fp-label">DBQ</span><div class="fp-q">${esc(b.prompt)}</div></div>
        <textarea class="frq-input" id="dbqInput" rows="14" placeholder="用英文写你的 DBQ 文章…">${esc(saved.essay || "")}</textarea>
        <div class="fp-result" id="dbqResult"></div>
        <div class="frq-hl" id="dbqHi"></div>
      </section>
      <div class="frq-actions">
        <button class="btn primary" id="frqCheck">对照评分要点</button>
        <button class="btn" id="frqSave">保存作文</button>
        <a class="btn ghost" href="#/frq">返回问答列表</a>
      </div>`;

    const cur = () => ($("#dbqInput") ? $("#dbqInput").value.trim() : "");
    const save = (silent) => {
      const all = Store.get("frqAns", {}) || {};
      all[b.id] = { essay: cur() };
      Store.set("frqAns", all);
      const done = Store.get("frqDone", {}) || {};
      if (cur().length > 10) done[b.id] = Date.now();
      Store.set("frqDone", done);
      if (!silent) toast("已保存作文");
    };
    $("#frqSave") && $("#frqSave").addEventListener("click", () => save(false));
    $("#frqClear") && $("#frqClear").addEventListener("click", () => {
      if (!confirm("清空这篇作文？")) return;
      $("#dbqInput").value = ""; save(true); $("#dbqResult").innerHTML = ""; $("#dbqHi").innerHTML = "";
    });
    $("#frqCheck") && $("#frqCheck").addEventListener("click", () => {
      const text = cur();
      save(true);
      const groups = [["thesis", A.L("论点 Thesis", "Thesis")], ["context", A.L("情境化 Contextualization", "Contextualization")], ["evidence", A.L("材料证据 Evidence", "Evidence")], ["describing", A.L("材料理解 Describing", "Describing documents")]];
      const docNums = new Set();
      (text.match(/(?:document|doc\.?)\s*([1-7])/gi) || []).forEach((x) => { const m = x.match(/([1-7])/); if (m) docNums.add(m[1]); });
      let totalCov = 0, k = 0;
      const blocks = groups.filter(([key]) => (rub[key] || []).length).map(([key, label]) => {
        const r = compare(text, rub[key]);
        totalCov += r.cov; k++;
        return `<div class="rub-group">
          <div class="rub-head"><b>${esc(label)}</b><span class="rub-cov ${pctColor(r.cov)}">${r.cov}%</span></div>
          <div class="fr-bar"><i class="fr-fill ${pctColor(r.cov)}" style="width:${r.cov}%"></i></div>
          ${r.matched.length ? `<div class="fr-row"><span class="fr-lab good">写到</span><div class="kw-list">${r.matched.slice(0, 20).map(chip).join("")}</div></div>` : ""}
          ${r.missed.length ? `<div class="fr-row"><span class="fr-lab low">可补充</span><div class="kw-list">${r.missed.slice(0, 18).map(chip).join("")}</div></div>` : ""}
          <details class="fp-ref"><summary>查看评分要点示例（${rub[key].length} 条）</summary><ul>${rub[key].map((x) => `<li>${linkTerms(esc(x), { max: 4 })}</li>`).join("")}</ul></details>
        </div>`;
      }).join("");
      const docBadge = `<div class="rub-group"><div class="rub-head"><b>引用材料 Documents cited</b><span class="rub-cov ${docNums.size >= 6 ? "good" : docNums.size >= 3 ? "mid" : "low"}">${docNums.size}/7</span></div>
        <div class="kw-list">${b.docs.map((d) => `<span class="kw-chip ${docNums.has(String(d.num)) ? "hit" : ""}">Doc ${d.num}</span>`).join("")}</div>
        <div class="muted">AP 评分要求：至少有效使用 6 份材料。文中用 “Doc 1”“Document 2” 这样的编号即可被统计。</div></div>`;
      $("#dbqResult").innerHTML = blocks + docBadge;
      $("#dbqHi").innerHTML = highlight(text, refKeys(Object.values(rub).flat()));
      toast(`已对照：评分要点平均覆盖 ${Math.round(totalCov / Math.max(1, k))}%，引用材料 ${docNums.size}/7`);
    });
  });

  /* ---------------- 列表页 ---------------- */
  let frqTab = "saq";
  let frqUnit = "all";
  function card(x) {
    const done = (Store.get("frqDone", {}) || {})[x.id];
    const kind = x.parts ? "SAQ" : "DBQ";
    return `<a class="frq-card ${done ? "done" : ""}" href="#${x.parts ? "/saq/" : "/dbq/"}${encodeURIComponent(x.id)}">
      <div class="fc-top"><span class="fc-kind ${kind.toLowerCase()}">${kind}</span><span class="fc-meta">${esc(x.year)} · ${esc(String(x.set || "").replace("set", "Set "))}</span>${done ? '<span class="fc-done">✓ 已作答</span>' : ""}</div>
      <div class="fc-title">${esc(x.title)}</div>
      ${A.EN() ? "" : `<div class="fc-zh">${esc(x.titleZh)}</div>`}
      <div class="fc-foot"><span class="pill">Unit ${esc(x.unit)}${A.EN() ? "" : " · " + esc(unitZh(x.unit))}</span><span class="fc-link">开始作答 →</span></div>
    </a>`;
  }
  A.route("/frq", (app) => {
    const units = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
    const list = frqTab === "saq" ? A.frq.saq : A.frq.dbq;
    const filtered = frqUnit === "all" ? list : list.filter((x) => String(x.unit) === frqUnit);
    const doneMap = Store.get("frqDone", {}) || {};
    const doneCount = list.filter((x) => doneMap[x.id]).length;
    app.innerHTML = `
      ${breadcrumbs([{ label: "总览", href: "#/home" }, { label: "问答" }])}
      <div class="page-head">
        <div class="eyebrow">SAQ &amp; DBQ</div>
        <h1>问答训练</h1>
        <p class="lead">按单元练习 AP 自由作答题：SAQ 简答题（3 部分）与 DBQ 材料题（7 份材料）。用英文作答后提交，系统会标出你写到的参考答案要点，并列出可补充的关键词，方便自己对照。</p>
        <div class="frq-badges">
          <span class="pill">${A.L(`SAQ ${A.frq.saq.length} 题`, `SAQ ${A.frq.saq.length}`)}</span>
          <span class="pill">${A.L(`DBQ ${A.frq.dbq.length} 题`, `DBQ ${A.frq.dbq.length}`)}</span>
          <span class="pill">${A.L(`已作答 ${Object.keys(doneMap).length} 题`, `${Object.keys(doneMap).length} answered`)}</span>
        </div>
      </div>
      <div class="frq-tabs" id="frqTabs">
        <button class="vocab-tab ${frqTab === "saq" ? "active" : ""}" data-frq-tab="saq">SAQ 简答 <small>${A.frq.saq.length}</small></button>
        <button class="vocab-tab ${frqTab === "dbq" ? "active" : ""}" data-frq-tab="dbq">DBQ 材料题 <small>${A.frq.dbq.length}</small></button>
      </div>
      <div class="unit-chips" id="frqUnits">
        <button class="chip ${frqUnit === "all" ? "active" : ""}" data-frq-unit="all">全部单元 <small>${list.length}</small></button>
        ${units.map((u) => `<button class="chip ${frqUnit === u ? "active" : ""}" data-frq-unit="${u}">Unit ${u} <small>· ${list.filter((x) => String(x.unit) === u).length}</small></button>`).join("")}
      </div>
      <div class="frq-grid" id="frqGrid">
        ${filtered.length ? filtered.map(card).join("") : A.emptyState("这个单元还没有题目", "换一个单元试试。")}
      </div>
      <div class="frq-note">评分要点来自 College Board 官方 Scoring Guidelines（acceptable responses 与 rubric 示例）。关键词覆盖只是自检提示，不等同于官方评分。</div>`;

    $$("[data-frq-tab]").forEach((b) => b.addEventListener("click", () => { frqTab = b.dataset.frqTab; A.render(); }));
    $$("[data-frq-unit]").forEach((b) => b.addEventListener("click", () => { frqUnit = b.dataset.frqUnit; A.render(); }));
  });
})();
