/**
 * Calendar periods for history views (Statistics + Lead Organization → History).
 * All boundaries are in Pacific time, NewLight's business timezone.
 */
export type Grain = "day" | "week" | "month" | "quarter" | "year" | "all" | "custom";
export type CompareMode = "previous" | "last_year" | "none";

export interface Period { grain: Grain; start: Date; end: Date; label: string }

const TZ = "America/Los_Angeles";
export const GRAINS: { key: Grain; label: string }[] = [
  { key: "day", label: "Day" }, { key: "week", label: "Week" }, { key: "month", label: "Month" },
  { key: "quarter", label: "Quarter" }, { key: "year", label: "Year" }, { key: "all", label: "All time" },
];

/** Pacific calendar parts of an instant. */
function parts(d: Date) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", weekday: "short" })
    .formatToParts(d).reduce((a: Record<string, string>, x) => { a[x.type] = x.value; return a; }, {});
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { y: Number(p.year), m: Number(p.month) - 1, d: Number(p.day), wd };
}

/** The UTC instant of Pacific local midnight on y-m-d (handles DST). */
function pacificMidnight(y: number, m: number, d: number): Date {
  // 08:00 UTC is Pacific midnight in winter (PST) and 01:00 in summer (PDT); subtract the local hour.
  const c = new Date(Date.UTC(y, m, d, 8));
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(c));
  return new Date(c.getTime() - h * 3600_000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDay = (y: number, m: number, d: number) => `${MONTHS[m]} ${d}, ${y}`;

/** Dec 31 2026 (Niko): a picked stretch of days, from → to (both Pacific dates "YYYY-MM-DD", inclusive). */
export function customPeriod(from: string, to: string): Period {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const [y1, m1, d1] = a.split("-").map(Number); const [y2, m2, d2] = b.split("-").map(Number);
  const label = a === b ? fmtDay(y1, m1 - 1, d1) : y1 === y2 ? `${MONTHS[m1 - 1]} ${d1} – ${MONTHS[m2 - 1]} ${d2}, ${y2}` : `${fmtDay(y1, m1 - 1, d1)} – ${fmtDay(y2, m2 - 1, d2)}`;
  return { grain: "custom", start: pacificMidnight(y1, m1 - 1, d1), end: pacificMidnight(y2, m2 - 1, d2 + 1), label };
}
/** Pacific "YYYY-MM-DD" of an instant. */
export const pacificYmd = (d: Date) => { const { y, m, d: dd } = parts(d); return `${y}-${String(m + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`; };
const DAY = 86400_000;
/** Number of days in a period (rounded; DST-safe). */
export const periodDays = (p: Period) => Math.max(1, Math.round((p.end.getTime() - p.start.getTime()) / DAY));

/** The period of the given grain that contains `at`. */
export function periodAt(grain: Grain, at: Date = new Date()): Period {
  if (grain === "custom") grain = "day";
  const { y, m, d, wd } = parts(at);
  if (grain === "all") return { grain, start: new Date(Date.UTC(2000, 0, 1)), end: new Date(Date.UTC(2100, 0, 1)), label: "All time" };
  if (grain === "day") return { grain, start: pacificMidnight(y, m, d), end: pacificMidnight(y, m, d + 1), label: fmtDay(y, m, d) };
  if (grain === "week") {
    const back = (wd + 6) % 7; // weeks start Monday
    const s = new Date(Date.UTC(y, m, d - back)); const e = new Date(Date.UTC(y, m, d - back + 7));
    const last = new Date(Date.UTC(y, m, d - back + 6));
    return {
      grain, start: pacificMidnight(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()),
      end: pacificMidnight(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()),
      label: `Week of ${MONTHS[s.getUTCMonth()]} ${s.getUTCDate()} – ${MONTHS[last.getUTCMonth()]} ${last.getUTCDate()}, ${last.getUTCFullYear()}`,
    };
  }
  if (grain === "month") return { grain, start: pacificMidnight(y, m, 1), end: pacificMidnight(y, m + 1, 1), label: `${MONTHS[m]} ${y}` };
  if (grain === "quarter") {
    const q = Math.floor(m / 3);
    return { grain, start: pacificMidnight(y, q * 3, 1), end: pacificMidnight(y, q * 3 + 3, 1), label: `Q${q + 1} ${y}` };
  }
  return { grain, start: pacificMidnight(y, 0, 1), end: pacificMidnight(y + 1, 0, 1), label: String(y) };
}

/** Step a period back (-1) or forward (+1). */
export function stepPeriod(p: Period, dir: -1 | 1): Period {
  if (p.grain === "all") return p;
  if (p.grain === "custom") { // the same number of days just before / after
    const n = periodDays(p);
    const s0 = new Date(p.start.getTime() + dir * n * DAY + 12 * 3600_000);
    const e0 = new Date(s0.getTime() + (n - 1) * DAY);
    return customPeriod(pacificYmd(s0), pacificYmd(e0));
  }
  const probe = dir < 0 ? new Date(p.start.getTime() - 3600_000) : new Date(p.end.getTime() + 3600_000);
  return periodAt(p.grain, probe);
}

/** The same period one year earlier (e.g. Q3 2026 → Q3 2025). */
export function sameLastYear(p: Period): Period {
  if (p.grain === "all") return p;
  if (p.grain === "custom") {
    const shift = (d: Date) => { const [y, m, dd] = pacificYmd(new Date(d.getTime() + 12 * 3600_000)).split("-").map(Number); return `${y - 1}-${String(m).padStart(2, "0")}-${String(m === 2 && dd === 29 ? 28 : dd).padStart(2, "0")}`; };
    return customPeriod(shift(p.start), shift(new Date(p.end.getTime() - DAY)));
  }
  const mid = new Date((p.start.getTime() + p.end.getTime()) / 2);
  const { y, m, d } = parts(mid);
  // Feb 29 → Feb 28 last year; every other day maps to the same date.
  const day = m === 1 && d === 29 ? 28 : d;
  return periodAt(p.grain, new Date(Date.UTC(y - 1, m, day, 20)));
}

export function comparePeriod(p: Period, mode: CompareMode): Period | null {
  if (mode === "none" || p.grain === "all") return null;
  return mode === "previous" ? stepPeriod(p, -1) : sameLastYear(p);
}

export const isCurrent = (p: Period) => p.grain === "all" || (Date.now() >= p.start.getTime() && Date.now() < p.end.getTime());

/** The last `n` periods of a grain ending with `p` (oldest first) — for trend charts. */
export function trailing(p: Period, n: number): Period[] {
  if (p.grain === "custom") return bucketsOf(p);
  const grain: Grain = p.grain === "all" ? "month" : p.grain;
  let cur = p.grain === "all" ? periodAt("month") : p;
  const out: Period[] = [cur];
  for (let i = 1; i < n; i++) { cur = stepPeriod(cur, -1); out.unshift(cur); }
  return out.map((x) => ({ ...x, grain }));
}

export const inPeriod = (iso: string | null | undefined, p: Period) => {
  if (!iso) return false;
  const t = Date.parse(iso);
  return t >= p.start.getTime() && t < p.end.getTime();
};

/** Short label for chart axes. */
export function shortLabel(p: Period): string {
  const { y, m, d } = parts(p.start);
  if (p.grain === "day") return `${MONTHS[m]} ${d}`;
  if (p.grain === "week") return `${MONTHS[m]} ${d}`;
  if (p.grain === "month") return `${MONTHS[m]} ${String(y).slice(2)}`;
  if (p.grain === "quarter") return `Q${Math.floor(m / 3) + 1} ${String(y).slice(2)}`;
  return String(y);
}

/**
 * Dec 31 2026: the trend inside a picked stretch of days — one point per day (up to 31 days), per week (up to
 * 26 weeks) or per month. Each bucket is clipped to the stretch.
 */
export function bucketsOf(p: Period): Period[] {
  const n = periodDays(p);
  const grain: Grain = n <= 31 ? "day" : n <= 182 ? "week" : "month";
  const out: Period[] = [];
  let cur = periodAt(grain, new Date(p.start.getTime() + 3600_000));
  while (cur.start.getTime() < p.end.getTime() && out.length < 400) {
    out.push({ ...cur, start: new Date(Math.max(cur.start.getTime(), p.start.getTime())), end: new Date(Math.min(cur.end.getTime(), p.end.getTime())) });
    cur = stepPeriod(cur, 1);
  }
  return out;
}
