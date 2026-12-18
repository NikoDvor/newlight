import { ExampleRows } from "@/components/ui/ExampleRows";
import { useEffect, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { BarChart3 } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { supabase } from "@/integrations/supabase/client";

/** Real website traffic from the NewLight tracker (website_events via growth_site_traffic / growth_site_daily). */

export interface ChannelRow { channel: string; pageviews: number; sessions: number; visitors: number; form_submits: number }
interface DayRow { day: string; pageviews: number; sessions: number; form_submits: number }

export function useSiteTraffic(clientId: string | null | undefined, days: number) {
  const [channels, setChannels] = useState<ChannelRow[]>([]);
  const [daily, setDaily] = useState<DayRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!clientId) { setLoading(false); return; }
    setLoading(true);
    Promise.all([
      (supabase as any).rpc("growth_site_traffic", { _client_id: clientId, _days: days }),
      (supabase as any).rpc("growth_site_daily", { _client_id: clientId, _days: days }),
    ]).then(([c, d]: any[]) => {
      setChannels(((c.data as ChannelRow[]) || []).map((r) => ({ ...r, pageviews: Number(r.pageviews), sessions: Number(r.sessions), visitors: Number(r.visitors), form_submits: Number(r.form_submits) })));
      setDaily(((d.data as DayRow[]) || []).map((r) => ({ ...r, pageviews: Number(r.pageviews), sessions: Number(r.sessions), form_submits: Number(r.form_submits) })));
      setLoading(false);
    });
  }, [clientId, days]);
  const totals = channels.reduce((t, r) => ({
    pageviews: t.pageviews + r.pageviews, sessions: t.sessions + r.sessions,
    visitors: t.visitors + r.visitors, form_submits: t.form_submits + r.form_submits,
  }), { pageviews: 0, sessions: 0, visitors: 0, form_submits: 0 });
  return { channels, daily, totals, loading };
}

export const PERIODS = [7, 30, 90];

export function PeriodPicker({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  return (
    <div className="flex gap-1">
      {PERIODS.map((d) => (
        <button key={d} type="button" onClick={() => onChange(d)}
          className={`text-[11px] px-2 py-1 rounded-md border ${value === d ? "border-primary text-primary bg-primary/10" : "border-border text-muted-foreground"}`}>
          {d}d
        </button>
      ))}
    </div>
  );
}

export function SiteTrafficCard({ clientId, title = "Traffic" }: { clientId: string; title?: string }) {
  const [days, setDays] = useState(30);
  const { channels, daily, totals, loading } = useSiteTraffic(clientId, days);
  const conv = totals.sessions > 0 ? ((totals.form_submits / totals.sessions) * 100).toFixed(1) : "0";

  return (
    <DataCard title={title} action={<PeriodPicker value={days} onChange={setDays} />}>
      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
      ) : channels.length === 0 ? (
        <div className="py-8 text-center">
          <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
            <BarChart3 className="h-6 w-6 text-primary" />
          </div>
          <ExampleRows tone="light" note={`No visits in the last ${days} days. Data appears once the NewLight tracker is on the site:`} rows={[{ primary: "Google search", secondary: "48% of visits", meta: "410" }, { primary: "Direct", secondary: "22% of visits", meta: "190" }]} />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Visits", totals.sessions], ["Visitors", totals.visitors], ["Page views", totals.pageviews], ["Form submits", totals.form_submits],
            ].map(([l, v]) => (
              <div key={l as string} className="rounded-lg border border-border p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{l}</p>
                <p className="text-lg font-semibold tabular-nums">{Number(v).toLocaleString()}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Form conversion: <span className="font-medium text-foreground">{conv}%</span> of visits submitted a form.</p>
          {daily.length > 1 && (
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={daily}>
                <defs>
                  <linearGradient id="nlVisits" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsla(211,96%,56%,.08)" />
                <XAxis dataKey="day" tick={{ fontSize: 10 }} axisLine={false} tickLine={false}
                  tickFormatter={(d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })} />
                <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="sessions" name="Visits" stroke="hsl(var(--primary))" fill="url(#nlVisits)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
          <div className="space-y-3">
            {channels.map((c) => {
              const pct = totals.sessions > 0 ? Math.round((c.sessions / totals.sessions) * 100) : 0;
              return (
                <div key={c.channel}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium">{c.channel}</span>
                    <span className="text-muted-foreground tabular-nums">{c.sessions.toLocaleString()} visits · {c.form_submits} forms · {pct}%</span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </DataCard>
  );
}
