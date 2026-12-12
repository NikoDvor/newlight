// Shared Zoom helper.
//
// Two ways to reach Zoom:
//  1. COMPANY Zoom — Server-to-Server OAuth (ZOOM_ACCOUNT_ID / ZOOM_CLIENT_ID / ZOOM_CLIENT_SECRET).
//     Meetings are hosted by the NewLight company Zoom user. This is the fallback for everything.
//  2. A SALESMAN'S OWN Zoom — user-level OAuth "General app" (ZOOM_OAUTH_CLIENT_ID / ZOOM_OAUTH_CLIENT_SECRET),
//     tokens kept in nl_zoom_connections (service role only).
//
// Callers use the *ForHost functions with the calendar owner's user id. They try the owner's own Zoom
// and fall back to the company Zoom on a missing connection, an unrefreshable token or ANY Zoom error,
// so a booking never fails because of Zoom. The decision logic is in zoomHostLogic.ts (unit-tested).

import { type HostConn, type HostDeps, type HostResult, type RefreshResult, runAsHost, ZoomApiError } from "./zoomHostLogic.ts";

let cachedToken: { token: string; expiresAt: number } | null = null;

/** Company (server-to-server) access token. */
export async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt - 60_000 > now) {
    return cachedToken.token;
  }

  const clientId = Deno.env.get("ZOOM_CLIENT_ID");
  const clientSecret = Deno.env.get("ZOOM_CLIENT_SECRET");
  const accountId = Deno.env.get("ZOOM_ACCOUNT_ID");
  if (!clientId || !clientSecret || !accountId) {
    throw new Error("Missing Zoom OAuth env vars");
  }

  const basic = btoa(`${clientId}:${clientSecret}`);
  const res = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
    },
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Zoom token error ${res.status}: ${body}`);
  }
  const json = await res.json();
  const token = json.access_token as string;
  const expiresInSec = Number(json.expires_in ?? 3600);
  cachedToken = { token, expiresAt: now + expiresInSec * 1000 };
  return token;
}

export interface CreateZoomMeetingInput {
  topic: string;
  startTime: string; // ISO 8601 UTC
  durationMinutes: number;
  agenda?: string;
  timezone?: string;
}

export interface ZoomMeeting {
  id: number;
  join_url: string;
  start_url: string;
  password?: string;
  [key: string]: unknown;
}

function meetingBody(input: CreateZoomMeetingInput) {
  return {
    topic: input.topic,
    type: 2, // scheduled
    start_time: input.startTime,
    duration: input.durationMinutes,
    timezone: input.timezone ?? "UTC",
    agenda: input.agenda ?? "",
    settings: {
      auto_recording: "cloud",
      join_before_host: true,
      waiting_room: false,
      host_video: true,
      participant_video: true,
      audio: "both",
      mute_upon_entry: true,
      approval_type: 2,
      registrants_email_notification: false,
    },
  };
}

async function zoomCall(token: string, method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`https://api.zoom.us/v2${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ZoomApiError(res.status, `Zoom ${method} ${path} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}

async function postMeeting(token: string, input: CreateZoomMeetingInput): Promise<ZoomMeeting> {
  const res = await zoomCall(token, "POST", "/users/me/meetings", meetingBody(input));
  return await res.json() as ZoomMeeting;
}

/** Company-hosted meeting (server-to-server). Kept as the fallback; prefer createMeetingForHost. */
export async function createZoomMeeting(input: CreateZoomMeetingInput): Promise<ZoomMeeting> {
  return await postMeeting(await getAccessToken(), input);
}

// ---------------------------------------------------------------------------------------------
// Salesman's own Zoom (user-level OAuth)
// ---------------------------------------------------------------------------------------------

export const ZOOM_OAUTH_SCOPES = "meeting:write user:read cloud_recording:read";

export function zoomOAuthConfigured(): boolean {
  return !!Deno.env.get("ZOOM_OAUTH_CLIENT_ID") && !!Deno.env.get("ZOOM_OAUTH_CLIENT_SECRET");
}
export function zoomOAuthRedirectUri(): string {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/zoom-connect-callback`;
}
function oauthBasic(): string {
  return btoa(`${Deno.env.get("ZOOM_OAUTH_CLIENT_ID")}:${Deno.env.get("ZOOM_OAUTH_CLIENT_SECRET")}`);
}

export interface ZoomTokenSet { access_token: string; refresh_token: string; expires_in: number; scope?: string }

async function oauthToken(params: Record<string, string>): Promise<{ ok: true; tokens: ZoomTokenSet } | { ok: false; status: number; error: string }> {
  const res = await fetch("https://zoom.us/oauth/token", {
    method: "POST",
    headers: { Authorization: `Basic ${oauthBasic()}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  const text = await res.text();
  if (!res.ok) return { ok: false, status: res.status, error: text.slice(0, 300) };
  try {
    const j = JSON.parse(text);
    if (!j.access_token || !j.refresh_token) return { ok: false, status: 502, error: "Zoom returned no tokens" };
    return { ok: true, tokens: j as ZoomTokenSet };
  } catch { return { ok: false, status: 502, error: "Zoom returned an unreadable answer" }; }
}

