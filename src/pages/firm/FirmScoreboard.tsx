import { useEffect, useMemo, useState } from "react";
import { useFirm } from "./FirmLayout";
import { PageHeader, card, db, NotReady, Stat } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { PeriodBar } from "@/components/pipeline/SalesmanTrackingTable";
import { periodAt, stepPeriod, type Period } from "@/lib/periods";
import { scoreboard, objectionCounts, type CallRow, type MeetingRow } from "@/lib/firmDialRules";

/** Working days (Mon–Fri) from the period start through today (or the period end), counting today. */
const workdays = (p: Period) => {
  if (p.grain === "all") return 0;
  let n = 0; const end = Math.min(p.end.getTime(), Date.now());
  for (let t = p.start.getTime() + 12 * 3600e3; t < end + 12 * 3600e3 && t < p.end.getTime(); t += 864e5) { const wd = new Date(t).getDay(); if (wd > 0 && wd < 6) n++; }
  return Math.max(1, n);
};
const calDays = (p: Period) => p.grain === "all" ? 0 : Math.max(1, Math.ceil((Math.min(p.end.getTime(), Date.now()) - p.start.getTime()) / 864e5));
const ZC = { cold: "hsl(214,85%,66%)", warm: "hsl(38,95%,58%)", hot: "hsl(12,92%,63%)", won: "hsl(152,62%,50%)" };

