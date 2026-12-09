import { supabase } from "@/integrations/supabase/client";
import { TRACKED, dayStart, isoDay, loadSalesmen, overdueEvents } from "@/lib/salesBoard";

/**
 * Admin Dashboard live belt (Dec 9 2026): the Pipeline Guide's conveyor belt (src/lib/salesPipeline.ts PIPELINE),
 * with today's number on every stop and a red count when something there is late.
 * Rules reuse the app's existing ones: outcome overdue = no outcome 2h after the meeting (salesBoard),
 * no-show rebook clock = 72h, "Expired — No Form 2" = lead stage expired_no_close_prep.
 */
export interface BeltCell { n: number | null; sub?: string; late?: number; lateLabel?: string; lateText?: string }
export type BeltData = Record<string, BeltCell>;

const db = supabase as any;
const BOOKED_SOURCES = ["booking_form", "round_robin", "external_booking"];
const WORK_START_H = 8, WORK_END_H = 17;

export async function loadBelt(repUserId?: string): Promise<BeltData> {
  const uid = repUserId || null;
  const now = new Date();
  const s = dayStart(now), e = new Date(s.getTime() + 86400_000), e2 = new Date(e.getTime() + 86400_000);
  const S = s.toISOString(), E = e.toISOString();
  const by = (q: any, col: string) => (uid ? q.eq(col, uid) : q);

  const [salesmen, pulls, dials, offs, cbsToday, cbsLate, evts, form2, expired, paySign, won, overduePay] = await Promise.all([
    loadSalesmen(),
    by(db.from("nl_lead_auto_pull_log").select("rep_user_id, pulled").gte("run_at", new Date(now.getTime() - 24 * 3600_000).toISOString()), "rep_user_id"),
    by(db.from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).gte("dialed_at", S).lt("dialed_at", E), "bdr_user_id"),
    db.from("sales_rep_days_off").select("user_id").eq("day", isoDay(s)),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).gte("callback_at", S).lt("callback_at", E), "user_id"),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).lt("callback_at", now.toISOString()), "user_id"),
    by(db.from("bdr_calendar_events")
      .select("id, user_id, lead_id, meeting_kind, is_extra, attendance, starts_at, ends_at, created_at, source, reschedule_count, reminder_3h_sent_at")
      .in("meeting_kind", TRACKED).not("lead_id", "is", null)
      .gte("starts_at", new Date(now.getTime() - 60 * 86400_000).toISOString()).lt("starts_at", e2.toISOString())
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").limit(5000), "user_id"),
    by(db.from("crm_deals").select("id", { count: "exact", head: true }).gte("close_prep_completed_at", S).lt("close_prep_completed_at", E), "assigned_user"),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).eq("pipeline_stage", "expired_no_close_prep")
      .gte("updated_at", new Date(now.getTime() - 24 * 3600_000).toISOString()), "user_id"),
    by(db.from("crm_deals").select("id, pay_sign_sent_at").not("pay_sign_sent_at", "is", null).is("paid_signed_at", null).is("lost_at", null)
      .or("pay_sign_status.is.null,pay_sign_status.neq.paid_signed").limit(1000), "assigned_user"),
    by(db.from("crm_deals").select("id", { count: "exact", head: true }).gte("paid_signed_at", S).lt("paid_signed_at", E), "assigned_user"),
    db.from("nl_billing_schedule").select("id", { count: "exact", head: true }).lt("due_date", isoDay(s)).is("paid_at", null)
      .not("status", "in", "(paid,cancelled,waived)"),
  ]);

  const ev = ((evts.data || []) as any[]);
  const today = (x: any) => x.starts_at >= S && x.starts_at < E;
  const overdue = await overdueEvents(ev.filter((x) => x.attendance !== "no_show"));
  const lateBy = (pred: (x: any) => boolean) => overdue.filter(pred).length;

  // Leads handed out at 6pm (last 24h); salesmen whose pull came back empty.
  const pullRows = (pulls.data || []) as any[];
  const pulled = pullRows.reduce((t, r) => t + Number(r.pulled || 0), 0);
  const emptyPulls = new Set(pullRows.filter((r) => !Number(r.pulled)).map((r) => r.rep_user_id)).size;

  // Calls vs today's quota (salesmen not off today), and whether the team is behind pace.
  const off = new Set(((offs.data || []) as any[]).map((o) => o.user_id));
  const working = salesmen.filter((m) => !off.has(m.user_id) && (!uid || m.user_id === uid));
  const quota = working.reduce((t, m) => t + Number(m.daily_call_target || 0), 0);
  const calls = dials.count ?? 0;
  const h = now.getHours() + now.getMinutes() / 60;
  const done = Math.min(1, Math.max(0, (h - WORK_START_H) / (WORK_END_H - WORK_START_H)));
  const behind = quota > 0 && done > 0.15 && calls < quota * done * 0.7;

  // No-shows still waiting for a rebook (72h clock), and those with under a day left.
  const laterFor = new Map<string, string>();
  ev.forEach((x) => { if (x.attendance !== "no_show" && x.lead_id) { const p = laterFor.get(x.lead_id); if (!p || x.starts_at > p) laterFor.set(x.lead_id, x.starts_at); } });
  const noShows = ev.filter((x) => x.attendance === "no_show" && Date.parse(x.starts_at) > now.getTime() - 72 * 3600_000
    && !((laterFor.get(x.lead_id) || "") > x.starts_at));
  const noShowLate = noShows.filter((x) => Date.parse(x.starts_at) < now.getTime() - 48 * 3600_000).length;

  // Reminders: meetings in the next 3h that should have had their 3h reminder by now.
  const soon = ev.filter((x) => Date.parse(x.starts_at) > now.getTime() && Date.parse(x.starts_at) < now.getTime() + 3 * 3600_000);
  const missedReminder = soon.filter((x) => !x.reminder_3h_sent_at && Date.parse(x.created_at) < Date.parse(x.starts_at) - 3 * 3600_000 - 15 * 60_000).length;
  const todayAndTomorrow = ev.filter((x) => x.starts_at >= S && x.starts_at < e2.toISOString() && x.attendance !== "no_show").length;

  const waiting = ((paySign.data || []) as any[]);
  const waitingLate = waiting.filter((d) => Date.parse(d.pay_sign_sent_at) < now.getTime() - 24 * 3600_000).length;

  const kind = (k: string, extra: boolean) => (x: any) => x.meeting_kind === k && !!x.is_extra === extra;
  const meet = (k: string, extra: boolean): BeltCell => ({
    n: ev.filter((x) => today(x) && kind(k, extra)(x)).length, sub: "today",
    late: lateBy(kind(k, extra)), lateLabel: "outcome overdue",
  });

  return {
    leads: { n: pulled, sub: "handed out at 6pm", late: emptyPulls, lateLabel: emptyPulls === 1 ? "salesman got none" : "salesmen got none" },
    dial: { n: calls, sub: quota ? `of ${quota.toLocaleString()} quota` : "dials today", late: behind ? 1 : 0, lateText: "behind pace" },
    callback: { n: cbsToday.count ?? 0, sub: "due today", late: cbsLate.count ?? 0, lateLabel: "time passed" },
    form1: { n: ev.filter((x) => x.meeting_kind === "discovery" && !x.is_extra && !x.reschedule_count && BOOKED_SOURCES.includes(x.source) && x.created_at >= S && x.created_at < E).length, sub: "booked today" },
    remind: { n: todayAndTomorrow, sub: "meetings today + tomorrow", late: missedReminder, lateLabel: "reminder not sent" },
    handoff: { n: null, sub: "Done by hand for now" },
    disc: meet("discovery", false),
    extra1: meet("discovery", true),
    missed: { n: noShows.length, sub: "to rebook (72h)", late: noShowLate, lateLabel: "under 24h left" },
    form2: { n: form2.count ?? 0, sub: "filled today", late: expired.count ?? 0, lateLabel: "expired, no Form 2" },
    closing: meet("closing", false),
    extra2: meet("closing", true),
    form3: { n: waiting.length, sub: "waiting to pay & sign", late: waitingLate, lateLabel: "waiting 24h+" },
    won: { n: won.count ?? 0, sub: "won today", late: uid ? 0 : overduePay.count ?? 0, lateLabel: "payments overdue" },
  };
}
