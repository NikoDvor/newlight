import type { ReactNode } from "react";
import { firmPipeline, firmCellText } from "@/lib/firmPipeline";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import BeltStopList from "@/components/pipeline/BeltStopList";
import { useNavigate } from "react-router-dom";
import { walkFor, goPath, goLabel, WHO_LABEL, type Walk } from "@/lib/beltWalks";
import { NEWLIGHT_WALKS, RECRUITER_WALKS } from "@/lib/beltWalksData";
import { GZONES, PIPELINE } from "@/lib/salesPipeline";
import { loadBelt, loadBeltRange, type BeltData } from "@/lib/liveBelt";
import { getAccountScope } from "@/lib/accountScope";
import { RECRUITER_GROUP_HELP, RECRUITER_PIPELINE, RECRUITER_STOP_LINES } from "@/lib/recruiterPipeline";
import { loadRecruiterBelt, loadRecruiterStopList } from "@/lib/recruiterBelt";
import { isCurrent, type Period } from "@/lib/periods";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";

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
const GROUP_LABEL: Record<string, string> = { cold: "Cold", warm: "Warm", hot: "Hot", won: "Won" };
/** The one number each color shows while closed: calls (Cold), first meetings booked (Warm), waiting to Pay & Sign (Hot), won (Won). */
const HEADLINE: Record<string, string> = { cold: "dial", warm: "form1", hot: "form3", won: "won" };

/** Dec 31 2026 (Niko: "much more detailed, make everything make sense"): what each color means and what moves a lead in. */
const GROUP_HELP: Record<string, { what: string; enters: string }> = {
  cold: { what: "Leads you're calling. No meeting yet.", enters: "New leads land here from your lead sources and lists." },
  warm: { what: "A first meeting is booked or held.", enters: "Moves here when the first meeting is booked." },
  hot: { what: "Past the first meeting and working toward a yes.", enters: "Moves here when the form after the first meeting is saved." },
  won: { what: "They said yes and it's done.", enters: "Moves here when every record the win needs is in." },
};
const firstSentence = (t: string) => { const m = t.match(/^[^.]*\./); return (m ? m[0] : t).trim(); };

/** The Dashboard widget that covers each stop in more depth (ids set in AdminPipeline). */
export const TARGET: Record<string, string> = {
  leads: "dash-salesmen", dial: "dash-salesmen", callback: "dash-noshows", missed: "dash-noshows",
  form1: "dash-meetings", remind: "dash-meetings", disc: "dash-meetings", extra1: "dash-meetings", closing: "dash-meetings", extra2: "dash-meetings",
  form2: "dash-stages", form3: "dash-stages", won: "dash-stages",
};

