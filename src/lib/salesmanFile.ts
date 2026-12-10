import { supabase } from "@/integrations/supabase/client";
import { fetchRows, loadProfile, loadSalesmen, type ProfileStats, type Salesman } from "@/lib/salesBoard";
import { ymd } from "@/lib/liveBelt";

/**
 * Team → Salesmen (Dec 9 2026): one file per salesman, like the client files. Sales side only.
 * Reads: employee_profiles, user_roles, nl_contractor_hires (+ signatures, W-9), nl_commission_entries / payouts,
 * nl_meeting_recordings, crm_deals (wins), nl_training_progress, nl_lead_territories, sales_rep_days_off.
 */
const db = supabase as any;
const ROLE_LABEL: Record<string, string> = { admin: "Admin", operator: "Head of Operations", marketing_staff: "Salesman", service_poc: "Service" };

/** Contractor paperwork status (nl_contractor_hires.status): invited → signed (all documents, W-9 still due) → active → ended. */
export const PAPERWORK_LABEL: Record<string, string> = {
  none: "None", invited: "Invited, not signed", signed: "Signed · W-9 due", active: "Active", ended: "Ended",
};
const DEMO_OR_INTERNAL = ["6e1a0c00-0000-4000-8000-00000000a001", "00000000-0000-0000-0000-0000000000ff"];

export interface SalesmanRow extends Salesman {
  email: string | null; roles: string[]; paperwork: string; w9: boolean; owed: number; wins: number;
}

/** Wins = clients won (one per client), same rule as Won Clients: paid + signed, real client accounts only. */
async function winsBy(ids: string[]): Promise<Map<string, number>> {
  const rows = await fetchRows(() => db.from("crm_deals").select("assigned_user, provisioned_client_id").in("assigned_user", ids)
    .not("provisioned_client_id", "is", null).or("paid_signed_at.not.is.null,pay_sign_status.eq.paid_signed").order("id"));
  const per = new Map<string, Set<string>>();
  rows.filter((d) => !DEMO_OR_INTERNAL.includes(d.provisioned_client_id)).forEach((d) => {
    if (!per.has(d.assigned_user)) per.set(d.assigned_user, new Set());
    per.get(d.assigned_user)!.add(d.provisioned_client_id);
  });
  return new Map(Array.from(per.entries()).map(([k, v]) => [k, v.size]));
}

/** Owed = earned lines not yet paid and already cleared (ACH clears 3 business days after receipt: earned_on). */
function owedOf(entries: any[], today: string) {
  const live = entries.filter((e) => e.status !== "reversed" && !e.payout_id);
  return {
    owed: live.filter((e) => !e.earned_on || e.earned_on <= today).reduce((t, e) => t + Number(e.amount || 0), 0),
    pending: live.filter((e) => e.earned_on && e.earned_on > today).reduce((t, e) => t + Number(e.amount || 0), 0),
  };
}

async function hiresFor(userIds: string[]) {
  if (!userIds.length) return [] as any[];
  const { data } = await db.from("nl_contractor_hires").select("*").in("user_id", userIds).order("created_at", { ascending: false });
  return (data || []) as any[];
}

export async function loadSalesmanList(): Promise<SalesmanRow[]> {
  const men = await loadSalesmen(true);
  const ids = men.map((m) => m.user_id);
  if (!ids.length) return [];
  const [{ data: profs, error: pe }, { data: roles }, hires, wins] = await Promise.all([
    db.from("employee_profiles").select("user_id, email").in("user_id", ids),
    db.from("user_roles").select("user_id, role").in("user_id", ids),
    hiresFor(ids),
    winsBy(ids),
  ]);
  if (pe) throw pe;
  const hireIds = hires.map((h) => h.id);
  const entries = hireIds.length
    ? await fetchRows(() => db.from("nl_commission_entries").select("hire_id, amount, payout_id, status, earned_on").in("hire_id", hireIds).is("payout_id", null).order("id"), 20000)
    : [];
  const today = ymd(new Date());
  return men.map((m) => {
    const mine = hires.filter((x) => x.user_id === m.user_id);
    const h = mine[0];
    const mineIds = new Set(mine.map((x) => x.id));
    return {
      ...m,
      email: ((profs || []) as any[]).find((p) => p.user_id === m.user_id)?.email || null,
      roles: Array.from(new Set(((roles || []) as any[]).filter((r) => r.user_id === m.user_id).map((r) => ROLE_LABEL[r.role] || r.role))),
      paperwork: h?.status || "none",
      w9: !!h?.w9_received_at,
      owed: owedOf(entries.filter((e) => mineIds.has(e.hire_id)), today).owed,
      wins: wins.get(m.user_id) || 0,
    } as SalesmanRow;
  });
}

