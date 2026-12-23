/**
 * Week-by-week dialing days (Dec 23 2026, Niko). Jordan sets next week's dialing days in the weekly check-in (or the
 * admin Recruiter accounts table, or Mike on Get Leads); that week's choice wins, and every week nobody touched falls
 * back to the account's default pattern (firm_recruiter_settings.dialing_days, Mon–Fri unless changed). Signal leads
 * load into the dialer only on dialing days. Weeks start Monday in the account's time zone.
 * Pure (tested in src/test/dialingWeeks.test.ts); the database mirrors daysForDate in private.firm_dialing_days_for.
 */
import { DAY_NAMES } from "@/lib/recruiterSettings";

export interface DialingWeek { week_start: string; days: number[] }

/** "YYYY-MM-DD" of a moment in a time zone. */
export function localDay(at: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}
const addDays = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Monday of the week a local day falls in. */
export function weekStartOf(day: string): string {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}
export const nextWeekStart = (day: string) => addDays(weekStartOf(day), 7);

/** The dialing days for a week: that week's own choice, else the default pattern. */
export function daysForWeek(weeks: DialingWeek[], defaults: number[], weekStart: string): { days: number[]; custom: boolean } {
  const w = weeks.find((x) => x.week_start === weekStart);
  return w ? { days: [...w.days].sort(), custom: true } : { days: [...defaults].sort(), custom: false };
}
/** Is this local day a dialing day? */
export function isDialingDate(weeks: DialingWeek[], defaults: number[], day: string): boolean {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return daysForWeek(weeks, defaults, weekStartOf(day)).days.includes(dow);
}
/** "Tue, Thu" (Mon-first order), or "No dialing". */
export function daysLabel(days: number[]): string {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const l = order.filter((d) => days.includes(d)).map((d) => DAY_NAMES[d]);
  return l.length ? l.join(", ") : "No dialing";
}

/**
 * Should Jordan have a "set next week's dialing days" to-do for this account today?
 * Only for live recruiter accounts with signal leads on, only while next week isn't set yet,
 * and only from 3 days before next week starts (or from the weekly check-in day, if that's earlier in the week).
 */
export function needsDialingTodo(o: { live: boolean; signalLeadsOn: boolean; today: string; weeks: DialingWeek[]; checkinDay?: string | null }): { due: string; weekStart: string } | null {
  if (!o.live || !o.signalLeadsOn) return null;
  const weekStart = nextWeekStart(o.today);
  if (o.weeks.some((w) => w.week_start === weekStart)) return null;
  const lastCall = addDays(weekStart, -3);
  const from = o.checkinDay && o.checkinDay >= weekStartOf(o.today) && o.checkinDay < lastCall ? o.checkinDay : lastCall;
  if (o.today < from) return null;
  return { due: o.checkinDay && o.checkinDay >= o.today && o.checkinDay < weekStart ? o.checkinDay : addDays(weekStart, -1), weekStart };
}
export const dialingTodoKey = (clientId: string, weekStart: string) => `dialing-week:${clientId}:${weekStart}`;
