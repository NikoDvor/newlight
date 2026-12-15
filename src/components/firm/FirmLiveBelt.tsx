import { useState } from "react";
import { ChevronRight, X } from "lucide-react";

/**
 * Firm live belt (Dec 15 2026): the same Cold → Warm → Hot → Won belt as NewLight's AI Insights (LiveBelt), fed by
 * a firm's own calls, meetings and pipeline. Tap a color to open its steps; tap a step to list who is in it.
 */
export const ZONE = { cold: "hsl(214,85%,66%)", warm: "hsl(38,95%,58%)", hot: "hsl(12,92%,63%)", won: "hsl(152,62%,50%)" } as const;
export const RED = "hsl(0,85%,66%)";
export type Zone = keyof typeof ZONE;
export interface BeltRow { primary: string; secondary?: string; when?: string; late?: boolean }
export interface BeltStep { id: string; z: Zone; t: string; small: string; n: number | null; sub: string; late?: number; lateLabel?: string; rows: BeltRow[] }

const GROUPS: { key: Zone; label: string }[] = [{ key: "cold", label: "Cold" }, { key: "warm", label: "Warm" }, { key: "hot", label: "Hot" }, { key: "won", label: "Won" }];

export function FirmLiveBelt({ steps, title, control, loading }: { steps: BeltStep[]; title: string; control?: React.ReactNode; loading?: boolean }) {
  const [expanded, setExpanded] = useState<Set<Zone>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const groups = GROUPS.map((g) => ({ ...g, color: ZONE[g.key], list: steps.filter((s) => s.z === g.key) })).filter((g) => g.list.length);
  const num = (id: string) => String(steps.findIndex((s) => s.id === id) + 1).padStart(2, "0");
  const lateTotal = steps.reduce((t, s) => t + (s.late || 0), 0);
  const allOpen = expanded.size === groups.length;
  const toggle = (k: Zone) => setExpanded((e) => { const n = new Set(e); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const openStep = steps.find((s) => s.id === open);

  const Value = ({ s }: { s: { n: number | null; sub: string; late?: number; lateLabel?: string } }) => (
    <span className="mt-2 grid w-full justify-items-center gap-0.5">
      <span className="text-[20px] font-bold tabular-nums leading-none text-white">{loading || s.n == null ? "—" : s.n.toLocaleString()}</span>
      <span className="text-[10.5px] leading-tight text-white/50">{s.sub}</span>
      {!!s.late && <span className="mt-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-tight" style={{ color: RED, background: "hsla(0,85%,60%,.14)" }}>{s.late} {s.lateLabel || "late"}</span>}
    </span>
  );

  return (
    <div className="rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,7%,.88)] backdrop-blur-xl">
      {control && <div className="px-4 pt-3">{control}</div>}
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-3">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">{title}</p>
        <p className="flex items-center gap-3 text-[11px] text-white/50">
          <span>{loading ? "Loading…" : lateTotal ? <span style={{ color: RED }}>{lateTotal} late · tap a color to open it</span> : "Tap a color to open its steps"}</span>
          <button type="button" onClick={() => setExpanded(allOpen ? new Set() : new Set(groups.map((g) => g.key)))} className="text-[hsl(197,100%,68%)] hover:underline">{allOpen ? "Collapse" : "Show all steps"}</button>
        </p>
      </div>
      <div className="overflow-x-auto [scrollbar-width:thin]">
        <div className="flex min-w-full items-start px-4 pb-5 pt-3">
          {groups.map((g) => expanded.has(g.key) ? (
            <div key={g.key} className="relative flex rounded-xl ring-1 ring-white/10" style={{ flex: `${g.list.length} 1 0%` }}>
              <button type="button" onClick={() => toggle(g.key)} className="absolute bottom-0 left-1/2 z-[2] -translate-x-1/2 translate-y-1/2 rounded-full bg-[hsl(222,44%,8%)] px-2 text-[10px] font-bold uppercase tracking-wider hover:underline" style={{ color: g.color }}>{g.label} · close</button>
              <div className="flex w-full">
                {g.list.map((s) => (
                  <button key={s.id} type="button" onClick={() => setOpen(open === s.id ? null : s.id)} aria-pressed={open === s.id} title={s.t}
                    className={`group relative grid min-w-[118px] flex-1 grid-rows-[42px_26px_auto] justify-items-center rounded-xl px-1 pb-1 text-center transition-colors ${open === s.id ? "bg-white/[0.07] ring-1 ring-white/20" : "hover:bg-white/[0.03]"}`}>
                    <span className="absolute left-0 right-0 top-[54px] h-1" style={{ background: ZONE[s.z] }} />
                    <span className="self-end pb-1.5 text-[11.5px] font-semibold leading-tight text-white/90"><small className="block font-mono text-[10px] font-medium text-white/55">{s.small}</small>{s.t}</span>
                    <span className="relative z-[1] grid h-[24px] w-[24px] place-items-center rounded-full border-[3px] bg-[hsl(222,45%,7%)] font-mono text-[10px] font-bold transition group-hover:bg-white group-hover:text-black" style={{ borderColor: ZONE[s.z] }}>{num(s.id)}</span>
                    <Value s={s} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button key={g.key} type="button" onClick={() => toggle(g.key)} title={`Show ${g.label} steps`}
              className="group relative grid min-w-[84px] flex-1 sm:min-w-[140px] grid-rows-[42px_26px_auto] justify-items-center rounded-xl px-1 pb-1 text-center transition-colors hover:bg-white/[0.04]">
              <span className="absolute left-0 right-0 top-[54px] h-1" style={{ background: g.color }} />
              <span className="self-end pb-1.5 text-[12.5px] font-bold leading-tight" style={{ color: g.color }}>
                {g.label}<small className="block font-mono text-[10px] font-medium text-white/45">steps {num(g.list[0].id)}{g.list.length > 1 ? `–${num(g.list[g.list.length - 1].id)}` : ""}</small>
              </span>
              <span className="relative z-[1] -my-[3px] grid h-[32px] w-[32px] place-items-center rounded-full border-[4px] bg-[hsl(222,45%,7%)] transition group-hover:bg-white" style={{ borderColor: g.color }}>
                <ChevronRight className="h-3.5 w-3.5 text-white/70 group-hover:text-black" />
              </span>
              <Value s={{ n: g.list[g.list.length - 1].n, sub: g.list[g.list.length - 1].sub, late: g.list.reduce((t, s) => t + (s.late || 0), 0) }} />
            </button>
          ))}
        </div>
      </div>
      {openStep && (
        <div className="border-t border-white/10 px-4 py-3" style={{ boxShadow: `inset 0 2px 0 ${ZONE[openStep.z]}` }}>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold" style={{ color: ZONE[openStep.z] }}>{num(openStep.id)} · {openStep.t} <span className="text-white/40 font-normal">({openStep.rows.length})</span></p>
            <button type="button" onClick={() => setOpen(null)} className="p-1 text-white/45 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
          </div>
          {openStep.rows.length ? (
            <div className="max-h-64 overflow-y-auto">
              <table className="nl-native-table w-full text-xs"><tbody>
                {openStep.rows.slice(0, 100).map((r, i) => (
                  <tr key={i} className="border-t border-white/[0.06] first:border-0">
                    <td className="py-1.5 pr-3 text-white">{r.primary}</td>
                    <td className="py-1.5 pr-3 text-white/60">{r.secondary || ""}</td>
                    <td className="py-1.5 text-right tabular-nums" style={{ color: r.late ? RED : "hsla(0,0%,100%,.55)" }}>{r.when || ""}</td>
                  </tr>
                ))}
              </tbody></table>
              {openStep.rows.length > 100 && <p className="pt-2 text-[11px] text-white/40">Showing 100 of {openStep.rows.length}.</p>}
            </div>
          ) : <p className="text-xs text-white/45">Nobody here right now.</p>}
        </div>
      )}
    </div>
  );
}
