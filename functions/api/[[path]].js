import {
  USERNAME_RE,
  SECRET_RE,
  normalizeUsername,
  createPasswordRecord,
  verifyPasswordRecord,
  dummyPasswordWork,
  sha256Hex,
  randomToken,
  publicUser,
} from "../_lib/crypto.js";

/**
 * Cloudflare Pages Functions API for AP History accounts.
 *
 * Routes under /api:
 *   GET  /api/health          liveness + D1 check
 *   GET  /api/auth/me         current session/user (never cached)
 *   POST /api/auth/register   create account after agreement was read
 *   POST /api/auth/login      sign in; may first answer requiresAgreement
 *   POST /api/auth/logout     revoke current session
 *   POST /api/activity/ping   page views + per-account active time heartbeat
 *   GET  /api/community/posts community feed (no deleted posts)
 *   POST /api/community/posts create a post (anonymous or real-name zone)
 *   POST /api/community/comments create a comment
 *   POST /api/community/delete delete a post/comment (own content or admin)
 *   GET  /api/admin/overview  administrator statistics + accounts + daily time
 *   POST /api/admin/users/:id/ban ban / unban an account (admin only)
 *
 * Sessions are opaque random tokens. Only a SHA-256 digest of a session token
 * is kept in D1, and the cookie is HttpOnly + SameSite=Lax (Secure on HTTPS).
 */

const CURRENT_AGREEMENT_VERSION = 1;
const SESSION_COOKIE = "aph_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const MAX_BODY_BYTES = 8192;
const DAY_OFFSET_SECONDS = 8 * 3600; // All daily buckets use Asia/Shanghai (UTC+8).
const VISIT_GAP_SECONDS = 30 * 60;
const MAX_TRACK_DELTA_SECONDS = 90;
const COMMUNITY_LIMITS = {
  postPerUser: { max: 8, windowSec: 600 },
  commentPerUser: { max: 40, windowSec: 600 },
};
const COMMUNITY_TEXT_LIMITS = { title: 60, content: 1000, comment: 400, reason: 100 };

const LIMITS = {
  registerPerIp: { max: 15, windowSec: 3600 },
  loginPerUser: { max: 10, windowSec: 900 },
  loginPerIp: { max: 60, windowSec: 900 },
};

const encoder = new TextEncoder();

class ApiError extends Error {
  constructor(status, code, headers = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  for (const [name, value] of Object.entries(extraHeaders)) headers.set(name, value);
  return new Response(JSON.stringify(data), { status, headers });
}

function fail(code, status, headers = {}) {
  return json({ ok: false, error: code }, status, headers);
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch (_) {
    return false;
  }
}

async function readJson(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE");
  }
  const text = await request.text();
  if (encoder.encode(text).byteLength > MAX_BODY_BYTES) throw new ApiError(413, "PAYLOAD_TOO_LARGE");
  let data;
  try {
    data = JSON.parse(text);
  } catch (_) {
    throw new ApiError(400, "INVALID_JSON");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ApiError(400, "INVALID_JSON");
  return data;
}

function readCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch (_) {
      return "";
    }
  }
  return "";
}

function sessionCookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function clearSessionCookie(request) {
  return sessionCookie(request, "", 0);
}

async function clientIpHash(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "local-preview";
  return (await sha256Hex(`ap-history-ip:${ip}`)).slice(0, 24);
}

async function readRateLimit(db, key, now) {
  if (!key) return null;
  return db.prepare("SELECT attempts, reset_at FROM auth_attempts WHERE key = ?").bind(key).first();
}

function isRateLimited(row, limit, now) {
  if (!row) return { limited: false };
  const resetAt = Number(row.reset_at || 0);
  const attempts = Number(row.attempts || 0);
  if (resetAt <= now || attempts < limit.max) return { limited: false };
  return { limited: true, retryAfter: Math.max(1, resetAt - now) };
}

async function hitRateLimit(db, key, now, windowSec) {
  if (!key) return;
  const nextReset = now + windowSec;
  await db
    .prepare(
      `INSERT INTO auth_attempts (key, attempts, reset_at)
       VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         attempts = CASE WHEN auth_attempts.reset_at <= ? THEN 1 ELSE auth_attempts.attempts + 1 END,
         reset_at = CASE WHEN auth_attempts.reset_at <= ? THEN excluded.reset_at ELSE auth_attempts.reset_at END`,
    )
    .bind(key, nextReset, now, now)
    .run();
}

