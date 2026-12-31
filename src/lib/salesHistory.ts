import { supabase } from "@/integrations/supabase/client";
import { inPeriod, type Period } from "@/lib/periods";
import { getAccountScope } from "@/lib/accountScope";

/**
 * NewLight sales history (admin-owned rows only). The app doesn't store "became warm/hot" moments,
 * so each lead's milestones are rebuilt from timestamps it does store:
 *   warm  = first discovery meeting booked (bdr_calendar_events.created_at)
 *   hot   = Onboarding Prep (2) done (crm_deals.close_prep_completed_at), else first closing meeting booked
 *   won   = paid + signed on Pay & Sign (crm_deals.paid_signed_at)
 *   lost  = crm_deals.lost_at, else the lead's close-out time when its stage is lost
 */
export interface HistLead {
  id: string; user_id: string; business_name: string | null; owner_name: string | null; created_at: string;
  warmAt: string | null; hotAt: string | null; wonAt: string | null; lostAt: string | null; lostReason: string | null;
  value: number;
}
export interface HistMeeting { id: string; lead_id: string; user_id: string; kind: string; attendance: string; starts_at: string; created_at: string; first: boolean }
export interface HistObjection { category: string; kind: string | null; created_at: string; user_id: string | null; lead_id: string | null }
export interface HistData { leads: HistLead[]; meetings: HistMeeting[]; objections: HistObjection[]; reps: { id: string; name: string }[]; firstDate: string | null }

async function pageAll<T>(q: (from: number, to: number) => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error || !data?.length) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
const minIso = (a: string | null, b: string | null) => (!a ? b : !b ? a : a < b ? a : b);

// Keyed by the open account (and recruiter list), so a firm never sees NewLight's numbers or another firm's.
let cache: { at: number; key: string; data: HistData } | null = null;
const scopeKey = () => { const sc = getAccountScope(); let side = ""; try { side = sessionStorage.getItem("nl-recruiter-side") || ""; } catch { /* ignore */ } return sc ? `${sc.clientId}:${side}` : "nl"; };

