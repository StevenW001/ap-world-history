/* ==========================================================================
   AP World History 学习台 · 核心（工具/存储/索引/词条链接/路由）
   ========================================================================== */
(function () {
  "use strict";

  /* ---------------- 基础工具 ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const fmt = (n) => (n == null ? "" : String(n));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const sample = (arr, n) => shuffle(arr).slice(0, n);
  const uid = () => Math.random().toString(36).slice(2, 9);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const dateStr = (ts) => {
    const d = new Date(ts);
    const p = (x) => String(x).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const isMobile = () => window.matchMedia("(max-width: 720px)").matches;

  /* ---------------- 存储 ---------------- */
  const KEY = "aph.v1.";  const Store = {
    get(key, dflt) {
      try {
        const raw = localStorage.getItem(KEY + key);
        if (raw == null) return dflt;
        return JSON.parse(raw);
      } catch (e) { return dflt; }
    },
    set(key, val) {
      try { localStorage.setItem(KEY + key, JSON.stringify(val)); } catch (e) {}
    },
    del(key) { try { localStorage.removeItem(KEY + key); } catch (e) {} },
    // 已读小节
    readMap() { return Store.get("read", {}); },
    markRead(topicId, val) {
      const m = Store.readMap();
      if (val === false) delete m[topicId]; else m[topicId] = Date.now();
      Store.set("read", m);
      return m;
    },
    isRead(topicId) { return !!Store.readMap()[topicId]; },
    // 单词掌握
    masteredMap() { return Store.get("mastered", {}); },
    toggleMastered(termId) {
      const m = Store.masteredMap();
      if (m[termId]) delete m[termId]; else m[termId] = Date.now();
      Store.set("mastered", m);
      return !!m[termId];
    },
    isMastered(termId) { return !!Store.masteredMap()[termId]; },
    // 错题
    wrongMap() { return Store.get("wrong", {}); },
    addWrong(qid, choice) {
      const m = Store.wrongMap();
      const rec = m[qid] || { count: 0 };
      rec.count = (rec.count || 0) + 1;
      rec.lastAt = Date.now();
      rec.lastChoice = choice;
      m[qid] = rec;
      Store.set("wrong", m);
      return m;
    },
    removeWrong(qid) {
      const m = Store.wrongMap();
      delete m[qid];
      Store.set("wrong", m);
      return m;
    },
    clearWrong() { Store.set("wrong", {}); },
    wrongCount() { return Object.keys(Store.wrongMap()).length; },
    // 测试历史
    history() { return Store.get("history", []); },
    addHistory(h) {
      const arr = Store.history();
      arr.unshift(h);
      Store.set("history", arr.slice(0, 30));
    },
    // 当前测试会话
    session() { return Store.get("session", null); },
    setSession(s) { Store.set("session", s); },
    clearSession() { Store.del("session"); },
  };

  /* ---------------- 界面主题 ---------------- */
  const THEMES = [
    { id: "paper", name: "纸张", en: "Paper", hint: "温暖米色，默认", dot: "#f1ead8" },
    { id: "dark", name: "暗夜", en: "Midnight", hint: "深色护眼", dot: "#2b3330" },
    { id: "ocean", name: "海蓝", en: "Ocean", hint: "冷调清蓝", dot: "#d6e6ef" },
    { id: "olive", name: "青瓷", en: "Celadon", hint: "低饱和青绿", dot: "#dfe3cf" },
  ];
  function applyTheme(id) {
    const ok = THEMES.some((t) => t.id === id) ? id : "paper";
    document.documentElement.dataset.theme = ok;
    Store.set("theme", ok);
    return ok;
  }
  function currentTheme() {
    return document.documentElement.dataset.theme || Store.get("theme", "paper") || "paper";
  }

  /* ---------------- 语言（中文 / English） ---------------- */
  const LANGS = [
    { id: "zh", name: "中文", en: "Chinese" },
    { id: "en", name: "English", en: "English" },
  ];
  const I18N = (window.I18N_EN || { DICT: {}, RULES: [], UNIT_ZH_EN: {} });
  let LANG = (() => {
    try {
      const qs = new URLSearchParams(location.search || "");
      const q = qs.get("lang");
      if (q === "en" || q === "zh") return q;
      return Store.get("lang", "zh") === "en" ? "en" : "zh";
    } catch (e) { return "zh"; }
  })();
  function lang() { return LANG; }
  const EN = () => LANG === "en";
  function L(zh, en) { return EN() && en ? en : zh; }
  function applyLangDom() {
    document.documentElement.lang = EN() ? "en" : "zh-CN";
    document.documentElement.dataset.lang = LANG;
    const titles = { zh: "AP World History · 世界历史学习台", en: "AP World History · Study Site" };
    try { document.title = titles[LANG]; } catch (e) {}
  }
  function setLang(id) {
    LANG = id === "en" ? "en" : "zh";
    try { Store.set("lang", LANG); } catch (e) {}
    applyLangDom();
    render();
  }
  /* 把界面里的中文文本节点换成英文（仅在英文模式运行） */
  function translateText(raw) {
    if (!raw) return null;
    const lead = raw.match(/^\s*/)[0];
    const tail = raw.match(/\s*$/)[0];
    const core = raw.trim();
    if (!core) return null;
    let out = null;
    if (Object.prototype.hasOwnProperty.call(I18N.DICT, core)) out = I18N.DICT[core];
    if (out == null) {
      for (const [re, repl] of I18N.RULES) {
        const mm = core.match(re);
        if (mm) {
          out = typeof repl === "function" ? repl(mm) : core.replace(re, repl);
          if (out && out !== core) break;
          out = null;
        }
      }
    }
    if (out == null || out === core) return null;
    return lead + out + tail;
  }
  /* 记住被英文替换前的原始文本 / 属性，切回中文时可以无损恢复（尤其是静态顶栏）。 */
  const i18nOrigText = new WeakMap();
  const i18nOrigAttrs = new WeakMap();
  function translateDom(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const attrEls = root.querySelectorAll("[placeholder],[title],[aria-label]");
    if (!EN()) {
      // 从英文切回中文：还原此前翻译过的静态节点。
      for (const node of nodes) {
        if (i18nOrigText.has(node)) node.nodeValue = i18nOrigText.get(node);
      }
      attrEls.forEach((el) => {
        const orig = i18nOrigAttrs.get(el);
        if (!orig) return;
        Object.keys(orig).forEach((attr) => {
          if (el.hasAttribute(attr)) el.setAttribute(attr, orig[attr]);
        });
      });
      return;
    }
    for (const node of nodes) {
      const parent = node.parentElement;
      if (!parent) continue;
      if (parent.closest("textarea,script,style,.term-link .tl-zh,.keep-zh")) continue;
      // 数据内容（英文模式本该是英文）中也可能出现中文补充；只翻译界面词
      const tr = translateText(node.nodeValue);
      if (tr != null) {
        if (!i18nOrigText.has(node)) i18nOrigText.set(node, node.nodeValue);
        node.nodeValue = tr;
      }
    }
    attrEls.forEach((el) => {
      const orig = i18nOrigAttrs.get(el) || {};
      let changed = false;
      ["placeholder", "title", "aria-label"].forEach((attr) => {
        const v = el.getAttribute(attr);
        if (!v) return;
        const tr = translateText(v);
        if (tr != null) {
          if (!Object.prototype.hasOwnProperty.call(orig, attr)) orig[attr] = v;
          el.setAttribute(attr, tr.replace(/^\s+|\s+$/g, ""));
          changed = true;
        }
      });
      if (changed) i18nOrigAttrs.set(el, orig);
    });
  }
  /* 语言相关的数据字段读取 */
  function spiceOf(t, key) {
    if (!t) return "";
    if (EN()) return (t.spiceEn && t.spiceEn[key]) || (t.spice && t.spice[key]) || "";
    return (t.spice && t.spice[key]) || "";
  }
  function detailOf(t, key) {
    if (!t) return [];
    if (EN()) return (t.detailEn && t.detailEn[key]) || [];
    return (t.detail && t.detail[key]) || [];
  }
  function keyPointsOf(t) {
    if (!t) return [];
    if (EN() && t.keyPointsEn && t.keyPointsEn.length) return t.keyPointsEn;
    return t.keyPoints || [];
  }
  function summaryOf(o) {
    if (!o) return "";
    if (EN() && o.summaryEn) return o.summaryEn;
    return o.summary || "";
  }
  function deepOf(t) {
    if (!t) return "";
    if (EN()) return t.deepEn || "";
    return t.deepZh || "";
  }
  function termArticleOf(t) {
    if (!t) return "";
    if (EN()) return t.articleEn || t.enDef || t.article || "";
    return t.article || "";
  }
  function termDefOf(t) {
    if (!t) return "";
    if (EN()) return t.enDef || t.def || "";
    return t.def || "";
  }
  function termNameOf(t) {
    if (!t) return "";
    return EN() ? (t.en || t.zh || "") : (t.zh || t.en || "");
  }
  function unitZhLabel(u) {
    if (EN()) return "";
    return (u && (u.titleZh || I18N.UNIT_ZH_EN[unitTitleZhKey(u.id)])) || "";
  }
  const unitTitleZhKey = (id) => ({
    "0": "前 1200 年的世界", "1": "全球文明画卷", "2": "交换网络", "3": "陆地帝国",
    "4": "跨洋联系", "5": "革命时代", "6": "工业化的后果", "7": "全球冲突",
    "8": "冷战与非殖民化", "9": "全球化",
  }[String(id)] || "");

  /* ---------------- 数据与索引 ---------------- */
  const DATA = window.DATA || {};
  const units = DATA.units || [];
  const topics = DATA.topics || [];
  const terms = DATA.terms || [];
  const questions = DATA.questions || [];

  const unitById = new Map(units.map((u) => [String(u.id), u]));
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const termById = new Map(terms.map((t) => [t.id, t]));
  const questionById = new Map(questions.map((q) => [q.id, q]));

  // 按单元分组 topics
  const topicsByUnit = new Map();
  topics.forEach((t) => {
    if (!topicsByUnit.has(String(t.unit))) topicsByUnit.set(String(t.unit), []);
    topicsByUnit.get(String(t.unit)).push(t);
  });

  // 每个 topic 的词条
  const termsByTopic = new Map();
  terms.forEach((t) => {
    (t.topics || []).forEach((tp) => {
      if (!termsByTopic.has(tp)) termsByTopic.set(tp, []);
      termsByTopic.get(tp).push(t.id);
    });
  });

  // 每个 topic / unit 的题目
  const qByTopic = new Map();
  const qByUnit = new Map();
  questions.forEach((q) => {
    if (q.topic) {
      if (!qByTopic.has(q.topic)) qByTopic.set(q.topic, []);
      qByTopic.get(q.topic).push(q);
    }
    if (q.unit != null) {
      const u = String(q.unit);
      if (!qByUnit.has(u)) qByUnit.set(u, []);
      qByUnit.get(u).push(q);
    }
  });

  const questionCount = (ids) => ids.length;

  /* ---------------- 关系图谱 / 词条分类 ---------------- */
  const graphs = DATA.graphs || {};
  const KIND_ZH = { term: "术语", person: "人物", event: "事件", other: "其他" };
  const KIND_EN = { term: "Term", person: "People", event: "Events", other: "Other" };
  const TYPE_ZH = {
    person: "人物", event: "事件", empire: "帝国", state: "政权", place: "地点",
    idea: "思想", organization: "组织", technology: "技术", religion: "宗教",
  };
  const REL_ZH = {
    "cause": "导致", "effect": "影响", "result": "结果", "part-of": "属于",
    "trade": "贸易", "conflict": "冲突", "alliance": "结盟", "influence": "思想影响",
    "migration": "迁徙", "technology": "技术传播", "religion": "宗教传播", "reform": "改革",
    "continuity": "延续",
  };
  const TYPE_EN = {
    person: "People", event: "Events", empire: "Empires", state: "States", place: "Places",
    idea: "Ideas", organization: "Organizations", technology: "Technology", religion: "Religion",
  };
  const REL_EN = {
    "cause": "caused", "effect": "affected", "result": "resulted in", "part-of": "part of",
    "trade": "traded with", "conflict": "conflict with", "alliance": "allied with", "influence": "influenced",
    "migration": "migration", "technology": "spread technology to", "religion": "spread religion to", "reform": "reformed",
    "continuity": "continued into",
  };
  const kindOf = (t) => (t && t.kind) || "term";
  const kindLabel = (k) => (EN() ? (KIND_EN[k] || k) : (KIND_ZH[k] || k));
  const typeLabel = (k) => (EN() ? (TYPE_EN[k] || k) : (TYPE_ZH[k] || k));
  const relLabel = (k) => (EN() ? (REL_EN[k] || k) : (REL_ZH[k] || k));
  function graphFor(scope, id) {
    if (scope === "all") return graphs.all || { nodes: [], edges: [] };
    if (scope === "unit") return graphs[String(id)] || { nodes: [], edges: [] };
    if (scope === "topic") {
      const t = topicById.get(String(id));
      const g = graphs[String(t ? t.unit : "")] || { nodes: [], edges: [] };
      const nodes = (g.nodes || []).filter((n) => (n.topics || []).indexOf(String(id)) >= 0);
      const ids = new Set(nodes.map((n) => n.id));
      const edges = (g.edges || []).filter((e) => ids.has(e.from) && ids.has(e.to));
      return { nodes, edges };
    }
    return { nodes: [], edges: [] };
  }
  function graphCount(scope, id) {
    const g = graphFor(scope, id);
    return { nodes: (g.nodes || []).length, edges: (g.edges || []).length };
  }

  /* ---------------- 词条自动链接 ---------------- */
  // 构建词条匹配表（按长度倒序，最长优先）
  const termMatchers = [];
  const termByName = new Map();
  terms.forEach((t) => {
    const names = new Set();
    const en = String(t.en || "").trim();
    if (!en) return;
    names.add(en);
    // 去掉括号注释后的名字也作为匹配项（如 "Khmer Empire (Cambodia)" -> "Khmer Empire"）
    const bare = en.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (bare && bare.length >= 3 && bare !== en) names.add(bare);
    // 括号内的缩写/别名（如 "United Nations (UN)" -> "UN"、"North Atlantic Treaty Organization (NATO)"）
    const abbrRe = /\(([^)]{2,24})\)/g;
    let am = null;
    while ((am = abbrRe.exec(en)) !== null) {
      const ab = am[1].trim();
      if (/^[A-Za-z][A-Za-z0-9&.\- ']{1,23}$/.test(ab) && ab.length >= 2) names.add(ab);
    }
    names.forEach((name) => {
      if (!termByName.has(name.toLowerCase())) termByName.set(name.toLowerCase(), t.id);
      termMatchers.push({ name, lower: name.toLowerCase(), id: t.id });
    });
  });
  termMatchers.sort((a, b) => b.name.length - a.name.length);
  // 去重：同名只保留第一个（最长优先已经排序，去重后仍按长度）
  const seenName = new Set();
  const matchList = [];
  termMatchers.forEach((m) => {
    if (seenName.has(m.lower)) return;
    seenName.add(m.lower);
    // 过滤过于通用/过短且全小写的词，避免英文题干被过度链接
    const generic = ["allies", "front", "reform", "recovery", "relief", "inflation", "chief",
      "party", "city-state", "states", "trade", "war", "labor", "power", "empire", "republic"];
    if (generic.includes(m.lower) && m.name === m.lower) return;
    // 允许 2–6 位全大写缩写（UN/NATO/IMF 等）进入自动链接
    if (m.name.length < 3 && !/^[A-Z][A-Z0-9&.\-]{1,5}$/.test(m.name)) return;
    matchList.push(m);
  });

  const linkRegex = new RegExp(
    "(?<![A-Za-z0-9])(?:" +
    matchList.map((m) => m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") +
    ")(?![A-Za-z0-9])", "g"
  );
  const nameToTermId = new Map(matchList.map((m) => [m.lower, m.id]));
  // 中文名 → 词条（仅用于查找/关系图节点关联，不参与正文自动链接）
  terms.forEach((t) => {
    const zh = String(t.zh || "").trim();
    if (!zh || zh.length < 2) return;
    if (!nameToTermId.has(zh)) nameToTermId.set(zh, t.id);
    const bareZh = zh.replace(/[（(][^）)]*[）)]\s*$/, "").trim();
    if (bareZh.length >= 2 && !nameToTermId.has(bareZh)) nameToTermId.set(bareZh, t.id);
  });

  /**
   * 将纯文本中的历史术语转换成可点击链接（文本需先转义）。
   * @param {string} text 已转义文本
   * @param {{max?:number, exclude?:string}} opts
   */
  function linkTerms(text, opts) {
    opts = opts || {};
    const max = opts.max == null ? 6 : opts.max;
    if (!text || !matchList.length || max <= 0) return text;
    let count = 0;
    const excludeId = opts.exclude;
    const src = String(text);
    // 用 exec 循环而不是 replace，才能读到匹配位置：中文正文里常常已经自己带了
    // 中文名（如“缠足（foot binding）”），此时不再重复追加词条的中文提示。
    let out = "";
    let last = 0;
    linkRegex.lastIndex = 0;
    let mm;
    while ((mm = linkRegex.exec(src)) !== null) {
      if (count >= max) break;
      const m = mm[0];
      const offset = mm.index;
      const tid = nameToTermId.get(m.toLowerCase());
      if (!tid || tid === excludeId) continue;
      const t = termById.get(tid);
      if (!t) continue;
      out += src.slice(last, offset);
      last = offset + m.length;
      count++;
      const before = src.slice(Math.max(0, offset - 12), offset);
      const after = src.slice(last, last + 4);
      const dupZh = !!(t.zh && (before.indexOf(t.zh) >= 0 || after.indexOf(t.zh) >= 0));
      const zh = !EN() && t.zh && !dupZh ? `<span class="tl-zh">${esc(t.zh)}</span>` : "";
      out += `<span class="term-link" data-term="${esc(tid)}">${m}${zh}</span>`;
    }
    out += src.slice(last);
    return out;
  }

  /* ---------------- 路由 ---------------- */
  const routes = [];
  function route(pattern, handler) {
    const keys = [];
    const re = new RegExp("^" + pattern.replace(/:([A-Za-z0-9_]+)/g, (_, k) => {
      keys.push(k);
      return "([^/]+)";
    }) + "$");
    routes.push({ re, keys, handler });
  }
  function parseHash() {
    let h = location.hash.replace(/^#/, "");
    if (!h || h === "/") return { path: "/", params: {} };
    if (h[0] !== "/") h = "/" + h;
    return { path: h.split("?")[0], params: {} };
  }
  function navigate(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }
  let currentPath = "";
  function render() {
    const { path } = parseHash();
    // 访问守卫：未登录时，除公共主页面 `/` 以外的路由都会被挡回主页面。
    // routeGuard 由 landing.js 提供；返回 false 表示它已经处理了跳转。
    if (window.APP && typeof window.APP.routeGuard === "function" && window.APP.routeGuard(path) === false) return;
    currentPath = path;
    document.body.classList.toggle("is-landing", path === "/");
    // 管理后台是独立的静态页面（不加载整套 SPA 脚本），从账号菜单的 #/admin 进入时在此跳转。
    // 未登录访问会先被上面的 routeGuard 挡回主页面并打开登录框。
    if (path === "/admin") { window.location.replace("admin.html"); return; }
    let matched = null;
    for (const r of routes) {
      const m = path.match(r.re);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        matched = { handler: r.handler, params };
        break;
      }
    }
    const app = $("#app");
    if (!app) return;
    // 关闭浮层
    closeTermSheet(true);
    const closeBtn = $("#modalOverlay");
    if (closeBtn) closeBtn.hidden = true;
    if (matched) {
      window.scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
      try { matched.handler(app, matched.params); } catch (err) {
        console.error(err);
        app.innerHTML = `<div class="empty"><b>页面出错了</b>${esc(err.message || err)}</div>`;
      }
    } else {
      app.innerHTML = `<div class="empty"><b>页面不存在</b>找不到这个地址。<br><br><a class="btn" href="#/home">回到首页</a></div>`;
    }
    updateActiveNav(path);
    updateWrongBadge();
    translateDom(app);
    translateDom(document.getElementById("topbar") || document.body);
    if (window.APP && typeof window.APP.afterRender === "function") {
      try { window.APP.afterRender(path); } catch (err) { console.error(err); }
    }
  }
  function updateActiveNav(path) {
    const set = (name) => {
      $$(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.nav === name));
    };
    if (path === "/home") set("home");
    else if (path.startsWith("/topic") || path.startsWith("/unit") || path === "/study") set("study");
    else if (path.startsWith("/vocab")) set("vocab");
    else if (path.startsWith("/quiz")) set("quiz");
    else if (path.startsWith("/wrong")) set("wrong");
    else if (path.startsWith("/frq") || path.startsWith("/saq") || path.startsWith("/dbq")) set("frq");
    else if (path.startsWith("/community")) set("community");
  }
  function updateWrongBadge() {
    const el = $("#wrongBadge");
    if (!el) return;
    const n = Store.wrongCount();
    if (n > 0) { el.hidden = false; el.textContent = n > 99 ? "99+" : n; }
    else el.hidden = true;
  }

  /* ---------------- 词条抽屉 ---------------- */
  function openTermSheet(termId, opts) {
    const t = termById.get(termId);
    if (!t) return;
    opts = opts || {};
    const overlay = $("#termOverlay");
    const sheet = $("#termSheet");
    if (!overlay || !sheet) return;
    const catName = { social: L("社会", "Social"), political: L("政治", "Political"), interaction: L("环境互动", "Interaction"), cultural: L("文化", "Cultural"), economic: L("经济", "Economic") };
    const occTopics = (t.topics || []).map((id) => topicById.get(id)).filter(Boolean);
    const related = (t.related || []).map((x) => termByName.get(String(x).toLowerCase())).filter(Boolean);
    const master = Store.isMastered(t.id);
    sheet.innerHTML = `
      <div class="close-row">
        <span class="ts-hint">${L("词条 · Glossary", "Glossary")}</span>
        <button class="term-close" data-close-term aria-label="${L("关闭", "Close")}">✕</button>
      </div>
      <div class="ts-en">${esc(t.en)}</div>
      <div class="ts-zh keep-zh">${EN() ? "" : esc(t.zh || "")}</div>
      <div class="term-head" style="border:0;padding:0;margin:0 0 14px">
        <div class="t-badges" style="margin:0">
          <span class="term-cat ${esc(t.category || "")}">${esc(catName[t.category] || t.category || "")}</span>
          ${t.theme ? `<span class="pill">${esc(t.theme)}</span>` : ""}
          <span class="pill">Unit ${esc(String(t.unit))}</span>
        </div>
      </div>
      <div class="ts-def">${esc(termDefOf(t))}</div>
      <div class="ts-body">${linkTerms(esc(termArticleOf(t)), { exclude: t.id, max: 10 })}</div>
      ${t.enDef && !EN() ? `<div class="ts-en-def">EN: ${linkTerms(esc(t.enDef), { exclude: t.id, max: 4 })}</div>` : ""}
      ${occTopics.length ? `<div class="term-section"><h3>${L("关联小节", "Related topics")}</h3><div class="term-occ">${occTopics.map((tp) => `<a href="#/topic/${encodeURIComponent(tp.id)}" data-close-term><span>${esc(EN() ? tp.title : (tp.titleZh || tp.title))}</span><span class="muted">${esc(tp.id)} · Unit ${esc(String(tp.unit))}</span></a>`).join("")}</div></div>` : ""}
      ${related.length ? `<div class="term-section"><h3>${L("相关词条", "Related terms")}</h3><div class="term-related">${related.map((id) => { const rt = termById.get(id); return rt ? `<span class="term-chip" data-term="${esc(id)}">${esc(rt.en)}</span>` : ""; }).join("")}</div></div>` : ""}
      <div class="ts-actions">
        <button class="btn small ${master ? "" : "primary"}" data-master="${esc(t.id)}">${master ? L("✓ 已掌握（点击取消）", "✓ Mastered (click to undo)") : L("标记为已掌握", "Mark as mastered")}</button>
        <a class="btn small ghost" href="#/term/${encodeURIComponent(t.id)}" data-close-term>${L("打开完整页面", "Open full page")}</a>
      </div>`;
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    translateDom(sheet);
    const closeBtn = $("[data-close-term]", sheet);
    if (closeBtn) closeBtn.focus();
  }
  function closeTermSheet(force) {
    const overlay = $("#termOverlay");
    if (!overlay) return;
    overlay.hidden = true;
    document.body.style.overflow = "";
  }

  /* ---------------- 通用组件 ---------------- */
  function toast(msg) {
    let t = $("#toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  function breadcrumbs(items) {
    return `<div class="crumbs">${items.map((it, i) => {
      const sep = i ? '<span class="sep">›</span>' : "";
      if (it.href) return `${sep}<a href="${it.href}">${esc(it.label)}</a>`;
      return `${sep}<span>${esc(it.label)}</span>`;
    }).join("")}</div>`;
  }

  function emptyState(title, sub, btn) {
    return `<div class="empty"><b>${esc(title)}</b>${esc(sub || "")}${btn || ""}</div>`;
  }

  const SPICE_DEF = [
    { key: "social", en: "Social", zh: "社会", icon: "S" },
    { key: "political", en: "Political", zh: "政治", icon: "P" },
    { key: "interaction", en: "Interaction", zh: "环境互动", icon: "I" },
    { key: "cultural", en: "Cultural", zh: "文化", icon: "C" },
    { key: "economic", en: "Economic", zh: "经济", icon: "E" },
  ];
  const CAT_ZH = { social: "社会", political: "政治", interaction: "环境互动", cultural: "文化", economic: "经济" };

  /* ---------------- 时代色族（改版：一卷五章的装帧配色） ---------------- */
  const ERAS = [
    { id: 0, roman: "序", label: "序章", name: "青铜", years: "before 1200", labelEn: "PROLOGUE", nameEn: "Bronze", units: [0] },
    { id: 1, roman: "Ⅰ", label: "1200–1450", name: "窑青", years: "c. 1200–c. 1450", labelEn: "1200–1450", nameEn: "Kiln Green", units: [1, 2] },
    { id: 2, roman: "Ⅱ", label: "1450–1750", name: "群青", years: "c. 1450–c. 1750", labelEn: "1450–1750", nameEn: "Ultramarine", units: [3, 4] },
    { id: 3, roman: "Ⅲ", label: "1750–1900", name: "赭红", years: "c. 1750–c. 1900", labelEn: "1750–1900", nameEn: "Ochre Red", units: [5, 6] },
    { id: 4, roman: "Ⅳ", label: "1900 以后", name: "紫夜", years: "after 1900", labelEn: "after 1900", nameEn: "Violet Night", units: [7, 8, 9] },
  ];
  function eraOf(unitId) {
    const u = Number(unitId);
    if (!isFinite(u) || u <= 0) return 0;
    if (u <= 2) return 1;
    if (u <= 4) return 2;
    if (u <= 6) return 3;
    return 4;
  }

  /* ---------------- 统计 ---------------- */
  function topicStats(topicId) {
    const t = topicById.get(topicId);
    const termIds = termsByTopic.get(topicId) || [];
    const qs = qByTopic.get(topicId) || [];
    return { termCount: termIds.length, qCount: qs.length, read: Store.isRead(topicId) };
  }
  function unitStats(unitId) {
    const ts = topicsByUnit.get(String(unitId)) || [];
    const read = ts.filter((t) => Store.isRead(t.id)).length;
    const q = (qByUnit.get(String(unitId)) || []).length;
    const termsCount = new Set();
    ts.forEach((t) => (termsByTopic.get(t.id) || []).forEach((id) => termsCount.add(id)));
    return { topics: ts.length, read, q, terms: termsCount.size, pct: pct(read, ts.length) };
  }

  /* ---------------- 应用保存的主题 ---------------- */
  try {
    const qs = new URLSearchParams(location.search || "");
    const qtheme = qs.get("theme");
    applyTheme(qtheme && THEMES.some((t) => t.id === qtheme) ? qtheme : (Store.get("theme", "paper") || "paper"));
  } catch (e) { document.documentElement.dataset.theme = "paper"; }
  try { applyLangDom(); } catch (e) {}

  /* ---------------- 问答（SAQ / DBQ）数据 ---------------- */
  const frq = (window.DATA && window.DATA.frq) || { saq: [], dbq: [], meta: {} };
  const saqById = new Map((frq.saq || []).map((x) => [x.id, x]));
  const dbqById = new Map((frq.dbq || []).map((x) => [x.id, x]));
  const frqByUnit = new Map();
  (frq.saq || []).concat(frq.dbq || []).forEach((x) => {
    const k = String(x.unit);
    if (!frqByUnit.has(k)) frqByUnit.set(k, []);
    frqByUnit.get(k).push(x);
  });

  /* ---------------- 导出 ---------------- */
  window.APP = {
    $, $$, esc, fmt, clamp, shuffle, sample, uid, pct, dateStr, isMobile,
    Store, navigate, route, render, closeTermSheet, openTermSheet,
    toast, breadcrumbs, emptyState, updateWrongBadge,
    SPICE_DEF, CAT_ZH, ERAS, eraOf, THEMES, applyTheme, currentTheme,
    KIND_ZH, KIND_EN, TYPE_ZH, REL_ZH, graphs, graphFor, graphCount,
    LANGS, lang, setLang, L, EN, translateText, translateDom, applyLangDom,
    spiceOf, detailOf, keyPointsOf, summaryOf, deepOf, termArticleOf, termDefOf, termNameOf, unitZhLabel,
    kindOf, kindLabel, typeLabel, relLabel,
    data: { units, topics, terms, questions, frq },
    frq: { saq: frq.saq, dbq: frq.dbq, saqById, dbqById, frqByUnit },
    idx: { unitById, topicById, termById, questionById, topicsByUnit, termsByTopic, qByTopic, qByUnit },
    linkTerms, termByName, nameToTermId,
    stats: { topicStats, unitStats },
    get currentPath() { return currentPath; },
  };
})();