async function findSession(db, request, now) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || token.length > 128) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.id, u.username, u.role, u.banned_at, u.ban_reason,
              u.agreement_version, u.created_at, u.last_login_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .bind(tokenHash, now)
    .first();
  return row ? { row, tokenHash } : null;
}

async function createSession(db, userId, now) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
    db
      .prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(tokenHash, userId, now, now + SESSION_TTL_SECONDS),
  ]);
  return token;
}

function isUniqueConstraint(error) {
  return /UNIQUE constraint failed|SQLITE_CONSTRAINT_UNIQUE/i.test(String(error && error.message ? error.message : error));
}

async function handleHealth(env) {
  if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
  await env.DB.prepare("SELECT 1 AS ok").first();
  return json({ ok: true, service: "ap-history-auth", db: "ready", agreementVersion: CURRENT_AGREEMENT_VERSION, time: new Date().toISOString() });
}

async function handleMe(request, env) {
  if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
  const now = Math.floor(Date.now() / 1000);
  const session = await findSession(env.DB, request, now);
  if (!session || session.row.banned_at) {
    if (session) {
      await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(session.row.id).run();
    }
    const hadCookie = Boolean(readCookie(request, SESSION_COOKIE));
    const headers = hadCookie ? { "Set-Cookie": clearSessionCookie(request) } : {};
    return json({ ok: true, authenticated: false, user: null, banned: Boolean(session) }, 200, headers);
  }
  return json({ ok: true, authenticated: true, user: publicUser(session.row) });
}

