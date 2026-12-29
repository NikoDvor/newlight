import { supabase } from "@/integrations/supabase/client";

/**
 * Data for the admin Dashboard's Salesman tracking table and profile popup (Dec 8 2026).
 * Definitions:
 *  - Calls = dials in nl_bdr_dial_log. Daily call quota = employee_profiles.daily_call_target (default 250; Option C, Dec 8 2026).
 *  - Worked days (Dec 9 2026, Niko): salesmen LOG the days they work (sales_rep_days_off rows with reason
 *    "worked" — the table is reused, no schema change). The call quota only applies on a worked day:
 *    a day counts as worked if it was logged OR the salesman made at least one call that day.
 *    Fits 1099 contractors choosing their own schedule; dialing backs up a forgotten log.
 *  - Outcome overdue (Option B): a tracked meeting with no outcome 2 hours after it ended.
 *    (Moving it to Expired / No-Shows at the end of that day is a separate scheduled job.)
 *  - Follow-ups = "call me back" requests (nl_bdr_leads.callback_at).
 *  - Lost by form: lost outcomes on discovery = after Discovery Meeting (1), closing = after Onboarding Prep (2), pay_sign = at Pay & Sign (3).
 */
export const TRACKED = ["discovery", "closing", "onboarding", "check_in"];
export const OVERDUE_AFTER_MS = 2 * 3600_000;
import { getAccountScope } from "@/lib/accountScope";
import { isSalesperson } from "@/lib/firmModules";
import { pt, ptMidnight, ymd } from "@/lib/pacific";
const db = supabase as any;

export interface Salesman {
  user_id: string; full_name: string; job_title: string | null;
  daily_call_target: number; avatar_url: string | null; show_on_sales_board: boolean; commission_eligible?: boolean;
}

/** Start of the Pacific day (the team's day, whatever the viewer's clock says). */
export function dayStart(d = new Date()) { return ptMidnight(d); }
/** Monday of the Pacific week. */
export function weekStart(d = new Date()) { return ptMidnight(d, -((pt(d).dow + 6) % 7)); }
/** The Pacific calendar date (YYYY-MM-DD) of an instant. */
export const isoDay = (d: Date) => ymd(d);

/** Reads past the API's 1,000-row cap, 1,000 at a time (the query must be ordered). Throws on error. */
export async function fetchRows(make: () => any, max = 5000): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await make().range(from, Math.min(from + 999, max - 1));
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Salesmen = people with a sales calendar, leads or dials, who haven't been hidden from the board. */
export async function loadSalesmen(includeHidden = false): Promise<Salesman[]> {
  const [{ data: cals }, leadOwners, dialers] = await Promise.all([
    db.from("bdr_calendars").select("user_id").eq("calendar_type", "sales").eq("is_template", false),
    fetchRows(() => db.from("nl_bdr_leads").select("user_id").not("user_id", "is", null).order("updated_at", { ascending: false }), 5000),
    fetchRows(() => db.from("nl_bdr_dial_log").select("bdr_user_id").gte("dialed_at", new Date(Date.now() - 90 * 86400_000).toISOString()).order("dialed_at", { ascending: false }), 5000),
  ]);
  // Dec 26 2026: inside a firm account, everyone on the firm's team who sells counts, even before their first call.
  const scope = getAccountScope();
  const { data: firmTeam } = scope ? await db.from("firm_team_members").select("user_id, position, sells, status").not("user_id", "is", null).not("status", "in", "(removed,paused)") : { data: [] };
  const ids = Array.from(new Set([
    ...((firmTeam || []) as any[]).filter((m) => m.sells || isSalesperson(m.position)).map((m) => m.user_id),
    ...(cals || []).map((r: any) => r.user_id),
    ...(leadOwners || []).map((r: any) => r.user_id),
    ...(dialers || []).map((r: any) => r.bdr_user_id),
  ].filter(Boolean)));
  if (!ids.length) return [];
  const { data } = await db.from("employee_profiles")
    .select("user_id, full_name, job_title, daily_call_target, avatar_url, show_on_sales_board, commission_eligible").in("user_id", ids);
  return ((data || []) as Salesman[])
    // "Salesmen" is the position name; show one person as "Salesman".
    .map((p) => (p.job_title === "Salesmen" ? { ...p, job_title: "Salesman" } : p))
    .filter((p) => p.full_name && (includeHidden || p.show_on_sales_board !== false))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
}

