import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import BeltStopList from "@/components/pipeline/BeltStopList";
import { GZONES, PIPELINE } from "@/lib/salesPipeline";
import { loadBelt, type BeltData } from "@/lib/liveBelt";

/**
 * Admin Dashboard, top (Dec 9 2026): the Pipeline Guide's sideways belt, live for today.
 * Same stops and Cold → Warm → Hot → Won colors as Training → Pipeline Guide (one source: salesPipeline.ts).
 * Every stop shows today's number; a red count means something there is late. Tap a stop to open today's
 * list for it under the belt (who, salesman, when, state, Open / Call). Refreshes every 2 minutes.
 * Follows the Dashboard's salesman filter.
 */
const ZONE_COLOR: Record<string, string> = {
  violet: "hsl(265,85%,76%)", cold: "hsl(214,85%,66%)", warm: "hsl(38,95%,58%)", hot: "hsl(12,92%,63%)", won: "hsl(152,62%,50%)",
};
const zc = (z: string) => ZONE_COLOR[GZONES[z]?.c] ?? "hsl(197,100%,62%)";
const RED = "hsl(0,85%,66%)";

/** The Dashboard widget that covers each stop in more depth (ids set in AdminPipeline). */
export const TARGET: Record<string, string> = {
  leads: "dash-salesmen", dial: "dash-salesmen", callback: "dash-noshows", missed: "dash-noshows",
  form1: "dash-meetings", remind: "dash-meetings", disc: "dash-meetings", extra1: "dash-meetings", closing: "dash-meetings", extra2: "dash-meetings",
  form2: "dash-stages", form3: "dash-stages", won: "dash-stages",
};

/** `mine`: the salesman's own belt on My Pipeline (no jump links — those widgets are admin-only). */
export default function LiveBelt({ repUserId, mine = false }: { repUserId?: string; mine?: boolean }) {
  const [data, setData] = useState<BeltData | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  // Only the latest request for the current salesman filter may update the belt.
  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    loadBelt(repUserId)
      .then((d) => { if (n === seq.current) { setData(d); setFailed(false); } })
      .catch(() => { if (n === seq.current) setFailed(true); });
  }, [repUserId]);
  useEffect(() => { setData(null); setFailed(false); load(); const t = setInterval(load, 120_000); return () => clearInterval(t); }, [load]);

  const stops = PIPELINE;
  const grad = useMemo(() => {
    let acc = 0;
    const zones: { z: string; n: number }[] = [];
    stops.forEach((s) => { const last = zones[zones.length - 1]; if (last && last.z === s.z) last.n++; else zones.push({ z: s.z, n: 1 }); });
    return "linear-gradient(90deg," + zones.map((z) => { const a = (acc / stops.length) * 100; acc += z.n; return `${zc(z.z)} ${a}% ${(acc / stops.length) * 100}%`; }).join(",") + ")";
  }, [stops]);
  const lateTotal = data ? Object.values(data).reduce((t, c) => t + (c.late || 0), 0) : 0;

  return (
    <div className="rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,6%,.62)]">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-3">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">{mine ? "My pipeline today · live" : "Today's pipeline · live"}</p>
        <p className="text-[11px] text-white/50">
          {failed ? <span style={{ color: RED }}>Couldn't load — retrying every 2 min</span> : !data ? "Loading…" : lateTotal ? <span style={{ color: RED }}>{lateTotal} late · tap a stop to see who</span> : "Tap a stop to see who"}
        </p>
      </div>
      <div className="relative">
      <div className="overflow-x-auto" onScroll={(ev) => { const t = ev.currentTarget; setMore(t.scrollLeft + t.clientWidth < t.scrollWidth - 8); }}>
        <div className="relative px-4 pb-4 pt-2" style={{ width: Math.max(stops.length * 124, 860) }}>
          <div className="relative grid" style={{ gridTemplateColumns: `repeat(${stops.length}, 1fr)` }}>
            <div className="absolute left-[3%] right-[3%] top-[54px] h-1 rounded" style={{ background: grad }} />
            {stops.map((s, i) => {
              const c = data?.[s.id];
              const late = c?.late || 0;
              return (
                <button key={s.id} type="button" onClick={() => setOpen(open === s.id ? null : s.id)} aria-pressed={open === s.id}
                  title={late ? (c?.lateText ?? `${late} ${c?.lateLabel}`) : s.t}
                  className={`group grid grid-rows-[42px_26px_auto] justify-items-center rounded-xl px-1 pb-1 text-center transition-colors ${open === s.id ? "bg-white/[0.07] ring-1 ring-white/20" : "hover:bg-white/[0.03]"}`}>
                  <span className="self-end pb-1.5 text-[11.5px] font-semibold leading-tight text-white/90">
                    <small className="block font-mono text-[10px] font-medium text-white/55">{s.small}</small>{s.t}
                  </span>
                  <span className="relative z-[1] grid h-[24px] w-[24px] place-items-center rounded-full border-[3px] bg-[hsl(222,45%,7%)] font-mono text-[10px] font-bold transition group-hover:bg-white group-hover:text-black"
                    style={{ borderColor: zc(s.z) }}>{i + 1}</span>
                  <span className="mt-2 grid w-full justify-items-center gap-0.5">
                    {!data ? (failed ? <span className="text-white/35">—</span> : <Loader2 className="h-3.5 w-3.5 animate-spin text-white/30" />) : (
                      <>
                        <span className="text-[20px] font-bold tabular-nums leading-none text-white">{c?.n == null ? "—" : c.n.toLocaleString()}</span>
                        <span className="text-[10.5px] leading-tight text-white/50">{c?.sub}</span>
                        {late > 0 && (
                          <span className="mt-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-tight"
                            style={{ color: RED, background: "hsla(0,85%,60%,.14)" }}>{c?.lateText ?? `${late} ${c?.lateLabel}`}</span>
                        )}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {more && (
        <div className="pointer-events-none absolute inset-y-0 right-0 flex w-14 items-center justify-end rounded-r-2xl pr-1"
          style={{ background: "linear-gradient(90deg, transparent, hsla(222,44%,6%,.95))" }}>
          <ChevronRight className="h-5 w-5 text-white/60" />
        </div>
      )}
      </div>
      {open && (
        <BeltStopList stop={open} title={stops.find((x) => x.id === open)?.t || ""} color={zc(stops.find((x) => x.id === open)?.z || "")}
          repUserId={repUserId} jumpTo={mine ? undefined : TARGET[open]} onClose={() => setOpen(null)} onChanged={load} />
      )}
    </div>
  );
}