async function handleRegister(request, env) {
  const body = await readJson(request);
  if (body.agreementAccepted !== true || Number(body.agreementVersion) !== CURRENT_AGREEMENT_VERSION) {
    return fail("AGREEMENT_NOT_ACCEPTED", 400);
  }

  const username = String(body.username ?? "").normalize("NFC").trim();
  const usernameKey = normalizeUsername(username);
  if (!USERNAME_RE.test(usernameKey)) return fail("INVALID_USERNAME", 400);
  if (typeof body.secret !== "string" || !SECRET_RE.test(body.secret)) return fail("INVALID_PASSWORD", 400);

  const now = Math.floor(Date.now() / 1000);
  const ipHash = await clientIpHash(request);
  const registerKey = `reg:ip:${ipHash}`;
  const existing = await readRateLimit(env.DB, registerKey, now);
  const regLimit = isRateLimited(existing, LIMITS.registerPerIp, now);
  if (regLimit.limited) {
    return fail("RATE_LIMITED", 429, { "Retry-After": String(regLimit.retryAfter) });
  }
  await hitRateLimit(env.DB, registerKey, now, LIMITS.registerPerIp.windowSec);

  const id = crypto.randomUUID();
  const passwordHash = await createPasswordRecord(body.secret);
  try {
    await env.DB
      .prepare(
        `INSERT INTO users
           (id, username, username_key, password_hash, agreement_version, agreement_accepted_at, created_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, username, usernameKey, passwordHash, CURRENT_AGREEMENT_VERSION, now, now, now)
      .run();
  } catch (error) {
    if (isUniqueConstraint(error)) return fail("USERNAME_TAKEN", 409);
    throw error;
  }

  const token = await createSession(env.DB, id, now);
  return json(
    {
      ok: true,
      user: { id, username, role: "user", agreementVersion: CURRENT_AGREEMENT_VERSION, createdAt: now },
      starPrompt: true,
    },
    201,
    { "Set-Cookie": sessionCookie(request, token, SESSION_TTL_SECONDS) },
  );
}

async function handleLogin(request, env) {
  const body = await readJson(request);
  const usernameKey = normalizeUsername(body.username ?? "");
  if (!USERNAME_RE.test(usernameKey) || typeof body.secret !== "string" || !SECRET_RE.test(body.secret)) {
    return fail("INVALID_INPUT", 400);
  }

  const now = Math.floor(Date.now() / 1000);
  const ipHash = await clientIpHash(request);
  const ipKey = `login:ip:${ipHash}`;
  const userKey = `login:u:${usernameKey}`;
  const [ipRow, userRow] = await Promise.all([readRateLimit(env.DB, ipKey, now), readRateLimit(env.DB, userKey, now)]);
  const ipLimit = isRateLimited(ipRow, LIMITS.loginPerIp, now);
  const userLimit = isRateLimited(userRow, LIMITS.loginPerUser, now);
  if (ipLimit.limited || userLimit.limited) {
    const retryAfter = Math.max(ipLimit.retryAfter || 0, userLimit.retryAfter || 0, 1);
    return fail("RATE_LIMITED", 429, { "Retry-After": String(retryAfter) });
  }

  const user = await env.DB.prepare("SELECT * FROM users WHERE username_key = ?").bind(usernameKey).first();
  let valid = false;
  if (user) {
    valid = await verifyPasswordRecord(body.secret, user.password_hash);
  } else {
    await dummyPasswordWork();
  }

  if (!valid) {
    await Promise.all([
      hitRateLimit(env.DB, ipKey, now, LIMITS.loginPerIp.windowSec),
      hitRateLimit(env.DB, userKey, now, LIMITS.loginPerUser.windowSec),
    ]);
    return fail("INVALID_CREDENTIALS", 401);
  }
  if (user.banned_at) return fail("ACCOUNT_BANNED", 403);

  const agreedNow = body.agreementAccepted === true && Number(body.agreementVersion) === CURRENT_AGREEMENT_VERSION;
  let needsAgreement = Number(user.agreement_version || 0) !== CURRENT_AGREEMENT_VERSION;
  if (needsAgreement) {
    if (!agreedNow) {
      return json({ ok: true, requiresAgreement: true, agreementVersion: CURRENT_AGREEMENT_VERSION });
    }
    await env.DB
      .prepare("UPDATE users SET agreement_version = ?, agreement_accepted_at = ? WHERE id = ?")
      .bind(CURRENT_AGREEMENT_VERSION, now, user.id)
      .run();
    needsAgreement = false;
  }

  const token = await createSession(env.DB, user.id, now);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(now, user.id),
    env.DB.prepare("DELETE FROM auth_attempts WHERE key = ?").bind(userKey),
  ]);
  const freshUser = {
    id: user.id,
    username: user.username,
    role: user.role === "admin" ? "admin" : "user",
    agreement_version: CURRENT_AGREEMENT_VERSION,
    created_at: user.created_at,
  };
  return json(
    { ok: true, user: publicUser(freshUser), starPrompt: true },
    200,
    { "Set-Cookie": sessionCookie(request, token, SESSION_TTL_SECONDS) },
  );
}

async function handleLogout(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token && token.length <= 128) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie(request) });
}

/* ----------------------------- shared helpers ----------------------------- */

function dayKey(ts) {
  return new Date((ts + DAY_OFFSET_SECONDS) * 1000).toISOString().slice(0, 10);
}

function periodDays(now, count) {
  const days = [];
  for (let i = count - 1; i >= 0; i -= 1) days.push(dayKey(now - i * 86400));
  return days;
}

function dayStartSeconds(day) {
  return Math.floor(Date.parse(day + "T00:00:00+08:00") / 1000);
}

function cleanText(value, max, multiline = false) {
  let text = String(value ?? "").normalize("NFC").replace(/\r\n?/g, "\n");
  if (multiline) {
    text = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  } else {
    text = text.replace(/\s+/g, " ").trim();
  }
  if (!text) return { value: "", error: "EMPTY" };
  if (Array.from(text).length > max) return { value: "", error: "TOO_LONG" };
  return { value: text, error: null };
}

async function requireUser(request, env) {
  const now = Math.floor(Date.now() / 1000);
  const session = await findSession(env.DB, request, now);
  if (!session) throw new ApiError(401, "AUTH_REQUIRED");
  if (session.row.banned_at) {
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(session.row.id).run();
    throw new ApiError(403, "ACCOUNT_BANNED");
  }
  return { session, user: session.row, now };
}

async function requireAdminSession(request, env) {
  const ctx = await requireUser(request, env);
  if (ctx.user.role !== "admin") throw new ApiError(403, "ADMIN_ONLY");
  return ctx;
}

async function enforceRateLimit(db, key, limit, now) {
  const existing = await readRateLimit(db, key, now);
  const state = isRateLimited(existing, limit, now);
  if (state.limited) throw new ApiError(429, "RATE_LIMITED", { "Retry-After": String(state.retryAfter) });
  await hitRateLimit(db, key, now, limit.windowSec);
}

/* --------------------------- activity & statistics ------------------------ */

async function handleActivityPing(request, env) {
  if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
  const body = await readJson(request);
  const now = Math.floor(Date.now() / 1000);
  const day = dayKey(now);
  const event = body.event === "enter" || body.event === "leave" || body.event === "heartbeat" ? body.event : "heartbeat";
  const path = String(body.path ?? "/").replace(/[^A-Za-z0-9/_\-?=&#.%]/g, "").slice(0, 140) || "/";
  const session = await findSession(env.DB, request, now);
  const user = session && !session.row.banned_at ? session.row : null;

  // Site-wide traffic only counts real page entries, never minute heartbeats.
  if (event === "enter") {
    let visitorKey = user ? "u:" + user.id : "";
    if (!visitorKey) {
      const raw = String(body.visitorId ?? "").slice(0, 100) || "unknown";
      visitorKey = "a:" + (await sha256Hex("ap-history-visitor:" + raw)).slice(0, 24);
    }
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO site_daily (day, page_views) VALUES (?, 1)
         ON CONFLICT(day) DO UPDATE SET page_views = site_daily.page_views + 1`,
      ).bind(day),
      env.DB.prepare("INSERT OR IGNORE INTO site_visitors (day, visitor_key, user_id) VALUES (?, ?, ?)").bind(
        day,
        visitorKey,
        user ? user.id : null,
      ),
    ]);
  }

  if (!user) return json({ ok: true, tracked: false });

  // Active seconds are measured by the visible-tab heartbeat client-side and
  // clipped server-side so a forged body cannot inflate the counters absurdly.
  const delta = Math.max(0, Math.min(MAX_TRACK_DELTA_SECONDS, Math.round(Number(body.deltaSeconds) || 0)));
  const latest = await env.DB
    .prepare("SELECT id, last_seen_at FROM activity_visits WHERE user_id = ? ORDER BY last_seen_at DESC LIMIT 1")
    .bind(user.id)
    .first();
  const gap = latest ? now - Number(latest.last_seen_at) : Infinity;
  const newVisit = !latest || gap < 0 || gap > VISIT_GAP_SECONDS;
  if (newVisit) {
    await env.DB
      .prepare(
        `INSERT INTO activity_visits (user_id, day, started_at, last_seen_at, seconds_active, entry_path)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(user.id, day, now, now, delta, path)
      .run();
  } else {
    await env.DB
      .prepare("UPDATE activity_visits SET last_seen_at = ?, seconds_active = seconds_active + ? WHERE id = ?")
      .bind(now, delta, latest.id)
      .run();
  }
  await env.DB
    .prepare(
      `INSERT INTO activity_days
         (user_id, day, first_seen_at, last_seen_at, visit_count, page_views, seconds_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, day) DO UPDATE SET
         last_seen_at = excluded.last_seen_at,
         visit_count = activity_days.visit_count + excluded.visit_count,
         page_views = activity_days.page_views + excluded.page_views,
         seconds_active = activity_days.seconds_active + excluded.seconds_active`,
    )
    .bind(user.id, day, now, now, newVisit ? 1 : 0, event === "enter" ? 1 : 0, delta)
    .run();
  return json({ ok: true, tracked: true, day });
}

/* -------------------------------- community ------------------------------- */

function communityAuthor(row, zone, viewerId, isAdmin) {
  const anonymous = zone === "anonymous";
  const own = row.user_id === viewerId;
  let name;
  if (anonymous) {
    if (isAdmin) name = `匿名同学（实际账号：@${row.username}）`;
    else if (own) name = "匿名同学（我）";
    else name = "匿名同学";
  } else name = row.username;
  const canSeeReal = !anonymous || isAdmin;
  return {
    name,
    anonymous,
    own,
    role: canSeeReal ? (row.role === "admin" ? "admin" : "user") : null,
    username: canSeeReal ? row.username : null,
    // The real id is only exposed to admins (for the ban button) and never to peers.
    id: isAdmin ? row.user_id : null,
    banned: isAdmin ? Boolean(row.banned_at) : undefined,
  };
}

function decorateComment(row, zone, viewer, isAdmin) {
  const author = communityAuthor(row, zone, viewer.id, isAdmin);
  return {
    id: row.id,
    content: row.content,
    createdAt: Number(row.created_at),
    author,
    canDelete: author.own || isAdmin,
    canBan: isAdmin && Boolean(author.id) && author.id !== viewer.id,
  };
}

async function handleCommunityList(request, env, url) {
  const { user: viewer } = await requireUser(request, env);
  const isAdmin = viewer.role === "admin";
  const zone = url.searchParams.get("zone");
  const where = zone === "anonymous" || zone === "real" ? "AND p.zone = ?" : "";
  const stmt = env.DB.prepare(
    `SELECT p.id, p.user_id, p.zone, p.title, p.content, p.created_at, p.updated_at,
            u.username, u.role, u.banned_at
       FROM community_posts p
       JOIN users u ON u.id = p.user_id
      WHERE p.deleted_at IS NULL ${where}
      ORDER BY p.created_at DESC
      LIMIT 80`,
  );
  const postResult = zone === "anonymous" || zone === "real" ? await stmt.bind(zone).all() : await stmt.all();
  const postRows = postResult.results || [];
  const commentsByPost = new Map();
  if (postRows.length) {
    const placeholders = postRows.map(() => "?").join(",");
    const commentResult = await env.DB
      .prepare(
        `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, p.zone AS post_zone,
                u.username, u.role, u.banned_at
           FROM community_comments c
           JOIN community_posts p ON p.id = c.post_id
           JOIN users u ON u.id = c.user_id
          WHERE c.deleted_at IS NULL AND c.post_id IN (${placeholders})
          ORDER BY c.created_at ASC`,
      )
      .bind(...postRows.map((p) => p.id))
      .all();
    for (const row of commentResult.results || []) {
      if (!commentsByPost.has(row.post_id)) commentsByPost.set(row.post_id, []);
      commentsByPost.get(row.post_id).push(decorateComment(row, row.post_zone, viewer, isAdmin));
    }
  }
  const posts = postRows.map((row) => {
    const author = communityAuthor(row, row.zone, viewer.id, isAdmin);
    return {
      id: row.id,
      zone: row.zone,
      title: row.title,
      content: row.content,
      createdAt: Number(row.created_at),
      author,
      canDelete: author.own || isAdmin,
      canBan: isAdmin && Boolean(author.id) && author.id !== viewer.id,
      comments: commentsByPost.get(row.id) || [],
    };
  });
  return json({ ok: true, posts, viewer: { username: viewer.username, isAdmin } });
}

async function handleCommunityCreatePost(request, env) {
  const { user, now } = await requireUser(request, env);
  const body = await readJson(request);
  if (body.zone !== "anonymous" && body.zone !== "real") throw new ApiError(400, "INVALID_ZONE");
  const title = cleanText(body.title ?? "", COMMUNITY_TEXT_LIMITS.title, false);
  if (title.error === "TOO_LONG") throw new ApiError(400, "TITLE_TOO_LONG");
  const content = cleanText(body.content ?? "", COMMUNITY_TEXT_LIMITS.content, true);
  if (content.error === "EMPTY") throw new ApiError(400, "EMPTY_CONTENT");
  if (content.error === "TOO_LONG") throw new ApiError(400, "CONTENT_TOO_LONG");
  await enforceRateLimit(env.DB, `community:post:${user.id}`, COMMUNITY_LIMITS.postPerUser, now);
  const id = crypto.randomUUID();
  await env.DB
    .prepare("INSERT INTO community_posts (id, user_id, zone, title, content, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, user.id, body.zone, title.value, content.value, now)
    .run();
  return json({ ok: true, id, zone: body.zone }, 201);
}

async function handleCommunityCreateComment(request, env) {
  const { user, now } = await requireUser(request, env);
  const body = await readJson(request);
  const postId = typeof body.postId === "string" ? body.postId.slice(0, 64) : "";
  if (!postId) throw new ApiError(400, "INVALID_POST");
  const content = cleanText(body.content ?? "", COMMUNITY_TEXT_LIMITS.comment, true);
  if (content.error === "EMPTY") throw new ApiError(400, "EMPTY_CONTENT");
  if (content.error === "TOO_LONG") throw new ApiError(400, "CONTENT_TOO_LONG");
  const post = await env.DB.prepare("SELECT id FROM community_posts WHERE id = ? AND deleted_at IS NULL").bind(postId).first();
  if (!post) throw new ApiError(404, "POST_NOT_FOUND");
  await enforceRateLimit(env.DB, `community:comment:${user.id}`, COMMUNITY_LIMITS.commentPerUser, now);
  const id = crypto.randomUUID();
  await env.DB
    .prepare("INSERT INTO community_comments (id, post_id, user_id, content, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, postId, user.id, content.value, now)
    .run();
  return json({ ok: true, id }, 201);
}

async function handleCommunityDelete(request, env) {
  const { user, now } = await requireUser(request, env);
  const body = await readJson(request);
  if (body.type !== "post" && body.type !== "comment") throw new ApiError(400, "INVALID_TYPE");
  const id = typeof body.id === "string" ? body.id.slice(0, 64) : "";
  if (!id) throw new ApiError(400, "INVALID_ID");
  const isAdmin = user.role === "admin";
  const table = body.type === "post" ? "community_posts" : "community_comments";
  const row = await env.DB.prepare(`SELECT id, user_id FROM ${table} WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!row) throw new ApiError(404, "NOT_FOUND");
  if (row.user_id !== user.id && !isAdmin) throw new ApiError(403, "FORBIDDEN");
  await env.DB.prepare(`UPDATE ${table} SET deleted_at = ?, deleted_by = ? WHERE id = ?`).bind(now, user.id, id).run();
  return json({ ok: true, deleted: { type: body.type, id } });
}

