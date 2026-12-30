// Scheduled CRM import (Dec 23 2026, Niko). Daily cron (x-cron-secret) runs every active firm_crm_feeds row; a firm
// manager or NewLight staff can run one feed now with { feed_id }. Reads the CSV (max 5 MB), maps it with the same
// rules as the browser import (_shared/crmCsv.ts) and hands the rows to firm_crm_feed_apply, which updates matches
// (CRM id, then email, then name) and adds the rest. Rules in _shared/crmFeedRules.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { cronAuthorized, getCaller } from "../_shared/auth.ts";
import { directLink, feedRows, feedUrlOk } from "../_shared/crmFeedRules.ts";
import { syncWealthbox } from "../_shared/wealthboxSync.ts";
import { syncLoxoNames } from "../_shared/loxoSync.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MAX_BYTES = 5_000_000;

async function runFeed(sb: any, f: any) {
  const url = feedUrlOk(f.url);
  let status = "ok", counts: Record<string, number> = {};
  try {
    if (!url) throw new Error("Link must be a public https address");
    const res = await fetch(directLink(url), { redirect: "follow", signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`The link answered ${res.status}`);
    if (!feedUrlOk(res.url)) throw new Error("The link redirected somewhere not allowed");
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error("File is over 5 MB");
    if (/^\s*<(!doctype|html)/i.test(text)) throw new Error("The link returned a web page, not a CSV (publish or share it as a CSV file)");
    const { rows, skipped, mapping } = feedRows(text, f.mapping);
    if (!rows.length) throw new Error("No rows with a name found");
    const { data, error } = await sb.rpc("firm_crm_feed_apply", { p_client_id: f.client_id, p_source: f.provider || "feed", p_rows: rows, p_kind: f.side || null });
    if (error) throw new Error(error.message);
    counts = { ...(data || {}), skipped };
    if (!f.mapping || !Object.keys(f.mapping).length) await sb.from("firm_crm_feeds").update({ mapping }).eq("id", f.id);
  } catch (e) {
    status = String((e as Error)?.message || e).slice(0, 300);
  }
  await sb.from("firm_crm_feeds").update({ last_run_at: new Date().toISOString(), last_status: status, last_counts: counts }).eq("id", f.id);
  return { id: f.id, status, counts };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));

  // Dec 29 2026: accept the vault NL_BILLING_CRON_SECRET too (the cron job sends that; CRON_SECRET env is not set).
  if (await cronAuthorized(req, sb)) {
    const { data: feeds } = await sb.from("firm_crm_feeds").select("*").eq("active", true).limit(500);
    const out = [];
    for (const f of feeds || []) out.push(await runFeed(sb, f));
    // Connected CRMs (Wealthbox) sync in the same nightly run.
    const { data: conns } = await sb.from("firm_crm_connections").select("client_id, token").eq("provider", "wealthbox").limit(500);
    for (const c of conns || []) out.push({ id: `wealthbox:${c.client_id}`, ...(await syncWealthbox(sb, c)) });
    // Dec 29 2026: Loxo names for "Already in Loxo" on recruiter Dialers.
    const { data: lx } = await sb.from("firm_crm_connections").select("client_id, token, config").eq("provider", "loxo").limit(200);
    for (const c of lx || []) { try { out.push({ id: `loxo:${c.client_id}`, ...(await syncLoxoNames(sb, c, { pages: 100, ms: 20_000 })) }); } catch (e) { out.push({ id: `loxo:${c.client_id}`, status: String(e) }); } }
    return json({ ran: out.length, results: out });
  }

  const c = await getCaller(req, sb);
  if (!c.ok) return json({ error: c.error }, c.status);
  const { data: f } = await sb.from("firm_crm_feeds").select("*").eq("id", String(body?.feed_id || "")).maybeSingle();
  if (!f) return json({ error: "Feed not found" }, 404);
  if (!(c.isAdmin || c.isOperator)) {
    const { data: mgr } = await sb.rpc("firm_user_manages", { p_user_id: c.userId, p_client_id: f.client_id });
    if (!mgr) return json({ error: "Managers only" }, 403);
  }
  return json(await runFeed(sb, f));
});
