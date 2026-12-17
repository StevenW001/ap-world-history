/* ==========================================================================
   AP World History 学习台 · 关系图谱（Canvas 力导向网络）
   - 可拖动节点、拖动空白平移、滚轮缩放、点击节点查看人物/事件/帝国关系
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  const { esc, typeLabel, relLabel, EN } = A;
  const T = (zh, en) => (EN() ? en : zh);

  const TYPE_COLOR = {
    person: "#b4522c", event: "#2f5d9e", empire: "#7b4fa0", state: "#4f6fa8",
    place: "#2f7d5c", idea: "#a8802d", organization: "#8a6d3b",
    technology: "#3f7f8f", religion: "#9d5b8e",
  };
  const FALLBACK = "#6b7264";

  function colorOf(type) { return TYPE_COLOR[type] || FALLBACK; }
  function unitOf(n) {
    const m = /^u(\d+)-/.exec(String((n && n.id) || ""));
    return m ? m[1] : "";
  }
  function unitLabel(n) {
    const u = unitOf(n);
    if (u === "") return "";
    return u === "0" ? T("序章", "Prologue") : T("Unit " + u, "Unit " + u);
  }

  function computeDegree(nodes, edges) {
    const deg = new Map(nodes.map((n) => [n.id, 0]));
    edges.forEach((e) => {
      if (deg.has(e.from)) deg.set(e.from, deg.get(e.from) + 1);
      if (deg.has(e.to)) deg.set(e.to, deg.get(e.to) + 1);
    });
    return deg;
  }

  function mount(container, graph, opts) {
    if (!container) return;
    opts = opts || {};
    const data = graph || { nodes: [], edges: [] };
    const nodes = (data.nodes || []).map((n) => Object.assign({}, n));
    const edges = (data.edges || []).map((e) => Object.assign({}, e));
    if (!nodes.length) {
      container.innerHTML = `<div class="graph-empty">${T("这张图谱还没有内容，等词条与关系数据补齐后再来看看。", "This network is still empty — come back after the data is filled in.")}</div>`;
      return;
    }

    const byId = new Map(nodes.map((n) => [n.id, n]));
    const validEdges = edges.filter((e) => byId.has(e.from) && byId.has(e.to));
    const deg = computeDegree(nodes, validEdges);
    const maxDeg = Math.max(1, ...Array.from(deg.values()));

    // 初始位置：圆形 + 轻微抖动，避免完全重叠
    const R = 240;
    nodes.forEach((n, i) => {
      const a = (i / nodes.length) * Math.PI * 2;
      if (n.x == null) n.x = Math.cos(a) * R + (Math.random() - 0.5) * 24;
      if (n.y == null) n.y = Math.sin(a) * R + (Math.random() - 0.5) * 24;
      n.vx = 0; n.vy = 0;
      n.r = 6 + Math.min(9, (deg.get(n.id) || 0) / maxDeg * 9);
    });

    let width = 900, height = 540, dpr = Math.min(2, window.devicePixelRatio || 1);
    const view = { s: 1, ox: 0, oy: 0 };
    let selected = null, hover = null, alpha = 1;
    let raf = null, dragging = null, panning = null, moved = false;

    const shell = document.createElement("div");
    shell.className = "graph-shell";
    const types = Array.from(new Set(nodes.map((n) => n.type))).filter(Boolean);
    shell.innerHTML = `
      <div class="graph-search-wrap">
        <label class="graph-search">
          <span class="gs-ico" aria-hidden="true">⌕</span>
          <input class="graph-search-input" type="search" autocomplete="off" spellcheck="false"
            placeholder="${T("查找人物、事件或概念，查看它的关联…", "Find a person, event or concept and explore its links…")}"
            aria-label="${T("查找关系网络节点", "Search nodes in the relationship network")}" aria-expanded="false">
          <button type="button" class="graph-search-clear" data-g="clear-search" title="${T("清空搜索", "Clear search")}" aria-label="${T("清空搜索", "Clear search")}">×</button>
        </label>
        <div class="graph-suggest" role="listbox" hidden></div>
      </div>
      <div class="graph-toolbar">
        <div class="graph-legend">
          ${types.map((t) => `<span class="gl-item"><i style="background:${nodeColor(t)}"></i>${esc(typeLabel(t))}</span>`).join("")}
        </div>
        <div class="graph-tools">
          <button class="gbtn" data-g="zoomout" title="${T("缩小", "Zoom out")}">−</button>
          <button class="gbtn" data-g="zoomin" title="${T("放大", "Zoom in")}">＋</button>
          <button class="gbtn" data-g="fit" title="${T("适配视图", "Fit view")}">${T("适配", "Fit")}</button>
          <button class="gbtn" data-g="relayout" title="${T("重新布局", "Re-layout")}">${T("重排", "Layout")}</button>
        </div>
      </div>
      <div class="graph-stage">
        <canvas class="graph-canvas"></canvas>
        <div class="graph-side" hidden></div>
        <div class="graph-tip">${T("拖动节点或空白处移动 · 滚轮缩放 · 点击节点查看关系 · 虚线为跨单元关联", "Drag nodes or empty space · scroll to zoom · click a node for relations · dashed lines bridge units")}</div>
      </div>`;
    container.innerHTML = "";
    container.appendChild(shell);
    const stage = shell.querySelector(".graph-stage");
    const canvas = shell.querySelector("canvas");
    const side = shell.querySelector(".graph-side");
    const ctx = canvas.getContext("2d");
    const tip = shell.querySelector(".graph-tip");
    const searchInput = shell.querySelector(".graph-search-input");
    const searchWrap = shell.querySelector(".graph-search-wrap");
    const suggest = shell.querySelector(".graph-suggest");
    const searchClear = shell.querySelector(".graph-search-clear");
    let searchResults = [];
    let searchIndex = -1;
    let searchActive = null;

    function graphCS() {
      // 优先读取所在图谱区域（.graph-section）上的 --g-* 变量；没有则回退到全局主题
      let cs = null;
      try { cs = getComputedStyle(container); } catch (e) {}
      if (!cs || !cs.getPropertyValue("--g-bg").trim()) {
        try { cs = getComputedStyle(document.documentElement); } catch (e) {}
      }
      return cs || getComputedStyle(document.body);
    }
    function colors() {
      const cs = graphCS();
      const gv = (name, fb) => (cs.getPropertyValue(name).trim() || fb);
      return {
        ink: gv("--ink", "#20241f"),
        ink2: gv("--ink-2", "#4b5147"),
        ink3: gv("--ink-3", "#7c8275"),
        line: gv("--line", "#e3dccb"),
        card: gv("--card", "#fffdf7"),
        paper: gv("--paper", "#f8f5ee"),
        accent: gv("--accent", "#a8582a"),
        bg: gv("--g-bg", gv("--paper", "#f8f5ee")),
        edge: gv("--g-edge", gv("--line", "#e3dccb")),
        edgeLabel: gv("--g-edge-label", gv("--ink-3", "#7c8275")),
        label: gv("--g-label", gv("--ink", "#20241f")),
      };
    }
    let C = colors();

    // 节点颜色：优先读 CSS 变量 --g-<type>（改版深色图谱面板用），否则用默认色表
    function nodeColor(type) {
      try {
        const v = graphCS().getPropertyValue("--g-" + type).trim();
        if (v) return v;
      } catch (e) {}
      return colorOf(type);
    }

    function resize() {
      const rect = stage.getBoundingClientRect();
      width = Math.max(320, Math.round(rect.width || 900));
      height = Math.max(300, Math.round(rect.height || 540));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function toScreen(n) { return { x: n.x * view.s + view.ox, y: n.y * view.s + view.oy }; }
    function toGraph(px, py) { return { x: (px - view.ox) / view.s, y: (py - view.oy) / view.s }; }

    /* ---------- 力导向模拟 ---------- */
    function tick(iter) {
      const k = 0.9;
      const rep = 2600;
      // 斥力
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dx = a.x - b.x, dy = a.y - b.y;
          let d2 = dx * dx + dy * dy;
          if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
          if (d2 > 360000) continue;
          const d = Math.sqrt(d2);
          const f = (rep * (a.r + b.r) * 0.06) / d2;
          const fx = (dx / d) * f, fy = (dy / d) * f;
          a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
        }
      }
      // 弹簧
      validEdges.forEach((e) => {
        const a = byId.get(e.from), b = byId.get(e.to);
        let dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const target = (a.r + b.r) * 4.2 + 46;
        const f = (d - target) * 0.012 * k * 6;
        const fx = (dx / d) * f, fy = (dy / d) * f;
        a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
      });
      // 向心 + 阻尼
      nodes.forEach((n) => {
        n.vx += -n.x * 0.0042;
        n.vy += -n.y * 0.0042;
        n.vx *= 0.82; n.vy *= 0.82;
        if (n.fx != null) { n.x = n.fx; n.y = n.fy; n.vx = n.vy = 0; return; }
        n.x += n.vx; n.y += n.vy;
      });
    }

    function run(steps) {
      for (let i = 0; i < steps; i++) tick(i);
    }

    function fit() {
      const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const pad = 60;
      const w = Math.max(1, maxX - minX + pad * 2);
      const h = Math.max(1, maxY - minY + pad * 2);
      const s = Math.min(width / w, height / h, 1.6);
      view.s = s;
      view.ox = width / 2 - ((minX + maxX) / 2) * s;
      view.oy = height / 2 - ((minY + maxY) / 2) * s;
      draw();
    }

    /* ---------- 绘制 ---------- */
    function neighborsOf(id) {
      const set = new Set();
      validEdges.forEach((e) => {
        if (e.from === id) set.add(e.to);
        if (e.to === id) set.add(e.from);
      });
      return set;
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const hi = selected ? neighborsOf(selected.id) : null;
      // At full-network scale, label only the most connected hubs. Showing all
      // 300+ names at once turns the map into overlapping text; selecting or
      // searching reveals the chosen node and every direct neighbour instead.
      const topLabelIds = new Set(
        nodes.slice().sort((a, b) => (deg.get(b.id) || 0) - (deg.get(a.id) || 0)).slice(0, 32).map((n) => n.id)
      );

      // 边
      validEdges.forEach((e) => {
        const a = byId.get(e.from), b = byId.get(e.to);
        const p1 = toScreen(a), p2 = toScreen(b);
        const active = hi && (hi.has(a.id) || hi.has(b.id) || a.id === selected.id || b.id === selected.id);
        const bridge = !!e.bridge;
        ctx.strokeStyle = active ? C.accent : C.edge;
        ctx.globalAlpha = active ? 0.95 : (selected ? 0.10 : (bridge ? 0.55 : 0.42));
        ctx.lineWidth = active ? 2 : (bridge ? 1.35 : 1.05);
        ctx.setLineDash(bridge && !active ? [4, 3] : []);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        // 关系标签：三处——选中邻居高亮 / 小图放大后 / 中等图且选中连通关系
        const showRel = active || (validEdges.length <= 26 && view.s > 0.85 && selected);
        if (showRel && e.rel) {
          const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
          ctx.globalAlpha = active ? 1 : 0.9;
          ctx.font = "600 11px 'Noto Sans SC','Microsoft YaHei',sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = C.bg;
          ctx.strokeText(relLabel(e.rel), mx, my);
          ctx.fillStyle = active ? C.accent : C.edgeLabel;
          ctx.fillText(relLabel(e.rel), mx, my);
        }
        ctx.globalAlpha = 1;
      });
      ctx.setLineDash([]);

      // 节点：选中时把直接关联的邻居与中心点放到最后绘制，避免被其他圆点盖住。
      const orderedNodes = selected
        ? nodes.slice().sort((a, b) => {
            const rank = (x) => (x.id === selected.id ? 2 : (hi && hi.has(x.id) ? 1 : 0));
            return rank(a) - rank(b) || (deg.get(b.id) || 0) - (deg.get(a.id) || 0);
          })
        : nodes;
      const labelBoxes = [];
      orderedNodes.forEach((n) => {
        const p = toScreen(n);
        const r = n.r * Math.max(0.65, Math.min(1.6, view.s));
        const isSel = selected && selected.id === n.id;
        const isHover = hover && hover.id === n.id;
        const inHi = !hi || hi.has(n.id) || (selected && selected.id === n.id);
        ctx.globalAlpha = !selected ? 1 : (inHi ? 1 : 0.22);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + (isSel ? 4 : isHover ? 2 : 0), 0, Math.PI * 2);
        ctx.fillStyle = nodeColor(n.type);
        ctx.fill();
        if (isSel || isHover) {
          ctx.strokeStyle = C.accent;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = C.card;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        const dd = deg.get(n.id) || 0;
        const showLabel = isSel || isHover || (selected
          ? !!(hi && hi.has(n.id))
          : (nodes.length <= 26 || (nodes.length <= 70 && dd >= 4) || topLabelIds.has(n.id) || view.s > 1.05));
        if (showLabel) {
          const label = String(EN() ? (n.en || n.label || "") : (n.label || n.en || ""));
          const fs = isSel || isHover ? 13 : 13;
          ctx.font = `${isSel || isHover ? "700 " : "600 "}${fs}px 'Noto Sans SC','Microsoft YaHei',sans-serif`;
          const tw = ctx.measureText(label).width;
          const box = { x1: p.x - tw / 2 - 3, x2: p.x + tw / 2 + 3, y1: p.y + r + 4, y2: p.y + r + 8 + fs + 2 };
          const collides = labelBoxes.some((b) => box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1);
          if (!collides || isSel || isHover) {
            labelBoxes.push(box);
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.globalAlpha = isSel || isHover ? 1 : Math.min(0.96, 0.78 + (dd / Math.max(6, maxDeg)) * 0.18);
            ctx.lineWidth = 4;
            ctx.strokeStyle = C.bg;
            ctx.strokeText(label, p.x, p.y + r + 6);
            ctx.fillStyle = isSel || isHover ? C.accent : C.label;
            ctx.fillText(label, p.x, p.y + r + 6);
          }
        }
        ctx.globalAlpha = 1;
      });
    }

    /* ---------- 选中面板 ---------- */
    function relationList(n) {
      const items = [];
      validEdges.forEach((e) => {
        if (e.from === n.id) {
          const o = byId.get(e.to);
          if (o) items.push({ dir: "out", other: o, rel: e.rel, note: e.note, bridge: !!e.bridge || unitOf(o) !== unitOf(n) });
        } else if (e.to === n.id) {
          const o = byId.get(e.from);
          if (o) items.push({ dir: "in", other: o, rel: e.rel, note: e.note, bridge: !!e.bridge || unitOf(o) !== unitOf(n) });
        }
      });
      return items;
    }
    function nodeTerm(n) {
      if (n.termId) {
        const t = A.idx.termById.get(n.termId);
        if (t) return t;
      }
      const cands = [];
      if (n.en) {
        cands.push(n.en);
        cands.push(String(n.en).replace(/\s*\([^)]*\)\s*$/, ""));
      }
      if (n.label) {
        cands.push(String(n.label));
        cands.push(String(n.label).replace(/[（(][^）)]*[）)]\s*$/, ""));
      }
      for (const nm of cands) {
        const id = A.nameToTermId.get(String(nm).toLowerCase().trim());
        if (id) return A.idx.termById.get(id);
      }
      return null;
    }
    function selectNode(n) {
      selected = n;
      draw();
      if (!n) { side.hidden = true; return; }
      const term = nodeTerm(n);
      const rels = relationList(n);
      const topicIds = n.topics || [];
      const types = typeLabel(n.type) || "";
      side.innerHTML = `
        <div class="gs-head">
          <span class="gs-type" style="background:${nodeColor(n.type)}">${esc(types)}</span>
          <button class="gs-close" data-g="close" title="${T("关闭", "Close")}">✕</button>
        </div>
        <div class="gs-title">${esc(EN() ? (n.en || n.label || "") : (n.label || ""))}</div>
        ${n.en && n.en !== n.label && !EN() ? `<div class="gs-en">${esc(n.en)}</div>` : ""}
        ${topicIds.length ? `<div class="gs-topics">${T("关联小节：", "Related topics: ")}${topicIds.map((id) => { const t = A.idx.topicById.get(id); return `<a href="#/topic/${encodeURIComponent(id)}" title="${esc(t ? t.title : "")}">${esc(id)}</a>`; }).join(" ")}</div>` : ""}
        ${term ? `<button class="btn small accent" data-term="${esc(term.id)}">${T("查看词条：", "View entry: ")}${esc(term.en)}</button>` : ""}
        <div class="gs-sec"><h5>${T("关系", "Relations")}（${rels.length}）</h5>
          ${rels.length ? `<ul class="gs-rels">${rels.map((r) => `
            <li><span class="gs-rel">${esc(relLabel(r.rel))}</span>
            <span class="gs-arrow">${r.dir === "out" ? "→" : "←"}</span>
            <a href="#" data-gnode="${esc(r.other.id)}">${esc(EN() ? (r.other.en || r.other.label || "") : (r.other.label || r.other.en || ""))}</a>
            ${r.bridge ? `<span class="gs-rel-bridge">${T("跨单元", "cross-unit")}${unitLabel(r.other) ? " · " + esc(unitLabel(r.other)) : ""}</span>` : ""}
            ${r.note ? `<em>${esc(r.note)}</em>` : ""}</li>`).join("")}</ul>`
          : `<div class="muted small">${T("这张图里还没有为它记录关系。", "No relations recorded for it in this network yet.")}</div>`}
        </div>`;
      side.hidden = false;
    }

    /* ---------- 查找：按中文名、英文名或节点 id 搜索，并聚焦查看关联 ---------- */
    function nodeTitle(n) { return esc(EN() ? (n.en || n.label || "") : (n.label || n.en || "")); }
    function nodeSub(n) {
      const first = EN() ? (n.label || "") : (n.en || "");
      const type = typeLabel(n.type) || "";
      return [first, type].filter(Boolean).join(" · ");
    }
    function findNodes(query) {
      const q = String(query || "").trim().toLowerCase();
      if (!q) return [];
      const scored = [];
      nodes.forEach((n) => {
        const label = String(n.label || "").toLowerCase();
        const en = String(n.en || "").toLowerCase();
        const id = String(n.id || "").toLowerCase();
        let score = 0;
        if (label === q || en === q) score = 100;
        else if (label.startsWith(q) || en.startsWith(q) || id.endsWith("-" + q)) score = 72;
        else if (label.includes(q) || en.includes(q)) score = 48;
        else if (id.includes(q)) score = 20;
        if (score > 0) scored.push({ n, score });
      });
      scored.sort((a, b) => b.score - a.score || (deg.get(b.n.id) || 0) - (deg.get(a.n.id) || 0) || String(a.n.label).localeCompare(String(b.n.label), "zh"));
      return scored.slice(0, 8).map((x) => x.n);
    }
    function updateSearchActive() {
      if (!suggest || suggest.hidden) return;
      Array.from(suggest.querySelectorAll("[data-suggest]")).forEach((el, i) => {
        el.classList.toggle("is-active", i === searchIndex);
        el.setAttribute("aria-selected", i === searchIndex ? "true" : "false");
      });
      const act = suggest.querySelector(".is-active");
      if (act && act.scrollIntoView) act.scrollIntoView({ block: "nearest" });
    }
    function closeSuggest() {
      searchResults = [];
      searchIndex = -1;
      if (suggest) { suggest.hidden = true; suggest.innerHTML = ""; }
      if (searchInput) searchInput.setAttribute("aria-expanded", "false");
    }
    function renderSuggest() {
      const q = searchInput ? searchInput.value.trim() : "";
      searchResults = findNodes(q);
      searchIndex = searchResults.length ? 0 : -1;
      if (!q) { closeSuggest(); return; }
      if (!searchResults.length) {
        suggest.innerHTML = `<div class="gs-empty">${T("没有找到匹配的节点，试试更短或更常见的词。", "No matching nodes. Try a shorter or more common keyword.")}</div>`;
      } else {
        suggest.innerHTML = searchResults.map((n, i) => `
          <button type="button" role="option" aria-selected="${i === 0}" class="graph-suggest-item${i === 0 ? " is-active" : ""}" data-suggest="${esc(n.id)}">
            <span class="gsi-dot" style="background:${nodeColor(n.type)}"></span>
            <span class="gsi-text"><b>${nodeTitle(n)}</b><small>${esc(nodeSub(n))}</small></span>
            <span class="gsi-unit">${esc(unitLabel(n))}</span>
          </button>`).join("");
      }
      suggest.hidden = false;
      if (searchInput) searchInput.setAttribute("aria-expanded", "true");
    }
    function focusNode(n) {
      if (!n) return;
      view.s = Math.max(view.s, Math.min(1.08, Math.max(0.78, view.s)));
      view.ox = width / 2 - n.x * view.s;
      view.oy = height / 2 - n.y * view.s;
      draw();
    }
    function openSearchNode(n) {
      if (!n) return;
      searchActive = n;
      if (searchInput) {
        searchInput.value = EN() ? (n.en || n.label || "") : (n.label || n.en || "");
        searchInput.setAttribute("aria-expanded", "false");
      }
      closeSuggest();
      if (searchClear) searchClear.hidden = false;
      focusNode(n);
      selectNode(n);
      // On phones/tablets the details panel stacks below the canvas; bring it
      // into view so “查看他们的关联” actually lands on the relation list.
      try {
        if (window.matchMedia && window.matchMedia("(max-width: 760px)").matches) {
          setTimeout(() => {
            try { side.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
            catch (_) { side.scrollIntoView(false); }
          }, 60);
        }
      } catch (_) {}
    }
    function clearSearch(refocus) {
      if (searchInput) { searchInput.value = ""; searchInput.setAttribute("aria-expanded", "false"); }
      if (searchClear) searchClear.hidden = true;
      searchActive = null;
      closeSuggest();
      selectNode(null);
      fit();
      if (refocus && searchInput) { try { searchInput.focus(); } catch (_) {} }
    }
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        if (searchClear) searchClear.hidden = !searchInput.value;
        renderSuggest();
      });
      searchInput.addEventListener("focus", () => { if (searchInput.value.trim()) renderSuggest(); });
      searchInput.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          if (suggest.hidden) renderSuggest();
          if (!searchResults.length) return;
          e.preventDefault();
          searchIndex = (searchIndex + (e.key === "ArrowDown" ? 1 : -1) + searchResults.length) % searchResults.length;
          updateSearchActive();
        } else if (e.key === "Enter") {
          e.preventDefault();
          if (!suggest.hidden && searchResults.length) {
            openSearchNode(searchResults[searchIndex >= 0 ? searchIndex : 0]);
          } else {
            const found = findNodes(searchInput.value);
            if (found.length) openSearchNode(found[0]);
          }
        } else if (e.key === "Escape") {
          if (!suggest.hidden) { e.preventDefault(); e.stopPropagation(); closeSuggest(); }
          else if (searchInput.value) { e.preventDefault(); e.stopPropagation(); clearSearch(false); }
        }
      });
    }
    if (searchClear) {
      searchClear.hidden = true;
      searchClear.addEventListener("click", (e) => {
        e.preventDefault();
        clearSearch(true);
      });
    }
    document.addEventListener("pointerdown", (e) => {
      if (searchWrap && !searchWrap.contains(e.target)) closeSuggest();
    }, true);

    /* ---------- 交互 ---------- */
    function hitNode(px, py) {
      let best = null, bestD = 1e9;
      nodes.forEach((n) => {
        const p = toScreen(n);
        const r = n.r * Math.max(0.65, Math.min(1.6, view.s)) + 6;
        const d = Math.hypot(px - p.x, py - p.y);
        if (d <= r && d < bestD) { best = n; bestD = d; }
      });
      return best;
    }
    function localPos(ev) {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const p = localPos(ev);
      const n = hitNode(p.x, p.y);
      moved = false;
      if (n) {
        dragging = { node: n, dx: n.x - toGraph(p.x, p.y).x, dy: n.y - toGraph(p.x, p.y).y };
        n.fx = n.x; n.fy = n.y;
        tip.hidden = true;
      } else {
        panning = { x: p.x, y: p.y, ox: view.ox, oy: view.oy };
      }
    });
    canvas.addEventListener("pointermove", (ev) => {
      const p = localPos(ev);
      if (dragging) {
        moved = true;
        const g = toGraph(p.x, p.y);
        dragging.node.fx = g.x + dragging.dx;
        dragging.node.fy = g.y + dragging.dy;
        dragging.node.x = dragging.node.fx;
        dragging.node.y = dragging.node.fy;
        startSim();
      } else if (panning) {
        moved = true;
        view.ox = panning.ox + (p.x - panning.x);
        view.oy = panning.oy + (p.y - panning.y);
        draw();
      } else {
        const n = hitNode(p.x, p.y);
        if (n !== hover) {
          hover = n;
          canvas.style.cursor = n ? "pointer" : "grab";
          draw();
        }
      }
    });
    function endPointer(ev) {
      const p = localPos(ev);
      if (dragging && !moved) {
        selectNode(dragging.node);
      }
      if (dragging) {
        const n = dragging.node;
        n.fx = null; n.fy = null;
        dragging = null;
      }
      panning = null;
    }
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);

    canvas.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const p = localPos(ev);
      const before = toGraph(p.x, p.y);
      const factor = Math.exp(-ev.deltaY * 0.0016);
      view.s = Math.max(0.28, Math.min(3.2, view.s * factor));
      const after = toGraph(p.x, p.y);
      view.ox += (after.x - before.x) * view.s;
      view.oy += (after.y - before.y) * view.s;
      draw();
    }, { passive: false });

    shell.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-g]");
      if (btn) {
        const act = btn.dataset.g;
        if (act === "zoomin") { view.s = Math.min(3.2, view.s * 1.25); draw(); }
        else if (act === "zoomout") { view.s = Math.max(0.28, view.s / 1.25); draw(); }
        else if (act === "fit") fit();
        else if (act === "relayout") { nodes.forEach((n) => { n.fx = n.fy = null; n.x = (Math.random() - 0.5) * 380; n.y = (Math.random() - 0.5) * 380; n.vx = n.vy = 0; }); run(260); fit(); }
        else if (act === "close") selectNode(null);
        return;
      }
      const link = e.target.closest("[data-gnode]");
      if (link) {
        e.preventDefault();
        const n = byId.get(link.dataset.gnode);
        if (n) { selectNode(n); }
        return;
      }
      const sug = e.target.closest("[data-suggest]");
      if (sug) {
        const n = byId.get(sug.dataset.suggest);
        if (n) openSearchNode(n);
        return;
      }
      const termBtn = e.target.closest("[data-term]");
      if (termBtn) {
        // 交给 boot.js 的全局 data-term 处理
      }
    });

    // 主题切换时更新颜色
    const themeObserver = new MutationObserver(() => { C = colors(); draw(); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    let simRaf = null;
    function startSim() {
      if (simRaf) return;
      const step = () => {
        if (!canvas.isConnected) { simRaf = null; return; }
        alpha *= 0.98;
        tick(0);
        draw();
        if (alpha > 0.02 || dragging) { simRaf = requestAnimationFrame(step); }
        else { simRaf = null; alpha = 1; }
      };
      alpha = Math.max(alpha, 0.7);
      simRaf = requestAnimationFrame(step);
    }

    // 初始化
    run(320);
    resize();
    fit();
    window.addEventListener("resize", resize);
    return {
      destroy() { if (simRaf) cancelAnimationFrame(simRaf); window.removeEventListener("resize", resize); themeObserver.disconnect(); },
      fit, redraw: draw,
      select(id) { const n = byId.get(String(id)); if (n) { selectNode(n); return true; } return false; },
      selected() { return selected ? selected.id : null; },
      count() { return { nodes: nodes.length, edges: edges.length }; },
      sideHtml() { return side ? side.innerHTML : ""; },
      search(query) {
        if (!searchInput) return null;
        const q = String(query || "").trim();
        if (searchClear) searchClear.hidden = !q;
        searchInput.value = q;
        const found = findNodes(q);
        if (!found.length) { renderSuggest(); return null; }
        openSearchNode(found[0]);
        return found[0].id;
      },
    };
  }

  A.graph = { mount, TYPE_COLOR, colorOf };
})();
