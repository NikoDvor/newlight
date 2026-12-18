import { ChevronLeft, ChevronRight } from "lucide-react";
import { CalendarJump } from "@/components/ui/CalendarJump";
import { GRAINS, comparePeriod, isCurrent, periodAt, stepPeriod, type CompareMode, type Grain, type Period } from "@/lib/periods";

export interface PickerState { period: Period; compare: CompareMode; rep: string }

export const initialPicker = (grain: Grain = "month"): PickerState => ({ period: periodAt(grain), compare: "previous", rep: "all" });

const pill = (on: boolean) =>
  `px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${on ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`;

/** Day / Week / Month / Quarter / Year / All · ◀ period ▶ · compare to · salesman. */
export function PeriodPicker({ value, onChange, reps }: {
  value: PickerState; onChange: (v: PickerState) => void; reps?: { id: string; name: string }[];
}) {
  const { period, compare, rep } = value;
  const cmp = comparePeriod(period, compare);
  const set = (patch: Partial<PickerState>) => onChange({ ...value, ...patch });
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-3">
      <div className="flex flex-wrap gap-1">
        {GRAINS.map((g) => (
          <button key={g.key} className={pill(period.grain === g.key)} onClick={() => set({ period: periodAt(g.key) })}>{g.label}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {period.grain !== "all" && (
          <button aria-label="Previous period" onClick={() => set({ period: stepPeriod(period, -1) })}
            className="h-8 w-8 grid place-items-center rounded-lg bg-white/5 hover:bg-white/10 text-white/70"><ChevronLeft className="h-4 w-4" /></button>
        )}
        <span className="text-sm font-semibold text-white min-w-[10rem] text-center">{period.label}</span>
        {period.grain !== "all" && (
          <button aria-label="Next period" disabled={isCurrent(period)} onClick={() => set({ period: stepPeriod(period, 1) })}
            className="h-8 w-8 grid place-items-center rounded-lg bg-white/5 hover:bg-white/10 text-white/70 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        )}
        {period.grain !== "all" && (
          <CalendarJump value={new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(period.start)}
            max={new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
            onPick={(d) => set({ period: periodAt(period.grain, new Date(`${d}T20:00:00Z`)) })} />
        )}
        {period.grain !== "all" && !isCurrent(period) && (
          <button className="text-xs text-[hsl(var(--nl-sky))] hover:underline" onClick={() => set({ period: periodAt(period.grain) })}>Back to now</button>
        )}
        <div className="flex items-center gap-2 ml-auto">
          {period.grain !== "all" && (
            <select value={compare} onChange={(e) => set({ compare: e.target.value as CompareMode })}
              className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
              <option value="previous">vs previous {period.grain}</option>
              <option value="last_year">vs same {period.grain} last year</option>
              <option value="none">No comparison</option>
            </select>
          )}
          {reps && (
            <select value={rep} onChange={(e) => set({ rep: e.target.value })}
              className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
              <option value="all">All salesmen</option>
              {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          )}
        </div>
      </div>
      {cmp && <p className="text-[11px] text-white/40">Comparing with {cmp.label}{isCurrent(period) ? " · this period isn't over yet" : ""}</p>}
    </div>
  );
}

/** "+12% vs Nov 2026" style change badge. Rates compare in points, counts in percent. */
export function Delta({ now, before, rate, invert }: { now: number | null; before: number | null; rate?: boolean; invert?: boolean }) {
  if (now == null || before == null) return null;
  let diff: number; let text: string;
  if (rate) { diff = (now - before) * 100; text = `${diff >= 0 ? "+" : ""}${diff.toFixed(1)} pts`; }
  else if (before === 0) { if (now === 0) return <span className="text-[11px] text-white/35">no change</span>; diff = 1; text = `+${now} (from 0)`; }
  else { diff = (now - before) / before; text = `${diff >= 0 ? "+" : ""}${Math.round(diff * 100)}%`; }
  if (Math.abs(diff) < 1e-9) return <span className="text-[11px] text-white/35">no change</span>;
  const good = invert ? diff < 0 : diff > 0;
  return <span className={`text-[11px] font-semibold ${good ? "text-emerald-400" : "text-rose-400"}`}>{text}</span>;
}
