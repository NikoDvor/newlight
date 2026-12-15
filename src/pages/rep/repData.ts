import { useCallback, useEffect, useState } from "react";
import { db } from "@/pages/firm/firmUi";

/** One salesman's own work in a firm: their calls, meetings, leads and lead rules. Always filtered by rep. */
export interface RepCall { id: string; rep_id: string | null; lead_id: string | null; household_id: string | null; outcome: string; objection: string | null; notes: string | null; called_at: string }
export interface RepMeeting { id: string; rep_id: string | null; household_id: string | null; lead_id: string | null; kind: string; starts_at: string; outcome: string | null; next_stage: string | null; objections: string[] | null; notes: string | null }
export interface RepLead { id: string; source: string; business_name: string; contact_name: string | null; title: string | null; phone: string | null; email: string | null; city: string | null; state: string | null; status: string; attempts: number; last_called_at: string | null; callback_at: string | null; household_id: string | null; created_at: string; assigned_to: string | null }
export interface RepRules { rep_name: string | null; rep_email: string | null; sources: string[] | null; cities: string[] | null; zips: string[] | null; states: string[] | null; specialties: string[] | null; daily_dials: number | null; weekly_meetings: number | null; pull_size: number | null; active: boolean }

export function useRepWork(firmId: string, me: string) {
  const [calls, setCalls] = useState<RepCall[]>([]);
  const [meetings, setMeetings] = useState<RepMeeting[]>([]);
  const [leads, setLeads] = useState<RepLead[]>([]);
  const [rules, setRules] = useState<RepRules | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    if (!me) return;
    const since = new Date(Date.now() - 370 * 864e5).toISOString();
    const [c, m, l, r] = await Promise.all([
      db.from("firm_calls").select("id, rep_id, lead_id, household_id, outcome, objection, notes, called_at").eq("client_id", firmId).eq("rep_id", me).gte("called_at", since).order("called_at", { ascending: false }).limit(8000),
      db.from("firm_meetings").select("id, rep_id, household_id, lead_id, kind, starts_at, outcome, next_stage, objections, notes").eq("client_id", firmId).eq("rep_id", me).order("starts_at", { ascending: false }).limit(5000),
      db.from("firm_lead_pool").select("id, source, business_name, contact_name, title, phone, email, city, state, status, attempts, last_called_at, callback_at, household_id, created_at, assigned_to").eq("client_id", firmId).eq("assigned_to", me).order("created_at", { ascending: false }).limit(5000),
      db.from("firm_lead_rules").select("rep_name, rep_email, sources, cities, zips, states, specialties, daily_dials, weekly_meetings, pull_size, active").eq("client_id", firmId).eq("rep_user_id", me).maybeSingle(),
    ]);
    setCalls(c.data || []); setMeetings(m.data || []); setLeads(l.data || []); setRules(r.data || null);
    const hh = [...new Set((m.data || []).map((x: RepMeeting) => x.household_id).filter(Boolean))] as string[];
    const nm: Record<string, string> = {};
    for (const x of l.data || []) nm[`lead:${x.id}`] = x.business_name || x.contact_name || "Lead";
    if (hh.length) { const { data } = await db.from("firm_households").select("id, name").in("id", hh.slice(0, 500)); for (const x of data || []) nm[x.id] = x.name; }
    setNames(nm); setLoaded(true);
  }, [firmId, me]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const bump = () => { if (document.visibilityState === "visible") load(); };
    const i = setInterval(bump, 300_000);
    document.addEventListener("visibilitychange", bump);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", bump); };
  }, [load]);
  const meetingName = (m: { household_id: string | null; lead_id: string | null }) => (m.household_id && names[m.household_id]) || (m.lead_id && names[`lead:${m.lead_id}`]) || "Prospect";
  return { calls, meetings, leads, rules, loaded, reload: load, meetingName };
}

/** Claim up to n unclaimed new leads that match the salesman's rules (city/state/source). Returns how many were claimed. */
export async function claimLeads(firmId: string, me: string, rules: RepRules | null, n: number): Promise<number> {
  let q = db.from("firm_lead_pool").select("id").eq("client_id", firmId).is("assigned_to", null).eq("status", "new");
  if (rules?.cities?.length) q = q.in("city", rules.cities);
  else if (rules?.states?.length) q = q.in("state", rules.states);
  const { data } = await q.order("created_at", { ascending: true }).limit(Math.max(1, Math.min(n, 500)));
  const ids = (data || []).map((x: { id: string }) => x.id);
  if (!ids.length) return 0;
  const { data: got, error } = await db.from("firm_lead_pool").update({ assigned_to: me, updated_at: new Date().toISOString() }).in("id", ids).is("assigned_to", null).select("id");
  if (error) throw error;
  return (got || []).length;
}

/**
 * Fill my list now: runs the lead autopilot for me (claims matching unclaimed leads, then pulls fresh registry leads).
 * If the autopilot isn't switched on yet, falls back to claiming from the pool.
 */
export async function refillMyList(firmId: string, me: string, rules: RepRules | null, n: number): Promise<{ claimed: number; pulled: number; note?: string }> {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data, error } = await supabase.functions.invoke("firm-lead-autopilot", { body: { client_id: firmId, force: true } });
  if (!error && data && !data.error) {
    const r = (data.report || [])[0] || {};
    return { claimed: data.claimed || 0, pulled: data.pulled || 0, note: (r.notes || [])[0] };
  }
  return { claimed: await claimLeads(firmId, me, rules, n), pulled: 0 };
}