/** `mine`: the salesman's own belt on My Pipeline (no jump links — those widgets are admin-only). */
export default function LiveBelt({ repUserId, mine = false, range, control }: { repUserId?: string; mine?: boolean; range?: Period; control?: ReactNode }) {
  // A picked period other than today: counts for that period, no "late" badges, no stop lists (those are today's work).
  const periodMode = !!range && !(range.grain === "day" && isCurrent(range));
  // Dec 30 2026 (Niko): recruiter accounts get their own steps, words and numbers (src/lib/recruiterPipeline.ts).
  const recruiter = getAccountScope()?.firmType === "recruiter";
  const [data, setData] = useState<BeltData | null>(null);
  const [details, setDetails] = useState(false);
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // Only the latest request for the current salesman filter may update the belt.
  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    (periodMode ? loadBeltRange(repUserId, range!.start, range!.end) : recruiter ? loadRecruiterBelt(repUserId) : loadBelt(repUserId))
      .then((d) => { if (n === seq.current) { setData(d); setFailed(false); } })
      .catch(() => { if (n === seq.current) setFailed(true); });
  }, [repUserId, periodMode, range?.start.getTime(), range?.end.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setData(null); setFailed(false); load(); const t = setInterval(() => { if (!document.hidden) load(); }, 120_000); return () => clearInterval(t); }, [load]);

  // Dec 31 2026: financial firm accounts get their own belt words (src/lib/firmPipeline.ts), never NewLight's own steps.
  const firmType = getAccountScope()?.firmType;
  const financialFirm = !!firmType && !recruiter && firmType !== "agency";
  const stops = recruiter ? RECRUITER_PIPELINE : financialFirm ? firmPipeline(firmType) : PIPELINE;
  // Dec 9 2026 (Niko): the belt starts as four colors — Cold · Warm · Hot · Won — one circle each.
  // Tap a color to open its steps (e.g. Hot → 10 11 12 13); tap a step for its list. "Show all steps" opens every color.
  const groups = useMemo(() => {
    const out: { key: string; label: string; color: string; ids: string[] }[] = [];
    stops.forEach((s, i) => {
      const key = GZONES[s.z]?.c || s.z;
      const last = out[out.length - 1];
      if (last && last.key === key) last.ids.push(s.id);
      else out.push({ key, label: GROUP_LABEL[key] || GZONES[s.z]?.l || key, color: zc(s.z), ids: [s.id] });
      void i;
    });
    return out;
  }, [stops]);
  // Live: re-read within seconds of a change to the sales data (realtime).
  useLiveRefresh(load, ["nl_bdr_leads", "bdr_calendar_events", "bdr_meeting_outcomes", "crm_deals", "nl_billing_schedule", "nl_bdr_dial_log"], { fallbackMs: 600_000 });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggleGroup = (k: string) => setExpanded((x) => { const n = new Set(x); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const allOpen = expanded.size === groups.length;
  // The "more to the right" hint only shows when steps are really cut off.
  const measure = useCallback(() => { const t = scroller.current; if (t) setMore(t.scrollLeft + t.clientWidth < t.scrollWidth - 8); }, []);
  useEffect(() => { measure(); window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, [measure, expanded, data]);
  const lateTotal = data ? Object.values(data).reduce((t, c) => t + (c.late || 0), 0) : 0;
  const numOf = (id: string) => stops.findIndex((x) => x.id === id) + 1;

  const Stop = ({ id }: { id: string }) => {
    const s = stops.find((x) => x.id === id)!;
    const c0 = data?.[s.id];
    const c = c0 && financialFirm ? { ...c0, ...firmCellText(s.id, c0.sub, c0.lateLabel) } : c0;
    const late = c?.late || 0;
    const line = recruiter ? RECRUITER_STOP_LINES[s.id] : financialFirm ? firstSentence(s.d) : s.kid || firstSentence(s.d);
    return (
      <button type="button" onClick={() => setOpen(open === s.id ? null : s.id)} aria-pressed={open === s.id}
        title={late ? (c?.lateText ?? `${late} ${c?.lateLabel}`) : s.t}
        className={`group relative grid min-w-[150px] flex-1 grid-rows-[56px_26px_auto] justify-items-center rounded-xl px-1 pb-1 text-center transition-colors ${open === s.id ? "bg-white/[0.07] ring-1 ring-white/20" : "hover:bg-white/[0.03]"}`}>
        <span className="absolute left-0 right-0 top-[68px] h-1" style={{ background: zc(s.z) }} />
        <span className="self-end pb-1.5 text-[11.5px] font-semibold leading-tight text-white/90">
          <small className="block font-mono text-[10px] font-medium text-white/55">{s.small}</small>{s.t}
        </span>
        <span className="relative z-[1] grid h-[24px] w-[24px] place-items-center rounded-full border-[3px] bg-[hsl(222,45%,7%)] font-mono text-[10px] font-bold transition group-hover:bg-white group-hover:text-black"
          style={{ borderColor: zc(s.z) }}>{numOf(s.id)}</span>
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
          {line && <span className="mt-1 px-1 text-[10.5px] leading-snug text-white/55">{line}</span>}
          <span className="mt-0.5 text-[10px] font-semibold text-[hsl(197,100%,68%)] opacity-70 group-hover:opacity-100">{open === s.id ? "Close" : "See who + how it works"}</span>
        </span>
      </button>
    );
  };

  const Group = ({ g }: { g: (typeof groups)[number] }) => {
    const late = data ? g.ids.reduce((t, id) => t + (data[id]?.late || 0), 0) : 0;
    const head = data?.[HEADLINE[g.key] || g.ids[0]];
    const help = (recruiter ? RECRUITER_GROUP_HELP : GROUP_HELP)[g.key];
    return (
      <button type="button" onClick={() => toggleGroup(g.key)} aria-expanded={false} title={`Show ${g.label} steps ${numOf(g.ids[0])}${g.ids.length > 1 ? `–${numOf(g.ids[g.ids.length - 1])}` : ""}`}
        className="group relative grid min-w-[190px] flex-1 grid-rows-[56px_26px_auto] justify-items-center rounded-xl px-1 pb-1 text-center transition-colors hover:bg-white/[0.04]">
        <span className="absolute left-0 right-0 top-[68px] h-1" style={{ background: g.color }} />
        <span className="self-end pb-1.5 text-[12.5px] font-bold leading-tight" style={{ color: g.color }}>
          {g.label}
          <small className="block font-mono text-[10px] font-medium text-white/45">steps {numOf(g.ids[0])}{g.ids.length > 1 ? `–${numOf(g.ids[g.ids.length - 1])}` : ""}</small>
        </span>
        <span className="relative z-[1] -my-[3px] grid h-[32px] w-[32px] place-items-center rounded-full border-[4px] bg-[hsl(222,45%,7%)] transition group-hover:bg-white"
          style={{ borderColor: g.color }}>
          <ChevronRight className="h-3.5 w-3.5 text-white/70 group-hover:text-black" />
        </span>
        <span className="mt-2 grid w-full justify-items-center gap-0.5">
          {!data ? (failed ? <span className="text-white/35">—</span> : <Loader2 className="h-3.5 w-3.5 animate-spin text-white/30" />) : (
            <>
              <span className="text-[20px] font-bold tabular-nums leading-none text-white">{head?.n == null ? "—" : head.n.toLocaleString()}</span>
              <span className="text-[10.5px] leading-tight text-white/50">{head?.sub}</span>
              {late > 0 && (
                <span className="mt-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-tight" style={{ color: RED, background: "hsla(0,85%,60%,.14)" }}>{late} late</span>
              )}
            </>
          )}
          {help && (
            <span className="mt-1.5 grid gap-1 px-2 text-left">
              <span className="text-[11px] leading-snug text-white/80">{help.what}</span>
              <span className="text-[10.5px] leading-snug text-white/50">{help.enters}</span>
              <span className="mt-0.5 text-[10px] leading-snug text-white/45">{g.ids.map((id) => `${numOf(id)} ${stops.find((x) => x.id === id)?.t}`).join(" · ")}</span>
              <span className="text-[10px] font-semibold" style={{ color: g.color }}>Tap to open these steps ›</span>
            </span>
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,6%,.62)]">
      {control && <div className="px-4 pt-3">{control}</div>}
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-3">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">{periodMode ? `${mine ? "My pipeline" : "Pipeline"} · ${range!.grain === "all" ? "all time" : range!.label}` : mine ? "My pipeline today · live" : "Today's pipeline · live"}</p>
        <p className="flex items-center gap-3 text-[11px] text-white/50">
          <span>{failed ? <span style={{ color: RED }}>Couldn't load — retrying every 2 min</span> : !data ? "Loading…" : lateTotal ? <span style={{ color: RED }}>{lateTotal} late · tap a color to open it</span> : "Tap a color to open its steps"}</span>
          <button type="button" onClick={() => setExpanded(allOpen ? new Set() : new Set(groups.map((g) => g.key)))} className="text-[hsl(197,100%,68%)] hover:underline">
            {allOpen ? "Collapse" : "Show all steps"}
          </button>
        </p>
      </div>
      <div className="relative">
      <div ref={scroller} className="overflow-x-auto [scrollbar-width:thin] [&::-webkit-scrollbar-button]:hidden" onScroll={measure}>
        <div className="flex min-w-full items-start px-4 pb-5 pt-3">
          {groups.map((g) => expanded.has(g.key) ? (
            <div key={g.key} className="relative flex rounded-xl ring-1 ring-white/10" style={{ flex: `${g.ids.length} 1 0%` }}>
              <button type="button" onClick={() => toggleGroup(g.key)} className="absolute bottom-0 left-1/2 z-[2] -translate-x-1/2 translate-y-1/2 rounded-full bg-[hsl(222,44%,8%)] px-2 text-[10px] font-bold uppercase tracking-wider hover:underline" style={{ color: g.color }}>
                {g.label} · close
              </button>
              <div className="flex w-full pb-3">{g.ids.map((id) => <Stop key={id} id={id} />)}</div>
            </div>
          ) : <Group key={g.key} g={g} />)}
        </div>
      </div>
      {more && (
        <div className="pointer-events-none flex w-14 items-center justify-end rounded-r-2xl pr-1"
          style={{ position: "absolute", top: 0, bottom: 0, right: 0, background: "linear-gradient(90deg, transparent, hsla(222,44%,6%,.95))" }}>
          <ChevronRight className="h-5 w-5 text-white/60" />
        </div>
      )}
      </div>
      <p className="mx-4 mb-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-white/60">
        <span className="font-semibold text-white/80">How to read it:</span> each color is a stage (Cold → Warm → Hot → Won). The big number is today's count; red means something is late. A lead moves right when its form is saved.
        <span className="font-semibold" style={{ color: RED }}> Lost</span> can happen at any step: {getAccountScope() ? <>open the lead → <span className="font-semibold text-white/80">Forms → Lost lead</span>, pick the meeting it was lost at and why.</> : <>log the meeting outcome as Lost with the reason.</>} That feeds your close rate per meeting and Statistics → Losses.
      </p>
      {open && (() => {
        const st = stops.find((x) => x.id === open);
        if (!st) return null;
        return (
          <div className="border-t border-white/10 px-4 pt-3" style={{ borderTopColor: zc(st.z) }}>
            <div className="flex flex-wrap items-start gap-2">
              <p className="text-sm font-semibold text-white">{numOf(st.id)} · {st.t}</p>
              <span className="text-[11px] text-white/45">{GROUP_LABEL[GZONES[st.z]?.c] || ""}{st.small ? ` · ${st.small}` : ""}</span>
              <button type="button" onClick={() => setDetails((d) => !d)} className="ml-auto text-[11px] text-[hsl(197,100%,68%)] hover:underline">{details ? "Hide the extra detail" : "More detail"}</button>
            </div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/75">{st.d}</p>
            {(() => {
              // Dec 31 2026 (Niko): every step opens a numbered walk-through: who does what, in order, with a button to the page.
              const wk: Walk = walkFor(st as typeof st & { walk?: Walk }, recruiter ? RECRUITER_WALKS : financialFirm ? undefined : NEWLIGHT_WALKS);
              const ctx = getAccountScope() ? "firm" : window.location.pathname.startsWith("/employee") ? "rep" : "admin";
              if (!wk.steps.length) return null;
              return (
                <div className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Step by step</p>
                  <ol className="mt-1.5 space-y-2">
                    {wk.steps.map((x, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-[hsl(222,44%,8%)]" style={{ background: zc(st.z) }}>{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/45">{WHO_LABEL[x.who]}</span>
                          <p className="text-[12.5px] leading-snug text-white/85">{x.text}</p>
                          {x.go && (
                            <button type="button" onClick={() => navigate(goPath(x.go!, ctx))} className="mt-1 inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/15 px-2.5 text-[11.5px] font-semibold text-[hsl(197,100%,68%)] hover:bg-white/5">
                              {goLabel(x.go)} <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                  {wk.done && <p className="mt-2.5 text-[12px] text-emerald-300/90"><span className="font-semibold">Done when:</span> {wk.done}</p>}
                  {wk.watch && <p className="mt-1 text-[12px] text-amber-200/90"><span className="font-semibold">Watch out:</span> {wk.watch}</p>}
                </div>
              );
            })()}
            {details && st.boxes?.length > 0 && (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {st.boxes.map((b, i) => (
                  <div key={i} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">{b.h}</p>
                    <ul className="mt-1 space-y-0.5">{b.items.map(([, t], j) => <li key={j} className="text-[12px] text-white/80">• {t}</li>)}</ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}
      {open && !periodMode && (
        <BeltStopList loader={recruiter ? loadRecruiterStopList : undefined} stop={open} title={stops.find((x) => x.id === open)?.t || ""} color={zc(stops.find((x) => x.id === open)?.z || "")}
          repUserId={repUserId} jumpTo={mine || recruiter ? undefined : TARGET[open]} onClose={() => setOpen(null)} onChanged={load} />
      )}
    </div>
  );
}
