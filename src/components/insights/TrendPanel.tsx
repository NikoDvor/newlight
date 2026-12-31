// Dec 31 2026 (Niko: "for all statistics … I want trends too"): one trend card for any Statistics section. It follows the
// page's period picker — Day / Week / Month / Quarter / Year / All time or a picked stretch of days — and shows the
// section's numbers over the periods leading up to it (or inside the picked days), with the change vs the period before.
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { loadSalesHistory, filterRep, statsFor, type HistData, type PeriodStats } from "@/lib/salesHistory";
import { shortLabel, trailing, type Period } from "@/lib/periods";
import { Delta, type PickerState } from "@/components/insights/PeriodPicker";

export type TrendKey = keyof Pick<PeriodStats, "newLeads" | "warm" | "hot" | "won" | "lost" | "firstMeetingsBooked" | "meetingsHeld" | "noShows" | "showRate" | "cohortClose" | "winRate" | "wonValue" | "objectionTotal" | "objectionsPerMeeting"> | "dials";
export const TREND_LABEL: Record<TrendKey, string> = {
  newLeads: "New leads", warm: "Became warm", hot: "Became hot", won: "Won", lost: "Lost", firstMeetingsBooked: "First meetings booked",
  meetingsHeld: "Meetings held", noShows: "No-shows", showRate: "Show-up rate", cohortClose: "Close rate", winRate: "Win rate",
  wonValue: "Value won", objectionTotal: "Objections", objectionsPerMeeting: "Objections / meeting", dials: "Dials",
};
const RATE = new Set<TrendKey>(["showRate", "cohortClose", "winRate"]);
const COLORS = ["hsl(197 92% 62%)", "hsl(152 65% 48%)", "hsl(38 92% 55%)", "hsl(14 90% 58%)", "hsl(265 80% 72%)"];
const fmt = (k: TrendKey, v: number | null) => (v == null ? "—" : RATE.has(k) ? `${Math.round(v * 100)}%` : k === "wonValue" ? `$${Math.round(v).toLocaleString()}` : k === "objectionsPerMeeting" ? v.toFixed(2) : String(v));

/** How many points to show before the picked period. */
const pointsFor = (p: Period) => (p.grain === "day" ? 14 : p.grain === "year" ? 5 : p.grain === "week" ? 12 : 12);

async function dialsIn(p: Period, rep: string): Promise<number> {
  let q = (supabase as any).from("nl_bdr_dial_log").select("id", { count: "exact", head: true }).gte("dialed_at", p.start.toISOString()).lt("dialed_at", p.end.toISOString());
  if (rep && rep !== "all") q = q.eq("bdr_user_id", rep);
  const { count } = await q;
  return count ?? 0;
}

export function TrendPanel({ pick, keys, title = "Trend · is it improving?", note }: { pick: PickerState; keys: TrendKey[]; title?: string; note?: string }) {
  const [data, setData] = useState<HistData | null>(null);
  const [dials, setDials] = useState<Record<string, number>>({});
  useEffect(() => { loadSalesHistory().then(setData).catch(() => {}); }, []);
  const periods = useMemo(() => trailing(pick.period, pointsFor(pick.period)), [pick.period.grain, pick.period.start.getTime(), pick.period.end.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!keys.includes("dials")) return;
    let off = false;
    Promise.all(periods.map((p) => dialsIn(p, pick.rep).then((n) => [p.start.toISOString(), n] as const)))
      .then((rows) => { if (!off) setDials(Object.fromEntries(rows)); }).catch(() => {});
    return () => { off = true; };
  }, [periods, pick.rep, keys.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    if (!data) return [];
    const d = filterRep(data, pick.rep);
    return periods.map((p) => {
      const s = statsFor(d, p);
      const row: Record<string, any> = { label: shortLabel(p), _p: p };
      keys.forEach((k) => { row[k] = k === "dials" ? dials[p.start.toISOString()] ?? null : (s as any)[k]; });
      return row;
    });
  }, [data, pick.rep, periods, dials, keys.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="grid place-items-center rounded-2xl border border-white/10 bg-white/[0.03] py-8"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>;
  const last = rows[rows.length - 1]; const prev = rows[rows.length - 2];
  const counts = keys.filter((k) => !RATE.has(k) && k !== "wonValue" && k !== "objectionsPerMeeting");
  const rates = keys.filter((k) => RATE.has(k));
  const chart = rows.map((r) => {
    const o: Record<string, any> = { label: r.label };
    keys.forEach((k) => { o[TREND_LABEL[k]] = RATE.has(k) ? (r[k] == null ? null : Math.round(r[k] * 100)) : r[k]; });
    return o;
  });
  const span = pick.period.grain === "custom" ? `inside ${pick.period.label}` : pick.period.grain === "all" ? "by month" : `last ${rows.length} ${pick.period.grain === "day" ? "days" : `${pick.period.grain}s`}`;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-white/70">{title} <span className="font-normal text-white/40">· {span}</span></p>
        {note && <p className="text-[10.5px] text-white/40">{note}</p>}
      </div>
      <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {keys.map((k) => (
          <div key={k} className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5">
            <p className="text-[10.5px] text-white/50">{TREND_LABEL[k]} · {last?.label}</p>
            <p className="text-base font-bold text-white">{fmt(k, last?.[k] ?? null)}</p>
            {prev && <p className="text-[10.5px] text-white/40"><Delta now={last?.[k] ?? null} before={prev?.[k] ?? null} rate={RATE.has(k)} invert={k === "lost" || k === "noShows" || k === "objectionTotal" || k === "objectionsPerMeeting"} /> vs {prev.label}</p>}
          </div>
        ))}
      </div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chart} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,.5)", fontSize: 10 }} />
            <YAxis yAxisId="n" allowDecimals={false} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 10 }} />
            {rates.length > 0 && <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 10 }} unit="%" />}
            <Tooltip contentStyle={{ background: "hsl(218 35% 12%)", border: "1px solid rgba(255,255,255,.1)", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {counts.map((k, i) => <Bar key={k} yAxisId="n" dataKey={TREND_LABEL[k]} fill={COLORS[i % COLORS.length]} radius={[3, 3, 0, 0]} />)}
            {keys.filter((k) => k === "wonValue" || k === "objectionsPerMeeting").map((k, i) => <Line key={k} yAxisId="n" type="monotone" dataKey={TREND_LABEL[k]} stroke={COLORS[(counts.length + i) % COLORS.length]} strokeWidth={2} dot={{ r: 2 }} connectNulls />)}
            {rates.map((k, i) => <Line key={k} yAxisId="r" type="monotone" dataKey={TREND_LABEL[k]} stroke={COLORS[(counts.length + 2 + i) % COLORS.length]} strokeWidth={2} dot={{ r: 2 }} connectNulls />)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
