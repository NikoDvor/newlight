/**
 * Empty-state template (Dec 10 2026, Niko: "no module should have nothing — zero numbers are fine, but show data
 * and templates everywhere"). When a list is empty, show greyed example rows of what will appear, clearly marked
 * "Example". Never counted in any number; purely visual.
 */
import { getAccountScope } from "@/lib/accountScope";

/** Dec 30 2026 (Niko): a live firm account never shows example rows ("he shouldn't have any leads or meetings yet"),
 *  only the plain empty line. Demos and NewLight's own pages keep them. */
export const plainEmpty = (note?: string) => {
  const t = (note || "Nothing yet.").replace(/\s*(They (will )?list like this|They show like this|Here's what (it|they) will look like|It will look like this)[^.:]*:?\s*$/i, "").trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
};
export interface ExampleRow { primary: string; secondary?: string; meta?: string }

/** tone "light" for pages on the light theme (bg-background), e.g. the growth module pages. */
export function ExampleRows({ note, rows, className = "", tone = "dark" }: { note?: string; rows: ExampleRow[]; className?: string; tone?: "dark" | "light" }) {
  const scope = getAccountScope();
  if (scope && !scope.isDemo) return <p className={`text-[11px] ${tone === "light" ? "text-muted-foreground" : "text-white/45"} ${className}`}>{plainEmpty(note)}</p>;
  if (tone === "light") return (
    <div className={`space-y-1.5 select-none text-left ${className}`} aria-label="Example of what shows here">
      <p className="text-[11px] text-muted-foreground">{note || "Nothing yet. Here's what it will look like:"}</p>
      {rows.map((r, i) => (
        <div key={i} className="flex items-start justify-between gap-3 rounded-lg border border-dashed border-border px-2.5 py-1.5 opacity-70">
          <div className="min-w-0">
            <p className="text-xs text-foreground truncate">{r.primary}</p>
            {r.secondary && <p className="text-[11px] text-muted-foreground truncate">{r.secondary}</p>}
          </div>
          <span className="shrink-0 text-[10px] text-muted-foreground flex items-center gap-1.5">
            {r.meta}
            <span className="rounded bg-muted px-1 py-px text-[9px] uppercase tracking-wide">Example</span>
          </span>
        </div>
      ))}
    </div>
  );
  return (
    <div className={`space-y-1.5 select-none ${className}`} aria-label="Example of what shows here">
      <p className="text-[11px] text-white/45">{note || "Nothing yet. Here's what it will look like:"}</p>
      {rows.map((r, i) => (
        <div key={i} className="flex items-start justify-between gap-3 rounded-lg border border-dashed border-white/15 px-2.5 py-1.5 opacity-60">
          <div className="min-w-0">
            <p className="text-xs text-white/85 truncate">{r.primary}</p>
            {r.secondary && <p className="text-[11px] text-white/50 truncate">{r.secondary}</p>}
          </div>
          <span className="shrink-0 text-[10px] text-white/45 flex items-center gap-1.5">
            {r.meta}
            <span className="rounded bg-white/10 px-1 py-px text-[9px] uppercase tracking-wide text-white/55">Example</span>
          </span>
        </div>
      ))}
    </div>
  );
}
