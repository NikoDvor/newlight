import { supabase } from "@/integrations/supabase/client";
import { loadProfile, loadSalesmen, type ProfileStats, type Salesman } from "@/lib/salesBoard";

/**
 * Team → Salesmen (Dec 9 2026): one file per salesman, like the client files. Sales side only.
 * Reads: employee_profiles, user_roles, nl_contractor_hires (+ signatures, W-9), nl_commission_entries / payouts,
 * nl_meeting_recordings, crm_deals (wins), nl_training_progress, nl_lead_territories, sales_rep_days_off.
 */
const db = supabase as any;
const ROLE_LABEL: Record<string, string> = { admin: "Admin", operator: "Head of Operations", marketing_staff: "Salesman", service_poc: "Service" };

export interface SalesmanRow extends Salesman {
  email: string | null; roles: string[]; paperwork: "signed" | "invited" | "none"; w9: boolean; owed: number; wins: number;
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
  const [{ data: profs }, { data: roles }, hires, { data: wins }] = await Promise.all([
    db.from("employee_profiles").select("user_id, email").in("user_id", ids),
    db.from("user_roles").select("user_id, role").in("user_id", ids),
    hiresFor(ids),
    db.from("crm_deals").select("assigned_user").in("assigned_user", ids).not("paid_signed_at", "is", null).limit(5000),
  ]);
  const hireIds = hires.map((h) => h.id);
  const { data: entries } = hireIds.length
    ? await db.from("nl_commission_entries").select("hire_id, amount, payout_id, status").in("hire_id", hireIds).is("payout_id", null).limit(5000)
    : { data: [] };
  return men.map((m) => {
    const h = hires.find((x) => x.user_id === m.user_id);
    return {
      ...m,
      email: ((profs || []) as any[]).find((p) => p.user_id === m.user_id)?.email || null,
      roles: Array.from(new Set(((roles || []) as any[]).filter((r) => r.user_id === m.user_id).map((r) => ROLE_LABEL[r.role] || r.role))),
      paperwork: !h ? "none" : h.countersigned_at || h.status === "active" ? "signed" : "invited",
      w9: !!h?.w9_received_at,
      owed: ((entries || []) as any[]).filter((e) => e.hire_id === h?.id && e.status !== "reversed").reduce((t, e) => t + Number(e.amount || 0), 0),
      wins: ((wins || []) as any[]).filter((d) => d.assigned_user === m.user_id).length,
    } as SalesmanRow;
  });
}

export interface SalesmanFile {
  profile: any; roles: string[]; hire: any | null; signatures: any[];
  commission: { owed: number; paid: number; entries: any[]; payouts: any[] };
  recordings: any[]; today: ProfileStats; week: ProfileStats;
  career: { wins: number; firstMeetings: number; leads: number };
  training: { chaptersDone: number; chaptersTotal: number; lastAt: string | null };
  territories: any[]; daysOff: string[];
}

export async function loadSalesmanFile(userId: string): Promise<SalesmanFile> {
  const { data: profile } = await db.from("employee_profiles").select("*").eq("user_id", userId).maybeSingle();
  const target = Number(profile?.daily_call_target || 0);
  const [{ data: roles }, hires, today, week, { count: wins }, { count: firstMeetings }, { count: leads }, { data: recs }, { count: done }, { data: last }, { count: total }, { data: terr }, { data: offs }] = await Promise.all([
    db.from("user_roles").select("role").eq("user_id", userId),
    hiresFor([userId]),
    loadProfile(userId, target, "today"),
    loadProfile(userId, target, "week"),
    db.from("crm_deals").select("id", { count: "exact", head: true }).eq("assigned_user", userId).not("paid_signed_at", "is", null),
    db.from("bdr_calendar_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("meeting_kind", "discovery")
      .not("lead_id", "is", null).eq("reschedule_count", 0).not("is_extra", "is", true),
    db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).eq("user_id", userId),
    db.from("nl_meeting_recordings").select("id, title, started_at, duration_minutes, meeting_kind, lead_id").eq("owner_user_id", userId)
      .order("started_at", { ascending: false, nullsFirst: false }).limit(8),
    db.from("nl_training_progress").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "completed"),
    db.from("nl_training_progress").select("completed_at").eq("user_id", userId).order("completed_at", { ascending: false, nullsFirst: false }).limit(1),
    db.from("nl_training_chapters").select("id", { count: "exact", head: true }),
    db.from("nl_lead_territories").select("city, state, active, status, position").eq("rep_user_id", userId).order("position"),
    db.from("sales_rep_days_off").select("day").eq("user_id", userId).gte("day", new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10)).order("day", { ascending: false }),
  ]);
  const hire = hires[0] || null;
  const [{ data: sigs }, { data: entries }, { data: payouts }] = hire ? await Promise.all([
    db.from("nl_contractor_signatures").select("doc_title, doc_version, signed_at, typed_name, ip").eq("hire_id", hire.id).order("signed_at"),
    db.from("nl_commission_entries").select("id, amount, status, role, rate, earned_on, due_on, payout_id, note").eq("hire_id", hire.id).order("earned_on", { ascending: false }).limit(200),
    db.from("nl_commission_payouts").select("id, total, sent_on, method, bank_reference").eq("hire_id", hire.id).order("sent_on", { ascending: false }).limit(50),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const ents = ((entries || []) as any[]).filter((e) => e.status !== "reversed");
  return {
    profile, roles: Array.from(new Set(((roles || []) as any[]).map((r) => ROLE_LABEL[r.role] || r.role))), hire, signatures: (sigs || []) as any[],
    commission: {
      owed: ents.filter((e) => !e.payout_id).reduce((t, e) => t + Number(e.amount || 0), 0),
      paid: ((payouts || []) as any[]).reduce((t, p) => t + Number(p.total || 0), 0),
      entries: ents, payouts: (payouts || []) as any[],
    },
    recordings: (recs || []) as any[], today, week,
    career: { wins: wins ?? 0, firstMeetings: firstMeetings ?? 0, leads: leads ?? 0 },
    training: { chaptersDone: done ?? 0, chaptersTotal: total ?? 0, lastAt: last?.[0]?.completed_at || null },
    territories: (terr || []) as any[], daysOff: ((offs || []) as any[]).map((o) => o.day),
  };
}
