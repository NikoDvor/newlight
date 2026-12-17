import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { PeriodPicker, Delta, initialPicker, type PickerState } from "@/components/insights/PeriodPicker";
import { comparePeriod } from "@/lib/periods";
import { loadSalesHistory, filterRep, statsFor, leadsFor, MILESTONE_LABEL, type HistData, type Milestone } from "@/lib/salesHistory";

const CARDS: { key: Milestone; short: string; tone: string; stat: "newLeads" | "warm" | "hot" | "won" | "lost" }[] = [
  { key: "new", short: "New leads", tone: "text-white", stat: "newLeads" },
  { key: "warm", short: "Became warm", tone: "text-amber-300", stat: "warm" },
  { key: "hot", short: "Became hot", tone: "text-orange-400", stat: "hot" },
  { key: "won", short: "Won", tone: "text-emerald-400", stat: "won" },
  { key: "lost", short: "Lost", tone: "text-rose-400", stat: "lost" },
];
const dateKey: Record<Milestone, "created_at" | "warmAt" | "hotAt" | "wonAt" | "lostAt"> = { new: "created_at", warm: "warmAt", hot: "hotAt", won: "wonAt", lost: "lostAt" };

/** Lead Organization → History: how many leads moved into each stage in any past period, and which ones. */
export function LeadHistory() {
  const [data, setData] = useState<HistData | null>(null);
  const [state, setState] = useState<PickerState>(() => initialPicker("month"));
  const [open, setOpen] = useState<Milestone>("warm");
  useEffect(() => { loadSalesHistory().then(setData); }, []);

  const d = useMemo(() => (data ? filterRep(data, state.rep) : null), [data, state.rep]);
  const now = useMemo(() => (d ? statsFor(d, state.period) : null), [d, state.period]);
  const cmp = comparePeriod(state.period, state.compare);
  const before = useMemo(() => (d && cmp ? statsFor(d, cmp) : null), [d, cmp?.start.getTime(), cmp?.end.getTime()]);
  const list = useMemo(() => (d ? leadsFor(d, state.period, open) : []), [d, state.period, open]);
  const repName = useMemo(() => new Map((data?.reps || []).map((r) => [r.id, r.name])), [data]);

  if (!data || !now) return <div className="py-10 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>;

  return (
    <div className="space-y-4">
      <p className="text-xs text-white/45">
        How many leads moved into each stage during the period. Warm = first meeting booked, hot = Onboarding Prep (2) / closing meeting, won = paid & signed.
        Close rates and objections over time are in Statistics.
      </p>
      <PeriodPicker value={state} onChange={setState} reps={data.reps} />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {CARDS.map((c) => (
          <button key={c.key} onClick={() => setOpen(c.key)}
            className={`text-left rounded-xl border p-3 transition-colors ${open === c.key ? "border-[hsl(211,96%,60%)]/50 bg-[hsla(211,96%,60%,.08)]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}>
            <p className="text-[11px] text-white/50">{c.short}</p>
            <p className={`text-xl font-bold ${c.tone}`}>{now[c.stat]}</p>
            {before && <p className="text-[11px] text-white/35"><Delta now={now[c.stat]} before={before[c.stat]} invert={c.key === "lost"} /> · was {before[c.stat]}</p>}
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <p className="text-xs font-semibold text-white/70 mb-2">{MILESTONE_LABEL[open]} · {state.period.label} · {list.length}</p>
        {list.length === 0 ? <p className="text-xs text-white/40">None in this period.</p> : (
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="text-white/40"><tr><th className="text-left font-medium py-1">Business</th><th className="text-left font-medium">Owner</th><th className="text-left font-medium">Salesman</th><th className="text-right font-medium">Date</th></tr></thead>
              <tbody>
                {list.slice(0, 500).map((l) => (
                  <tr key={l.id} className="border-t border-white/5">
                    <td className="py-1.5 text-white/85">{l.business_name || "—"}</td>
                    <td className="py-1.5 text-white/60">{l.owner_name || "—"}</td>
                    <td className="py-1.5 text-white/60">{repName.get(l.user_id) || "—"}</td>
                    <td className="py-1.5 text-right text-white/50">{new Date(String(l[dateKey[open]])).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length > 500 && <p className="text-[11px] text-white/35 mt-2">Showing the latest 500 of {list.length}.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
