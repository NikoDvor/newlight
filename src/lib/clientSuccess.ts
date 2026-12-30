// Client success (Dec 30 2026, Niko): what a client earns from their OWN business, shown to NewLight staff on the
// Client Overview. Never part of NewLight's revenue, close rates or "What NewLight brought" (contribution.ts).
// Recruiters: placement fees (firm_holdings kind 'placement': premium_amount = fee, value_amount = salary,
// opened_at = start, renewal_at = guarantee end). Pure; tested in src/test/clientSuccess.test.ts.
export interface PlacementRow { premium_amount: number | string | null; value_amount?: number | string | null; opened_at: string | null; renewal_at?: string | null; status?: string | null; created_at?: string | null }
export interface SuccessSummary {
  count: number; fees: number; avgFee: number;
  month: number; quarter: number; year: number;
  monthCount: number; yearCount: number;
  guaranteesSoon: number; // guarantee ends in the next 30 days
  byMonth: { key: string; label: string; fees: number; count: number }[]; // last 12 months, oldest first
}
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const dayOf = (p: PlacementRow) => (p.opened_at || (p.created_at || "").slice(0, 10) || "").slice(0, 10);
const cancelled = (p: PlacementRow) => /cancel|fell|lost|refund|void/i.test(String(p.status || ""));

export function successSummary(rows: PlacementRow[], today: Date = new Date()): SuccessSummary {
  const live = rows.filter((p) => !cancelled(p) && dayOf(p));
  const y = today.getFullYear(), m = today.getMonth(), q = Math.floor(m / 3);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const todayIso = iso(today), soon = iso(new Date(today.getTime() + 30 * 864e5));
  let fees = 0, month = 0, quarter = 0, year = 0, monthCount = 0, yearCount = 0, guaranteesSoon = 0;
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(y, m - 11 + i, 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleString("en-US", { month: "short" }), fees: 0, count: 0 };
  });
  for (const p of live) {
    const f = num(p.premium_amount), d = dayOf(p);
    const py = Number(d.slice(0, 4)), pm = Number(d.slice(5, 7)) - 1;
    fees += f;
    if (py === y) { year += f; yearCount++; if (Math.floor(pm / 3) === q) quarter += f; if (pm === m) { month += f; monthCount++; } }
    const b = months.find((x) => x.key === d.slice(0, 7)); if (b) { b.fees += f; b.count++; }
    const g = (p.renewal_at || "").slice(0, 10);
    if (g && g >= todayIso && g <= soon) guaranteesSoon++;
  }
  return { count: live.length, fees, avgFee: live.length ? fees / live.length : 0, month, quarter, year, monthCount, yearCount, guaranteesSoon, byMonth: months };
}
