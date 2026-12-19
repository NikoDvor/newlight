import { supabase } from "@/integrations/supabase/client";
import { TRACKED, WORKED, fetchRows, loadSalesmen, overdueEvents } from "@/lib/salesBoard";
import { pt, ptMidnight, iso, ymd } from "@/lib/pacific";

/**
 * Admin Dashboard live belt (Dec 9 2026): the Pipeline Guide's conveyor belt (src/lib/salesPipeline.ts PIPELINE),
 * with today's number on every stop and a red count when something there is late.
 * "Today" is the Pacific day (the team's day), whatever the viewer's clock says.
 * Rules match the widgets the stops jump to: outcome overdue = no outcome 2h after the meeting (salesBoard);
 * no-shows = logged no-show outcomes, 72h ghost clock from when it was logged (NoShowsFollowUpsWidget);
 * "Expired — No Onboarding Prep (2)" = leads currently in stage expired_no_close_prep.
 * Any failed query throws, so the belt shows an error instead of a quiet zero.
 */
export interface BeltCell { n: number | null; sub?: string; late?: number; lateLabel?: string; lateText?: string }
export type BeltData = Record<string, BeltCell>;

/** "handed out at 6pm" for tonight's run; otherwise which day the last run was ("handed out Tue 6pm"). */
function lastRunLabel(runs: { run_at: string }[], now: Date) {
  if (!runs.length) return "handed out at 6pm";
  const latest = runs.reduce((a, r) => (r.run_at > a ? r.run_at : a), runs[0].run_at);
  const at = new Date(latest);
  if (ymd(at) === ymd(now)) return "handed out at 6pm";
  return `handed out ${at.toLocaleDateString("en-US", { weekday: "short", timeZone: "America/Los_Angeles" })} 6pm`;
}

const db = supabase as any;
const TZ = "America/Los_Angeles";
const SALES_KINDS = ["discovery", "closing"];
const BOOKED_SOURCES = ["booking_form", "round_robin", "external_booking"];
const WORK_START_H = 8, WORK_END_H = 17;
const H = 3600_000;

export { pt, ptMidnight, iso, ymd } from "@/lib/pacific";

/** Supabase returns errors instead of throwing; make them throw. */
export function ok<T>(r: T): T { if ((r as any)?.error) throw (r as any).error; return r; }

/** Behind = under 70% of where the day's quota should be by now (8am–5pm Pacific), once 15% of the day is gone. */
export function behindPace(calls: number, goal: number, now = new Date()): boolean {
  const { hh, mm } = pt(now);
  const done = Math.min(1, Math.max(0, (hh + mm / 60 - WORK_START_H) / (WORK_END_H - WORK_START_H)));
  return goal > 0 && done > 0.15 && calls < goal * done * 0.7;
}

/** Dec 18 2026: wins with no charge (no payment, close_date set) in [from, to) Pacific days — added to the "won" counts. */
async function noChargeWins(by: (q: any, col: string) => any, from: Date, to: Date): Promise<number> {
  const db = supabase as any;
  const { count } = await by(db.from("crm_deals").select("id", { count: "exact", head: true }).eq("pay_sign_status", "no_charge")
    .is("paid_signed_at", null).gte("close_date", ymd(from)).lt("close_date", ymd(to)), "assigned_user");
  return count ?? 0;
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
    db.from("sales_rep_days_off").select("user_id").eq("day", ymd(now)).eq("reason", WORKED).then(ok),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).is("released_at", null).gte("callback_at", NOW).lt("callback_at", E)
      .or("pipeline_stage.is.null,pipeline_stage.not.in.(won,closed_won)"), "user_id").then(ok),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).is("released_at", null).gte("callback_at", iso(new Date(now.getTime() - 7 * 86400_000))).lt("callback_at", NOW)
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
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).is("released_at", null).eq("pipeline_stage", "expired_no_close_prep"), "user_id").then(ok),
    by(db.from("crm_deals").select("id, pay_sign_sent_at").not("pay_sign_sent_at", "is", null).is("paid_signed_at", null).is("lost_at", null)
      .or("pay_sign_status.is.null,pay_sign_status.not.in.(paid_signed,no_charge)").limit(1000), "assigned_user").then(ok),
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

  // Calls vs today's quota for salesmen working today (logged today as worked, or already made a call);
  // behind = under 70% of where they should be by now.
  const logged = new Set((((offs as any).data || []) as any[]).map((o) => o.user_id));
  const mine = salesmen.filter((m) => !uid || m.user_id === uid);
  const callsBy = await Promise.all(mine.map((m) => db.from("nl_bdr_dial_log").select("id", { count: "exact", head: true })
    .eq("bdr_user_id", m.user_id).gte("dialed_at", S).lt("dialed_at", E).then(ok).then((r: any) => r.count ?? 0)));
  const working = mine.filter((m, i) => logged.has(m.user_id) || callsBy[i] > 0);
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
    leads: { n: pulled, sub: !runs.length && (weekend || dow === 5) ? "no delivery tonight" : lastRunLabel(runs, now), late: emptyPulls, lateLabel: emptyPulls === 1 ? "salesman got none" : "salesmen got none" },
    dial: { n: calls, sub: quota ? `of ${quota.toLocaleString()} quota` : "no dials yet today", late: behind ? 1 : 0, lateText: "behind pace" },
    callback: { n: (cbsToday as any).count ?? 0, sub: "still due today", late: (cbsLate as any).count ?? 0, lateLabel: "time passed" },
    form1: { n: (booked as any).count ?? 0, sub: "booked today" },
    remind: { n: todayAndTomorrow, sub: "meetings today + tomorrow", late: missedReminder, lateLabel: "reminder not sent" },
    handoff: { n: null, sub: "Done by hand for now" },
    disc: meet("discovery", false),
    extra1: meet("discovery", true),
    missed: { n: rebook.length, sub: "to rebook (72h)", late: rebookLate, lateLabel: "under 24h left" },
    form2: { n: (form2 as any).count ?? 0, sub: "filled today", late: (expired as any).count ?? 0, lateLabel: "expired, no Onboarding Prep (2)" },
    closing: meet("closing", false),
    extra2: meet("closing", true),
    form3: { n: waiting.length, sub: "waiting to pay & sign", late: waitingLate, lateLabel: "waiting 24h+" },
    won: { n: ((won as any).count ?? 0) + await noChargeWins(by, s, e), sub: "won today", late: uid ? 0 : (overduePay as any).count ?? 0, lateLabel: "payments overdue" },
  };
}

