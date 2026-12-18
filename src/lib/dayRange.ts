/**
 * Day ranges for the AI Growth Advisor time picker (Dec 18 2026, Niko): Day / Week / Month / Quarter / Year / All time
 * (same periods as AI Insights, src/lib/periods.ts) plus Custom "from – to". Days are Pacific calendar days
 * (YYYY-MM-DD, `to` inclusive). Unlike Statistics, ranges can step into the future (to see what's scheduled).
 * Pure; tested in src/test/dayRange.test.ts.
 */
import { periodAt, type Grain } from "@/lib/periods";

export type RangeGrain = Grain | "custom";
export interface DayRange { grain: RangeGrain; from: string; to: string; label: string }

const TZ = "America/Los_Angeles";
export const pacificDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const noon = (day: string) => new Date(`${day}T20:00:00Z`); // 12:00 Pacific (13:00 in summer): always inside that day
export const shiftDay = (day: string, n: number) => { const x = new Date(`${day}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nice = (day: string) => { const [y, m, d] = day.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

export const RANGE_GRAINS: { key: RangeGrain; label: string }[] = [
  { key: "day", label: "Day" }, { key: "week", label: "Week" }, { key: "month", label: "Month" },
  { key: "quarter", label: "Quarter" }, { key: "year", label: "Year" }, { key: "all", label: "All time" }, { key: "custom", label: "Custom" },
];

export function rangeAt(grain: Grain, day: string): DayRange {
  if (grain === "all") return { grain, from: "2000-01-01", to: "2099-12-31", label: "All time" };
  const p = periodAt(grain, noon(day));
  return { grain, from: pacificDay(p.start), to: pacificDay(new Date(p.end.getTime() - 3600_000)), label: p.label };
}

export function customRange(from: string, to: string): DayRange {
  const [a, b] = from <= to ? [from, to] : [to, from];
  return { grain: "custom", from: a, to: b, label: a === b ? nice(a) : `${nice(a)} – ${nice(b)}` };
}

export function stepRange(r: DayRange, dir: -1 | 1): DayRange {
  if (r.grain === "all") return r;
  if (r.grain === "custom") {
    const len = Math.round((noon(r.to).getTime() - noon(r.from).getTime()) / 86400_000) + 1;
    return customRange(shiftDay(r.from, dir * len), shiftDay(r.to, dir * len));
  }
  return rangeAt(r.grain, dir < 0 ? shiftDay(r.from, -1) : shiftDay(r.to, 1));
}

export const isSingleDay = (r: DayRange) => r.from === r.to;
export const inRange = (day: string | null | undefined, r: DayRange) => !!day && day >= r.from && day <= r.to;
/** [start, end) instants for database queries. */
export function rangeBounds(r: DayRange): [Date, Date] {
  if (r.grain === "all") return [new Date(Date.UTC(2000, 0, 1)), new Date(Date.UTC(2100, 0, 1))];
  return [periodAt("day", noon(r.from)).start, periodAt("day", noon(r.to)).end];
}
/** "today", "this week", "Q1 2027"… for sentences. */
export function rangePhrase(r: DayRange, today: string): string {
  if (r.grain === "all") return "of all time";
  if (r.grain !== "custom") {
    const cur = rangeAt(r.grain, today);
    if (cur.from === r.from) return r.grain === "day" ? "today" : `this ${r.grain}`;
    if (r.grain === "day" && r.from === shiftDay(today, 1)) return "tomorrow";
    if (r.grain === "day" && r.from === shiftDay(today, -1)) return "yesterday";
  }
  return r.grain === "day" ? `on ${r.label}` : `in ${r.label}`;
}
