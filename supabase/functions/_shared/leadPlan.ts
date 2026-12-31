/**
 * Mike's daily lead plan (Dec 23 2026 meeting, Niko). Pure; used by signal-import (Deno) and the app
 * (src/lib/leadPlan.ts re-exports it). Tested in src/test/leadPlan.test.ts.
 *   - business leads a day (firm_share, default 40) split into salary-role firms and M&A firms by ma_pct (default 40%
 *     → 24 salary + 16 M&A); Jordan resets ma_pct in the weekly check-in from the month's revenue trend
 *   - A-tier only by default (min_tier), in batches (pulls × leads per pull, default 2 × 20)
 *   - candidates come from open job searches, weekly (or every dialing day), urgent searches every day until their date.
 *     Dec 31 2026: each search asks for target − found (starts at 10, "Get 10 more"), firm_search_runs; searchQuotas
 *     (split by weight) is no longer used on screen
 */
export const TIER_MAX_RANK: Record<string, number> = { A: 1, B: 2, C: 3, any: 99 };

export function laneSplit(firmShare = 40, maPct = 40): { salary: number; ma: number } {
  const total = Math.max(0, Math.round(firmShare));
  const ma = Math.round(total * Math.min(100, Math.max(0, maPct)) / 100);
  return { salary: total - ma, ma };
}

/** M&A share of revenue (0–100), or null without revenue. Shown next to the lead mix so Jordan can move it. */
export function revenueMaShare(maRevenue: number | null | undefined, salaryRevenue: number | null | undefined): number | null {
  const m = Math.max(0, Number(maRevenue) || 0), s = Math.max(0, Number(salaryRevenue) || 0);
  return m + s > 0 ? Math.round((m / (m + s)) * 100) : null;
}

export interface SearchQuotaInput { id: string; weight?: number | null; status?: string | null }
/** Each open search's share of one candidate run (largest remainder, so shares add up to the run). */
export function searchQuotas(searches: SearchQuotaInput[], perRun = 50): Record<string, number> {
  const open = searches.filter((s) => (s.status ?? "open") === "open");
  const w = open.map((s) => Math.min(5, Math.max(1, Math.round(Number(s.weight) || 1))));
  const total = w.reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  if (!total || perRun <= 0) { for (const s of open) out[s.id] = 0; return out; }
  const raw = open.map((s, i) => ({ id: s.id, exact: (perRun * w[i]) / total }));
  let left = perRun;
  for (const r of raw) { out[r.id] = Math.floor(r.exact); left -= out[r.id]; }
  for (const r of [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1)).slice(0, left)) out[r.id] += 1;
  return out;
}

/** Does a search run today? The weekly run day, or every day while it's urgent (urgent_until on or after today). */
export function searchRunsToday(runDow: number, todayDow: number, todayIso: string, urgentUntil?: string | null): boolean {
  return runDow === todayDow || (!!urgentUntil && urgentUntil >= todayIso);
}
