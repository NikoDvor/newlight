// Two-step sign-in by email or text code (Dec 23 2026, Niko). Off unless the firm turns it on in Activation
// Meeting (4) or Settings: "none", "owner" (the sub-account owner only) or "all" (every employee). The code goes to
// the person's email or phone (the firm picks which). No authenticator app, no QR code. Pure; tested in
// src/test/twoStepRules.test.ts.

export type TwoStepScope = "none" | "owner" | "all";
export type TwoStepMethod = "email" | "sms";
// Dec 28 2026 (Niko): no "off" any more; owners and managers always need it.
export const SCOPES: { k: TwoStepScope; l: string }[] = [
  { k: "owner", l: "Owner and managers (always on)" },
  { k: "all", l: "Every employee" },
];
export const METHODS: { k: TwoStepMethod; l: string }[] = [
  { k: "email", l: "Code by email" },
  { k: "sms", l: "Code by text message" },
];

export const CODE_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const MAX_SENDS_PER_HOUR = 5;
export const SESSION_HOURS = 12;

/** Does this person need the code? Owners are the client_owner role or the "owner" position. */
/** Dec 28 2026 (Niko): owners and the firm's managers always need it; "all" adds everyone else. */
export function twoStepApplies(scope: string | null | undefined, p: { role?: string | null; position?: string | null; manager?: boolean }): boolean {
  if (p.role === "client_owner" || /^owner$/i.test(String(p.position || "").trim()) || p.manager) return true;
  return scope === "all";
}

/** A 6-digit code from a random source (crypto.getRandomValues in the function). */
export function makeCode(rand: Uint32Array): string {
  return String(rand[0] % 1_000_000).padStart(6, "0");
}

/** j•••@cedarwealth.com, •••-•••-1234: enough to recognise, not enough to copy. */
export function maskTo(dest: string, method: TwoStepMethod): string {
  if (method === "sms") { const d = dest.replace(/\D/g, ""); return d.length >= 4 ? `•••-•••-${d.slice(-4)}` : "your phone"; }
  const [u, h] = dest.split("@");
  return u && h ? `${u[0]}•••@${h}` : "your email";
}

/** Can this code still be used? */
export function codeUsable(c: { expires_at: string; attempts: number; used_at: string | null }, now = new Date()): boolean {
  return !c.used_at && c.attempts < MAX_ATTEMPTS && new Date(c.expires_at).getTime() > now.getTime();
}

export async function sha256(s: string): Promise<string> {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** The session id inside a Supabase access token (its "session_id" claim). */
export function jwtSessionId(jwt: string | null | undefined): string | null {
  try {
    const p = String(jwt || "").split(".")[1];
    const json = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (p.length % 4)) % 4)));
    return typeof json.session_id === "string" ? json.session_id : null;
  } catch { return null; }
}

/** Dec 28 2026 (Niko): the code email carries a "Sign me in" link that opens the app with the code filled in.
 *  Only https app addresses; the path must be the app's own; the code rides in the #fragment (never sent to a server). */
export function signInLink(origin: unknown, path: unknown, code: string): string | null {
  let o: URL;
  try { o = new URL(String(origin || "")); } catch { return null; }
  if (o.protocol !== "https:" || o.username || o.password || !/\.[a-z]{2,}$/i.test(o.hostname)) return null;
  const p = typeof path === "string" && !path.startsWith("//") && /^\/[\w\-/.]*$/.test(path) && path.length < 200 ? path : "/";
  if (!/^\d{6}$/.test(code)) return null;
  return `${o.origin}${p}#nl2step=${code}`;
}
