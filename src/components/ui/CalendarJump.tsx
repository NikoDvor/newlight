import { useRef } from "react";
import { CalendarDays } from "lucide-react";

/**
 * Dec 18 2026 (Niko): a calendar button next to every time picker. Pick any date and the picker jumps to the
 * day / week / month / quarter / year that contains it.
 */
export function CalendarJump({ value, onPick, max, small = false }: { value: string; onPick: (day: string) => void; max?: string; small?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const open = () => { const el = ref.current; if (!el) return; try { (el as any).showPicker ? (el as any).showPicker() : el.click(); } catch { el.focus(); } };
  return (
    <span className="relative inline-flex">
      <button type="button" onClick={open} aria-label="Pick a date" title="Pick a date"
        className={`grid place-items-center rounded-lg bg-white/5 text-white/70 hover:bg-white/10 hover:text-white ${small ? "h-6 w-6" : "h-8 w-8"}`}>
        <CalendarDays className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
      <input ref={ref} type="date" value={value} max={max} tabIndex={-1} aria-hidden onChange={(e) => e.target.value && onPick(e.target.value)}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
    </span>
  );
}
