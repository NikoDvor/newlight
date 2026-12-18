import { ChevronLeft, ChevronRight } from "lucide-react";
import { RANGE_GRAINS, customRange, rangeAt, stepRange, type DayRange } from "@/lib/dayRange";

/**
 * Dec 18 2026: one time picker for AI Growth Advisor → Today (and the to-do page), styled like AI Insights.
 * Day · Week · Month · Quarter · Year · All time · Custom (from – to), with ◀ ▶ that can go into the future.
 */
const pill = (on: boolean) => `px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${on ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`;

export function RangePicker({ value, onChange, today, right }: { value: DayRange; onChange: (r: DayRange) => void; today: string; right?: React.ReactNode }) {
  const atNow = value.grain === "custom" ? false : value.grain === "all" || rangeAt(value.grain, today).from === value.from;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2">
      <div className="flex flex-wrap gap-1">
        {RANGE_GRAINS.map((g) => (
          <button key={g.key} type="button" className={pill(value.grain === g.key)}
            onClick={() => onChange(g.key === "custom" ? customRange(value.grain === "all" ? today : value.from, value.grain === "all" ? today : value.to) : rangeAt(g.key, today))}>{g.label}</button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        {value.grain !== "all" && <button type="button" aria-label="Earlier" onClick={() => onChange(stepRange(value, -1))} className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 text-white/70 hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>}
        {value.grain === "custom" ? (
          <span className="flex items-center gap-1.5 text-xs text-white/60">
            <input type="date" value={value.from} onChange={(e) => e.target.value && onChange(customRange(e.target.value, value.to))} className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white" aria-label="From" />
            to
            <input type="date" value={value.to} onChange={(e) => e.target.value && onChange(customRange(value.from, e.target.value))} className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white" aria-label="To" />
          </span>
        ) : (
          <span className="min-w-[9rem] text-center text-sm font-semibold text-white">{value.grain === "day" && value.from === today ? `Today · ${value.label}` : value.label}</span>
        )}
        {value.grain !== "all" && <button type="button" aria-label="Later" onClick={() => onChange(stepRange(value, 1))} className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 text-white/70 hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>}
        {value.grain !== "custom" && value.grain !== "all" && !atNow && <button type="button" onClick={() => onChange(rangeAt(value.grain as any, today))} className="text-xs text-sky-300 hover:underline">Back to now</button>}
        {value.grain === "day" && <input type="date" value={value.from} onChange={(e) => e.target.value && onChange(rangeAt("day", e.target.value))} className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white" aria-label="Go to day" />}
      </div>
      {right && <div className="ml-auto">{right}</div>}
    </div>
  );
}
