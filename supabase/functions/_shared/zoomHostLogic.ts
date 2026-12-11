// Pure decision logic for "host a meeting on the salesman's own Zoom, else the company Zoom".
// No Deno or network access in here, so it is unit-tested from src/test/zoomHost.test.ts.
// Wiring (database, Zoom HTTP calls, secrets) lives in zoom.ts.

export interface HostConn {
  user_id: string;
  access_token: string;
  refresh_token: string;
  expires_at: string; // ISO
}

export type RefreshResult =
  | { ok: true; conn: HostConn }
  | { ok: false; permanent: boolean; error: string };

export interface HostDeps {
  loadConnection(userId: string): Promise<HostConn | null>;
  /** Exchanges the refresh token and SAVES the new access + refresh tokens. */
  refresh(conn: HostConn): Promise<RefreshResult>;
  /** Removes a connection whose refresh token Zoom no longer accepts. */
  dropConnection(userId: string): Promise<void>;
  now(): number;
  log?(msg: string): void;
}

export type HostReason =
  | "own_zoom"
  | "no_owner"
  | "not_connected"
  | "lookup_failed"
  | "refresh_failed"
  | "own_zoom_call_failed";

export interface HostResult<T> { value: T; host: "user" | "company"; reason: HostReason }

/** Thrown by Zoom calls so the logic can tell an expired token (401) from other failures. */
export class ZoomApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const EXPIRY_SKEW_MS = 60_000;

export function tokenExpired(expiresAtIso: string, nowMs: number): boolean {
  const t = Date.parse(expiresAtIso);
  return !Number.isFinite(t) || t - EXPIRY_SKEW_MS <= nowMs;
}

/**
 * Runs `userOp` with the owner's own Zoom token when they have a usable connection, otherwise (or on
 * ANY failure) runs `companyOp`. A booking must never fail because of a salesman's Zoom connection.
 */
export async function runAsHost<T>(
  ownerUserId: string | null | undefined,
  deps: HostDeps,
  userOp: (accessToken: string) => Promise<T>,
  companyOp: () => Promise<T>,
): Promise<HostResult<T>> {
  const company = async (reason: HostReason): Promise<HostResult<T>> => ({ value: await companyOp(), host: "company", reason });
  if (!ownerUserId) return company("no_owner");

  let conn: HostConn | null;
  try { conn = await deps.loadConnection(ownerUserId); }
  catch (e) { deps.log?.(`connection lookup failed: ${(e as Error).message}`); return company("lookup_failed"); }
  if (!conn) return company("not_connected");

  let refreshed = false;
  const doRefresh = async (): Promise<boolean> => {
    refreshed = true;
    let r: RefreshResult;
    try { r = await deps.refresh(conn as HostConn); }
    catch (e) { r = { ok: false, permanent: false, error: (e as Error).message }; }
    if (r.ok) { conn = r.conn; return true; }
    const f = r as { ok: false; permanent: boolean; error: string };
    deps.log?.(`token refresh failed (${f.permanent ? "permanent" : "temporary"}): ${f.error}`);
    if (f.permanent) { try { await deps.dropConnection(ownerUserId); } catch (_) { /* best effort */ } }
    return false;
  };

  if (tokenExpired(conn.expires_at, deps.now()) && !(await doRefresh())) return company("refresh_failed");

  try {
    return { value: await userOp(conn.access_token), host: "user", reason: "own_zoom" };
  } catch (e) {
    // Zoom says the token is no longer valid although we thought it was: refresh once and retry.
    if (e instanceof ZoomApiError && e.status === 401 && !refreshed) {
      if (!(await doRefresh())) return company("refresh_failed");
      try { return { value: await userOp((conn as HostConn).access_token), host: "user", reason: "own_zoom" }; }
      catch (e2) { deps.log?.(`own-Zoom call failed after refresh: ${(e2 as Error).message}`); return company("own_zoom_call_failed"); }
    }
    deps.log?.(`own-Zoom call failed: ${(e as Error).message}`);
    return company("own_zoom_call_failed");
  }
}

// ---------------------------------------------------------------------------------------------
// Signed OAuth state (HMAC-SHA256, short-lived, tied to the user id)
// ---------------------------------------------------------------------------------------------

export interface OAuthState { u: string; r: string; n: string; exp: number }

const enc = new TextEncoder();
function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function hmac(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}
export async function hmacHex(secret: string, message: string): Promise<string> {
  return Array.from(await hmac(secret, message)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const STATE_TTL_MS = 10 * 60_000;

export async function signState(state: OAuthState, secret: string): Promise<string> {
  if (!secret) throw new Error("state secret missing");
  const body = b64url(enc.encode(JSON.stringify(state)));
  return `${body}.${b64url(await hmac(secret, body))}`;
}

/** Returns the state only when the signature matches and it has not expired. */
export async function verifyState(token: string, secret: string, nowMs: number): Promise<OAuthState | null> {
  if (!secret || !token) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  if (!safeEqual(sig, b64url(await hmac(secret, body)))) return null;
  try {
    const s = JSON.parse(new TextDecoder().decode(unb64url(body))) as OAuthState;
    if (!s || typeof s.u !== "string" || !s.u || typeof s.r !== "string" || typeof s.exp !== "number") return null;
    if (s.exp <= nowMs) return null;
    return s;
  } catch { return null; }
}

// ---------------------------------------------------------------------------------------------
// Where to send the browser back to (never an arbitrary site)
// ---------------------------------------------------------------------------------------------

export function hostAllowed(host: string, allowedHosts: string[], projectId?: string): boolean {
  const h = host.toLowerCase();
  if (allowedHosts.map((x) => x.toLowerCase()).includes(h)) return true;
  // This project's own preview addresses.
  return !!projectId && h.includes(projectId) && (h.endsWith(".lovable.app") || h.endsWith(".lovableproject.com"));
}

/** Origin + path of `candidate` when its host is ours, else `fallback`. Query and hash are dropped. */
export function safeReturnUrl(candidate: unknown, allowedHosts: string[], fallback: string, projectId?: string): string {
  if (typeof candidate !== "string" || !candidate) return fallback;
  try {
    const u = new URL(candidate);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && u.hostname === "localhost")) return fallback;
    if (!hostAllowed(u.host, allowedHosts, projectId) && u.hostname !== "localhost") return fallback;
    return `${u.origin}${u.pathname}`;
  } catch { return fallback; }
}

export function withParams(url: string, params: Record<string, string>): string {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

// ---------------------------------------------------------------------------------------------
// Webhook signatures: Zoom signs with the secret token of the app that sent the event.
// We run two apps (company server-to-server + salesman General app), so either may sign.
// ---------------------------------------------------------------------------------------------

/** Returns the secret that produced `signature`, or null when none of them did. */
export async function matchWebhookSecret(
  secrets: Array<string | null | undefined>, timestamp: string, rawBody: string, signature: string,
): Promise<string | null> {
  if (!signature) return null;
  for (const s of secrets) {
    if (!s) continue;
    if (safeEqual(signature, `v0=${await hmacHex(s, `v0:${timestamp}:${rawBody}`)}`)) return s;
  }
  return null;
}
