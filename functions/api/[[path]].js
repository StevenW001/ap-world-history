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
 *
 * Sessions are opaque random tokens. Only a SHA-256 digest of a session token
 * is kept in D1, and the cookie is HttpOnly + SameSite=Lax (Secure on HTTPS).
 */

const CURRENT_AGREEMENT_VERSION = 1;
const SESSION_COOKIE = "aph_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const MAX_BODY_BYTES = 8192;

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
      `SELECT u.id, u.username, u.agreement_version, u.created_at, u.last_login_at, s.expires_at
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
  if (!session) {
    const hadCookie = Boolean(readCookie(request, SESSION_COOKIE));
    const headers = hadCookie ? { "Set-Cookie": clearSessionCookie(request) } : {};
    return json({ ok: true, authenticated: false, user: null }, 200, headers);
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
      user: { id, username, agreementVersion: CURRENT_AGREEMENT_VERSION, createdAt: now },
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
    return fail("NOT_FOUND", 404);
  } catch (error) {
    if (error instanceof ApiError) return fail(error.code, error.status, error.headers);
    console.error("[ap-history-api]", error && error.stack ? error.stack : error);
    return fail("SERVER_ERROR", 500);
  }
}
