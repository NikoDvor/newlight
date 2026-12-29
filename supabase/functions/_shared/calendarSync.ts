// Connect Calendar server side (Dec 28 2026, Niko): token refresh, busy-time read and meeting push for one connection.
// Rules and request shapes: _shared/calendarOAuth.ts (tested).
import { PROVIDERS, TOKEN_URL, tokenBody, googleBusy, microsoftBusy, eventBody, eventHash, pushStep, eventUrl, orphanPushes, type Provider, type AppEvent } from "./calendarOAuth.ts";

// Google needs the return address on a domain we own: the app page /oauth/calendar hands code + state to calendar-oauth.
export const REDIRECT = `${Deno.env.get("APP_URL") || "https://newlight-app.com"}/oauth/calendar`;
export function creds(p: Provider): { clientId: string; clientSecret: string } | null {
  const id = Deno.env.get(p === "google" ? "GOOGLE_CALENDAR_CLIENT_ID" : "MS_CLIENT_ID"), sec = Deno.env.get(p === "google" ? "GOOGLE_CALENDAR_CLIENT_SECRET" : "MS_CLIENT_SECRET");
  return id && sec ? { clientId: id, clientSecret: sec } : null;
}
export const configured = () => PROVIDERS.filter((p) => !!creds(p));

async function accessToken(sb: any, c: any): Promise<string> {
  if (c.access_token && c.access_expires_at && Date.parse(c.access_expires_at) > Date.now() + 60_000) return c.access_token;
  const k = creds(c.provider); if (!k) throw new Error("not set up");
  const res = await fetch(TOKEN_URL[c.provider as Provider], { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: tokenBody(c.provider, { ...k, redirectUri: REDIRECT, refreshToken: c.refresh_token }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) {
    const gone = /invalid_grant|interaction_required|consent/i.test(JSON.stringify(j));
    await sb.from("calendar_connections").update({ status: gone ? "reconnect" : "error", last_error: gone ? "Please connect your calendar again." : `Couldn't refresh (${res.status})` }).eq("id", c.id);
    throw new Error("token");
  }
  const patch: any = { access_token: j.access_token, access_expires_at: new Date(Date.now() + (Number(j.expires_in) || 3600) * 1000).toISOString() };
  if (j.refresh_token) patch.refresh_token = j.refresh_token;
  await sb.from("calendar_connections").update(patch).eq("id", c.id);
  return j.access_token;
}

export async function syncConnection(sb: any, c: any): Promise<{ pushed: number; busy: number }> {
  const p = c.provider as Provider;
  const tok = await accessToken(sb, c);
  const auth = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
  // 1. Meetings out.
  const { data: evs } = await sb.rpc("calendar_push_events", { p_user: c.user_id });
  const { data: prev } = await sb.from("calendar_event_pushes").select("event_id, external_id, pushed_hash").eq("user_id", c.user_id).eq("provider", p);
  const byId = new Map((prev || []).map((r: any) => [r.event_id, r]));
  let pushed = 0;
  for (const e of (evs || []) as AppEvent[]) {
    const pr: any = byId.get(e.id) || null;
    const step = pushStep(e, pr);
    if (step === "skip") continue;
    try {
      if (step === "delete") {
        await fetch(eventUrl(p, pr.external_id), { method: "DELETE", headers: auth });
        await sb.from("calendar_event_pushes").delete().eq("event_id", e.id).eq("provider", p);
      } else {
        const res = await fetch(eventUrl(p, step === "update" ? pr.external_id : null), { method: step === "update" ? "PATCH" : "POST", headers: auth, body: JSON.stringify(eventBody(p, e)) });
        if (res.status === 404 && step === "update") { await sb.from("calendar_event_pushes").delete().eq("event_id", e.id).eq("provider", p); continue; }
        if (!res.ok) continue;
        const j = await res.json().catch(() => ({}));
        await sb.from("calendar_event_pushes").upsert({ event_id: e.id, provider: p, user_id: c.user_id, external_id: j.id || pr?.external_id, pushed_hash: eventHash(e), updated_at: new Date().toISOString() }, { onConflict: "event_id,provider" });
      }
      pushed++;
    } catch { /* next time */ }
  }
  // 1b. Meetings deleted in the app (or given to someone else) come off the calendar too.
  const inWindow = new Set<string>(((evs || []) as AppEvent[]).map((e) => e.id));
  const missing = ((prev || []) as any[]).filter((r) => !inWindow.has(r.event_id)).map((r) => r.event_id);
  if (missing.length) {
    const stillThere = new Map<string, string>();
    for (const t of ["bdr_calendar_events", "firm_bdr_calendar_events"]) {
      const { data } = await sb.from(t).select("id, user_id").in("id", missing);
      for (const r of (data || []) as any[]) stillThere.set(r.id, r.user_id);
    }
    for (const r of orphanPushes((prev || []) as any[], inWindow, stillThere, c.user_id)) {
      try {
        if (r.external_id) {
          const res = await fetch(eventUrl(p, r.external_id), { method: "DELETE", headers: auth });
          if (!res.ok && res.status !== 404 && res.status !== 410) continue; // try again next time
        }
        await sb.from("calendar_event_pushes").delete().eq("event_id", r.event_id).eq("provider", p);
        pushed++;
      } catch { /* next time */ }
    }
  }
  // 2. Busy times in (next 60 days).
  const from = new Date().toISOString(), to = new Date(Date.now() + 60 * 86400_000).toISOString();
  let blocks: { s: string; e: string }[] = [];
  if (p === "google") {
    const r = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", { method: "POST", headers: auth, body: JSON.stringify({ timeMin: from, timeMax: to, items: [{ id: "primary" }] }) });
    blocks = googleBusy(await r.json().catch(() => ({})));
  } else {
    const own = new Set<string>(((prev || []) as any[]).map((r) => r.external_id).filter(Boolean));
    let url: string | null = `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${from}&endDateTime=${to}&$select=id,start,end,showAs,isCancelled&$top=500`;
    for (let i = 0; url && i < 6; i++) {
      const r: Response = await fetch(url, { headers: { ...auth, Prefer: 'outlook.timezone="UTC"' } });
      const j: Record<string, any> = await r.json().catch(() => ({}));
      blocks.push(...microsoftBusy(j, own));
      url = j["@odata.nextLink"] || null;
    }
  }
  // Google's free/busy includes the meetings we pushed: those are already booked in the app, so counting them is harmless.
  await sb.rpc("calendar_busy_replace_source", { p_user: c.user_id, p_source: p, p_blocks: blocks });
  await sb.from("calendar_connections").update({ status: "active", last_error: null, last_sync_at: new Date().toISOString() }).eq("id", c.id);
  return { pushed, busy: blocks.length };
}
