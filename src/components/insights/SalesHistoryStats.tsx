import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { PeriodPicker, Delta, initialPicker, type PickerState } from "@/components/insights/PeriodPicker";
import { comparePeriod, shortLabel, trailing } from "@/lib/periods";
import { getAccountScope } from "@/lib/accountScope";
import { objectionLabel } from "@/lib/lostReasons";
import { loadSalesHistory, filterRep, statsFor, type HistData, type PeriodStats } from "@/lib/salesHistory";

const pct = (r: number | null) => (r == null ? "—" : `${Math.round(r * 100)}%`);
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

type Metric = { label: string; hint: string; get: (s: PeriodStats) => number | null; fmt?: (v: number | null) => string; rate?: boolean; invert?: boolean };
// Dec 31 2026: firm accounts never see NewLight's form names (the on-screen word swap turns "first meeting" into theirs).
const firmHint = (label: string, hint: string) => {
  if (!getAccountScope()) return hint;
  if (label === "Became hot") return getAccountScope()?.firmType === "recruiter" ? "Job intake or Advisor intake saved" : "Form after the first meeting saved";
  if (label === "Won") return getAccountScope()?.firmType === "recruiter" ? "Hiring firm signed + paid, or advisor placed" : "Marked won";
  if (label === "Won setup value") return "Value of wins";
  return hint;
};
const METRICS: Metric[] = [
  { label: "Became warm", hint: "First meeting booked", get: (s) => s.warm },
  { label: "Became hot", hint: "Onboarding Prep (2) done / closing meeting booked", get: (s) => s.hot },
  { label: "Won", hint: "Paid & signed", get: (s) => s.won },
  { label: "Lost", hint: "Closed lost", get: (s) => s.lost, invert: true },
  { label: "Meetings held", hint: "Attended, any meeting", get: (s) => s.meetingsHeld },
  { label: "Show-up rate", hint: "Attended ÷ (attended + no-show)", get: (s) => s.showRate, fmt: pct, rate: true },
  { label: "Close rate", hint: "Leads first met this period → won (decided only)", get: (s) => s.cohortClose, fmt: pct, rate: true },
  { label: "Win rate", hint: "Deals decided this period: won ÷ (won + lost)", get: (s) => s.winRate, fmt: pct, rate: true },
  { label: "Won setup value", hint: "Setup fees of deals won", get: (s) => s.wonValue, fmt: (v) => money(v || 0) },
  { label: "Objections / meeting", hint: "Objections logged ÷ meetings held", get: (s) => s.objectionsPerMeeting, fmt: (v) => (v == null ? "—" : v.toFixed(2)), invert: true },
];

