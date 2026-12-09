import { supabase } from "@/integrations/supabase/client";
import { TRACKED, fetchRows, loadSalesmen, overdueEvents } from "@/lib/salesBoard";

/**
 * Admin Dashboard live belt (Dec 9 2026): the Pipeline Guide's conveyor belt (src/lib/salesPipeline.ts PIPELINE),
 * with today's number on every stop and a red count when something there is late.
 * "Today" is the Pacific day (the team's day), whatever the viewer's clock says.
 * Rules match the widgets the stops jump to: outcome overdue = no outcome 2h after the meeting (salesBoard);
 * no-shows = logged no-show outcomes, 72h ghost clock from when it was logged (NoShowsFollowUpsWidget);
 * "Expired — No Form 2" = leads currently in stage expired_no_close_prep.
 * Any failed query throws, so the belt shows an error instead of a quiet zero.
 */
export interface BeltCell { n: number | null; sub?: string; late?: number; lateLabel?: string; lateText?: string }
export type BeltData = Record<string, BeltCell>;

const db = supabase as any;
const TZ = "America/Los_Angeles";
const SALES_KINDS = ["discovery", "closing"];
const BOOKED_SOURCES = ["booking_form", "round_robin", "external_booking"];
const WORK_START_H = 8, WORK_END_H = 17;
const H = 3600_000;

/** Pacific wall-clock parts for an instant. */
export function pt(d: Date) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" })
    .formatToParts(d).reduce((a: any, x) => { a[x.type] = x.value; return a; }, {});
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour % 24, mm: +p.minute, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
/** The instant of Pacific midnight starting today's Pacific day (+offsetDays). */
export function ptMidnight(now: Date, offsetDays = 0): Date {
  const { y, m, d } = pt(now);
  const naive = Date.UTC(y, m - 1, d + offsetDays);
  const off = (x: Date) => { const q = pt(x); return Date.UTC(q.y, q.m - 1, q.d, q.hh, q.mm) - Math.floor(x.getTime() / 60_000) * 60_000; };
  let g = new Date(naive - off(new Date(naive)));
  g = new Date(naive - off(g));
  return g;
}
export const iso = (d: Date) => d.toISOString();
export const ymd = (now: Date) => { const { y, m, d } = pt(now); return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };
/** Supabase returns errors instead of throwing; make them throw. */
export function ok<T>(r: T): T { if ((r as any)?.error) throw (r as any).error; return r; }

/** Behind = under 70% of where the day's quota should be by now (8am–5pm Pacific), once 15% of the day is gone. */
export function behindPace(calls: number, goal: number, now = new Date()): boolean {
  const { hh, mm } = pt(now);
  const done = Math.min(1, Math.max(0, (hh + mm / 60 - WORK_START_H) / (WORK_END_H - WORK_START_H)));
  return goal > 0 && done > 0.15 && calls < goal * done * 0.7;
}