export const WORKED = "worked";

/** Dec 9 2026: time zones. A salesman's zone is saved from his browser on each worked day (sales_rep_days_off.tz). */
export const viewerTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return "America/Los_Angeles"; } };
export const tzAbbr = (tz: string, at: Date = new Date()) => {
  try { return new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value || tz; } catch { return tz; }
};
export const hourIn = (iso: string, tz?: string | null) => {
  if (!tz) return new Date(iso).getHours();
  try { return Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date(iso))) % 24; } catch { return new Date(iso).getHours(); }
};
/** "8:42 AM" on the viewer's clock, plus "(10:42 AM CT his time)" when the salesman is in another zone. */
export function timeBoth(iso: string, tz?: string | null) {
  const mine = new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (!tz || tz === viewerTz()) return mine;
  try {
    const his = new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz });
    return `${mine} (${his} ${tzAbbr(tz, new Date(iso))} his time)`;
  } catch { return mine; }
}

export interface TodayRow {
  /** off = not a worked day (not logged and no calls); logged = they logged today as worked. */
  calls: number; off: boolean; logged?: boolean; meetingsToday: number; overdue: number; followUpsToday: number;
}

export async function loadToday(userIds: string[]): Promise<Record<string, TodayRow>> {
  const out: Record<string, TodayRow> = {};
  userIds.forEach((u) => (out[u] = { calls: 0, off: true, logged: false, meetingsToday: 0, overdue: 0, followUpsToday: 0 }));
  if (!userIds.length) return out;
  const s = dayStart(), e = ptMidnight(new Date(), 1);
  // Counts per salesman (head requests: the API returns at most 1000 rows per request).
  const dialCounts = await Promise.all(userIds.map((u) =>
    db.from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).eq("bdr_user_id", u)
      .gte("dialed_at", s.toISOString()).lt("dialed_at", e.toISOString())));
  userIds.forEach((u, i) => (out[u].calls = dialCounts[i].count ?? 0));
  const [{ data: offs }, { data: evts }, { data: cbs }] = await Promise.all([
    db.from("sales_rep_days_off").select("user_id").in("user_id", userIds).eq("day", isoDay(s)).eq("reason", WORKED),
    db.from("bdr_calendar_events").select("id, user_id, starts_at, ends_at").in("user_id", userIds).in("meeting_kind", TRACKED)
      .not("lead_id", "is", null).lt("starts_at", e.toISOString()).gte("starts_at", new Date(Date.now() - 60 * 86400_000).toISOString())
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").limit(5000),
    db.from("nl_bdr_leads").select("user_id").in("user_id", userIds).gte("callback_at", s.toISOString()).lt("callback_at", e.toISOString()).limit(5000),
  ]);
  (offs || []).forEach((o: any) => out[o.user_id] && (out[o.user_id].logged = true));
  userIds.forEach((u) => (out[u].off = !out[u].logged && out[u].calls === 0));
  (cbs || []).forEach((c: any) => out[c.user_id] && out[c.user_id].followUpsToday++);
  const ev = evts || [];
  ev.forEach((x: any) => { if (x.starts_at >= s.toISOString() && out[x.user_id]) out[x.user_id].meetingsToday++; });
  const overdue = await overdueEvents(ev);
  overdue.forEach((x: any) => out[x.user_id] && out[x.user_id].overdue++);
  return out;
}

export interface PeriodRow {
  calls: number; daysWorked: number; meetings: number; overdue: number; followUps: number; loggedToday: boolean; callsToday: number;
  /** Dec 9 2026: when he switched "Working today" on (the log's created_at), and his first call today. */
  startedAt?: string | null; firstCallToday?: string | null; tz?: string | null;
}

