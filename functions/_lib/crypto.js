/**
 * Password and session primitives for the AP History auth API.
 *
 * Passwords never reach the server in plaintext: the browser first runs
 * PBKDF2-SHA256 (210,000 iterations) over the raw password and sends the
 * derived secret. The server then runs a second, independent PBKDF2-SHA256
 * (12,000 iterations) with a random per-user salt before storing it in D1.
 * This keeps signing-in light enough for the Cloudflare free plan while the
 * stored verifier remains deliberately expensive to brute-force offline.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const SERVER_PBKDF2_ITERATIONS = 12000;
export const SERVER_PBKDF2_MIN_ITERATIONS = 1000;
export const SERVER_PBKDF2_MAX_ITERATIONS = 100000;

export const USERNAME_RE = /^[\p{L}\p{N}_-]{3,24}$/u;
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
export const USERNAME_KEY_SALT_PREFIX = "ap-history:password:v1:";

export function normalizeUsername(raw) {
  return String(raw ?? "").normalize("NFC").trim().toLowerCase();
}

export function bytesToBase64Url(bytes) {
  const binary = Array.from(new Uint8Array(bytes), (b) => String.fromCharCode(b)).join("");
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  } catch (_) {
    return null;
  }
}

export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function pbkdf2Sha256(secret, saltBytes, iterations) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
    keyMaterial,
    256,
  );
  return new Uint8Array(bits);
}

export async function createPasswordRecord(secret) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const derived = await pbkdf2Sha256(secret, salt, SERVER_PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${SERVER_PBKDF2_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(derived)}`;
}

export async function verifyPasswordRecord(secret, record) {
  if (typeof record !== "string") return false;
  const parts = record.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < SERVER_PBKDF2_MIN_ITERATIONS || iterations > SERVER_PBKDF2_MAX_ITERATIONS) return false;
  const salt = base64UrlToBytes(parts[2]);
  const expected = base64UrlToBytes(parts[3]);
  if (!salt || !expected || expected.byteLength !== 32) return false;
  const derived = await pbkdf2Sha256(secret, salt, iterations);
  return timingSafeEqual(bytesToBase64Url(derived), parts[3]);
}

/**
 * Burn roughly the same CPU for unknown usernames so account enumeration
 * through response timing is harder. The salt is public and fixed; this
 * value is never compared with or stored as a real password verifier.
 */
export async function dummyPasswordWork() {
  const salt = new Uint8Array(16);
  for (let i = 0; i < salt.length; i += 1) salt[i] = i * 7 + 3;
  await pbkdf2Sha256("ap-history-dummy-secret-not-a-real-account", salt, SERVER_PBKDF2_ITERATIONS);
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    role: row.role === "admin" ? "admin" : "user",
    agreementVersion: Number(row.agreement_version || 0),
    createdAt: Number(row.created_at || 0),
  };
}