/** Authorization code → tokens (zoom-connect-callback). */
export function exchangeZoomCode(code: string) {
  return oauthToken({ grant_type: "authorization_code", code, redirect_uri: zoomOAuthRedirectUri() });
}

/** Tells Zoom to cancel a token (zoom-disconnect). Best effort. */
export async function revokeZoomToken(token: string): Promise<boolean> {
  try {
    const res = await fetch("https://zoom.us/oauth/revoke", {
      method: "POST",
      headers: { Authorization: `Basic ${oauthBasic()}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }).toString(),
    });
    return res.ok;
  } catch { return false; }
}

export async function zoomMe(accessToken: string): Promise<{ id: string; email?: string; type?: number; [k: string]: unknown }> {
  return await (await zoomCall(accessToken, "GET", "/users/me")).json();
}

// nl_zoom_connections is read and written with the service role over the REST API (no client library needed here).
async function connRest(method: string, query: string, body?: unknown, prefer?: string): Promise<Response> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/nl_zoom_connections${query}`, {
    method,
    headers: {
      apikey: key, Authorization: `Bearer ${key}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function loadZoomConnection(userId: string): Promise<(HostConn & { zoom_user_id: string; zoom_email: string | null }) | null> {
  const res = await connRest("GET", `?user_id=eq.${encodeURIComponent(userId)}&select=user_id,zoom_user_id,zoom_email,access_token,refresh_token,expires_at&limit=1`);
  if (!res.ok) throw new Error(`connection lookup ${res.status}`);
  const rows = await res.json();
  return rows?.[0] ?? null;
}

export async function saveZoomConnection(row: {
  user_id: string; zoom_user_id: string; zoom_email: string | null; tokens: ZoomTokenSet;
}): Promise<void> {
  const now = new Date();
  const res = await connRest("POST", "?on_conflict=user_id", {
    user_id: row.user_id,
    zoom_user_id: row.zoom_user_id,
    zoom_email: row.zoom_email,
    access_token: row.tokens.access_token,
    refresh_token: row.tokens.refresh_token,
    expires_at: new Date(now.getTime() + Number(row.tokens.expires_in ?? 3600) * 1000).toISOString(),
    scopes: row.tokens.scope ?? null,
    connected_at: now.toISOString(),
    updated_at: now.toISOString(),
  }, "resolution=merge-duplicates,return=minimal");
  if (!res.ok) throw new Error(`save connection ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

export async function deleteZoomConnection(userId: string): Promise<void> {
  await connRest("DELETE", `?user_id=eq.${encodeURIComponent(userId)}`);
}
/** Used when the salesman removes the app from inside Zoom (app_deauthorized webhook). */
export async function deleteZoomConnectionByZoomUser(zoomUserId: string): Promise<void> {
  await connRest("DELETE", `?zoom_user_id=eq.${encodeURIComponent(zoomUserId)}`);
}

async function refreshConnection(conn: HostConn): Promise<RefreshResult> {
  if (!zoomOAuthConfigured()) return { ok: false, permanent: false, error: "Zoom OAuth app not configured" };
  const r = await oauthToken({ grant_type: "refresh_token", refresh_token: conn.refresh_token });
  // 400/401 = Zoom no longer accepts this refresh token (revoked, app removed): the connection is gone for good.
  if (!r.ok) return { ok: false, permanent: r.status === 400 || r.status === 401, error: `${r.status} ${r.error}` };
  const expires_at = new Date(Date.now() + Number(r.tokens.expires_in ?? 3600) * 1000).toISOString();
  // Zoom rotates the refresh token on every use: the new one MUST be saved or the next refresh fails.
  const res = await connRest("PATCH", `?user_id=eq.${encodeURIComponent(conn.user_id)}`, {
    access_token: r.tokens.access_token, refresh_token: r.tokens.refresh_token, expires_at,
    ...(r.tokens.scope ? { scopes: r.tokens.scope } : {}), updated_at: new Date().toISOString(),
  }, "return=minimal");
  if (!res.ok) console.error(`[zoom] could not save refreshed tokens for ${conn.user_id}: ${res.status}`);
  return { ok: true, conn: { ...conn, access_token: r.tokens.access_token, refresh_token: r.tokens.refresh_token, expires_at } };
}

const hostDeps: HostDeps = {
  loadConnection: (userId) => loadZoomConnection(userId),
  refresh: refreshConnection,
  dropConnection: deleteZoomConnection,
  now: () => Date.now(),
  log: (m) => console.warn(`[zoom host] ${m}`),
};

function asHost<T>(ownerUserId: string | null | undefined, userOp: (t: string) => Promise<T>, companyOp: (t: string) => Promise<T>): Promise<HostResult<T>> {
  return runAsHost(ownerUserId, hostDeps, userOp, async () => companyOp(await getAccessToken()));
}

/**
 * Creates the meeting on the calendar owner's own Zoom when they connected one, otherwise on the company
 * Zoom. Throws only when the company Zoom itself fails (same as createZoomMeeting did).
 * `hosted_by` is "user" or "company".
 */
export async function createMeetingForHost(
  ownerUserId: string | null | undefined, input: CreateZoomMeetingInput,
): Promise<ZoomMeeting & { hosted_by: "user" | "company" }> {
  const r = await asHost(ownerUserId, (t) => postMeeting(t, input), (t) => postMeeting(t, input));
  console.log(`[zoom host] meeting ${r.value.id} hosted_by=${r.host} (${r.reason}) owner=${ownerUserId ?? "none"}`);
  return { ...r.value, hosted_by: r.host };
}

/** Changes a meeting (time, topic, duration). Tries the owner's Zoom, then the company Zoom. */
export async function updateMeetingForHost(
  ownerUserId: string | null | undefined, meetingId: string | number, patch: Partial<CreateZoomMeetingInput>,
): Promise<"user" | "company"> {
  const body: Record<string, unknown> = {};
  if (patch.topic !== undefined) body.topic = patch.topic;
  if (patch.startTime !== undefined) { body.start_time = patch.startTime; body.timezone = patch.timezone ?? "UTC"; }
  if (patch.durationMinutes !== undefined) body.duration = patch.durationMinutes;
  if (patch.agenda !== undefined) body.agenda = patch.agenda;
  const path = `/meetings/${encodeURIComponent(String(meetingId))}`;
  const op = async (t: string) => { await zoomCall(t, "PATCH", path, body); return true; };
  return (await asHost(ownerUserId, op, op)).host;
}

/** Deletes a meeting. Tries the owner's Zoom, then the company Zoom. */
export async function deleteMeetingForHost(ownerUserId: string | null | undefined, meetingId: string | number): Promise<"user" | "company"> {
  const path = `/meetings/${encodeURIComponent(String(meetingId))}`;
  const op = async (t: string) => { await zoomCall(t, "DELETE", path); return true; };
  return (await asHost(ownerUserId, op, op)).host;
}

/** An access token that can read the owner's recordings: their own when connected, else the company's. */
export async function getAccessTokenForHost(ownerUserId: string | null | undefined): Promise<string> {
  return (await asHost(ownerUserId, async (t) => t, async (t) => t)).value;
}

async function transcriptWith(token: string, meetingId: string | number): Promise<string | null> {
  const res = await zoomCall(token, "GET", `/meetings/${encodeURIComponent(String(meetingId))}/recordings`);
  const data = await res.json();
  const files = (data.recording_files ?? []) as Array<{
    file_type?: string;
    recording_type?: string;
    download_url?: string;
  }>;
  const transcripts = files.filter(
    (f) => f.file_type === "TRANSCRIPT" || f.recording_type === "audio_transcript",
  );
  if (transcripts.length === 0) return null;

  const parts: string[] = [];
  for (const t of transcripts) {
    if (!t.download_url) continue;
    // download_access_token param is more reliable than Bearer for recording downloads
    const url = `${t.download_url}${t.download_url.includes("?") ? "&" : "?"}access_token=${token}`;
    const dl = await fetch(url);
    if (!dl.ok) {
      console.error(`[zoom] transcript download ${dl.status}`);
      continue;
    }
    parts.push(await dl.text());
  }
  return parts.length ? parts.join("\n\n") : null;
}

/**
 * Fetch cloud recording transcript(s) for a Zoom meeting.
 * Returns concatenated VTT text across all TRANSCRIPT recording files.
 * Pass the calendar owner's user id so a meeting hosted on their own Zoom can be read.
 */
export async function fetchMeetingTranscript(meetingId: string | number, ownerUserId?: string | null): Promise<string | null> {
  try {
    const r = await asHost(ownerUserId, (t) => transcriptWith(t, meetingId), (t) => transcriptWith(t, meetingId));
    return r.value;
  } catch (e) {
    console.error(`[zoom] fetch recordings failed: ${(e as Error).message}`);
    return null;
  }
}

/**
 * A fresh host (start) link for a meeting. Zoom's start links stop working a couple of hours after they are
 * issued, so emails sent close to the meeting ask for a new one. Null when Zoom can't give one.
 */
export async function freshStartUrlForHost(ownerUserId: string | null | undefined, meetingId: string | number): Promise<string | null> {
  try {
    const path = `/meetings/${encodeURIComponent(String(meetingId))}`;
    const op = async (t: string) => ((await (await zoomCall(t, "GET", path)).json()) as { start_url?: string }).start_url ?? null;
    return (await asHost(ownerUserId, op, op)).value;
  } catch (e) {
    console.warn(`[zoom] fresh start link failed: ${(e as Error).message}`);
    return null;
  }
}
