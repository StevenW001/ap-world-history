/* ==========================================================================
   AP History · 轻量访问与使用时长统计
   - 登录用户：按路由 enter / leave + 每 20 秒可见心跳上报，服务端按 Asia/Shanghai
     汇总到「每日访问时间」。
   - 匿名访客：仅在进入页面时用随机 visitorId 的哈希计一次 UV / PV，不记录身份。
   - 不采集输入内容、鼠标轨迹或任何站外信息。
   ========================================================================== */
(function () {
  "use strict";
  const A = window.APP;
  if (!A || !A.Store) return;

  const ENDPOINT = "/api/activity/ping";
  const HEARTBEAT_MS = 20000;
  const VISITOR_KEY = "aph.activity.visitor.v1";

  function currentUser() {
    try { return A.auth && A.auth.getUser ? A.auth.getUser() : null; } catch (_) { return null; }
  }
  function visitorId() {
    let v = A.Store.get(VISITOR_KEY, "");
    if (!v || typeof v !== "string") {
      try {
        v = (window.crypto && crypto.randomUUID)
          ? crypto.randomUUID()
          : "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      } catch (_) {
        v = "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      }
      A.Store.set(VISITOR_KEY, v);
    }
    return v;
  }

  let activeSince = performance.now();
  let lastPath = "";
  let visible = !document.hidden;

  function elapsed() {
    return Math.max(0, (performance.now() - activeSince) / 1000);
  }
  function resetClock() {
    activeSince = performance.now();
  }

  function send(event, path, delta, useBeacon) {
    const user = currentUser();
    if (event !== "enter" && !user) return;
    const body = {
      event,
      path: String(path || A.currentPath || "/").slice(0, 160),
      deltaSeconds: Math.round(Math.max(0, delta || 0)),
    };
    if (!user) body.visitorId = visitorId();
    const payload = JSON.stringify(body);
    try {
      if (useBeacon && navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      }
      fetch(ENDPOINT, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: payload,
      }).catch(() => {});
    } catch (_) {}
  }

  function leaveCurrent(useBeacon) {
    if (!lastPath) return;
    const delta = elapsed();
    resetClock();
    send("leave", lastPath, delta, !!useBeacon);
  }

  // 路由切换：先把上一页停留时长结算到上一页，再记录新页面访问。
  function afterRender(path) {
    const next = String(path || A.currentPath || "/");
    if (next === lastPath) return;
    if (lastPath) leaveCurrent(false);
    lastPath = next;
    resetClock();
    send("enter", next, 0, false);
  }

  function heartbeat() {
    if (!visible || !lastPath || !currentUser()) return;
    const delta = elapsed();
    if (delta < 1) return;
    resetClock();
    send("heartbeat", lastPath, delta, false);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (visible && lastPath) leaveCurrent(true);
      visible = false;
    } else {
      visible = true;
      resetClock();
      // 回到前台后补一条 0 秒心跳，立刻让新访问段／新的一天出现在后台里。
      if (lastPath && currentUser()) send("heartbeat", lastPath, 0, false);
    }
  });

  window.addEventListener("pagehide", () => {
    if (visible && lastPath) leaveCurrent(true);
  });

  // 登录状态变化时以当前时刻为新起点，避免把未登录时在首页停留的时间算进账号。
  window.addEventListener("aph:auth", (ev) => {
    const u = ev && ev.detail && ev.detail.user;
    resetClock();
    if (u) {
      if (lastPath) send("heartbeat", lastPath, 0, false);
    } else {
      lastPath = "";
    }
  });

  let hb = null;
  function startHeartbeat() {
    if (hb) clearInterval(hb);
    hb = setInterval(heartbeat, HEARTBEAT_MS);
  }
  startHeartbeat();
  try { if (document.addEventListener) document.addEventListener("freeze", () => { if (visible && lastPath) leaveCurrent(true); }); } catch (_) {}

  A.activity = {
    afterRender,
    visitorId,
    flush() { heartbeat(); },
    constants: { HEARTBEAT_MS, ENDPOINT },
  };
})();
