// Ad spend by campaign, month, quarter and year (Dec 26 2026, Niko). Rows are ad_performance_records: typed by NewLight
// (source 'manual') or synced from a connected Google / Meta account (source 'google' / 'meta'). When a connected
// account has numbers for a campaign on a day, they replace what was typed for that day. Pure; tested in
// src/test/adSpend.test.ts. Shown by AdSpendPanel on AI Growth Advisor → Results and in Client Overview.
export interface SpendRow { client_id: string; campaign_id: string | null; metric_date: string; spend_amount: number | null; clicks?: number | null; leads?: number | null; impressions?: number | null; conversions?: number | null; source?: string | null; platform?: string | null }
export interface Campaign { id: string; client_id: string; campaign_name: string; platform: string | null; status?: string | null }
export type Period = "month" | "quarter" | "year";

/** One row per campaign-day: connected-account numbers win over typed ones. */
export function bestRows(rows: SpendRow[]): SpendRow[] {
  const best = new Map<string, SpendRow>();
  for (const r of rows) {
    const k = `${r.client_id}|${r.campaign_id || "-"}|${r.metric_date}`;
    const cur = best.get(k);
    const live = (x?: SpendRow | null) => !!x && !!x.source && x.source !== "manual";
    if (!cur || (live(r) && !live(cur))) best.set(k, r);
    else if (live(r) === live(cur) && r !== cur) best.set(k, { ...cur, spend_amount: (cur.spend_amount || 0) + (r.spend_amount || 0), clicks: (cur.clicks || 0) + (r.clicks || 0), leads: (cur.leads || 0) + (r.leads || 0) });
  }
  return [...best.values()];
}

export const periodKey = (day: string, p: Period) => {
  const [y, m] = day.split("-").map(Number);
  return p === "year" ? `${y}` : p === "quarter" ? `${y} Q${Math.floor((m - 1) / 3) + 1}` : `${y}-${String(m).padStart(2, "0")}`;
};
export const periodLabel = (key: string, p: Period) => {
  if (p !== "month") return key;
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
};

export interface SpendLine { campaign_id: string | null; name: string; platform: string; live: boolean; byPeriod: Record<string, number>; total: number; clicks: number; leads: number }
export function spendTable(rows: SpendRow[], campaigns: Campaign[], p: Period) {
  const C = new Map(campaigns.map((c) => [c.id, c]));
  const lines = new Map<string, SpendLine>();
  const periods = new Set<string>();
  for (const r of bestRows(rows)) {
    const key = r.campaign_id || "-";
    const c = r.campaign_id ? C.get(r.campaign_id) : null;
    const l = lines.get(key) || { campaign_id: r.campaign_id, name: c?.campaign_name || "Not assigned to a campaign", platform: c?.platform || r.platform || "—", live: false, byPeriod: {}, total: 0, clicks: 0, leads: 0 };
    const pk = periodKey(r.metric_date, p); periods.add(pk);
    const amt = Number(r.spend_amount) || 0;
    l.byPeriod[pk] = (l.byPeriod[pk] || 0) + amt; l.total += amt; l.clicks += Number(r.clicks) || 0; l.leads += Number(r.leads) || 0;
    l.live = l.live || (!!r.source && r.source !== "manual");
    lines.set(key, l);
  }
  const cols = [...periods].sort();
  const out = [...lines.values()].sort((a, b) => b.total - a.total);
  const totals = Object.fromEntries(cols.map((k) => [k, out.reduce((s, l) => s + (l.byPeriod[k] || 0), 0)]));
  return { cols, lines: out, totals, grand: out.reduce((s, l) => s + l.total, 0) };
}
export const usd0 = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
