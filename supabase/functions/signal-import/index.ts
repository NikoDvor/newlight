// Signal-lead import (Dec 23 2026, Niko). The account's own Claude scheduled task (AdvizorPro connector, his license)
// posts each weekday pull here with the account's import key (header x-import-key). Two actions:
//   { "action": "status" }  → is today a dialing day (account time zone), the daily floor/cap and split, what's waiting.
//                              The pull checks this first and skips non-dialing days.
//   { "leads": [...], "closures": [...] } → leads land in the account's lead pool (one per firm or person, signals
//                              stacked) and the strongest move into the dialer up to the cap; closures are applied at 9 PM.
// Only the key's hash is stored (firm_recruiter_settings.import_key_hash). Rules: _shared/signalRules.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { laneSplit } from "../_shared/leadPlan.ts";
import { MAX_ALERTS_PER_CALL, normalizeAlertRow } from "../_shared/alertRows.ts";
import { MAX_CLOSURES_PER_CALL, MAX_LEADS_PER_CALL, normalizeClosure, normalizeSignalLead } from "../_shared/signalRules.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-import-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(withErrorLog("signal-import", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const key = (req.headers.get("x-import-key") || "").trim();
  if (!/^nlsig_[0-9a-f]{48}$/.test(key)) return json({ error: "Missing or invalid import key" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: s } = await sb.from("firm_recruiter_settings").select("client_id, dialing_days, daily_min, daily_max, firm_share, candidate_share, addons, pulls_per_night, leads_per_pull, ma_pct, min_tier, fill_short_with_b, search_run_dow").eq("import_key_hash", await sha256(key)).maybeSingle();
  if (!s) return json({ error: "Unknown import key" }, 401);
  const { data: client } = await sb.from("clients").select("business_name, timezone, status").eq("id", s.client_id).maybeSingle();
  if (!client || client.status === "archived") return json({ error: "Account not active" }, 403);
  const tz = client.timezone || "America/Los_Angeles";
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz }).format(new Date()));
  // Week-by-week days (set in the weekly check-in) win over the default pattern; same rule as src/lib/dialingWeeks.ts.
  const localDay = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const ld = new Date(`${localDay}T12:00:00Z`); ld.setUTCDate(ld.getUTCDate() - ((ld.getUTCDay() + 6) % 7));
  const { data: wk } = await sb.from("firm_dialing_weeks").select("days").eq("client_id", s.client_id).eq("week_start", ld.toISOString().slice(0, 10)).maybeSingle();
  const weekDays: number[] = wk?.days || s.dialing_days || [1, 2, 3, 4, 5];
  const dialingDay = weekDays.includes(dow);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Send JSON" }, 400);

  if (body.action === "status") {
    const { data: sum } = await sb.from("firm_lead_pool").select("id", { count: "exact", head: true }).eq("client_id", s.client_id).eq("source", "signal").eq("status", "new");
    return json({ account: client.business_name, time_zone: tz, dialing_day: dialingDay, dialing_days_this_week: weekDays, default_dialing_days: s.dialing_days,
      daily_min: s.daily_min, daily_max: s.daily_max, firm_share: s.firm_share, candidate_share: s.candidate_share,
      signal_leads_on: s.addons?.signal_leads !== false, waiting: (sum as any) ?? null,
      // Overnight plan: each pull takes up to leads_per_pull, fully enriched, strongest tier first; the 7:45 AM release
      // moves the best into the dialer.
      pulls_per_night: s.pulls_per_night ?? 2, leads_per_pull: s.leads_per_pull ?? 20,
      // Dec 23 2026 (Mike meeting): business leads split into salary-role firms and M&A firms; tier A only unless set
      // lower. Send each lead with lane 'salary' | 'ma' (M&A: an owner with 75%+, signal type 'ma_target').
      lead_mix: { ...laneSplit(s.firm_share ?? 40, s.ma_pct ?? 40), ma_pct: s.ma_pct ?? 40, min_tier: s.min_tier ?? "A", fill_short_with_b: !!s.fill_short_with_b },
      // Candidate runs: for each open job search with run_today, find up to its quota of advisors matching its
      // requirements and send them as list 'candidate' with that search_id. Dec 31 2026: quota = target − found (each
      // search starts at 10, "Get 10 more" raises target); searches already at target aren't listed.
      searches: (await sb.rpc("firm_search_runs", { p_client_id: s.client_id })).data ?? [],
      // Pasted CFP Board / Indeed / LinkedIn posts that have no phone yet: look these firms up in AdvizorPro first and
      // send them back as leads with the same name and state; they merge and become callable.
      to_enrich: (await sb.rpc("firm_signal_to_enrich", { p_client_id: s.client_id, p_limit: 100 })).data ?? [],
      // Job-alert emails: read new LinkedIn / Indeed / CFP Board saved-search alerts in this inbox (the firm's own
      // email connector, read-only) received after alerts_read_through, then POST { action: "alerts", alerts: [...] }.
      alert_inbox: s.addons?.alert_inbox?.connector_on ? { address: s.addons.alert_inbox.address || null, platforms: s.addons.alert_inbox.platforms || [], read_through: s.addons.alert_inbox.read_through || null,
        format: "POST { action: 'alerts', alerts: [{ platform: 'linkedin'|'indeed'|'cfp_board', kind: 'jobs'|'people', name (firm, or person for people), title, firm (people only), city, state, pay, posted, url, received_at }] }" } : null,
      format: "POST { leads: [{ list: 'firm'|'candidate', lane: 'salary'|'ma'|'candidate', search_id (candidates), name, contact_name, title, crd, email, phone, city, state, linkedin, fit_score, signals: [{ type, label, date: 'YYYY-MM-DD', source, url }], firm_detail: { aum, aum_growth_1y_pct, aum_growth_3y_pct, employees, total_reps, advisory_clients, avg_account_size, custodians, fee_structures, ownership, owner_75_pct, advisors_lost_12m, role_posted, role_pay, role_posted_on, role_source, website, linkedin_url }, contacts: [{ full_name, title, is_owner, mobile_phone, office_phone, email, linkedin_url, years_experience, designations, licenses, prior_firm, current_firm_since, crd }], columns: {…} }], closures: [{ kind: 'position_filled'|'candidate_moved'|'firm_gone'|'job_removed', crd|email|phone, detail, date, source }] }" });
  }

  const rawLeads = Array.isArray(body.leads) ? body.leads : [];
  const rawClosures = Array.isArray(body.closures) ? body.closures : [];
  if (rawLeads.length > MAX_LEADS_PER_CALL || rawClosures.length > MAX_CLOSURES_PER_CALL) return json({ error: `Send at most ${MAX_LEADS_PER_CALL} leads and ${MAX_CLOSURES_PER_CALL} closures per call` }, 413);
  const leads = rawLeads.map(normalizeSignalLead).filter(Boolean);
  const closures = rawClosures.map(normalizeClosure).filter(Boolean);
  if (body.action === "alerts") {
    const raw = Array.isArray(body.alerts) ? body.alerts : [];
    if (raw.length > MAX_ALERTS_PER_CALL) return json({ error: `Send at most ${MAX_ALERTS_PER_CALL} alert rows per call` }, 413);
    const rows = raw.map((a: unknown) => normalizeAlertRow(a)).filter(Boolean) as NonNullable<ReturnType<typeof normalizeAlertRow>>[];
    const out: Record<string, number> = {};
    for (const p of ["linkedin", "indeed", "cfp_board"]) {
      const part = rows.filter((x) => x.platform === p);
      if (!part.length) continue;
      const { data: res, error: e } = await sb.rpc("firm_signal_paste", { p_client_id: s.client_id, p_origin: p, p_rows: part });
      if (e) { console.error("[signal-import alerts]", e.message); return json({ error: "Couldn't save the alerts. Try again." }, 500); }
      for (const [k, v] of Object.entries(res || {})) out[k] = (out[k] || 0) + Number(v || 0);
    }
    const newest = raw.map((a: any) => Date.parse(a?.received_at)).filter((n: number) => !isNaN(n)).sort().pop();
    if (newest) await sb.from("firm_recruiter_settings").update({ addons: { ...s.addons, alert_inbox: { ...(s.addons?.alert_inbox || {}), read_through: new Date(newest).toISOString() } } }).eq("client_id", s.client_id);
    return json({ ok: true, received: raw.length, rejected: raw.length - rows.length, ...out });
  }

  const source = ["claude_task", "claude_api", "csv", "manual"].includes(body.source) ? body.source : "claude_task";
  const { data, error } = await sb.rpc("firm_signal_ingest", { p_client_id: s.client_id, p_leads: leads, p_closures: closures, p_source: source });
  if (error) { console.error("[signal-import]", error.message); return json({ error: "Couldn't save the pull. Try again." }, 500); }
  return json({ ok: true, dialing_day: dialingDay, received: rawLeads.length, rejected: rawLeads.length - leads.length, ...data });
}));