/** Loads once per 5 minutes (the database is small — keep load light). */
export async function loadSalesHistory(force = false): Promise<HistData> {
  const key = scopeKey();
  if (!force && cache && cache.key === key && Date.now() - cache.at < 5 * 60_000) return cache.data;
  const db = supabase as any;
  // Inside a firm account the scoped client already limits rows to that firm (firm_* tables); NewLight's own are client_id null.
  const firm = !!getAccountScope();
  const own = (q: any) => (firm ? q : q.is("client_id", null));
  const [leadRows, eventRows, objRows] = await Promise.all([
    pageAll<any>((f, t) => own(db.from("nl_bdr_leads")
      .select("id,user_id,business_name,owner_name,created_at,updated_at,pipeline_stage,status,closed_out_at,closed_out_reason,crm_deal_id,estimated_annual_value,dead_at,dead_reason"))
      .order("id").range(f, t)),
    pageAll<any>((f, t) => own(db.from("bdr_calendar_events")
      .select("id,lead_id,user_id,meeting_kind,attendance,starts_at,created_at,reschedule_count,is_extra"))
      .in("meeting_kind", ["discovery", "closing", "onboarding"]).not("lead_id", "is", null).order("id").range(f, t)),
    pageAll<any>((f, t) => db.from("nl_bdr_objections")
      .select("objection_category,meeting_kind,created_at,user_id,lead_id").order("created_at").range(f, t)),
  ]);
  const dealIds = Array.from(new Set(leadRows.map((l) => l.crm_deal_id).filter(Boolean)));
  const deals: any[] = [];
  for (let i = 0; i < dealIds.length; i += 200) {
    const { data } = await db.from("crm_deals")
      .select("id,close_prep_completed_at,paid_signed_at,lost_at,lost_reason,initial_fee,deal_value")
      .in("id", dealIds.slice(i, i + 200));
    deals.push(...(data || []));
  }
  const dealMap = new Map(deals.map((d) => [d.id, d]));

  const byLead = new Map<string, { warm: string | null; closing: string | null }>();
  const meetings: HistMeeting[] = eventRows.map((e) => {
    const m = byLead.get(e.lead_id) || { warm: null, closing: null };
    if (e.meeting_kind === "discovery") m.warm = minIso(m.warm, e.created_at);
    if (e.meeting_kind === "closing") m.closing = minIso(m.closing, e.created_at);
    byLead.set(e.lead_id, m);
    return {
      id: e.id, lead_id: e.lead_id, user_id: e.user_id, kind: e.meeting_kind, attendance: e.attendance || "pending",
      starts_at: e.starts_at, created_at: e.created_at, first: !e.reschedule_count && !e.is_extra,
    };
  });

  const leads: HistLead[] = leadRows.map((l) => {
    const d = l.crm_deal_id ? dealMap.get(l.crm_deal_id) : null;
    const m = byLead.get(l.id);
    const lostAt = d?.lost_at || l.dead_at || (l.pipeline_stage === "lost" ? (l.closed_out_at || l.updated_at) : null);
    // Firm accounts have no Pay & Sign: won = the lead's stage is won (its last change), hot = stage hot/won.
    if (firm) {
      const won = l.pipeline_stage === "won" ? (l.updated_at || l.created_at) : null;
      const hot = m?.closing || (["hot", "won"].includes(l.pipeline_stage) ? (l.updated_at || l.created_at) : null);
      return {
        id: l.id, user_id: l.user_id, business_name: l.business_name, owner_name: l.owner_name, created_at: l.created_at,
        warmAt: m?.warm || null, hotAt: hot, wonAt: won, lostAt: won ? null : (l.dead_at || null),
        lostReason: l.dead_reason || l.closed_out_reason || null, value: Number(l.estimated_annual_value || 0),
      };
    }
    return {
      id: l.id, user_id: l.user_id, business_name: l.business_name, owner_name: l.owner_name, created_at: l.created_at,
      warmAt: m?.warm || null,
      hotAt: d?.close_prep_completed_at || m?.closing || null,
      wonAt: d?.paid_signed_at || null,
      lostAt: d?.paid_signed_at ? null : lostAt,
      lostReason: d?.lost_reason || l.closed_out_reason || null,
      value: Number(d?.initial_fee || d?.deal_value || l.estimated_annual_value || 0),
    };
  });
  const leadIds = new Set(leads.map((l) => l.id));
  const objections: HistObjection[] = objRows
    .filter((o) => !o.lead_id || leadIds.has(o.lead_id))
    .map((o) => ({ category: o.objection_category || "Other", kind: o.meeting_kind, created_at: o.created_at, user_id: o.user_id, lead_id: o.lead_id }));

  // Everyone who owns a lead or held a meeting — removed salesmen keep their name so their past numbers stay readable.
  const repIds = Array.from(new Set([...leads.map((l) => l.user_id), ...meetings.map((m) => m.user_id)].filter(Boolean)));
  const [{ data: profs }, { data: gone }] = repIds.length
    ? await Promise.all([
        db.from("employee_profiles").select("user_id, full_name").in("user_id", repIds),
        db.from("nl_removed_salesmen").select("user_id, full_name").in("user_id", repIds),
      ])
    : [{ data: [] }, { data: [] }];
  const named = new Map<string, string>();
  ((gone || []) as any[]).forEach((g) => named.set(g.user_id, `${g.full_name || "Former salesman"} (removed)`));
  ((profs || []) as any[]).forEach((p) => { if (p.full_name) named.set(p.user_id, p.full_name); });
  const reps = Array.from(named.entries()).map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const firstDate = [...leads.map((l) => l.warmAt), ...meetings.map((m) => m.created_at)].filter(Boolean).sort()[0] || null;

  const data = { leads, meetings, objections, reps, firstDate };
  cache = { at: Date.now(), key, data };
  return data;
}

