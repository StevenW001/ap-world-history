/* ==========================================================================
   AP History · 管理后台（仅 role = admin 可访问）
   - 数据全部来自 /api/admin/overview，不信任前端隐藏。
   - 展示：全站访问、注册账号、每日使用、每个账号每天访问时间、封禁 / 解封。
   ========================================================================== */
(function () {
  "use strict";
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const S = { days: 14, data: null, loading: true, error: "", search: "", user: null, denied: "", acting: false };

  const zone = "Asia/Shanghai";
  const timeFmt = new Intl.DateTimeFormat("zh-CN", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const dateTimeFmt = new Intl.DateTimeFormat("zh-CN", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  function fmtTs(ts) {
    if (!ts) return "—";
    try { return dateTimeFmt.format(new Date(ts * 1000)).replace(/\//g, "-"); } catch (_) { return "—"; }
  }
  function hm(ts) {
    if (!ts) return "—";
    try { return timeFmt.format(new Date(ts * 1000)); } catch (_) { return "—"; }
  }
  function dayLabel(day) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ""));
    return m ? `${m[2]}/${m[3]}` : String(day || "");
  }
  function fmtSec(sec) {
    let n = Math.max(0, Math.round(Number(sec) || 0));
    if (n < 60) return n + " 秒";
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    const s = n % 60;
    if (h > 0) return h + " 小时 " + m + " 分";
    return m + " 分" + (s ? " " + s + " 秒" : "");
  }
  function fmtSecShort(sec) {
    let n = Math.max(0, Math.round(Number(sec) || 0));
    if (n < 60) return n + " 秒";
    if (n < 3600) return Math.round(n / 60) + " 分";
    return (n / 3600).toFixed(1) + " 小时";
  }

  async function api(path, json) {
    const opts = { method: json === undefined ? "GET" : "POST", credentials: "same-origin", cache: "no-store", headers: {} };
    if (json !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(json); }
    let res;
    try { res = await fetch(path, opts); } catch (_) { const e = new Error("NETWORK"); e.status = 0; throw e; }
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data || data.ok === false) {
      const e = new Error((data && data.error) || "HTTP_" + res.status);
      e.status = res.status;
      e.code = (data && data.error) || "HTTP_" + res.status;
      throw e;
    }
    return data;
  }

  function errorText(err) {
    const map = {
      NETWORK: "网络连接失败，请检查网络后重试。",
      AUTH_REQUIRED: "登录状态已过期，请重新登录管理员账号。",
      ADMIN_ONLY: "只有管理员账号可以访问这个页面。",
      FORBIDDEN: "没有权限访问管理后台。",
      CANNOT_BAN_SELF: "不能封禁当前登录的管理员账号。",
      USER_NOT_FOUND: "这个账号已不存在。",
      ALREADY_BANNED: "这个账号已经处于封禁状态。",
      NOT_BANNED: "这个账号目前没有被封禁。",
      INVALID_INPUT: "提交的内容格式不正确。",
      REASON_TOO_LONG: "封禁原因最多 100 个字。",
    };
    return map[(err && (err.code || err.message))] || "操作没有成功，请稍后重试。";
  }

  /* ------------------------------ 拒绝访问 / 错误 ------------------------------ */
  function renderDenied(kind) {
    S.denied = kind;
    S.loading = false;
    const root = $("#adminRoot");
    if (!root) return;
    const isLogin = kind === "login";
    root.innerHTML = `
      <section class="admin-denied">
        <div class="admin-denied-emoji" aria-hidden="true">${isLogin ? "🔐" : "🚫"}</div>
        <div class="eyebrow">${isLogin ? "SIGN IN REQUIRED" : "ADMINS ONLY"}</div>
        <h1>${isLogin ? "请先登录管理员账号" : "这里只对管理员开放"}</h1>
        <p>${isLogin
          ? "管理后台会读取所有账号与访问统计，所以必须先验证你的身份。请用管理员账号登录后再回来。"
          : "当前账号没有管理后台权限。如果你认为这是误判，请确认你登录的是管理员账号 Administrator。"}</p>
        <div class="admin-denied-actions">
          <a class="btn primary" href="index.html#/home">前往登录 / 学习台 →</a>
          <a class="btn ghost" href="index.html">返回主页面</a>
        </div>
      </section>`;
  }

  function renderFatal(err) {
    S.error = errorText(err);
    S.loading = false;
    const root = $("#adminRoot");
    if (!root) return;
    if (!S.data) {
      root.innerHTML = `
        <section class="admin-denied">
          <div class="admin-denied-emoji" aria-hidden="true">📡</div>
          <div class="eyebrow">CONNECTION ERROR</div>
          <h1>管理后台暂时没有加载出来</h1>
          <p>${esc(S.error)}</p>
          <div class="admin-denied-actions"><button type="button" class="btn primary" id="adminRetry">再试一次</button></div>
        </section>`;
      const retry = $("#adminRetry");
      if (retry) retry.addEventListener("click", () => boot());
    }
  }

  /* ------------------------------ 数据加载 ------------------------------ */
  async function boot() {
    S.loading = true;
    S.error = "";
    S.denied = "";
    renderLoading();
    try {
      const me = await api("/api/auth/me");
      if (!me.user) { renderDenied("login"); return; }
      if (me.user.role !== "admin") { renderDenied("forbidden"); return; }
      S.user = me.user;
      await loadOverview({ silent: false });
    } catch (err) {
      if (err.status === 401) renderDenied("login");
      else if (err.status === 403) renderDenied("forbidden");
      else renderFatal(err);
    }
  }

  function renderLoading() {
    const root = $("#adminRoot");
    if (!root) return;
    root.innerHTML = `<div class="admin-loading" role="status"><div class="admin-loading-orb"></div><p>正在整理账号与访问数据…</p></div>`;
  }

  async function loadOverview(opts) {
    const silent = !!(opts && opts.silent);
    if (!silent) { S.loading = !S.data; render(); }
    try {
      const data = await api("/api/admin/overview?days=" + encodeURIComponent(String(S.days)));
      S.data = data;
      S.loading = false;
      S.error = "";
      if (data.viewer && data.viewer.username) S.user = data.viewer;
      render();
      if (!silent) {
        const btn = $("#adminRefresh");
        if (btn) btn.classList.remove("is-loading");
      }
    } catch (err) {
      S.loading = false;
      if (err.status === 401) { renderDenied("login"); return; }
      if (err.status === 403) { renderDenied("forbidden"); return; }
      if (!S.data || !silent) { S.error = errorText(err); render(); }
      else { alert(errorText(err)); }
      const btn = $("#adminRefresh");
      if (btn) btn.classList.remove("is-loading");
    }
  }

  /* ------------------------------ 渲染：概览 ------------------------------ */
  function kpiCardsHTML(d) {
    const s = d.summary;
    const cards = [
      { ico: "👥", accent: "gold", label: "注册账号", value: s.totalUsers, unit: "位", sub: `管理员 ${s.adminUsers} · 今日新增 ${s.newUsersToday} · 已封禁 ${s.bannedUsers}` },
      { ico: "📈", accent: "red", label: "全站访问次数", value: s.totalPageViews.toLocaleString("zh-CN"), unit: "PV", sub: `累计独立访客 ${s.totalUniqueVisitors.toLocaleString("zh-CN")} · 今日 ${s.todayPageViews} PV / ${s.todayUniqueVisitors} UV` },
      { ico: "🟢", accent: "green", label: "今日学习活跃", value: s.todayActiveAccounts, unit: "人", sub: `今日登录用户学习 ${fmtSec(s.todaySeconds)}` },
      { ico: "⏱", accent: "blue", label: "平均每次使用", value: fmtSecShort(s.avgSecondsPerVisit), unit: "", sub: `累计 ${fmtSec(s.totalSeconds)} · 共 ${s.totalVisits} 次访问` },
      { ico: "🗓", accent: "violet", label: `近 ${d.period} 天访问`, value: s.periodPageViews, unit: "PV", sub: `独立访客 ${s.periodUniqueVisitors} · 登录学习 ${fmtSec(s.periodSeconds)}` },
      { ico: "💬", accent: "brown", label: "社区内容", value: s.communityPosts, unit: "帖", sub: `${s.communityComments} 条评论 · 前往社区管理` },
    ];
    return `<section class="admin-kpis" aria-label="关键指标">
      ${cards.map((c) => `
        <div class="admin-kpi is-${c.accent}">
          <div class="admin-kpi-top"><span class="admin-kpi-ico" aria-hidden="true">${c.ico}</span><span class="admin-kpi-label">${esc(c.label)}</span></div>
          <div class="admin-kpi-value">${esc(String(c.value))}${c.unit ? `<small>${esc(c.unit)}</small>` : ""}</div>
          <div class="admin-kpi-sub">${esc(c.sub)}</div>
        </div>`).join("")}
    </section>`;
  }

  function dailySectionHTML(d) {
    const days = d.days || [];
    const maxPv = Math.max(1, ...days.map((x) => x.pageViews));
    const bars = days.map((x) => {
      const h = x.pageViews > 0 ? Math.max(6, Math.round((x.pageViews / maxPv) * 100)) : 2;
      const active = x.day === d.today;
      return `<div class="adm-bar-col${active ? " is-today" : ""}" title="${esc(x.day)} · ${x.pageViews} 次访问 · ${x.activeAccounts} 位学习用户 · ${fmtSec(x.secondsActive)}">
        <div class="adm-bar-track"><i style="height:${h}%"></i></div>
        <span class="adm-bar-val">${x.pageViews || ""}</span>
        <span class="adm-bar-day">${esc(dayLabel(x.day))}</span>
      </div>`;
    }).join("");
    const rows = days.slice().reverse().map((x) => `
      <tr${x.day === d.today ? ' class="is-today"' : ""}>
        <td><b>${esc(x.day)}</b>${x.day === d.today ? ' <span class="adm-today-tag">今天</span>' : ""}</td>
        <td>${x.pageViews}</td>
        <td>${x.uniqueVisitors}</td>
        <td>${x.activeAccounts}</td>
        <td>${x.registeredPageViews}</td>
        <td>${fmtSec(x.secondsActive)}</td>
      </tr>`).join("");
    return `<section class="admin-panel">
      <div class="admin-panel-head">
        <div><div class="eyebrow">TRAFFIC &amp; TIME</div><h2>每日访问与学习时长</h2><p>全站访问次数（PV）按页面真实进入计，不把页面内刷新或心跳重复计数；“登录活跃”仅统计已登录账号的学习使用。</p></div>
        <div class="admin-panel-legend"><span><i class="lg-bar"></i>访问次数</span><span><i class="lg-dot"></i>今天</span></div>
      </div>
      <div class="adm-chart-scroll"><div class="adm-bars" style="min-width:${Math.max(520, days.length * 34)}px">${bars}</div></div>
      <div class="adm-table-wrap">
        <table class="adm-table adm-daily-table">
          <thead><tr><th>日期</th><th>访问次数 (PV)</th><th>独立访客 (UV)</th><th>登录活跃账号</th><th>登录用户浏览页数</th><th>学习使用时长</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="adm-footnote">说明：访问次数自统计功能上线后开始记录；独立访客按浏览器 / 账号去重。登录用户的使用时长来自页面前台心跳，只累计“页面可见且正在使用”的秒数。</p>
    </section>`;
  }

  /* ------------------------------ 渲染：账号与每日明细 ------------------------------ */
  function sessionsText(day) {
    if (!day.sessions || !day.sessions.length) return "—";
    return day.sessions.map((s) => {
      const label = `${hm(s.startedAt)}–${hm(s.lastSeenAt)} <small>(${fmtSecShort(s.secondsActive)})</small>`;
      return `<span class="adm-session">${label}</span>`;
    }).join("");
  }

  function detailRowHTML(u) {
    const rows = u.daily || [];
    return `<tr class="adm-detail-row"><td colspan="9">
      <details class="adm-user-detail">
        <summary><span class="adm-detail-arrow" aria-hidden="true">▸</span> 每日访问明细 <span class="adm-detail-hint">（${rows.length} 天有记录 · 点击展开每一天的访问时段与使用时长）</span></summary>
        ${rows.length ? `
        <div class="adm-detail-wrap">
          <table class="adm-table adm-user-days">
            <thead><tr><th>日期</th><th>访问次数</th><th>浏览页数</th><th>当天使用时长</th><th>访问时段（开始–最后活跃）</th></tr></thead>
            <tbody>${rows.map((day) => `<tr>
              <td><b>${esc(day.day)}</b></td>
              <td>${day.visitCount}</td>
              <td>${day.pageViews}</td>
              <td><b>${fmtSec(day.secondsActive)}</b></td>
              <td class="adm-sessions-cell">${sessionsText(day)}</td>
            </tr>`).join("")}</tbody>
          </table>
        </div>` : `<div class="adm-detail-empty">近 ${S.days} 天还没有该账号的访问记录。登录并浏览页面后，这里会出现每天的访问时段与使用时长。</div>`}
      </details>
    </td></tr>`;
  }

  function userRowsHTML() {
    const data = S.data;
    if (!data) return "";
    const q = S.search.trim().toLowerCase();
    const users = data.users.filter((u) => !q || u.username.toLowerCase().includes(q));
    if (!users.length) return `<tr><td colspan="9"><div class="adm-empty-row">没有找到用户名包含「${esc(S.search.trim())}」的账号。</div></td></tr>`;
    return users.map((u) => {
      const isSelf = u.id === data.viewer.id || u.username === data.viewer.username;
      const role = u.role === "admin" ? '<span class="adm-badge is-admin">管理员</span>' : '<span class="adm-badge">学习者</span>';
      const me = isSelf ? '<span class="adm-badge is-me">当前账号</span>' : "";
      const banned = u.banned ? `<span class="adm-badge is-banned" title="${esc(u.banReason || "")}">已封禁</span>` : '<span class="adm-badge is-ok">正常</span>';
      const banCell = u.banned ? `<div class="adm-ban-reason">${esc(u.banReason || "未填写原因")}</div>` : "";
      const action = isSelf || u.role === "admin"
        ? '<span class="adm-no-action">—</span>'
        : (u.banned
          ? `<button type="button" class="adm-action-btn is-unban" data-adm-ban="${esc(u.id)}" data-banned="1" data-username="${esc(u.username)}">解除封禁</button>`
          : `<button type="button" class="adm-action-btn is-ban" data-adm-ban="${esc(u.id)}" data-banned="0" data-username="${esc(u.username)}">封禁账号</button>`);
      return `<tr class="adm-user-row${u.banned ? " is-banned" : ""}">
        <td><div class="adm-user-cell"><span class="adm-user-avatar${u.role === "admin" ? " is-admin" : ""}" aria-hidden="true">${esc(Array.from(u.username)[0] || "?")}</span><div><div class="adm-username">@${esc(u.username)} ${role} ${me}</div><div class="adm-user-id">ID ${esc(String(u.id).slice(0, 8))}…</div></div></div></td>
        <td><div>${banned}</div>${banCell}</td>
        <td>${fmtTs(u.createdAt)}</td>
        <td>${fmtTs(u.lastLoginAt)}</td>
        <td>${u.lastActiveDay ? esc(u.lastActiveDay) : "—"}</td>
        <td>${u.rangeVisits}</td>
        <td><b>${fmtSec(u.rangeSeconds)}</b></td>
        <td>${u.todaySeconds ? fmtSec(u.todaySeconds) : "—"}</td>
        <td class="adm-actions-cell">${action}</td>
      </tr>${detailRowHTML(u)}`;
    }).join("");
  }

  function usersSectionHTML(d) {
    return `<section class="admin-panel">
      <div class="admin-panel-head admin-users-head">
        <div><div class="eyebrow">ACCOUNTS &amp; DAILY TIME</div><h2>账号列表与每日访问时间</h2><p>每个账号都能展开查看「每天的访问时段 + 使用时长」。管理员后台只看得到账号名与行为统计，看不到也无法还原任何人的密码。</p></div>
        <a class="btn ghost small" href="index.html#/community">前往社区管理帖子 →</a>
      </div>
      <div class="adm-tools">
        <label class="adm-search"><span aria-hidden="true">⌕</span><input type="search" id="adminUserSearch" placeholder="搜索账号名…" value="${esc(S.search)}" autocomplete="off"></label>
        <span class="adm-users-count" id="adminUsersCount"></span>
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table adm-users-table">
          <thead><tr><th>账号</th><th>状态</th><th>注册时间</th><th>最近登录</th><th>最近活跃日</th><th>近 ${d.period} 天访问</th><th>近 ${d.period} 天使用时长</th><th>今日使用</th><th>操作</th></tr></thead>
          <tbody id="adminUsersBody">${userRowsHTML()}</tbody>
        </table>
      </div>
      <div class="adm-legend-box">
        <b>怎么看这些数字？</b>
        <span><i>1</i> 访问次数：一次新的使用会话说算 1 次。离开超过 30 分钟后再回来，算新的一次。</span>
        <span><i>2</i> 使用时长：页面在前台可见且正在使用时，每 20 秒累计一次；切到后台或锁屏不计时。</span>
        <span><i>3</i> 今日、最近 7 / 14 / 30 天全部按北京时间（Asia/Shanghai）的自然日计算；切换上方周期即可查看更早数据。</span>
        <span><i>4</i> 封禁：会立即注销对方全部登录会话，对方无法登录、发帖或评论；管理员可随时解除封禁。管理员账号不能被封禁。</span>
      </div>
    </section>`;
  }

  function dataAreaHTML(d) {
    if (S.loading && !d) return `<div class="admin-loading"><div class="admin-loading-orb"></div><p>正在整理账号与访问数据…</p></div>`;
    if (S.error) return `<div class="admin-error-card"><b>数据没有加载出来</b><p>${esc(S.error)}</p><button type="button" class="btn" id="adminInlineRetry">再试一次</button></div>`;
    if (!d) return "";
    return kpiCardsHTML(d) + dailySectionHTML(d) + usersSectionHTML(d);
  }

  function updateUsersTable() {
    const body = $("#adminUsersBody");
    if (body) body.innerHTML = userRowsHTML();
    const count = $("#adminUsersCount");
    if (count && S.data) {
      const q = S.search.trim();
      count.textContent = q ? `筛选到 ${S.data.users.filter((u) => u.username.toLowerCase().includes(q.toLowerCase())).length} / ${S.data.users.length} 个账号` : `共 ${S.data.users.length} 个账号`;
    }
  }

  function render() {
    const root = $("#adminRoot");
    if (!root) return;
    if (!S.user) { return; }
    const d = S.data;
    root.innerHTML = `
      <div class="admin-page">
        <header class="admin-hero">
          <div class="admin-hero-copy">
            <div class="eyebrow">ADMIN OVERVIEW · 管理后台</div>
            <h1>学习台后台</h1>
            <p>看访问、看活跃、看每个账号每天的学习时间。这里是只属于管理员的小房间。</p>
          </div>
          <div class="admin-hero-side">
            <span class="admin-who"><span class="admin-who-dot"></span>管理员 <b>@${esc(S.user.username)}</b></span>
            <button type="button" class="btn admin-refresh-btn" id="adminRefresh">↻ 刷新数据</button>
          </div>
        </header>
        <div class="admin-period-row">
          <div class="admin-period-group" role="group" aria-label="统计周期">
            ${[7, 14, 30].map((n) => `<button type="button" class="admin-period${S.days === n ? " is-active" : ""}" data-adm-days="${n}" aria-pressed="${S.days === n}">近 ${n} 天</button>`).join("")}
          </div>
          <span class="admin-updated">${d ? `统计周期：近 ${d.period} 天 · 更新于 ${fmtTs(d.generatedAt || Math.floor(Date.now() / 1000))}（北京时间）` : "正在加载…"}</span>
        </div>
        <div id="adminData">${dataAreaHTML(d)}</div>
      </div>`;
    const inp = $("#adminUserSearch");
    if (inp) {
      inp.addEventListener("input", () => { S.search = inp.value; updateUsersTable(); });
    }
    const btn = $("#adminRefresh");
    if (btn) btn.addEventListener("click", () => { btn.classList.add("is-loading"); loadOverview({ silent: true }); });
    const inlineRetry = $("#adminInlineRetry");
    if (inlineRetry) inlineRetry.addEventListener("click", () => loadOverview({ silent: false }));
  }

  /* ------------------------------ 交互：周期切换 / 封禁 / 搜素 / 退出 ------------------------------ */
  async function setPeriod(days) {
    if (![7, 14, 30].includes(days) || days === S.days) return;
    S.days = days;
    S.loading = true;
    S.error = "";
    render();
    try {
      const data = await api("/api/admin/overview?days=" + encodeURIComponent(String(S.days)));
      S.data = data;
      S.loading = false;
      render();
    } catch (err) {
      S.loading = false;
      if (err.status === 401) { renderDenied("login"); return; }
      if (err.status === 403) { renderDenied("forbidden"); return; }
      S.error = errorText(err);
      render();
    }
  }

  async function banUser(userId, username, isUnban, button) {
    let reason = "";
    if (isUnban) {
      if (!window.confirm(`确定解除对 @${username} 的封禁吗？对方将可以重新登录和使用社区。`)) return;
    } else {
      const input = window.prompt(`确定封禁 @${username} 吗？\n\n封禁后：对方会立即退出登录，无法再登录、发帖或评论。\n解封后，对方的账号、帖子和评论会恢复可见。\n\n请输入封禁原因（选填，最多 100 字）：`, "违反社区规范");
      if (input === null) return;
      reason = String(input).trim().slice(0, 100);
    }
    if (S.acting) return;
    S.acting = true;
    if (button) { button.disabled = true; button.textContent = isUnban ? "处理中…" : "封禁中…"; }
    try {
      await api("/api/admin/users/" + encodeURIComponent(userId) + "/ban", isUnban ? { banned: false } : { banned: true, reason });
      S.acting = false;
      await loadOverview({ silent: true });
    } catch (err) {
      S.acting = false;
      if (button) button.disabled = false;
      alert(errorText(err));
      if (err.status === 401) renderDenied("login");
      else if (err.status === 403) renderDenied("forbidden");
    }
  }

  document.addEventListener("click", (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const period = t.closest("[data-adm-days]");
    if (period) { e.preventDefault(); setPeriod(Number(period.dataset.admDays)); return; }
    const ban = t.closest("[data-adm-ban]");
    if (ban) {
      e.preventDefault();
      banUser(ban.dataset.admBan, ban.dataset.username || "该账号", ban.dataset.banned === "1", ban);
      return;
    }
    if (t.closest("#adminLogout")) {
      e.preventDefault();
      api("/api/auth/logout", {}).catch(() => {}).finally(() => { location.href = "index.html"; });
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !S.acting) {
      const details = $$("details.adm-user-detail[open]");
      details.forEach((d) => { d.open = false; });
    }
  });

  boot();
})();