/* --------------------------------- admin ---------------------------------- */

async function handleAdminOverview(request, env, url) {
  const { user: admin, now } = await requireAdminSession(request, env);
  const rawDays = Number(url.searchParams.get("days"));
  const days = Number.isInteger(rawDays) && rawDays >= 7 && rawDays <= 31 ? rawDays : 14;
  const allDays = periodDays(now, days);
  const startDay = allDays[0];
  const today = dayKey(now);
  const db = env.DB;
  const [userRes, actRes, visitRes, siteRes, uvRes, pvTotal, uvTotal, actTotal, postCount, commentCount] = await Promise.all([
    db.prepare("SELECT id, username, role, created_at, last_login_at, banned_at, ban_reason FROM users ORDER BY last_login_at DESC, created_at DESC").all(),
    db
      .prepare("SELECT user_id, day, first_seen_at, last_seen_at, visit_count, page_views, seconds_active FROM activity_days WHERE day >= ? AND day <= ? ORDER BY day ASC")
      .bind(startDay, today)
      .all(),
    db
      .prepare("SELECT user_id, day, started_at, last_seen_at, seconds_active, entry_path FROM activity_visits WHERE day >= ? AND day <= ? ORDER BY started_at ASC")
      .bind(startDay, today)
      .all(),
    db.prepare("SELECT day, page_views FROM site_daily WHERE day >= ? AND day <= ?").bind(startDay, today).all(),
    db.prepare("SELECT day, COUNT(*) AS uv FROM site_visitors WHERE day >= ? AND day <= ? GROUP BY day").bind(startDay, today).all(),
    db.prepare("SELECT COALESCE(SUM(page_views), 0) AS pv FROM site_daily").first(),
    db.prepare("SELECT COUNT(*) AS uv FROM site_visitors").first(),
    db.prepare("SELECT COALESCE(SUM(seconds_active), 0) AS secs, COALESCE(SUM(visit_count), 0) AS visits, COUNT(*) AS active_days FROM activity_days").first(),
    db.prepare("SELECT COUNT(*) AS n FROM community_posts WHERE deleted_at IS NULL").first(),
    db.prepare("SELECT COUNT(*) AS n FROM community_comments WHERE deleted_at IS NULL").first(),
  ]);

  const dayMap = new Map(
    allDays.map((day) => [day, { day, pageViews: 0, uniqueVisitors: 0, activeAccounts: 0, registeredPageViews: 0, secondsActive: 0 }]),
  );
  for (const row of siteRes.results || []) if (dayMap.has(row.day)) dayMap.get(row.day).pageViews = Number(row.page_views || 0);
  for (const row of uvRes.results || []) if (dayMap.has(row.day)) dayMap.get(row.day).uniqueVisitors = Number(row.uv || 0);

  const userMap = new Map();
  const users = (userRes.results || []).map((row) => {
    const item = {
      id: row.id,
      username: row.username,
      role: row.role === "admin" ? "admin" : "user",
      createdAt: Number(row.created_at || 0),
      lastLoginAt: row.last_login_at ? Number(row.last_login_at) : null,
      banned: Boolean(row.banned_at),
      bannedAt: row.banned_at ? Number(row.banned_at) : null,
      banReason: row.ban_reason || null,
      daily: [],
      rangeSeconds: 0,
      rangeVisits: 0,
      rangePageViews: 0,
      activeDays: 0,
    };
    userMap.set(item.id, { item, daysMap: new Map() });
    return item;
  });

  for (const row of actRes.results || []) {
    const bucket = dayMap.get(row.day);
    if (bucket) {
      bucket.activeAccounts += 1;
      bucket.registeredPageViews += Number(row.page_views || 0);
      bucket.secondsActive += Number(row.seconds_active || 0);
    }
    const entry = userMap.get(row.user_id);
    if (!entry) continue;
    const daily = {
      day: row.day,
      firstSeenAt: Number(row.first_seen_at),
      lastSeenAt: Number(row.last_seen_at),
      visitCount: Number(row.visit_count || 0),
      pageViews: Number(row.page_views || 0),
      secondsActive: Number(row.seconds_active || 0),
      sessions: [],
    };
    entry.daysMap.set(row.day, daily);
    entry.item.rangeSeconds += daily.secondsActive;
    entry.item.rangeVisits += daily.visitCount;
    entry.item.rangePageViews += daily.pageViews;
    entry.item.activeDays += 1;
  }
  for (const row of visitRes.results || []) {
    const entry = userMap.get(row.user_id);
    const daily = entry && entry.daysMap.get(row.day);
    if (!daily) continue;
    daily.sessions.push({
      startedAt: Number(row.started_at),
      lastSeenAt: Number(row.last_seen_at),
      secondsActive: Number(row.seconds_active || 0),
      entryPath: row.entry_path || "",
    });
  }
  for (const { item, daysMap } of userMap.values()) {
    item.daily = daysMap.size
      ? allDays
          .filter((d) => daysMap.has(d))
          .reverse()
          .map((d) => daysMap.get(d))
      : [];
    item.todaySeconds = daysMap.has(today) ? daysMap.get(today).secondsActive : 0;
    item.lastActiveDay = item.daily.length ? item.daily[0].day : null;
  }

  const totalPV = Number(pvTotal && pvTotal.pv ? pvTotal.pv : 0);
  const totalUV = Number(uvTotal && uvTotal.uv ? uvTotal.uv : 0);
  const totalSeconds = Number(actTotal && actTotal.secs ? actTotal.secs : 0);
  const totalVisits = Number(actTotal && actTotal.visits ? actTotal.visits : 0);
  const activeDays = Number(actTotal && actTotal.active_days ? actTotal.active_days : 0);
  const dayList = allDays.map((d) => dayMap.get(d));
  const todayBucket = dayMap.get(today);
  const periodStart = dayStartSeconds(today);
  const summary = {
    totalUsers: users.length,
    adminUsers: users.filter((u) => u.role === "admin").length,
    bannedUsers: users.filter((u) => u.banned).length,
    newUsersToday: users.filter((u) => u.createdAt >= periodStart).length,
    totalPageViews: totalPV,
    totalUniqueVisitors: totalUV,
    totalSeconds,
    totalVisits,
    activeAccountDays: activeDays,
    avgSecondsPerActiveDay: activeDays ? Math.round(totalSeconds / activeDays) : 0,
    avgSecondsPerVisit: totalVisits ? Math.round(totalSeconds / totalVisits) : 0,
    todayPageViews: todayBucket.pageViews,
    todayUniqueVisitors: todayBucket.uniqueVisitors,
    todayActiveAccounts: todayBucket.activeAccounts,
    todaySeconds: todayBucket.secondsActive,
    periodPageViews: dayList.reduce((n, d) => n + d.pageViews, 0),
    periodUniqueVisitors: dayList.reduce((n, d) => n + d.uniqueVisitors, 0),
    periodActiveAccounts: dayList.reduce((n, d) => n + d.activeAccounts, 0),
    periodSeconds: dayList.reduce((n, d) => n + d.secondsActive, 0),
    communityPosts: Number(postCount && postCount.n ? postCount.n : 0),
    communityComments: Number(commentCount && commentCount.n ? commentCount.n : 0),
  };
  return json({
    ok: true,
    generatedAt: now,
    timezone: "Asia/Shanghai",
    viewer: { username: admin.username, role: "admin" },
    period: days,
    today,
    days: dayList,
    summary,
    users,
  });
}