/** The salesmen table for any picked period: calls, worked days, meetings, follow-ups in the period; overdue outcomes are always "now". */
export async function loadPeriodRows(userIds: string[], start: Date, end: Date): Promise<Record<string, PeriodRow>> {
  const out: Record<string, PeriodRow> = {};
  userIds.forEach((u) => (out[u] = { calls: 0, daysWorked: 0, meetings: 0, overdue: 0, followUps: 0, loggedToday: false, callsToday: 0 }));
  if (!userIds.length) return out;
  const S = start.toISOString(), E = end.toISOString();
  const tS = dayStart().toISOString(), tE = ptMidnight(new Date(), 1).toISOString();
  const todayKey = isoDay(new Date());
  await Promise.all(userIds.map(async (u) => {
    const [dials, { data: logged }, mtg, cbs, today, { data: recent }] = await Promise.all([
      fetchRows(() => db.from("nl_bdr_dial_log").select("dialed_at").eq("bdr_user_id", u).gte("dialed_at", S).lt("dialed_at", E).order("dialed_at"), 100000).catch(() => []),
      db.from("sales_rep_days_off").select("day").eq("user_id", u).eq("reason", WORKED).gte("day", isoDay(start)).lt("day", isoDay(end)),
      db.from("bdr_calendar_events").select("id", { count: "exact", head: true }).eq("user_id", u).in("meeting_kind", TRACKED).not("lead_id", "is", null)
        .gte("starts_at", S).lt("starts_at", E).or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)"),
      db.from("nl_bdr_leads").select("id", { count: "exact", head: true }).eq("user_id", u).gte("callback_at", S).lt("callback_at", E),
      db.from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).eq("bdr_user_id", u).gte("dialed_at", tS).lt("dialed_at", tE),
      db.from("bdr_calendar_events").select("id, user_id, lead_id, starts_at, ends_at").eq("user_id", u).in("meeting_kind", TRACKED)
        .not("lead_id", "is", null).lt("starts_at", new Date().toISOString()).gte("starts_at", new Date(Date.now() - 60 * 86400_000).toISOString())
        .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").limit(1000),
    ]);
    const days = new Set<string>([...(logged || []).map((x: any) => x.day), ...dials.map((x: any) => isoDay(new Date(x.dialed_at)))]);
    const r = out[u];
    r.calls = dials.length;
    r.daysWorked = Array.from(days).filter((d) => d <= todayKey).length;
    r.meetings = mtg.count ?? 0;
    r.followUps = cbs.count ?? 0;
    r.callsToday = today.count ?? 0;
    r.loggedToday = (logged || []).some((x: any) => x.day === todayKey);
    r.overdue = (await overdueEvents(recent || [])).length;
  }));
  // Today's log may sit outside the picked period — check it on its own.
  const [{ data: todayLogs }, firsts] = await Promise.all([
    db.from("sales_rep_days_off").select("user_id, created_at, tz").in("user_id", userIds).eq("day", todayKey).eq("reason", WORKED),
    Promise.all(userIds.map((u) => db.from("nl_bdr_dial_log").select("dialed_at").eq("bdr_user_id", u).gte("dialed_at", tS).lt("dialed_at", tE).order("dialed_at").limit(1)
      .then(({ data }: any) => [u, data?.[0]?.dialed_at || null] as const))),
  ]);
  (todayLogs || []).forEach((x: any) => { if (out[x.user_id]) { out[x.user_id].loggedToday = true; out[x.user_id].startedAt = x.created_at; } });
  firsts.forEach(([u, at]) => { if (out[u]) out[u].firstCallToday = at; });
  const known = await lastTz(userIds);
  userIds.forEach((u) => { out[u].tz = known[u] || null; });
  return out;
}

/** Meetings with no outcome 2+ hours after they ended. */
export async function overdueEvents(events: any[]): Promise<any[]> {
  const now = Date.now();
  const past = events.filter((x) => {
    const end = x.ends_at ? new Date(x.ends_at).getTime() : new Date(x.starts_at).getTime() + 3600_000;
    return end + OVERDUE_AFTER_MS < now;
  });
  if (!past.length) return [];
  const logged = new Set<string>();
  for (let i = 0; i < past.length; i += 300) {
    const { data } = await db.from("bdr_meeting_outcomes").select("event_id, meeting_kind").in("event_id", past.slice(i, i + 300).map((x) => x.id));
    (data || []).filter((o: any) => o.meeting_kind !== "pay_sign").forEach((o: any) => logged.add(o.event_id));
  }
  return past.filter((x) => !logged.has(x.id));
}