export default function FirmScoreboard() {
  const { firm } = useFirm();
  const [calls, setCalls] = useState<CallRow[] | null>(null);
  const [meetings, setMeetings] = useState<(MeetingRow & { objections: string[] })[]>([]);
  const [missing, setMissing] = useState(false);
  const [period, setPeriod] = useState<Period>(() => periodAt("week"));
  const [rules, setRules] = useState<any[]>([]);
  const [reps, setReps] = useState<Record<string, string>>({});
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;

  useEffect(() => {
    (async () => {
      const [c, m] = await Promise.all([
        db.from("firm_calls").select("rep_id, outcome, called_at, objection").eq("client_id", firm.id).order("called_at", { ascending: false }).limit(20000),
        db.from("firm_meetings").select("rep_id, starts_at, outcome, next_stage, objections").eq("client_id", firm.id).limit(5000),
      ]);
      if (c.error && /does not exist|schema cache/i.test(c.error.message)) return setMissing(true);
      setCalls(c.data || []); setMeetings(m.data || []);
      db.from("firm_lead_rules").select("rep_user_id, rep_name, daily_dials, weekly_meetings").eq("client_id", firm.id).then(({ data }: any) => setRules(data || []));
      const ids = [...new Set([...(c.data || []), ...(m.data || [])].map((x: any) => x.rep_id).filter(Boolean))];
      if (ids.length) { const [{ data: p }, { data: lr }] = await Promise.all([db.from("employee_profiles").select("user_id, full_name").in("user_id", ids), db.from("firm_lead_rules").select("rep_user_id, rep_name").eq("client_id", firm.id)]); setReps({ ...Object.fromEntries((lr || []).filter((x: any) => x.rep_user_id).map((x: any) => [x.rep_user_id, x.rep_name])), ...Object.fromEntries((p || []).map((x: any) => [x.user_id, x.full_name])) }); }
    })();
  }, [firm.id]);

  const since = period.start;
  const won = stages[stages.length - 1];
  const inP = (p: Period) => ({ c: (calls || []).filter((x) => new Date(x.called_at) < p.end), m: meetings.filter((x) => new Date(x.starts_at) < p.end) });
  const total = useMemo(() => { const { c, m } = inP(period); return scoreboard(c, m, won, since); }, [calls, meetings, won, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const prev = useMemo(() => { if (period.grain === "all") return null; const p = stepPeriod(period, -1); const { c, m } = inP(p); return scoreboard(c, m, won, p.start); }, [calls, meetings, won, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const byRep = useMemo(() => {
    const { c, m } = inP(period);
    const ids = [...new Set([...(calls || []), ...meetings].map((x) => x.rep_id || "unassigned"))];
    return ids.map((id) => ({ id, ...scoreboard(c.filter((x) => (x.rep_id || "unassigned") === id), m.filter((x) => (x.rep_id || "unassigned") === id), won, since) })).sort((a, b) => b.booked - a.booked);
  }, [calls, meetings, won, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const objs = useMemo(() => objectionCounts((calls || []).filter((x) => new Date(x.called_at) >= since && new Date(x.called_at) < period.end), meetings.filter((x) => new Date(x.starts_at) >= since && new Date(x.starts_at) < period.end).map((x) => x.objections || [])), [calls, meetings, since, period]);
  if (missing) return <><PageHeader title="Salesmen Performance" /><NotReady /></>;
  const pct = (v: number | null) => (v == null ? "—" : `${v}%`);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Salesmen Performance" sub="Dials to clients, by salesman, against their pace. Pick any day, week, month, quarter or year." />
      <div className="mb-4"><PeriodBar value={period} onChange={setPeriod} /></div>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-6 mb-6">
        <Stat label="Dials" value={calls ? total.dials : "…"} hint={prev ? `${prev.dials} last period` : undefined} /><Stat label="Conversations" value={total.conversations} hint={prev ? `${prev.conversations} last period` : undefined} /><Stat label="Booked" value={total.booked} hint={prev ? `${prev.booked} last period` : undefined} />
        <Stat label="Held" value={total.held} hint={prev ? `${prev.held} last period` : undefined} /><Stat label="Show rate" value={pct(total.showRate)} /><Stat label="Close rate" value={pct(total.closeRate)} hint={`Moved to "${won}"`} />
      </div>
      {rules.some((r) => r.daily_dials || r.weekly_meetings) && period.grain !== "all" && (
        <div className={`${card} p-5 mb-4`}>
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Pace · {period.label}</p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rules.filter((r) => r.rep_user_id).map((r) => {
              const me = byRep.find((x) => x.id === r.rep_user_id); const wd = workdays(period); const cd = calDays(period);
              const bars = [
                { l: "Dials", have: me?.dials || 0, want: r.daily_dials ? r.daily_dials * wd : null, c: ZC.cold },
                { l: "Meetings booked", have: me?.booked || 0, want: r.weekly_meetings ? Math.max(1, Math.round(r.weekly_meetings * cd / 7)) : null, c: ZC.warm },
              ];
              return (
                <div key={r.rep_user_id} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <p className="mb-2 text-sm font-semibold text-white">{r.rep_name || reps[r.rep_user_id] || "Salesman"}</p>
                  {bars.map((b) => { const f = b.want ? Math.min(1, b.have / b.want) : 0; return (
                    <div key={b.l} className="mb-2">
                      <div className="flex justify-between text-[11px] text-white/65"><span>{b.l}</span><span className="tabular-nums">{b.have}{b.want ? ` / ${b.want}` : ""}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><div className="h-full rounded-full" style={{ width: `${b.want ? f * 100 : 0}%`, background: f >= 1 ? ZC.won : b.c }} /></div>
                    </div>
                  ); })}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] text-white/35">Targets come from each salesman's lead rules (dials per working day, meetings per week), scaled to the days so far in this period.</p>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} p-5 lg:col-span-2 overflow-x-auto`}>
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">By salesman</p>
          <table className="w-full text-sm">
            <thead><tr>{["Salesman", "Dials", "Talks", "Booked", "Held", "Won", "Show", "Close"].map((h) => <th key={h} className="pb-2 text-left text-[11px] font-semibold text-white/45">{h}</th>)}</tr></thead>
            <tbody>{byRep.map((r) => <tr key={r.id} className="border-t border-white/5 text-white/80"><td className="py-2">{reps[r.id] || (r.id === "unassigned" ? "Unassigned" : "Rep")}</td><td>{r.dials}</td><td>{r.conversations}</td><td>{r.booked}</td><td>{r.held}</td><td>{r.won}</td><td>{pct(r.showRate)}</td><td>{pct(r.closeRate)}</td></tr>)}</tbody>
          </table>
          {!byRep.length && <p className="text-sm text-white/45">No calls yet.</p>}
        </div>
        <div className={`${card} p-5`}>
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Top objections</p>
          {objs.length === 0 ? <p className="text-sm text-white/45">None logged yet.</p> : objs.slice(0, 8).map(([o, n]) => (
            <div key={o} className="mb-2"><div className="flex justify-between text-xs text-white/75"><span>{o}</span><span>{n}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-[hsl(211,96%,60%)]" style={{ width: `${(n / objs[0][1]) * 100}%` }} /></div></div>
          ))}
        </div>
      </div>
    </div>
  );
}
