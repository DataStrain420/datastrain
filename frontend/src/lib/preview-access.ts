/**
 * Preview-gate access cookies.
 *
 * Only one kind of cookie gets someone past the gate in middleware.ts: a
 * signed cookie tied to one account's email, issued by /api/preview-login
 * after the backend confirms the owner has switched that account on. There
 * is no shared password; the owner gets in by signing in to their own
 * (admin) account, like everyone else.
 *
 * The cookie is "inv.<email b64url>.<issued ms>.<HMAC b64url>", keyed with
 * previewSecret(). Changing that secret logs everyone out. Uses Web Crypto so
 * it runs in both the Edge middleware and Node route handlers.
 */

export const ACCESS_COOKIE = "ds_preview_access";
// Short, and renewed by the app on every visit after re-checking the
// account, so an account that's switched off can't coast on an old cookie.
export const ACCESS_MAX_AGE_S = 60 * 60 * 24 * 7; // 7 days

/**
 * The key that signs access cookies, and the switch for the gate: empty means
 * the gate is off. PREVIEW_SECRET should be a long random value that nobody
 * types. PREVIEW_PASSWORD is still read so existing deployments keep their
 * gate on, but a value people have been told can be used to forge cookies, so
 * set PREVIEW_SECRET.
 */
export function previewSecret(): string {
  return process.env.PREVIEW_SECRET || process.env.PREVIEW_PASSWORD || "";
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): string {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(pad + "=".repeat((4 - (pad.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signInviteCookie(secret: string, email: string): Promise<string> {
  const body = `inv.${b64url(enc.encode(email))}.${Date.now()}`;
  return `${body}.${await hmac(secret, body)}`;
}

/** The approved email for a valid invite cookie, or null. */
export async function readInviteCookie(secret: string, value: string): Promise<string | null> {
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "inv") return null;
  const issued = Number(parts[2]);
  if (!Number.isFinite(issued) || Date.now() - issued > ACCESS_MAX_AGE_S * 1000) return null;
  const body = parts.slice(0, 3).join(".");
  if (!safeEqual(parts[3], await hmac(secret, body))) return null;
  try {
    return fromB64url(parts[1]);
  } catch {
    return null;
  }
}

export async function hasPreviewAccess(secret: string, value: string | undefined): Promise<boolean> {
  if (!secret || !value) return false;
  // Only signed per-person cookies count. Old cookies that held the shared
  // password itself no longer let anyone in.
  return (await readInviteCookie(secret, value)) !== null;
}
