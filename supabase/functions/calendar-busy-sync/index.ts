// Busy times from each person's own calendar (Dec 28 2026, Niko · Day 3). Hourly cron (x-cron-secret) or a signed-in
// person's "Sync now" ({ action: "mine" }): read their pasted private iCal link (https only, no internal hosts),
// keep only start/end of busy events for the next 60 days (busyBlocks), and replace their calendar_busy rows.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { busyBlocks } from "../_shared/icsBusy.ts";
import { feedUrlOk } from "../_shared/crmFeedRules.ts";
import { getCaller, cronAuthorized } from "../_shared/auth.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";
import { syncConnection } from "../_shared/calendarSync.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function syncOne(sb: any, userId: string, raw: string) {
  const url = feedUrlOk(raw.replace(/^webcal:\/\//i, "https://"));
  if (!url) return sb.rpc("calendar_busy_replace", { p_user: userId, p_blocks: [], p_error: "That link can't be read. Paste the https link that ends in .ics" });
  try {
    // Follow at most 3 redirects, re-checking each address (never an internal host).
    let res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { Accept: "text/calendar" } });
    for (let hop = 0; hop < 3 && res.status >= 300 && res.status < 400; hop++) {
      const next = feedUrlOk(new URL(res.headers.get("location") || "", url).toString());
      if (!next) break;
      res = await fetch(next, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { Accept: "text/calendar" } });
    }
    if (!res.ok) return sb.rpc("calendar_busy_replace", { p_user: userId, p_blocks: [], p_error: `Your calendar answered ${res.status}. Copy the private link again.` });
    const text = (await res.text()).slice(0, 8_000_000);
    if (!text.includes("BEGIN:VCALENDAR")) return sb.rpc("calendar_busy_replace", { p_user: userId, p_blocks: [], p_error: "That link isn't a calendar file (.ics)." });
    return sb.rpc("calendar_busy_replace", { p_user: userId, p_blocks: busyBlocks(text, { days: 60 }), p_error: null });
  } catch (e) {
    return sb.rpc("calendar_busy_replace", { p_user: userId, p_blocks: [], p_error: `Couldn't reach your calendar (${(e as Error).message.slice(0, 80)}).` });
  }
}

Deno.serve(withErrorLog("calendar-busy-sync", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({}));
  if (body?.action === "mine") {
    const caller = await getCaller(req, sb);
    if (!caller.ok) return json({ error: "Sign in first" }, 401);
    const { data } = await sb.from("calendar_links").select("busy_url").eq("user_id", caller.userId).maybeSingle();
    if (!data?.busy_url) return json({ ok: true, count: 0 });
    await syncOne(sb, caller.userId, data.busy_url);
    const { data: after } = await sb.from("calendar_links").select("busy_count, busy_error").eq("user_id", caller.userId).maybeSingle();
    return json({ ok: !after?.busy_error, count: after?.busy_count ?? 0, error: after?.busy_error ?? null });
  }
  if (!(await cronAuthorized(req, sb))) return json({ error: "Not allowed" }, 401);
  const { data: rows, error } = await sb.rpc("calendar_busy_targets");
  if (error) throw new Error(`calendar_busy_targets: ${error.message}`);
  let n = 0;
  for (const r of (rows || []) as { user_id: string; busy_url: string }[]) { await syncOne(sb, r.user_id, r.busy_url); n++; }
  // Dec 28 2026: Connect Calendar (Google / Microsoft) — meetings out, busy times in.
  const { data: conns } = await sb.from("calendar_connections").select("*").neq("status", "reconnect");
  let c2 = 0;
  for (const c of conns || []) { try { await syncConnection(sb, c); c2++; } catch { /* status saved on the row */ } }
  return json({ ok: true, synced: n, connected: c2 });
}));
