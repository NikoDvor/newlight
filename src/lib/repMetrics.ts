// Salesman portal math (Dec 15 2026). Pure; tested in src/test/repMetrics.test.ts.

/** Mon–Fri days from `start` through `now` (capped at `end`), counting today. At least 1. */
export function workdaysSoFar(start: Date, end: Date, now = new Date()): number {
  let n = 0;
  const stop = Math.min(end.getTime(), now.getTime());
  for (let x = new Date(start); x.getTime() <= stop && x < end; x.setDate(x.getDate() + 1)) {
    const g = x.getDay();
    if (g > 0 && g < 6) n++;
  }
  return Math.max(1, n);
}

export interface PaceRules { daily_dials: number | null; weekly_meetings: number | null }
export interface PaceCall { called_at: string; outcome: string }

/** Today's and this week's dials and bookings against the salesman's targets (null target = not set). */
export function pace(calls: PaceCall[], rules: PaceRules | null, week: { start: Date; end: Date }, day: { start: Date; end: Date }, now = new Date()) {
  const inR = (iso: string, r: { start: Date; end: Date }) => { const t = new Date(iso); return t >= r.start && t < r.end; };
  const wk = calls.filter((c) => inR(c.called_at, week));
  const wd = workdaysSoFar(week.start, week.end, now);
  return [
    { k: "today", l: "Dials today", have: calls.filter((c) => inR(c.called_at, day)).length, want: rules?.daily_dials || null },
    { k: "week", l: "Dials this week", have: wk.length, want: rules?.daily_dials ? rules.daily_dials * wd : null },
    { k: "booked", l: "Meetings booked this week", have: wk.filter((c) => c.outcome === "booked").length, want: rules?.weekly_meetings || null },
  ];
}

export interface ObjCall { called_at: string; outcome: string; objection?: string | null }
/** The objection heard most in the last `days`, and how often the call was still saved (booking or callback). */
export function topObjection(calls: ObjCall[], days = 30, now = new Date()): { objection: string; n: number; savePct: number } | null {
  const since = now.getTime() - days * 864e5;
  const m = new Map<string, { n: number; saved: number }>();
  for (const c of calls) {
    if (!c.objection || new Date(c.called_at).getTime() < since) continue;
    const r = m.get(c.objection) || { n: 0, saved: 0 };
    r.n++; if (c.outcome === "booked" || c.outcome === "callback") r.saved++;
    m.set(c.objection, r);
  }
  const top = [...m.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))[0];
  return top ? { objection: top[0], n: top[1].n, savePct: Math.round((top[1].saved / top[1].n) * 100) } : null;
}