/** Statistics → History: any past day/week/month/quarter/year, compared, with trends and objections. */
export function SalesHistoryStats(props: { state?: PickerState; onState?: (s: PickerState) => void } = {}) {
  const [data, setData] = useState<HistData | null>(null);
  const [own, setOwn] = useState<PickerState>(() => initialPicker("month"));
  const state = props.state || own;
  const setState = props.onState || setOwn;
  useEffect(() => { loadSalesHistory().then(setData); }, []);

  const d = useMemo(() => (data ? filterRep(data, state.rep) : null), [data, state.rep]);
  const now = useMemo(() => (d ? statsFor(d, state.period) : null), [d, state.period]);
  const cmpPeriod = comparePeriod(state.period, state.compare);
  const before = useMemo(() => (d && cmpPeriod ? statsFor(d, cmpPeriod) : null), [d, cmpPeriod?.start.getTime(), cmpPeriod?.end.getTime()]);
  const trend = useMemo(() => {
    if (!d) return [];
    const n = state.period.grain === "day" ? 14 : state.period.grain === "year" ? 5 : 12;
    return trailing(state.period, n).map((p) => {
      const s = statsFor(d, p);
      return { label: shortLabel(p), Warm: s.warm, Hot: s.hot, Won: s.won, "Win rate %": s.winRate == null ? null : Math.round(s.winRate * 100) };
    });
  }, [d, state.period]);

  if (!data || !now) return <div className="py-10 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>;

  const allCats = Array.from(new Set([...now.objections.map((o) => o.category), ...(before?.objections.map((o) => o.category) || [])]));
  const catCount = (s: PeriodStats | null, c: string) => s?.objections.find((o) => o.category === c)?.count ?? 0;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-white">{state.period.label} at a glance</h2>
        <p className="text-xs text-white/45">Pick any period, step back with the arrows, and compare. {data.firstDate ? `Data starts ${new Date(data.firstDate).toLocaleDateString()}.` : ""}</p>
      </div>
      {!props.state && <PeriodPicker value={state} onChange={setState} reps={data.reps} />}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        {METRICS.map((m) => {
          const v = m.get(now); const b = before ? m.get(before) : null;
          const f = m.fmt || ((x: number | null) => String(x ?? 0));
          return (
            <div key={m.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3" title={firmHint(m.label, m.hint)}>
              <p className="text-[11px] text-white/50">{m.label}</p>
              <p className="text-xl font-bold text-white mt-0.5">{f(v)}</p>
              {before && <p className="text-[11px] text-white/35 mt-0.5"><Delta now={v} before={b} rate={m.rate} invert={m.invert} /> {b != null && <>· was {f(b)}</>}</p>}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-white/35">
        Close rate counts leads whose first meeting was booked in this period: {now.cohortWon} won of {now.cohortDecided} decided{now.cohortOpen ? `, ${now.cohortOpen} still open` : ""}. Recent periods rise as open leads close.
      </p>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <p className="text-xs font-semibold text-white/70 mb-2">Trend · is it improving?</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trend} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,.5)", fontSize: 10 }} />
              <YAxis yAxisId="n" allowDecimals={false} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 10 }} />
              <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 10 }} unit="%" />
              <Tooltip contentStyle={{ background: "hsl(218 35% 12%)", border: "1px solid rgba(255,255,255,.1)", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar yAxisId="n" dataKey="Warm" fill="hsl(38 92% 55%)" radius={[3, 3, 0, 0]} />
              <Bar yAxisId="n" dataKey="Hot" fill="hsl(14 90% 58%)" radius={[3, 3, 0, 0]} />
              <Bar yAxisId="n" dataKey="Won" fill="hsl(152 65% 48%)" radius={[3, 3, 0, 0]} />
              <Line yAxisId="r" type="monotone" dataKey="Win rate %" stroke="hsl(197 92% 68%)" strokeWidth={2} dot={{ r: 2 }} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <p className="text-xs font-semibold text-white/70 mb-2">Objections · {state.period.label}{cmpPeriod ? ` vs ${cmpPeriod.label}` : ""}</p>
          {allCats.length === 0 ? <p className="text-xs text-white/40">No objections logged.</p> : (
            <table className="w-full text-xs">
              <tbody>
                {allCats.map((c) => (
                  <tr key={c} className="border-t border-white/5">
                    <td className="py-1.5 text-white/75">{objectionLabel(c)}</td>
                    <td className="py-1.5 text-right text-white font-semibold">{catCount(now, c)}</td>
                    {before && <td className="py-1.5 text-right w-20"><Delta now={catCount(now, c)} before={catCount(before, c)} invert /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <p className="text-xs font-semibold text-white/70 mb-2">Lost reasons · {state.period.label}</p>
          {now.lostReasons.length === 0 ? <p className="text-xs text-white/40">No deals lost.</p> : (
            <table className="w-full text-xs"><tbody>
              {now.lostReasons.map((r) => (
                <tr key={r.reason} className="border-t border-white/5">
                  <td className="py-1.5 text-white/75">{r.reason}</td>
                  <td className="py-1.5 text-right text-white font-semibold">{r.count}</td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>
      </div>
    </section>
  );
}
