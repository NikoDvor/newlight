import { ExampleRows } from "@/components/ui/ExampleRows";
import { useEffect, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { supabase } from "@/integrations/supabase/client";

/**
 * Leads → booked → won, per lead source (growth_lead_funnel).
 * Cohort: CRM contacts created in the period, grouped by the lead source on the contact.
 * Booked = has a non-cancelled appointment. Won = has a closed-won deal (value summed).
 */

export interface FunnelRow { source: string; leads: number; booked: number; won: number; won_value: number }
export const FUNNEL_PERIODS = [30, 90, 365];

export function useLeadFunnel(clientId: string | null | undefined, days: number) {
  const [rows, setRows] = useState<FunnelRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!clientId) { setLoading(false); return; }
    setLoading(true);
    (supabase as any).rpc("growth_lead_funnel", { _client_id: clientId, _days: days }).then(({ data }: any) => {
      setRows(((data as any[]) || []).map((r) => ({ source: r.source, leads: Number(r.leads), booked: Number(r.booked), won: Number(r.won), won_value: Number(r.won_value) })));
      setLoading(false);
    });
  }, [clientId, days]);
  const totals = rows.reduce((t, r) => ({ leads: t.leads + r.leads, booked: t.booked + r.booked, won: t.won + r.won, won_value: t.won_value + r.won_value }),
    { leads: 0, booked: 0, won: 0, won_value: 0 });
  return { rows, totals, loading };
}

const rate = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const usd = (v: number) => `$${Math.round(v).toLocaleString()}`;

export function LeadFunnelCard({ clientId, days, onDaysChange }: { clientId: string; days: number; onDaysChange: (d: number) => void }) {
  const { rows, totals, loading } = useLeadFunnel(clientId, days);
  return (
    <DataCard
      title="Leads → booked → won, by source"
      action={
        <div className="flex gap-1">
          {FUNNEL_PERIODS.map((d) => (
            <button key={d} type="button" onClick={() => onDaysChange(d)}
              className={`text-[11px] px-2 py-1 rounded-md border ${days === d ? "border-primary text-primary bg-primary/10" : "border-border text-muted-foreground"}`}>
              {d === 365 ? "1y" : `${d}d`}
            </button>
          ))}
        </div>
      }
    >
      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <ExampleRows tone="light" className="py-2" note="No CRM contacts created in this period. Sources show like this:" rows={[{ primary: "Google Ads", secondary: "12 leads → 4 booked → 1 client", meta: "Dec" }]} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground text-left">
                <th className="py-2 font-medium">Source</th>
                <th className="py-2 font-medium text-right">Leads</th>
                <th className="py-2 font-medium text-right">Booked</th>
                <th className="py-2 font-medium text-right">Lead → booked</th>
                <th className="py-2 font-medium text-right">Won</th>
                <th className="py-2 font-medium text-right">Booked → won</th>
                <th className="py-2 font-medium text-right">Won value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.source} className="border-t">
                  <td className="py-2">{r.source}</td>
                  <td className="py-2 text-right tabular-nums">{r.leads.toLocaleString()}</td>
                  <td className="py-2 text-right tabular-nums">{r.booked.toLocaleString()}</td>
                  <td className="py-2 text-right tabular-nums">{rate(r.booked, r.leads)}</td>
                  <td className="py-2 text-right tabular-nums">{r.won.toLocaleString()}</td>
                  <td className="py-2 text-right tabular-nums">{rate(r.won, r.booked)}</td>
                  <td className="py-2 text-right tabular-nums">{r.won_value ? usd(r.won_value) : "—"}</td>
                </tr>
              ))}
              <tr className="border-t font-semibold">
                <td className="py-2">Total</td>
                <td className="py-2 text-right tabular-nums">{totals.leads.toLocaleString()}</td>
                <td className="py-2 text-right tabular-nums">{totals.booked.toLocaleString()}</td>
                <td className="py-2 text-right tabular-nums">{rate(totals.booked, totals.leads)}</td>
                <td className="py-2 text-right tabular-nums">{totals.won.toLocaleString()}</td>
                <td className="py-2 text-right tabular-nums">{rate(totals.won, totals.booked)}</td>
                <td className="py-2 text-right tabular-nums">{totals.won_value ? usd(totals.won_value) : "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground mt-3">
        Contacts created in the period, grouped by the lead source on each contact. Booked = has a meeting that wasn't cancelled.
        Won = has a closed-won deal. Website lead forms (data-nl-lead) appear as "Website · channel", e.g. "Website · Organic search".
      </p>
    </DataCard>
  );
}
