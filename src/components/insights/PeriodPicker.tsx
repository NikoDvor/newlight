import { useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { CalendarJump } from "@/components/ui/CalendarJump";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GRAINS, comparePeriod, customPeriod, isCurrent, pacificYmd, periodAt, periodDays, stepPeriod, type CompareMode, type Grain, type Period } from "@/lib/periods";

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
        <RangeButton period={period} onPick={(p) => set({ period: p })} />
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
        {period.grain !== "all" && period.grain !== "custom" && (
          <CalendarJump value={new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(period.start)}
            max={new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
            onPick={(d) => set({ period: periodAt(period.grain, new Date(`${d}T20:00:00Z`)) })} />
        )}
        {period.grain !== "all" && period.grain !== "custom" && !isCurrent(period) && (
          <button className="text-xs text-[hsl(var(--nl-sky))] hover:underline" onClick={() => set({ period: periodAt(period.grain) })}>Back to now</button>
        )}
        <div className="flex items-center gap-2 ml-auto">
          {period.grain !== "all" && (
            <select value={compare} onChange={(e) => set({ compare: e.target.value as CompareMode })}
              className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
              <option value="previous">{period.grain === "custom" ? `vs the ${periodDays(period)} days before` : `vs previous ${period.grain}`}</option>
              <option value="last_year">{period.grain === "custom" ? "vs the same days last year" : `vs same ${period.grain} last year`}</option>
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

/** Dec 31 2026 (Niko): a calendar pop-up to pick any stretch of days (from → to), with quick picks. */
export function RangeButton({ period, onPick }: { period: Period; onPick: (p: Period) => void }) {
  const today = pacificYmd(new Date());
  const ago = (n: number) => pacificYmd(new Date(Date.now() - n * 86400_000));
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(period.grain === "custom" ? pacificYmd(period.start) : ago(29));
  const [to, setTo] = useState(period.grain === "custom" ? pacificYmd(new Date(period.end.getTime() - 86400_000)) : today);
  const apply = (a: string, b: string) => { if (!a || !b) return; onPick(customPeriod(a, b)); setOpen(false); };
  const quick: [string, number][] = [["Last 7 days", 6], ["Last 14 days", 13], ["Last 30 days", 29], ["Last 90 days", 89], ["Last 12 months", 364]];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className={`${pill(period.grain === "custom")} inline-flex items-center gap-1.5`} title="Pick a stretch of days">
          <CalendarRange className="h-3.5 w-3.5" /> {period.grain === "custom" ? period.label : "Pick dates"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[300px] border-white/15 bg-[hsl(218,40%,10%)] p-3 text-white">
        <p className="text-xs font-semibold text-white/80">Pick a stretch of days</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-[11px] text-white/55">From
            <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} className="mt-1 w-full rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-xs text-white [color-scheme:dark]" />
          </label>
          <label className="text-[11px] text-white/55">To
            <input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="mt-1 w-full rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-xs text-white [color-scheme:dark]" />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {quick.map(([l, n]) => <button key={l} type="button" onClick={() => { setFrom(ago(n)); setTo(today); apply(ago(n), today); }} className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:bg-white/10">{l}</button>)}
        </div>
        <button type="button" disabled={!from || !to} onClick={() => apply(from, to)} className="mt-3 w-full rounded-lg bg-[hsla(211,96%,60%,.3)] py-1.5 text-xs font-semibold text-white hover:bg-[hsla(211,96%,60%,.45)] disabled:opacity-40">Show these days</button>
        <p className="mt-2 text-[10.5px] text-white/40">The trend splits it by day (up to a month), by week (up to 6 months) or by month.</p>
      </PopoverContent>
    </Popover>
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
