// Firm lead autopilot (Dec 15 2026): keeps every firm salesman's call list full, the way NewLight's nightly
// auto-pull does for our own salesmen. For each active salesman (firm_lead_rules) whose list of fresh leads is low:
//   1. claim unclaimed leads already in the firm's pool that match their territory, then
//   2. pull new leads from public registries (NPI, state business filings) for their sources, assigned to them.
// Triggers: nightly cron (x-cron-secret), a firm admin/NewLight admin for one firm, or a salesman for themselves.
// Rules for how much to pull live in _shared/firmAutopilotRules.ts (tested in src/test/firmAutopilot.test.ts).
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { cronAuthorized, getCaller, hasClientAccess } from "../_shared/auth.ts";
import { npi, sos, digits, type Lead } from "../_shared/firmLeadSources.ts";
import { refillNeed, pullPlans, type AutoRule } from "../_shared/firmAutopilotRules.ts";

const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function refillRep(sb: any, clientId: string, rule: AutoRule, force: boolean) {
  const rep = rule.rep_user_id as string;
  const { count: fresh } = await sb.from("firm_lead_pool").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("assigned_to", rep).eq("status", "new");
  const need = force ? Math.max(0, Math.min(rule.pull_size || 100, 500) - (fresh || 0)) : refillNeed(rule, fresh || 0);
  const res = { rep: rule.rep_name || rep, fresh: fresh || 0, need, claimed: 0, pulled: 0, notes: [] as string[] };
  if (!need) return res;

  // 1. Claim unclaimed leads that match the territory (oldest first).
  let q = sb.from("firm_lead_pool").select("id").eq("client_id", clientId).is("assigned_to", null).eq("status", "new");
  if (rule.cities?.length) q = q.in("city", rule.cities); else if (rule.states?.length) q = q.in("state", rule.states.map((s) => s.toUpperCase()));
  const { data: open } = await q.order("created_at", { ascending: true }).limit(need);
  if (open?.length) {
    const { data: got } = await sb.from("firm_lead_pool").update({ assigned_to: rep, updated_at: new Date().toISOString() }).in("id", open.map((x: any) => x.id)).is("assigned_to", null).select("id");
    res.claimed = got?.length || 0;
  }
  let left = need - res.claimed;

  // 2. Pull new leads from public registries for their sources.
  const plans = left > 0 ? pullPlans(rule, left) : [];
  if (left > 0 && !plans.length) res.notes.push("No registry matches these rules (needs a state; new-business filings only in CO and CT).");
  for (const p of plans) {
    if (left <= 0) break;
    let leads: Lead[] = [];
    try { leads = p.source === "npi" ? await npi(p.filters) : await sos(p.filters); } catch (e: any) { res.notes.push(e?.message || `${p.source} failed`); continue; }
    const srcKey = p.source === "sos" ? `sos_${String(p.filters.sos_state || "").toLowerCase()}` : "npi";
    const clean = leads.filter((l) => l.external_id && l.business_name);
    if (!clean.length) continue;
    const { data: have } = await sb.from("firm_lead_pool").select("external_id").eq("client_id", clientId).eq("source", srcKey).in("external_id", clean.map((l) => l.external_id).slice(0, 1000));
    const seen = new Set((have || []).map((h: any) => h.external_id));
    const add = clean.filter((l) => !seen.has(l.external_id)).slice(0, left);
    if (!add.length) continue;
    const { error } = await sb.from("firm_lead_pool").insert(add.map((l) => ({
      client_id: clientId, source: srcKey, ...l, phone_normalized: digits(l.phone) || null, phone: l.phone || null, is_business: true,
      assigned_to: rep, created_by: rep,
    })));
    if (error) { res.notes.push(error.message); continue; }
    res.pulled += add.length; left -= add.length;
  }
  return res;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    const started = Date.now();
    let firms: string[] = [];
    let onlyRep: string | null = null;
    const force = !!body.force;

    if (await cronAuthorized(req, sb)) {
      // Nightly: every firm with the sales system (step 3).
      const { data } = await sb.from("clients").select("id, active_steps").not("firm_type", "is", null);
      firms = (data || []).filter((c: any) => (c.active_steps || []).includes(3)).map((c: any) => c.id);
    } else {
      const caller = await getCaller(req, sb);
      if (!caller.ok) return json({ error: caller.error }, caller.status);
      const clientId = String(body.client_id || "");
      if (!clientId) return json({ error: "client_id required" }, 400);
      const { data: seat } = await sb.from("firm_reps").select("id").eq("client_id", clientId).eq("user_id", caller.userId).eq("active", true).maybeSingle();
      const isSalesman = caller.roles.includes("marketing_staff") && !caller.isAdmin;
      if (seat) onlyRep = caller.userId; // a salesman refills only their own list
      else if (isSalesman || !(await hasClientAccess(sb, caller.userId, clientId))) return json({ error: "No access to this firm" }, 403);
      firms = [clientId];
    }

    const report: any[] = [];
    for (const clientId of firms) {
      if (Date.now() - started > 120_000) { report.push({ client_id: clientId, skipped: "time limit" }); continue; }
      let q = sb.from("firm_lead_rules").select("*").eq("client_id", clientId).eq("active", true).not("rep_user_id", "is", null);
      if (onlyRep) q = q.eq("rep_user_id", onlyRep);
      const { data: rules } = await q;
      for (const rule of (rules || []) as AutoRule[]) {
        try { report.push({ client_id: clientId, ...(await refillRep(sb, clientId, rule, force)) }); }
        catch (e: any) { report.push({ client_id: clientId, rep: rule.rep_name, error: e?.message || "failed" }); }
      }
    }
    const claimed = report.reduce((t, r) => t + (r.claimed || 0), 0), pulled = report.reduce((t, r) => t + (r.pulled || 0), 0);
    return json({ firms: firms.length, salesmen: report.length, claimed, pulled, report });
  } catch (e: any) {
    return json({ error: e?.message || "Autopilot failed" }, 500);
  }
});
