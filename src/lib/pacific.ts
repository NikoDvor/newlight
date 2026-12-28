/**
 * The team's day is the Pacific day (Dec 9 2026). Everything that says "today" or "this week" on the sales side
 * uses these, so a viewer in another time zone sees the same numbers.
 */
import { dtf } from "@/lib/intlCache";

const TZ = "America/Los_Angeles";

/** Pacific wall-clock parts for an instant. */
export function pt(d: Date) {
  const p = dtf("en-US", { timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" })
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