export async function loadBelt(repUserId?: string): Promise<BeltData> {
  const uid = repUserId || null;
  const now = new Date();
  const s = ptMidnight(now), e = ptMidnight(now, 1), e2 = ptMidnight(now, 2);
  const S = iso(s), E = iso(e), NOW = iso(now);
  const { dow } = pt(now);
  const weekend = dow === 0 || dow === 6;
  const by = (q: any, col: string) => (uid ? q.eq(col, uid) : q);

  const [salesmen, pulls, dials, offs, cbsToday, cbsLate, evts, booked, noShowOuts, form2, expired, paySign, won, overduePay] = await Promise.all([
    loadSalesmen(),
    // Leads handed out at the last 6pm run (covers the evening before the next run).
    by(db.from("nl_lead_auto_pull_log").select("rep_user_id, pulled, run_at").gte("run_at", iso(new Date(now.getTime() - 30 * H))), "rep_user_id").then(ok),
    by(db.from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).gte("dialed_at", S).lt("dialed_at", E), "bdr_user_id").then(ok),
    db.from("sales_rep_days_off").select("user_id").eq("day", ymd(now)).then(ok),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).gte("callback_at", NOW).lt("callback_at", E)
      .or("pipeline_stage.is.null,pipeline_stage.not.in.(won,closed_won)"), "user_id").then(ok),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).gte("callback_at", iso(new Date(now.getTime() - 7 * 86400_000))).lt("callback_at", NOW)
      .or("pipeline_stage.is.null,pipeline_stage.not.in.(won,closed_won)"), "user_id").then(ok),
    // Tracked meetings: 60 days back (outcomes overdue) to the end of tomorrow; read past the 1,000-row cap.
    fetchRows(() => by(db.from("bdr_calendar_events")
      .select("id, user_id, lead_id, meeting_kind, is_extra, attendance, starts_at, ends_at, created_at, reminder_3h_sent_at")
      .in("meeting_kind", TRACKED).not("lead_id", "is", null)
      .gte("starts_at", iso(new Date(now.getTime() - 60 * 86400_000))).lt("starts_at", iso(e2))
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)"), "user_id").order("starts_at", { ascending: false })),
    // Form 1s booked today, whenever the meeting is.
    by(db.from("bdr_calendar_events").select("id", { count: "exact", head: true }).eq("meeting_kind", "discovery").not("lead_id", "is", null)
      .eq("reschedule_count", 0).not("is_extra", "is", true).in("source", BOOKED_SOURCES).gte("created_at", S).lt("created_at", E), "user_id").then(ok),
    by(db.from("bdr_meeting_outcomes").select("lead_id, logged_at").eq("attendance", "no_show").in("meeting_kind", SALES_KINDS)
      .gte("logged_at", iso(new Date(now.getTime() - 72 * H))).limit(1000), "rep_user_id").then(ok),
    by(db.from("crm_deals").select("id", { count: "exact", head: true }).gte("close_prep_completed_at", S).lt("close_prep_completed_at", E), "assigned_user").then(ok),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).eq("pipeline_stage", "expired_no_close_prep"), "user_id").then(ok),
    by(db.from("crm_deals").select("id, pay_sign_sent_at").not("pay_sign_sent_at", "is", null).is("paid_signed_at", null).is("lost_at", null)
      .or("pay_sign_status.is.null,pay_sign_status.neq.paid_signed").limit(1000), "assigned_user").then(ok),
    by(db.from("crm_deals").select("id", { count: "exact", head: true }).gte("paid_signed_at", S).lt("paid_signed_at", E), "assigned_user").then(ok),
    db.from("nl_billing_schedule").select("id", { count: "exact", head: true }).lt("due_date", ymd(now)).is("paid_at", null)
      .not("status", "in", "(paid,cancelled,waived)").then(ok),
  ]);

  const ev = evts as any[];
  const live = ev.filter((x) => x.attendance !== "no_show");
  const today = (x: any) => x.starts_at >= S && x.starts_at < E;
  const overdue = await overdueEvents(live);

  // Leads: the last run per salesman in the window; salesmen whose run came back empty.
  const last = new Map<string, any>();
  ((pulls as any).data || []).forEach((r: any) => { const p = last.get(r.rep_user_id); if (!p || r.run_at > p.run_at) last.set(r.rep_user_id, r); });
  const runs = Array.from(last.values());
  const pulled = runs.reduce((t, r) => t + Number(r.pulled || 0), 0);
  const emptyPulls = runs.filter((r) => !Number(r.pulled)).length;

  // Calls vs today's quota (working salesmen; no quota on weekends); behind = under 70% of where they should be by now.
  const off = new Set((((offs as any).data || []) as any[]).map((o) => o.user_id));
  const working = weekend ? [] : salesmen.filter((m) => !off.has(m.user_id) && (!uid || m.user_id === uid));
  const quota = working.reduce((t, m) => t + Number(m.daily_call_target || 0), 0);
  const calls = (dials as any).count ?? 0;
  const behind = behindPace(calls, quota, now);

  // No-shows to rebook: one per lead, logged in the last 72h, no meeting booked since. Late = under 24h left.
  const nsLast = new Map<string, string>();
  (((noShowOuts as any).data || []) as any[]).forEach((o) => { if (o.lead_id && (!nsLast.get(o.lead_id) || o.logged_at > nsLast.get(o.lead_id)!)) nsLast.set(o.lead_id, o.logged_at); });
  // Any meeting booked after the no-show counts as rebooked, whenever it is (not just today/tomorrow).
  const nsIds = Array.from(nsLast.keys());
  const later: any[] = [];
  for (let i = 0; i < nsIds.length; i += 200) {
    const { data } = ok(await db.from("bdr_calendar_events").select("lead_id, created_at").in("lead_id", nsIds.slice(i, i + 200)).in("meeting_kind", TRACKED)
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled,no_show)").limit(1000));
    later.push(...(data || []));
  }
  const rebook = Array.from(nsLast.entries()).filter(([lead, at]) => !later.some((x) => x.lead_id === lead && x.created_at > at));
  const rebookLate = rebook.filter(([, at]) => Date.parse(at) < now.getTime() - 48 * H).length;

  // Reminders: meetings starting within 3h (less a 10-minute grace for the 5-minute job) still without their 3h reminder.
  const soon = live.filter((x) => Date.parse(x.starts_at) > now.getTime() && Date.parse(x.starts_at) < now.getTime() + 3 * H - 10 * 60_000);
  const missedReminder = soon.filter((x) => !x.reminder_3h_sent_at && Date.parse(x.created_at) < Date.parse(x.starts_at) - 3 * H - 15 * 60_000).length;
  const todayAndTomorrow = live.filter((x) => x.starts_at >= S && x.starts_at < iso(e2)).length;

  const waiting = ((paySign as any).data || []) as any[];
  const waitingLate = waiting.filter((d) => Date.parse(d.pay_sign_sent_at) < now.getTime() - 24 * H).length;

  const kind = (k: string, extra: boolean) => (x: any) => x.meeting_kind === k && !!x.is_extra === extra;
  const meet = (k: string, extra: boolean): BeltCell => ({
    n: live.filter((x) => today(x) && kind(k, extra)(x)).length, sub: "today",
    late: overdue.filter(kind(k, extra)).length, lateLabel: "outcome overdue",
  });

  return {
    leads: { n: pulled, sub: !runs.length && (weekend || dow === 5) ? "no delivery tonight" : "handed out at 6pm", late: emptyPulls, lateLabel: emptyPulls === 1 ? "salesman got none" : "salesmen got none" },
    dial: { n: calls, sub: quota ? `of ${quota.toLocaleString()} quota` : weekend ? "weekend" : "dials today", late: behind ? 1 : 0, lateText: "behind pace" },
    callback: { n: (cbsToday as any).count ?? 0, sub: "still due today", late: (cbsLate as any).count ?? 0, lateLabel: "time passed" },
    form1: { n: (booked as any).count ?? 0, sub: "booked today" },
    remind: { n: todayAndTomorrow, sub: "meetings today + tomorrow", late: missedReminder, lateLabel: "reminder not sent" },
    handoff: { n: null, sub: "Done by hand for now" },
    disc: meet("discovery", false),
    extra1: meet("discovery", true),
    missed: { n: rebook.length, sub: "to rebook (72h)", late: rebookLate, lateLabel: "under 24h left" },
    form2: { n: (form2 as any).count ?? 0, sub: "filled today", late: (expired as any).count ?? 0, lateLabel: "expired, no Form 2" },
    closing: meet("closing", false),
    extra2: meet("closing", true),
    form3: { n: waiting.length, sub: "waiting to pay & sign", late: waitingLate, lateLabel: "waiting 24h+" },
    won: { n: (won as any).count ?? 0, sub: "won today", late: uid ? 0 : (overduePay as any).count ?? 0, lateLabel: "payments overdue" },
  };
}
