import { useMemo, useState } from "react";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader, Stat, card } from "@/pages/firm/firmUi";
import { useFirmTemplate } from "@/pages/firm/firmTemplateHook";
import { PeriodBar } from "@/components/pipeline/SalesmanTrackingTable";
import { periodAt, stepPeriod, type Period } from "@/lib/periods";
import { funnel, trend, heatmap, objectionImpact, between, delta } from "@/lib/firmOutcomeStats";
import { useActingUser } from "./repContext";
import { useRepWork } from "./repData";

/**
 * Salesman "My Stats" (Dec 15 2026), like NewLight's: my funnel for any period vs the last one, the trend, the hours
 * I connect best, and which objections I save.
 */
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hr = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;

export default function RepStats() {
  const { firm } = useFirm();
  const acting = useActingUser();
  const w = useRepWork(firm.id, acting.id);
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const won = stages[stages.length - 1];
  const [p, setP] = useState<Period>(() => periodAt("month"));
  const prev = p.grain === "all" ? null : stepPeriod(p, -1);
  const inP = (x: Period) => ({ c: w.calls.filter((c) => between(c.called_at, x.start, x.end)), m: w.meetings.filter((m) => between(m.starts_at, x.start, x.end)) });
  const cur = useMemo(() => { const { c, m } = inP(p); return { f: funnel(c, m, won), c, m }; }, [w.calls, w.meetings, p, won]); // eslint-disable-line react-hooks/exhaustive-deps
  const before = useMemo(() => (prev ? funnel(inP(prev).c, inP(prev).m, won) : null), [w.calls, w.meetings, prev?.start?.getTime(), won]); // eslint-disable-line react-hooks/exhaustive-deps
  const tr = useMemo(() => trend(cur.c, cur.m, p.start, p.end), [cur, p]);
  const hm = useMemo(() => heatmap(w.calls.filter((c) => Date.now() - new Date(c.called_at).getTime() < 90 * 864e5)), [w.calls]);
  const obj = useMemo(() => objectionImpact(cur.c, cur.m).slice(0, 8), [cur]);
  const hint = (a: number | null, b: number | null) => { const x = delta(a, b); return x == null ? (b != null ? `${b} last period` : undefined) : `${x > 0 ? "+" : ""}${x}% vs last period`; };
  const maxT = Math.max(1, ...tr.rows.map((r) => r.dials));
  const maxH = Math.max(1, ...hm.grid.flat().map((c) => c.dials));
  const f = cur.f;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader title="My Stats" sub="Your numbers for any day, week, month, quarter or year, compared with the period before." />
      <PeriodBar value={p} onChange={setP} />
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <Stat label="Dials" value={w.loaded ? f.dials : "—"} hint={hint(f.dials, before?.dials ?? null)} />
        <Stat label="Conversations" value={f.conversations} hint={`${f.connectRate ?? 0}% of dials`} />
        <Stat label="Booked" value={f.booked} hint={`${f.bookRate ?? 0}% of conversations`} />
        <Stat label="Held" value={f.held} hint={f.held + f.noShows ? `${f.showRate}% show rate` : undefined} />
        <Stat label="Won" value={f.won} hint={f.held ? `${f.closeRate}% close rate` : undefined} />
      </div>
      <div className={`${card} p-5`}>
        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Trend · by {tr.grain}</p>
        {!tr.rows.length ? <p className="text-sm text-white/45">No calls in this period.</p> : (
          <div className="flex h-40 items-end gap-1.5">
            {tr.rows.map((r) => (
              <div key={r.key} className="flex flex-1 flex-col items-center gap-1" title={`${r.key}: ${r.dials} dials, ${r.conversations} conversations, ${r.booked} booked`}>
                <div className="flex w-full flex-col justify-end overflow-hidden rounded-t" style={{ height: `${(r.dials / maxT) * 130}px` }}>
                  <div style={{ height: `${(r.booked / Math.max(1, r.dials)) * 100}%`, background: "hsl(152,62%,50%)" }} />
                  <div style={{ height: `${((r.conversations - r.booked) / Math.max(1, r.dials)) * 100}%`, background: "hsl(197,92%,58%)" }} />
                  <div className="flex-1" style={{ background: "hsla(215,20%,60%,.5)" }} />
                </div>
                <span className="text-[9px] text-white/40">{r.key.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
        {f.dialsPerBooking && <p className="mt-2 text-[11px] text-white/45">About {f.dialsPerBooking} dials per meeting booked.</p>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`${card} p-5`}>
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60">Best time to call · last 90 days</p>
          <p className="mb-3 text-[11px] text-white/45">{hm.best ? `You reach people most on ${DAYS[hm.best.wd]} around ${hr(hm.best.h)} (${Math.round(hm.best.rate * 100)}% of dials). Times are Pacific.` : "Shows once you have a few dials in each hour. Times are Pacific."}</p>
          <div className="overflow-x-auto">
            <div className="grid min-w-[420px] gap-0.5" style={{ gridTemplateColumns: `36px repeat(${hm.hours.length}, 1fr)` }}>
              <span />{hm.hours.map((h) => <span key={h} className="text-center text-[9px] text-white/40">{hr(h)}</span>)}
              {hm.grid.map((row, wd) => [
                <span key={`l${wd}`} className="text-[10px] text-white/50">{DAYS[wd]}</span>,
                ...row.map((c, i) => <span key={`${wd}-${i}`} title={`${c.dials} dials, ${c.conv} conversations`} className="h-5 rounded-sm" style={{ background: c.dials ? `hsla(197,92%,58%,${0.12 + 0.88 * (c.dials / maxH) * (c.conv / c.dials || 0.2)})` : "hsla(0,0%,100%,.03)" }} />),
              ])}
            </div>
          </div>
        </div>
        <div className={`${card} p-5`}>
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Objections · {p.label}</p>
          {!obj.length ? <p className="text-sm text-white/45">Log the objection on your calls to see which ones you save.</p> : obj.map((o) => (
            <div key={o.objection} className="mb-2">
              <div className="flex justify-between text-[12px] text-white/75"><span className="truncate pr-3">{o.objection}</span><span className="shrink-0 tabular-nums">{o.total}× · <span className={o.saveRate >= 40 ? "text-emerald-300" : "text-amber-300"}>{o.saveRate}% saved</span></span></div>
              <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-[hsl(152,62%,50%)]" style={{ width: `${o.saveRate}%` }} /></div>
            </div>
          ))}
          <p className="mt-2 text-[10px] text-white/35">"Saved" = the call still ended in a booking or callback.</p>
        </div>
      </div>
    </div>
  );
}