export interface ProfileStats {
  meetingsBooked: number;
  meetings: { id: string; company: string; starts_at: string; kind: string }[];
  lostByForm: { form1: number; form2: number; form3: number; other: number };
  objections: number;
  overdue: { id: string; company: string; starts_at: string }[];
  followUps: { id: string; company: string; at: string }[];
  calls: number; callGoal: number; daysWorked: number;
  /** Each worked day in the span, newest first: when he switched "Working today" on, and his first and last call. */
  workedDays: { day: string; startedAt: string | null; firstCall: string | null; lastCall: string | null; calls: number; byHour: number[]; tz: string | null; byHourHis: number[] }[];
  /** His most recent known time zone (null until he logs a worked day himself). */
  tz: string | null;
}

/** Profile popup numbers for one salesman, for today or this week. */
/** A time window for the salesman views: "today", "week" (this week), or any picked period (lib/periods). */
export type Span = "today" | "week" | { start: Date; end: Date };
const spanBounds = (span: Span): [Date, Date] =>
  span === "today" ? [dayStart(), ptMidnight(new Date(), 1)]
    : span === "week" ? [weekStart(), ptMidnight(weekStart(), 7)]
      : [span.start, span.end];

export async function loadProfile(userId: string, target: number, span: Span): Promise<ProfileStats> {
  const [s, e] = spanBounds(span);
  const S = s.toISOString(), E = e.toISOString();
  const todayS = dayStart(), todayE = ptMidnight(new Date(), 1);
  const [booked, { data: inSpan }, { data: lost }, objs, { data: recent }, { data: cbs }, dials, { data: offs }] = await Promise.all([
    db.from("bdr_calendar_events").select("id", { count: "exact", head: true }).eq("user_id", userId).in("meeting_kind", TRACKED)
      .eq("reschedule_count", 0).gte("created_at", S).lt("created_at", E),
    db.from("bdr_calendar_events").select("id, lead_id, starts_at, meeting_kind").eq("user_id", userId).in("meeting_kind", TRACKED)
      .not("lead_id", "is", null).gte("starts_at", S).lt("starts_at", E)
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").order("starts_at").limit(500),
    db.from("bdr_meeting_outcomes").select("meeting_kind").eq("rep_user_id", userId).eq("result", "lost").gte("logged_at", S).lt("logged_at", E).limit(1000),
    db.from("nl_bdr_objections").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", S).lt("created_at", E),
    db.from("bdr_calendar_events").select("id, user_id, lead_id, starts_at, ends_at").eq("user_id", userId).in("meeting_kind", TRACKED)
      .not("lead_id", "is", null).lt("starts_at", new Date().toISOString()).gte("starts_at", new Date(Date.now() - 60 * 86400_000).toISOString())
      .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").limit(1000),
    // Follow-ups: today's when looking at today/this week, otherwise the ones set inside the picked period.
    db.from("nl_bdr_leads").select("id, business_name, callback_at").eq("user_id", userId)
      .gte("callback_at", typeof span === "object" ? S : todayS.toISOString()).lt("callback_at", typeof span === "object" ? E : todayE.toISOString()).order("callback_at").limit(200),
    db.from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).eq("bdr_user_id", userId).gte("dialed_at", S).lt("dialed_at", E),
    db.from("sales_rep_days_off").select("day, created_at, tz").eq("user_id", userId).eq("reason", WORKED).gte("day", isoDay(s)).lt("day", isoDay(e)),
  ]);
  // Days with at least one call also count as worked.
  const dialTimes = await fetchRows(() => db.from("nl_bdr_dial_log").select("dialed_at").eq("bdr_user_id", userId).gte("dialed_at", S).lt("dialed_at", E).order("dialed_at"), 50000).catch(() => []);
  const overdue = await overdueEvents(recent || []);
  const leadIds = Array.from(new Set([...(inSpan || []), ...overdue].map((x: any) => x.lead_id).filter(Boolean)));
  const { data: leads } = leadIds.length ? await db.from("nl_bdr_leads").select("id, business_name").in("id", leadIds) : { data: [] };
  const nm = new Map((leads || []).map((l: any) => [l.id, l.business_name || "—"]));
  const lostByForm = { form1: 0, form2: 0, form3: 0, other: 0 };
  (lost || []).forEach((o: any) => {
    if (o.meeting_kind === "discovery") lostByForm.form1++;
    else if (o.meeting_kind === "closing") lostByForm.form2++;
    else if (o.meeting_kind === "pay_sign") lostByForm.form3++;
    else lostByForm.other++;
  });
  // Worked days in the span so far: logged as worked, or at least one call made.
  const worked = new Set<string>([...(offs || []).map((o: any) => o.day), ...dialTimes.map((x: any) => isoDay(new Date(x.dialed_at)))]);
  const todayKey = isoDay(new Date());
  const dayList = Array.from(worked).filter((d) => d >= isoDay(s) && d < isoDay(e) && d <= todayKey).sort().reverse();
  const workDays = dayList.length;
  const logAt = new Map((offs || []).map((o: any) => [o.day, o.created_at]));
  const dayTz = new Map<string, string>((offs || []).filter((o: any) => o.tz).map((o: any) => [o.day as string, o.tz as string]));
  const hisTz: string | null = ((await lastTz([userId]))[userId] as string | undefined) || null;
  const byDay = new Map<string, string[]>();
  dialTimes.forEach((x: any) => { const k = isoDay(new Date(x.dialed_at)); byDay.set(k, [...(byDay.get(k) || []), x.dialed_at]); });
  const workedDays = dayList.map((d) => { const c = byDay.get(d) || []; // Calls per hour of his day (viewer's local clock, 0–23).
    const tz: string | null = dayTz.get(d) || hisTz;
    const byHour = new Array(24).fill(0); c.forEach((t) => { byHour[new Date(t).getHours()]++; });
    const byHourHis = new Array(24).fill(0); c.forEach((t) => { byHourHis[hourIn(t, tz)]++; });
    return { day: d, startedAt: (logAt.get(d) as string) || null, firstCall: c[0] || null, lastCall: c[c.length - 1] || null, calls: c.length, byHour, tz, byHourHis }; });
  return {
    meetingsBooked: booked.count ?? 0,
    meetings: (inSpan || []).map((x: any) => ({ id: x.id, company: (nm.get(x.lead_id) as string) || "—", starts_at: x.starts_at, kind: x.meeting_kind })),
    lostByForm,
    objections: objs.count ?? 0,
    overdue: overdue.map((x: any) => ({ id: x.id, company: (nm.get(x.lead_id) as string) || "—", starts_at: x.starts_at })),
    followUps: (cbs || []).map((c: any) => ({ id: c.id, company: c.business_name || "—", at: c.callback_at })),
    calls: dials.count ?? 0,
    callGoal: target * workDays,
    daysWorked: workDays,
    workedDays,
    tz: hisTz,
  };
}

/** Each salesman's most recent saved time zone. */
export async function lastTz(userIds: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!userIds.length) return out;
  const { data } = await db.from("sales_rep_days_off").select("user_id, tz, day").in("user_id", userIds).not("tz", "is", null).order("day", { ascending: false }).limit(500);
  (data || []).forEach((r: any) => { if (!out[r.user_id]) out[r.user_id] = r.tz; });
  return out;
}

/** Log or clear a worked day. Salesmen can log their own; admins anyone's. */
export async function setWorked(userId: string, day: Date, worked: boolean) {
  if (worked) {
    // Plain insert (salesmen may insert but not update); an existing row for that day is fine.
    // tz: the clicker's browser zone — right when the salesman logs his own day; when an admin logs it for him, null (his last known zone is used).
    const { data: { user } } = await supabase.auth.getUser();
    const tz = user?.id === userId ? viewerTz() : null;
    const { error } = await db.from("sales_rep_days_off").insert({ user_id: userId, day: isoDay(day), reason: WORKED, tz });
    if (error && error.code !== "23505") throw error;
  } else {
    const { error } = await db.from("sales_rep_days_off").delete().eq("user_id", userId).eq("day", isoDay(day));
    if (error) throw error;
  }
}
