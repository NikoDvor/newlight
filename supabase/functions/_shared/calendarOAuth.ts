// Live Google / Microsoft calendar sync (Dec 28 2026, Niko · app name "Connect Calendar"). Pure; tested in
// src/test/calendarOAuth.test.ts. Two ways:
//   out: the person's app meetings are written into their own calendar (created, moved, cancelled);
//   in:  their busy times are read every 15 minutes and block their booking links (times only, never titles).
// Keys come from GOOGLE_CALENDAR_CLIENT_ID / GOOGLE_CALENDAR_CLIENT_SECRET (Dec 28: GOOGLE_CLIENT_* belong to Search Console's older client) and MS_CLIENT_ID / MS_CLIENT_SECRET (edge secrets).

export type Provider = "google" | "microsoft";
export const PROVIDERS: Provider[] = ["google", "microsoft"];

export const SCOPES: Record<Provider, string> = {
  google: "openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy",
  microsoft: "openid email offline_access User.Read Calendars.ReadWrite",
};

export function authUrl(p: Provider, clientId: string, redirectUri: string, state: string): string {
  if (p === "google") {
    const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: SCOPES.google, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  }
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", response_mode: "query", scope: SCOPES.microsoft, prompt: "select_account", state });
  return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${q}`;
}

export const TOKEN_URL: Record<Provider, string> = {
  google: "https://oauth2.googleapis.com/token",
  microsoft: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
};

export function tokenBody(p: Provider, a: { clientId: string; clientSecret: string; redirectUri: string; code?: string; refreshToken?: string }): URLSearchParams {
  const b = new URLSearchParams({ client_id: a.clientId, client_secret: a.clientSecret });
  if (a.code) { b.set("grant_type", "authorization_code"); b.set("code", a.code); b.set("redirect_uri", a.redirectUri); }
  else { b.set("grant_type", "refresh_token"); b.set("refresh_token", a.refreshToken || ""); }
  if (p === "microsoft") b.set("scope", SCOPES.microsoft);
  return b;
}

/** Email inside an OpenID id_token (not verified here: it came straight from the provider's token endpoint over TLS). */
export function idTokenEmail(idToken: unknown): string | null {
  try {
    const part = String(idToken || "").split(".")[1];
    if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((part.length + 3) % 4)));
    const e = json.email || json.preferred_username || json.upn;
    return typeof e === "string" && e.includes("@") ? e.toLowerCase() : null;
  } catch { return null; }
}

export interface Busy { s: string; e: string }

/** Google freeBusy answer → busy blocks. */
export function googleBusy(resp: any): Busy[] {
  const cal = resp?.calendars?.primary;
  if (!cal || cal.errors?.length) return [];
  return (cal.busy || []).map((b: any) => ({ s: new Date(b.start).toISOString(), e: new Date(b.end).toISOString() })).filter((b: Busy) => b.e > b.s);
}

/** Microsoft calendarView (Prefer: outlook.timezone="UTC") → busy blocks; free, cancelled and our own pushed events skipped. */
export function microsoftBusy(resp: any, ownIds: Set<string> = new Set()): Busy[] {
  const utc = (x: any) => { const d = String(x?.dateTime || ""); return d ? new Date(/[zZ]|[+-]\d\d:\d\d$/.test(d) ? d : `${d}Z`).toISOString() : ""; };
  return (resp?.value || [])
    .filter((v: any) => !v.isCancelled && !/^(free|workingElsewhere)$/i.test(v.showAs || "") && !ownIds.has(v.id))
    .map((v: any) => ({ s: utc(v.start), e: utc(v.end) }))
    .filter((b: Busy) => b.s && b.e && b.e > b.s);
}

export interface AppEvent { id: string; title: string | null; starts_at: string; ends_at: string | null; join_url: string | null; cancelled: boolean }

/** What goes into their calendar. Titles stay what the app shows them ("Discovery · Smith"); no lead data beyond that. */
export function eventBody(p: Provider, e: AppEvent) {
  const end = e.ends_at || new Date(new Date(e.starts_at).getTime() + 3600_000).toISOString();
  const title = e.title || "Meeting";
  const note = e.join_url ? `Join: ${e.join_url}` : "";
  if (p === "google") return { summary: title, start: { dateTime: new Date(e.starts_at).toISOString() }, end: { dateTime: new Date(end).toISOString() }, description: note || undefined, location: e.join_url || undefined, extendedProperties: { private: { app_event_id: e.id } } };
  return { subject: title, start: { dateTime: new Date(e.starts_at).toISOString().replace("Z", ""), timeZone: "UTC" }, end: { dateTime: new Date(end).toISOString().replace("Z", ""), timeZone: "UTC" }, body: { contentType: "text", content: note }, location: e.join_url ? { displayName: e.join_url } : undefined, showAs: "busy" };
}

/** Fingerprint of what we last wrote, so unchanged meetings aren't re-sent. */
export const eventHash = (e: AppEvent) => [e.title || "", e.starts_at, e.ends_at || "", e.join_url || "", e.cancelled ? "x" : ""].join("|");

export type PushStep = "create" | "update" | "delete" | "skip";
export function pushStep(e: AppEvent, prev: { external_id: string | null; pushed_hash: string | null } | null): PushStep {
  if (e.cancelled) return prev?.external_id ? "delete" : "skip";
  if (!prev?.external_id) return "create";
  return prev.pushed_hash === eventHash(e) ? "skip" : "update";
}

/**
 * Pushed meetings that must come off the person's calendar because the app meeting is GONE (deleted) or now
 * belongs to someone else. A meeting that only left the sync window (in the past, or > 90 days out) stays.
 * Dec 29 2026: before this, a meeting deleted in the app stayed in Outlook / Google forever.
 */
export function orphanPushes(
  prev: { event_id: string; external_id: string | null }[], inWindow: Set<string>,
  stillThere: Map<string, string>, userId: string,
): { event_id: string; external_id: string | null }[] {
  return prev.filter((r) => !inWindow.has(r.event_id) && stillThere.get(r.event_id) !== userId);
}

export function eventUrl(p: Provider, externalId?: string | null): string {
  if (p === "google") return `https://www.googleapis.com/calendar/v3/calendars/primary/events${externalId ? `/${encodeURIComponent(externalId)}` : ""}`;
  return `https://graph.microsoft.com/v1.0/me/events${externalId ? `/${encodeURIComponent(externalId)}` : ""}`;
}

/** Where to go back to in the app after connecting (own paths only). */
export function safeReturn(path: unknown): string {
  const p = String(path || "");
  return p.startsWith("/") && !p.startsWith("//") && /^[\w\-/.?=&]*$/.test(p) && p.length < 300 ? p : "/";
}