export interface PeriodStats {
  newLeads: number; warm: number; hot: number; won: number; lost: number;
  firstMeetingsBooked: number; meetingsHeld: number; noShows: number; showRate: number | null;
  /** Of leads whose first meeting was booked in this period: won ÷ (won + lost). Open ones excluded. */
  cohortClose: number | null; cohortWon: number; cohortDecided: number; cohortOpen: number;
  /** Deals decided in this period: won ÷ (won + lost). */
  winRate: number | null;
  wonValue: number;
  objections: { category: string; count: number }[]; objectionTotal: number; objectionsPerMeeting: number | null;
  lostReasons: { reason: string; count: number }[];
}

export function filterRep(d: HistData, rep: string): HistData {
  if (!rep || rep === "all") return d;
  return {
    ...d,
    leads: d.leads.filter((l) => l.user_id === rep),
    meetings: d.meetings.filter((m) => m.user_id === rep),
    objections: d.objections.filter((o) => o.user_id === rep),
  };
}

const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  xs.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
  return Array.from(m.entries()).map(([k, count]) => ({ k, count })).sort((a, b) => b.count - a.count);
};

export function statsFor(d: HistData, p: Period): PeriodStats {
  const warmLeads = d.leads.filter((l) => inPeriod(l.warmAt, p));
  const cohortWon = warmLeads.filter((l) => l.wonAt).length;
  const cohortLost = warmLeads.filter((l) => !l.wonAt && l.lostAt).length;
  const wonLeads = d.leads.filter((l) => inPeriod(l.wonAt, p));
  const lostLeads = d.leads.filter((l) => inPeriod(l.lostAt, p));
  const held = d.meetings.filter((m) => inPeriod(m.starts_at, p) && m.attendance === "attended").length;
  const noShows = d.meetings.filter((m) => inPeriod(m.starts_at, p) && m.attendance === "no_show").length;
  const objs = d.objections.filter((o) => inPeriod(o.created_at, p));
  return {
    newLeads: d.leads.filter((l) => inPeriod(l.created_at, p)).length,
    warm: warmLeads.length,
    hot: d.leads.filter((l) => inPeriod(l.hotAt, p)).length,
    won: wonLeads.length,
    lost: lostLeads.length,
    firstMeetingsBooked: d.meetings.filter((m) => m.kind === "discovery" && m.first && inPeriod(m.created_at, p)).length,
    meetingsHeld: held, noShows,
    showRate: held + noShows ? held / (held + noShows) : null,
    cohortClose: cohortWon + cohortLost ? cohortWon / (cohortWon + cohortLost) : null,
    cohortWon, cohortDecided: cohortWon + cohortLost, cohortOpen: warmLeads.length - cohortWon - cohortLost,
    winRate: wonLeads.length + lostLeads.length ? wonLeads.length / (wonLeads.length + lostLeads.length) : null,
    wonValue: wonLeads.reduce((s, l) => s + l.value, 0),
    objections: tally(objs.map((o) => o.category)).map(({ k, count }) => ({ category: k, count })),
    objectionTotal: objs.length,
    objectionsPerMeeting: held ? objs.length / held : null,
    lostReasons: tally(lostLeads.map((l) => l.lostReason || "No reason given")).map(({ k, count }) => ({ reason: k, count })),
  };
}

export type Milestone = "new" | "warm" | "hot" | "won" | "lost";
export const MILESTONE_LABEL: Record<Milestone, string> = { new: "New leads", warm: "Became warm (first meeting booked)", hot: "Became hot (Onboarding Prep (2) / closing meeting)", won: "Won (paid & signed)", lost: "Lost" };

/** The leads behind a milestone count, for drill-down lists. */
export function leadsFor(d: HistData, p: Period, m: Milestone): HistLead[] {
  const key = { new: "created_at", warm: "warmAt", hot: "hotAt", won: "wonAt", lost: "lostAt" }[m] as keyof HistLead;
  return d.leads.filter((l) => inPeriod(l[key] as string | null, p))
    .sort((a, b) => String(b[key]).localeCompare(String(a[key])));
}
