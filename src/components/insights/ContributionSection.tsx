import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle, Loader2, Radar, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { periodAt, type Period } from "@/lib/periods";
import { PeriodBar } from "@/components/pipeline/SalesmanTrackingTable";
import { contribution, forClient, loadContribution, type Contribution, type ContributionInput, type Share, type TrackingHealth } from "@/lib/contribution";

/**
 * AI Insights → "What NewLight brought" (Dec 18 2026, Niko). In a firm account: that firm's visitors, leads, meetings,
 * clients and confirmed revenue from NewLight's channels, their share of everything, by channel, and whether tracking is
 * set up. On NewLight's side: the same for every live client, side by side. Rules: src/lib/contribution.ts.
 */
const db = supabase as any;
const pc = (s: Share) => (s.pct == null ? "—" : `${Math.round(s.pct * 100)}%`);
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";

function Health({ h }: { h?: TrackingHealth }) {
  const items: [string, boolean, string][] = [
    ["Website tracker", !!h?.tracker, h?.trackerLast ? `last visit ${new Date(h.trackerLast).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "no visits in 7 days"],
    ["Call tracking number", !!h?.callNumber, "calls are counted"],
    ["Google Search Console", !!h?.searchConsole, "rankings sync"],
    ["Ad account", !!h?.ads, "spend and results"],
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(([l, ok, sub]) => (
        <span key={l} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${ok ? "border-emerald-400/30 text-emerald-200" : "border-white/10 text-white/50"}`} title={ok ? sub : "Not set up yet"}>
          {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}{l}
        </span>
      ))}
    </div>
  );
}

export function ContributionSection() {
  const scope = getAccountScope();
  const firm = !!scope && scope.firmType !== "agency";
  const [period, setPeriod] = useState<Period>(() => periodAt("month"));
  const [clients, setClients] = useState<{ id: string; name: string }[] | null>(firm ? [{ id: scope!.clientId, name: scope!.name }] : null);
  const [data, setData] = useState<{ input: ContributionInput; health: Record<string, TrackingHealth> } | null>(null);

  useEffect(() => {
    if (firm) return;
    if (scope) { setClients([]); return; } // the NewLight Account demo has no client firms
    db.from("clients").select("id, business_name").not("firm_type", "is", null).neq("firm_type", "agency").eq("is_demo", false).is("former_client_at", null).order("business_name").limit(500)
      .then(({ data: rows }: any) => setClients(((rows || []) as any[]).map((r) => ({ id: r.id, name: r.business_name }))), () => setClients([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const since = period.grain === "all" ? null : new Date(period.start.getTime() - 0).toISOString();
  useEffect(() => {
    if (!clients) return;
    setData(null);
    loadContribution(clients.map((c) => c.id), since).then(setData).catch(() => setData({ input: { webEvents: [], calls: [], contacts: [], firmLeads: [], revenue: [] }, health: {} }));
  }, [clients, since]);

  const end = period.grain === "all" ? null : period.end.toISOString();
  const rows = useMemo(() => (data && clients ? clients.map((c) => ({ ...c, c: contribution(forClient(data.input, c.id), since, end) })) : []), [data, clients, since, end]);
  const total: Contribution | null = useMemo(() => (data ? contribution(data.input, since, end) : null), [data, since, end]);

  return (
    <section id="dash-contribution" className="scroll-mt-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55"><Sparkles className="h-3.5 w-3.5 text-amber-300" />{firm ? "What NewLight brought you" : "What we brought our clients"}</p>
        <PeriodBar value={period} onChange={setPeriod} />
      </div>
      {!data || !total ? <div className={`${card} grid place-items-center py-8`}><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              { l: "Visitors from our marketing", v: total.visitors.toLocaleString(), s: "on the website we track" },
              { l: "Leads from us", v: total.leads.ours, s: `${pc(total.leads)} of all ${total.leads.all} leads${total.calls ? ` · ${total.calls} calls` : ""}` },
              { l: "Meetings from us", v: total.meetings.ours, s: `${pc(total.meetings)} of all ${total.meetings.all} meetings` },
              { l: "Clients won from us", v: total.won.ours, s: `${pc(total.won)} of all ${total.won.all} won` },
              { l: "Confirmed revenue", v: money(total.revenue), s: "deals traced to a tracked channel" },
            ].map((k) => (
              <div key={k.l} className={card} style={{ background: "hsla(42,95%,55%,.07)" }}>
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">{k.l}</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-white">{k.v}</p>
                <p className="text-[11px] text-white/50">{k.s}</p>
              </div>
            ))}
          </div>

          {firm ? (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <div className={card}>
                <p className="mb-2 text-sm font-semibold text-white">By channel</p>
                {total.channels.length ? (
                  <table className="w-full text-sm"><thead><tr className="text-left text-[10.5px] uppercase tracking-wider text-white/45"><th className="py-1">Channel</th><th>Visitors</th><th>Leads</th><th>Meetings</th><th>Won</th></tr></thead>
                    <tbody>{total.channels.map((r) => <tr key={r.channel} className="border-t border-white/[0.06] text-white/80"><td className="py-1.5 text-white">{r.channel}</td><td>{r.visitors}</td><td>{r.leads}</td><td>{r.meetings}</td><td>{r.won}</td></tr>)}</tbody></table>
                ) : <p className="text-sm text-white/45">Nothing tracked in this period yet. It fills in as the website tracker, call tracking and lead sources come in.</p>}
              </div>
              <div className={card}>
                <p className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-white"><Radar className="h-4 w-4 text-sky-300" />Tracking</p>
                <Health h={data.health[scope!.clientId]} />
                <p className="mt-2 text-[11px] text-white/45">Only what's traced to a NewLight channel counts here. Referrals and your own lists count toward the totals, never toward NewLight.</p>
              </div>
            </div>
          ) : (
            <div className={card}>
              <p className="mb-2 text-sm font-semibold text-white">By client · and whether their tracking is set up</p>
              {!rows.length ? <p className="text-sm text-white/45">No live client firms yet.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-sm">
                    <thead><tr className="text-left text-[10.5px] uppercase tracking-wider text-white/45"><th className="py-1.5 pr-3">Client</th><th className="pr-3">Visitors</th><th className="pr-3">Leads from us</th><th className="pr-3">Meetings from us</th><th className="pr-3">Won from us</th><th className="pr-3">Revenue</th><th>Tracking</th></tr></thead>
                    <tbody>{rows.sort((a, b) => b.c.leads.ours - a.c.leads.ours).map((r) => (
                      <tr key={r.id} className="border-t border-white/[0.06] align-top text-white/80">
                        <td className="py-2 pr-3 text-white">{r.name}</td><td className="pr-3 tabular-nums">{r.c.visitors}</td>
                        <td className="pr-3 tabular-nums">{r.c.leads.ours} <span className="text-white/40">({pc(r.c.leads)})</span></td>
                        <td className="pr-3 tabular-nums">{r.c.meetings.ours} <span className="text-white/40">({pc(r.c.meetings)})</span></td>
                        <td className="pr-3 tabular-nums">{r.c.won.ours} <span className="text-white/40">({pc(r.c.won)})</span></td>
                        <td className="pr-3 tabular-nums">{money(r.c.revenue)}</td>
                        <td className="py-1.5"><Health h={data.health[r.id]} /></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
              <p className="mt-2 text-[11px] text-white/45">Counts only what's traced to a NewLight channel: tracked website forms, tracking-number calls, and pipeline leads from channels we run. Revenue only where a deal was confirmed against a tracked channel.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