/**
 * The belt for any picked period (Dashboard period control, Dec 9 2026). Counts what happened inside [start, end);
 * no red "late" badges here — those are about right now and only show on Today.
 */
export async function loadBeltRange(repUserId: string | undefined, start: Date, end: Date): Promise<BeltData> {
  const uid = repUserId || null;
  const S = iso(start), E = iso(end);
  const by = (q: any, col: string) => (uid ? q.eq(col, uid) : q);
  const todayKey = ymd(new Date());
  const [salesmen, pulls, dialRows, logged, cbs, evts, booked, noShows, form2, sent, won] = await Promise.all([
    loadSalesmen(),
    fetchRows(() => by(db.from("nl_lead_auto_pull_log").select("pulled, run_at").gte("run_at", S).lt("run_at", E), "rep_user_id").order("run_at")).catch(() => []),
    fetchRows(() => by(db.from("nl_bdr_dial_log").select("bdr_user_id, dialed_at").gte("dialed_at", S).lt("dialed_at", E), "bdr_user_id").order("dialed_at"), 200000),
    fetchRows(() => by(db.from("sales_rep_days_off").select("user_id, day").eq("reason", WORKED).gte("day", ymd(start)).lt("day", ymd(end)), "user_id").order("day")),
    by(db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).is("released_at", null).gte("callback_at", S).lt("callback_at", E), "user_id").then(ok),
    fetchRows(() => by(db.from("bdr_calendar_events").select("meeting_kind, is_extra, starts_at")
      .in("meeting_kind", TRACKED).not("lead_id", "is", null).gte("starts_at", S).lt("starts_at", E)
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)"), "user_id").order("starts_at"), 100000),
    by(db.from("bdr_calendar_events").select("id", { count: "exact", head: true }).eq("meeting_kind", "discovery").not("lead_id", "is", null)
      .eq("reschedule_count", 0).not("is_extra", "is", true).in("source", BOOKED_SOURCES).gte("created_at", S).lt("created_at", E), "user_id").then(ok),
    by(db.from("bdr_meeting_outcomes").select("id", { count: "exact", head: true }).eq("attendance", "no_show").in("meeting_kind", SALES_KINDS)
      .gte("logged_at", S).lt("logged_at", E), "rep_user_id").then(ok),
    by(db.from("crm_deals").select("id", { count: "exact", head: true }).gte("close_prep_completed_at", S).lt("close_prep_completed_at", E), "assigned_user").then(ok),
    by(db.from("crm_deals").select("id", { count: "exact", head: true }).gte("pay_sign_sent_at", S).lt("pay_sign_sent_at", E), "assigned_user").then(ok),
    by(db.from("crm_deals").select("id", { count: "exact", head: true }).gte("paid_signed_at", S).lt("paid_signed_at", E), "assigned_user").then(ok),
  ]);
  // Quota for the period = each salesman's daily quota × the days they worked (logged, or with calls), up to today.
  const mine = salesmen.filter((m) => !uid || m.user_id === uid);
  const days = new Map<string, Set<string>>();
  const add = (u: string, d: string) => { if (d > todayKey) return; if (!days.has(u)) days.set(u, new Set()); days.get(u)!.add(d); };
  (logged as any[]).forEach((x) => add(x.user_id, x.day));
  (dialRows as any[]).forEach((x) => add(x.bdr_user_id, ymd(new Date(x.dialed_at))));
  const quota = mine.reduce((t, m) => t + Number(m.daily_call_target || 0) * (days.get(m.user_id)?.size || 0), 0);
  const ev = evts as any[];
  const count = (k: string, extra: boolean) => ev.filter((x) => x.meeting_kind === k && !!x.is_extra === extra).length;
  const pulled = (pulls as any[]).reduce((t, r) => t + Number(r.pulled || 0), 0);
  return {
    leads: { n: pulled, sub: "handed out" },
    dial: { n: (dialRows as any[]).length, sub: quota ? `of ${quota.toLocaleString()} quota` : "no dials in this period" },
    callback: { n: (cbs as any).count ?? 0, sub: "callbacks set" },
    form1: { n: (booked as any).count ?? 0, sub: "booked" },
    remind: { n: ev.length, sub: "meetings" },
    handoff: { n: null, sub: "Done by hand for now" },
    disc: { n: count("discovery", false), sub: "meetings" },
    extra1: { n: count("discovery", true), sub: "meetings" },
    missed: { n: (noShows as any).count ?? 0, sub: "no-shows" },
    form2: { n: (form2 as any).count ?? 0, sub: "filled" },
    closing: { n: count("closing", false), sub: "meetings" },
    extra2: { n: count("closing", true), sub: "meetings" },
    form3: { n: (sent as any).count ?? 0, sub: "sent" },
    won: { n: ((won as any).count ?? 0) + await noChargeWins(by, start, end), sub: "won" },
  };
}