export interface SalesmanFile {
  profile: any; roles: string[]; hire: any | null; signatures: any[];
  commission: { owed: number; pending: number; paid: number; entries: any[]; payouts: any[] };
  recordings: any[]; today: ProfileStats; week: ProfileStats;
  career: { wins: number; firstMeetings: number; leads: number };
  training: { chaptersDone: number; chaptersTotal: number; lastAt: string | null };
  territories: any[]; daysWorked: string[];
}

export async function loadSalesmanFile(userId: string): Promise<SalesmanFile> {
  const { data: profile } = await db.from("employee_profiles").select("*").eq("user_id", userId).maybeSingle();
  const target = Number(profile?.daily_call_target || 0);
  const [{ data: roles }, hires, today, week, winMap, { count: firstMeetings }, { count: leads }, { data: recs }, { count: done }, { data: last }, { count: total }, { data: terr }, { data: offs }] = await Promise.all([
    db.from("user_roles").select("role").eq("user_id", userId),
    hiresFor([userId]),
    loadProfile(userId, target, "today"),
    loadProfile(userId, target, "week"),
    winsBy([userId]),
    // First meetings that have happened (not cancelled or rescheduled away).
    db.from("bdr_calendar_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("meeting_kind", "discovery")
      .not("lead_id", "is", null).eq("reschedule_count", 0).not("is_extra", "is", true).lt("starts_at", new Date().toISOString())
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)"),
    db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).eq("user_id", userId),
    db.from("nl_meeting_recordings").select("id, title, started_at, duration_minutes, meeting_kind, lead_id").eq("owner_user_id", userId)
      .order("started_at", { ascending: false, nullsFirst: false }).limit(8),
    db.from("nl_training_progress").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "completed"),
    db.from("nl_training_progress").select("completed_at").eq("user_id", userId).order("completed_at", { ascending: false, nullsFirst: false }).limit(1),
    db.from("nl_training_chapters").select("id", { count: "exact", head: true }),
    db.from("nl_lead_territories").select("city, state, active, status, position").eq("rep_user_id", userId).order("position"),
    db.from("sales_rep_days_off").select("day").eq("user_id", userId).eq("reason", "worked").gte("day", ymd(new Date(Date.now() - 30 * 86400_000))).lte("day", ymd(new Date())).order("day", { ascending: false }),
  ]);
  const hire = hires[0] || null;
  // Pay covers every contract this person has had (re-hires keep their history).
  const hireIds = hires.map((h) => h.id);
  const [{ data: sigs }, entries, payouts] = hire ? await Promise.all([
    db.from("nl_contractor_signatures").select("doc_title, doc_version, signed_at, typed_name, ip").eq("hire_id", hire.id).order("signed_at"),
    fetchRows(() => db.from("nl_commission_entries").select("id, amount, status, role, rate, earned_on, due_on, payout_id, note").in("hire_id", hireIds).order("earned_on", { ascending: false }), 20000),
    fetchRows(() => db.from("nl_commission_payouts").select("id, total, sent_on, method, bank_reference").in("hire_id", hireIds).order("sent_on", { ascending: false }), 5000),
  ]) : [{ data: [] }, [] as any[], [] as any[]];
  const ents = (entries as any[]).filter((e) => e.status !== "reversed");
  const o = owedOf(ents, ymd(new Date()));
  return {
    profile, roles: Array.from(new Set(((roles || []) as any[]).map((r) => ROLE_LABEL[r.role] || r.role))), hire, signatures: (sigs || []) as any[],
    commission: {
      owed: o.owed, pending: o.pending,
      paid: (payouts as any[]).reduce((t, p) => t + Number(p.total || 0), 0),
      entries: ents, payouts: payouts as any[],
    },
    recordings: (recs || []) as any[], today, week,
    career: { wins: winMap.get(userId) || 0, firstMeetings: firstMeetings ?? 0, leads: leads ?? 0 },
    training: { chaptersDone: done ?? 0, chaptersTotal: total ?? 0, lastAt: last?.[0]?.completed_at || null },
    territories: (terr || []) as any[], daysWorked: ((offs || []) as any[]).map((o) => o.day),
  };
}