async function handleAdminSetBan(request, env, targetId) {
  const { user: admin, now } = await requireAdminSession(request, env);
  const body = await readJson(request);
  if (typeof body.banned !== "boolean") throw new ApiError(400, "INVALID_INPUT");
  const target = await env.DB.prepare("SELECT id, username, role, banned_at FROM users WHERE id = ?").bind(targetId).first();
  if (!target) throw new ApiError(404, "USER_NOT_FOUND");
  if (body.banned && target.id === admin.id) throw new ApiError(400, "CANNOT_BAN_SELF");
  let reason = null;
  if (body.banned) {
    const cleaned = cleanText(body.reason ?? "违反社区规范", COMMUNITY_TEXT_LIMITS.reason, false);
    if (cleaned.error === "TOO_LONG") throw new ApiError(400, "REASON_TOO_LONG");
    reason = cleaned.value || "违反社区规范";
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET banned_at = ?, ban_reason = ? WHERE id = ?").bind(now, reason, target.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(target.id),
    ]);
  } else {
    await env.DB.prepare("UPDATE users SET banned_at = NULL, ban_reason = NULL WHERE id = ?").bind(target.id).run();
  }
  return json({ ok: true, user: { id: target.id, username: target.username, banned: body.banned, reason } });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { Allow: "GET, POST, OPTIONS", "Cache-Control": "no-store" } });
  }
  if (method !== "GET" && method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "GET, POST, OPTIONS" });
  if (method === "POST" && !sameOrigin(request)) return fail("BAD_ORIGIN", 403);

  try {
    if (path === "/api/health") {
      if (method !== "GET") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "GET" });
      return await handleHealth(env);
    }
    if (path === "/api/auth/me") {
      if (method !== "GET") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "GET" });
      return await handleMe(request, env);
    }
    if (path === "/api/auth/register") {
      if (method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "POST" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleRegister(request, env);
    }
    if (path === "/api/auth/login") {
      if (method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "POST" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleLogin(request, env);
    }
    if (path === "/api/auth/logout") {
      if (method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "POST" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleLogout(request, env);
    }
    if (path === "/api/activity/ping") {
      if (method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "POST" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleActivityPing(request, env);
    }
    if (path === "/api/community/posts") {
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      if (method === "GET") return await handleCommunityList(request, env, url);
      return await handleCommunityCreatePost(request, env);
    }
    if (path === "/api/community/comments") {
      if (method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "POST" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleCommunityCreateComment(request, env);
    }
    if (path === "/api/community/delete") {
      if (method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "POST" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleCommunityDelete(request, env);
    }
    if (path === "/api/admin/overview") {
      if (method !== "GET") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "GET" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleAdminOverview(request, env, url);
    }
    const banMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/ban$/);
    if (banMatch) {
      if (method !== "POST") return fail("METHOD_NOT_ALLOWED", 405, { Allow: "POST" });
      if (!env.DB) return fail("DB_NOT_CONFIGURED", 503);
      return await handleAdminSetBan(request, env, decodeURIComponent(banMatch[1]));
    }
    return fail("NOT_FOUND", 404);
  } catch (error) {
    if (error instanceof ApiError) return fail(error.code, error.status, error.headers);
    console.error("[ap-history-api]", error && error.stack ? error.stack : error);
    return fail("SERVER_ERROR", 500);
  }
}
