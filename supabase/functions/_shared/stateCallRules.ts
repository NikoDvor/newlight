// State calling rules for live sales calls and texts (Dec 28 2026, Niko · Day 2 of the finish plan).
// One table used by every Dialer and every text check (voiceRules.ts, src/lib/firmDialRules.ts).
// Checked against skipcall.io's state table (Nov 25 2026) plus NY AB 8319 and AZ HB 2498 (3 per 24h).
// Federal baseline 8am–9pm the person's local time. Not legal advice: a firm's own window can only tighten these.

/** Minutes after local midnight; null = no sales calls that day. */
export type Span = [number, number] | null;
export interface StateRule { wk: Span; sat: Span; sun: Span; holidays?: boolean; cap?: number; since?: string; note?: string }

const h = (a: number, b: number): Span => [a * 60, b * 60];
const FED = h(8, 21);
const all = (s: Span, extra: Partial<StateRule> = {}): StateRule => ({ wk: s, sat: s, sun: s, ...extra });

export const STATE_RULES: Record<string, StateRule> = {
  AL: { wk: h(8, 20), sat: h(8, 20), sun: null, holidays: true },
  AZ: all(h(8, 20), { cap: 3, since: "2024-01-01" }),
  CT: all(h(9, 20), { since: "2023-10-01" }),
  FL: all(h(8, 20), { cap: 3, since: "2021-07-01" }),
  KY: all(h(10, 21)),
  LA: { wk: h(8, 20), sat: h(8, 20), sun: null, holidays: true },
  MD: all(h(8, 20), { cap: 3, since: "2024-01-01" }),
  MA: all(h(8, 20)),
  MI: all(h(9, 21)),
  MN: all(h(9, 21)),
  MS: { wk: h(8, 20), sat: h(8, 20), sun: null },
  NV: all(h(9, 20)),
  NM: all(h(9, 21)),
  NY: all(FED, { cap: 3, since: "2023-03-06" }),
  OK: all(h(8, 20), { cap: 3, since: "2022-11-01" }),
  OR: all(h(8, 20), { cap: 3, since: "2026-01-01" }),
  PA: { wk: h(9, 19), sat: h(9, 19), sun: null, holidays: true, since: "2026-10-18" },
  RI: { wk: h(9, 18), sat: h(10, 17), sun: null, holidays: true },
  SD: { wk: h(9, 21), sat: h(9, 21), sun: null },
  TX: { wk: h(9, 21), sat: h(9, 21), sun: h(12, 21) },
  UT: { wk: h(8, 21), sat: h(8, 21), sun: null, holidays: true },
  WA: all(h(8, 20)),
  WY: all(h(8, 20)),
};

/** US federal holidays (observed) for a year, as YYYY-MM-DD. */
export function federalHolidays(year: number): Set<string> {
  const d = (m: number, day: number) => new Date(Date.UTC(year, m, day));
  const nth = (m: number, wd: number, n: number) => { const x = d(m, 1); x.setUTCDate(1 + ((wd - x.getUTCDay() + 7) % 7) + (n - 1) * 7); return x; };
  const last = (m: number, wd: number) => { const x = d(m + 1, 0); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() - wd + 7) % 7)); return x; };
  const obs = (x: Date) => { const w = x.getUTCDay(); if (w === 6) x.setUTCDate(x.getUTCDate() - 1); if (w === 0) x.setUTCDate(x.getUTCDate() + 1); return x; };
  const list = [obs(d(0, 1)), nth(0, 1, 3), nth(1, 1, 3), last(4, 1), obs(d(5, 19)), obs(d(6, 4)), nth(8, 1, 1), nth(9, 1, 2), obs(d(10, 11)), nth(10, 4, 4), obs(d(11, 25))];
  return new Set(list.map((x) => x.toISOString().slice(0, 10)));
}

/** Today's allowed window in the state (null = no calls today). weekday 0 = Sunday; ymd = local date. */
export function stateDayWindow(state: string | null | undefined, weekday: number, ymd?: string, now = new Date()): Span {
  const r = STATE_RULES[(state || "").toUpperCase()];
  if (!r || (r.since && now.toISOString().slice(0, 10) < r.since)) return FED;
  if (r.holidays && ymd && federalHolidays(Number(ymd.slice(0, 4))).has(ymd)) return null;
  return weekday === 0 ? r.sun : weekday === 6 ? r.sat : r.wk;
}

/** Calls + texts allowed per number in 24 hours. Default 3 everywhere (strictest common rule). */
export const stateCap = (state: string | null | undefined) => STATE_RULES[(state || "").toUpperCase()]?.cap ?? 3;
