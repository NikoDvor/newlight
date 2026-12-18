// AI Growth Advisor → Services → one module (Dec 17 2026): the overview for one of the eight growth services.
// Results across clients this month and over six months, each client's progress through the service's four
// stages, monitoring (not started, paused, no results, late, waiting), and the team's workload. The work itself is
// done in the module's workspace (Outreach → the module).
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowUpRight, CheckCircle2, PauseCircle, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { outreachModule } from "@/lib/outreachModules";
import { METRICS, awaitingClient, currentStage, fmt, headlineMetric, isLate, isOpen, monthKey, monthLabel, moduleStages, prevMonth, type Flag, type MetricRow, type WorkItem } from "@/lib/serviceOps";
import { loadMetrics, type SvcService } from "@/lib/serviceData";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const DOT: Record<Flag, string> = { red: "bg-red-500", yellow: "bg-amber-400", green: "bg-emerald-400" };
const short = (iso?: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—");

/** The last n month keys, oldest first. */
export function lastMonths(now: string, n: number): string[] { const out = [now]; while (out.length < n) out.unshift(prevMonth(out[0])); return out; }

export default function ModuleOverview({ slug, rows, services, items, now, today, onItem, onBack }: {
  slug: string; rows: { id: string; name: string; flag: Flag; eligible: boolean }[]; services: SvcService[]; items: WorkItem[];
  metrics: MetricRow[]; now: string; today: string; onItem: (i: WorkItem) => void; onBack: () => void;
}) {
  const m = outreachModule(slug);
  const months = useMemo(() => lastMonths(now, 6), [now]);
  const [series, setSeries] = useState<MetricRow[]>([]);
  const [people, setPeople] = useState<Record<string, string>>({});
  useEffect(() => { loadMetrics({ module: slug, since: months[0] }).then(setSeries).catch(() => setSeries([])); }, [slug, months]);
  useEffect(() => {
    (supabase as any).from("employee_profiles").select("user_id, full_name").then(({ data }: any) =>
      setPeople(Object.fromEntries((data || []).filter((p: any) => p.user_id).map((p: any) => [p.user_id, p.full_name || "Team member"]))));
  }, []);
  if (!m) return null;
  const accent = (a: number) => `hsla(${m.hue},90%,62%,${a})`;
  const defs = (METRICS as any)[slug] as { k: string; l: string; unit: any }[];
  const hm = headlineMetric(slug)!;
  const stages = moduleStages(slug);
  const mine = items.filter((i) => i.module === slug);
  const sum = (k: string, p: string) => series.filter((x) => x.metric === k && x.period === p).reduce((n, x) => n + x.value, 0);
  const trend = months.map((p) => ({ p, v: sum(hm.k, p) }));
  const max = Math.max(1, ...trend.map((t) => t.v));

  const eligible = rows.filter((r) => r.eligible);
  const clientRows = eligible.map((r) => {
    const svc = services.find((s) => s.client_id === r.id && s.module === slug);
    const its = mine.filter((i) => i.client_id === r.id);
    const done = its.filter((i) => !isOpen(i)).length;
    const nextDue = its.filter(isOpen).map((i) => i.due_on).filter(Boolean).sort()[0] as string | undefined;
    const hNow = series.filter((x) => x.client_id === r.id && x.metric === hm.k && x.period === now).reduce((n, x) => n + x.value, 0);
    const hPrev = series.filter((x) => x.client_id === r.id && x.metric === hm.k && x.period === prevMonth(now)).reduce((n, x) => n + x.value, 0);
    const resultsIn = series.some((x) => x.client_id === r.id && x.period === now);
    return { r, svc, its, done, total: its.length, stage: svc ? currentStage(its, stages.length) : -1, nextDue,
      late: its.filter((i) => isLate(i, today)).length, waiting: its.filter(awaitingClient).length, open: its.filter(isOpen).length, hNow, hPrev, resultsIn };
  }).sort((a, b) => (a.svc ? 0 : 1) - (b.svc ? 0 : 1) || b.late - a.late || a.r.name.localeCompare(b.r.name));

  const notStarted = clientRows.filter((c) => !c.svc);
  const paused = clientRows.filter((c) => c.svc?.paused);
  const noResults = clientRows.filter((c) => c.svc && !c.svc.paused && !c.resultsIn);
  const workload = Object.entries(mine.filter(isOpen).reduce((acc, i) => { const k = i.assigned_to || i.created_by || "none"; (acc[k] ||= []).push(i); return acc; }, {} as Record<string, WorkItem[]>))
    .map(([k, list]) => ({ who: k === "none" ? "Unassigned" : people[k] || "Team member", list, late: list.filter((i) => isLate(i, today)).length }))
    .sort((a, b) => b.list.length - a.list.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onBack} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-white/70 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" />All services</button>
        <p className="flex items-center gap-2 text-lg font-bold text-white"><m.icon className="h-5 w-5" style={{ color: accent(1) }} />{m.title}<span className="text-xs font-normal text-white/45">{m.step === "Step One" ? "Step One · Get Found" : "Step Two · Fill the Calendar"}</span></p>
        <Link to={`/admin/outreach/${slug}`} className="ml-auto inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: accent(0.25), boxShadow: `inset 0 0 0 1px ${accent(0.5)}` }}>Open {m.title} workspace<ArrowUpRight className="h-3.5 w-3.5" /></Link>
      </div>

      {/* results */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        {defs.map((d) => { const a = sum(d.k, now), b = sum(d.k, prevMonth(now)); return (
          <div key={d.k} className={`${card} p-3`}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">{d.l}</p>
            <p className="mt-1 text-xl font-bold text-white">{fmt(a, d.unit)}</p>
            <p className={`text-[11px] ${b ? (a >= b ? "text-emerald-300" : "text-red-300") : "text-white/40"}`}>{b ? `${a >= b ? "▲" : "▼"} from ${fmt(b, d.unit)}` : "no number last month"}</p>
          </div>); })}
        <div className={`${card} p-3`}><p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Clients running</p><p className="mt-1 text-xl font-bold text-white">{clientRows.filter((c) => c.svc && !c.svc.paused).length}<span className="text-sm text-white/45">/{eligible.length}</span></p><p className="text-[11px] text-white/45">{notStarted.length} not started</p></div>
        <div className={`${card} p-3`}><p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Work</p><p className="mt-1 text-xl font-bold text-white">{mine.filter(isOpen).length} open</p><p className="text-[11px]"><span className={mine.some((i) => isLate(i, today)) ? "text-red-300" : "text-white/45"}>{mine.filter((i) => isLate(i, today)).length} late</span><span className="text-sky-200"> · {mine.filter(awaitingClient).length} with clients</span></p></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* six-month trend of the headline number */}
        <div className={`${card} p-4 lg:col-span-2`}>
          <p className="text-xs font-bold uppercase tracking-wider text-white/70">{hm.l} · last 6 months, all clients</p>
          <div className="mt-4 flex h-40 items-end gap-3">
            {trend.map((t) => (
              <div key={t.p} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] font-semibold text-white/80">{t.v ? fmt(t.v, hm.unit) : ""}</span>
                <div className="w-full rounded-t-md" style={{ height: `${Math.max(2, (t.v / max) * 120)}px`, background: t.p === now ? accent(0.85) : accent(0.35) }} />
                <span className="text-[10px] text-white/45">{monthLabel(t.p).split(" ")[0].slice(0, 3)}</span>
              </div>
            ))}
          </div>
          {trend.every((t) => !t.v) && <p className="mt-2 text-[11px] text-white/45">No numbers entered yet. Enter monthly results in the {m.title} workspace.</p>}
        </div>
        {/* workload */}
        <div className={`${card} p-4`}>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><Users className="h-3.5 w-3.5" />Team workload</p>
          {workload.length === 0 ? <ExampleRows note="No open work. Each person's load shows like this:" rows={[{ primary: "Jordan", secondary: "6 open · 1 late", meta: "This week" }]} /> : workload.map((w) => (
            <div key={w.who} className="border-t border-white/[0.06] py-1.5">
              <div className="flex items-center justify-between text-[12px]"><span className="text-white">{w.who}</span><span className="text-white/55">{w.list.length} open{w.late ? <span className="text-red-300"> · {w.late} late</span> : ""}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (w.list.length / Math.max(1, mine.filter(isOpen).length)) * 100)}%`, background: accent(0.8) }} /></div>
            </div>
          ))}
        </div>
      </div>

      {/* client progress */}
      <div className={`${card} p-4`}>
        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/70">Client progress · {stages.join(" → ")}</p>
        {clientRows.length === 0 ? <ExampleRows note={`No client has ${m.title} in their plan yet. Clients show like this:`} rows={[{ primary: "Cedar Point Wealth", secondary: "Stage 2 of 4 · 3 open tasks · results this month", meta: "Running" }]} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="text-left text-[10.5px] uppercase tracking-wider text-white/45">
                <th className="py-2 pr-3 font-semibold">Client</th><th className="py-2 pr-3 font-semibold">Stage</th><th className="py-2 pr-3 font-semibold">Progress</th>
                <th className="py-2 pr-3 font-semibold">Work</th><th className="py-2 pr-3 font-semibold">{hm.l} · {monthLabel(now).split(" ")[0]}</th><th className="py-2 pr-3 font-semibold">Next due</th>
              </tr></thead>
              <tbody>{clientRows.map((c) => (
                <tr key={c.r.id} className="border-t border-white/[0.06]">
                  <td className="py-2 pr-3"><span className={`mr-2 inline-block h-2 w-2 rounded-full ${DOT[c.r.flag]}`} /><span className="text-white">{c.r.name}</span></td>
                  <td className="py-2 pr-3 text-[12px]">{!c.svc ? <span className="text-amber-300">Not started</span> : c.svc.paused ? <span className="text-white/45">Paused</span> : (
                    <div className="flex gap-1">{stages.map((s, i) => <span key={s} title={s} className="h-1.5 w-6 rounded-full" style={{ background: i < c.stage ? accent(0.9) : i === c.stage ? accent(0.5) : "rgba(255,255,255,.1)" }} />)}<span className="ml-1 text-white/70">{stages[c.stage]}</span></div>)}</td>
                  <td className="py-2 pr-3 text-[12px] text-white/65">{c.total ? `${c.done}/${c.total} done` : "—"}</td>
                  <td className="py-2 pr-3 text-[12px]"><span className="text-white/70">{c.open} open</span>{c.late ? <span className="text-red-300"> · {c.late} late</span> : ""}{c.waiting ? <span className="text-sky-200"> · {c.waiting} waiting</span> : ""}</td>
                  <td className="py-2 pr-3 text-[12px] text-white">{c.svc ? fmt(c.hNow, hm.unit) : "—"}{c.hPrev ? <span className={c.hNow >= c.hPrev ? "text-emerald-300" : "text-red-300"}> {c.hNow >= c.hPrev ? "▲" : "▼"}</span> : null}</td>
                  <td className="py-2 pr-3 text-[12px] text-white/60">{short(c.nextDue)}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </div>

      {/* monitoring */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className={`${card} p-4`}>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300/90"><AlertTriangle className="h-3.5 w-3.5" />Late work</p>
          {mine.filter((i) => isLate(i, today)).length === 0 ? <ExampleRows note="Nothing late:" rows={[{ primary: "Monthly report", secondary: "Cedar Point Wealth", meta: "1 day late" }]} /> : mine.filter((i) => isLate(i, today)).slice(0, 10).map((i) => (
            <button key={i.id} onClick={() => onItem(i)} className="block w-full truncate border-t border-white/[0.06] py-1.5 text-left text-[12px] text-white hover:bg-white/[0.03]">{i.title}<span className="text-white/45"> · {rows.find((r) => r.id === i.client_id)?.name}</span></button>
          ))}
        </div>
        <div className={`${card} p-4`}>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300/90"><PauseCircle className="h-3.5 w-3.5" />Not started or paused</p>
          {notStarted.length + paused.length === 0 ? <ExampleRows note="Every client is running. Clients not started show like this:" rows={[{ primary: "Northgate Financial", secondary: "In plan, not started", meta: "Start" }]} /> : [...notStarted, ...paused].map((c) => (
            <p key={c.r.id} className="border-t border-white/[0.06] py-1.5 text-[12px] text-white">{c.r.name}<span className="text-white/45"> · {c.svc ? "paused" : "not started"}</span></p>
          ))}
        </div>
        <div className={`${card} p-4`}>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><CheckCircle2 className="h-3.5 w-3.5" />No results for {monthLabel(now).split(" ")[0]}</p>
          {noResults.length === 0 ? <ExampleRows note="Every running client has numbers this month:" rows={[{ primary: "Summit Shield Insurance", secondary: "No results logged for December", meta: "Log" }]} /> : noResults.map((c) => (
            <p key={c.r.id} className="border-t border-white/[0.06] py-1.5 text-[12px] text-white">{c.r.name}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
