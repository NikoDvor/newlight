// Where NewLight's team runs one service for every client (Dec 17 2026): Admin → Outreach → <service>.
//   Board     every client's open work for this service, by stage; late and waiting-on-client flagged.
//   Clients   who's on it, where each client is, start / pause it, open a client's full service file.
//   Results   this month's numbers per client, entered by the team, with the change from last month.
//   Playbook  how the service runs: stages, what's included, the starter work.
// The AI Growth Advisor (AI Insights → AI Growth Advisor) tracks the same data across every service.
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock, Pause, Play, Plus, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import type { OutreachModule } from "@/lib/outreachModules";
import {
  METRICS, STARTER, STATUS_LABEL, awaitingClient, change, currentStage, daysWaiting, fmt, headlineMetric, isLate, monthKey, monthLabel,
  prevMonth, rollup, todayISO, type ModuleSlug, type WorkItem, type MetricRow,
} from "@/lib/serviceOps";
import { loadMetrics, loadServices, loadSvcClients, loadWork, saveMetric, setPaused, startService, type SvcClient, type SvcService } from "@/lib/serviceData";
import WorkItemSheet from "@/components/outreach/WorkItemSheet";

type Tab = "board" | "clients" | "results" | "playbook";
const card = "rounded-2xl border border-white/10 bg-white/[0.04]";

export default function ServiceWorkspace({ m }: { m: OutreachModule }) {
  const slug = m.slug as ModuleSlug;
  const { user } = useWorkspace();
  const accent = (a: number) => `hsla(${m.hue},90%,62%,${a})`;
  const [tab, setTab] = useState<Tab>("board");
  const [clients, setClients] = useState<SvcClient[] | null>(null);
  const [services, setServices] = useState<SvcService[]>([]);
  const [items, setItems] = useState<WorkItem[]>([]);
  const [metrics, setMetrics] = useState<MetricRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<(Partial<WorkItem> & { client_id: string; module: string }) | null>(null);
  const [clientFilter, setClientFilter] = useState("all");
  const [show, setShow] = useState<"open" | "late" | "waiting" | "done">("open");
  const [period, setPeriod] = useState(monthKey(new Date()));
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const all = await loadSvcClients();
      const on = all.filter((c) => c.services.includes(slug));
      const ids = on.map((c) => c.id);
      const monthAgo = new Date(); monthAgo.setDate(monthAgo.getDate() - 45);
      const [sv, wk, mt] = await Promise.all([
        loadServices(ids), loadWork({ clientIds: ids, module: slug, includeDoneSince: monthAgo.toISOString() }),
        loadMetrics({ clientIds: ids, module: slug, since: prevMonth(prevMonth(monthKey(new Date()))) }),
      ]);
      setClients(on); setServices(sv.filter((s) => s.module === slug)); setItems(wk); setMetrics(mt); setErr(null);
    } catch (e: any) { setErr(e?.message || "Couldn't load"); }
  }, [slug]);
  useEffect(() => { setClients(null); load(); }, [load]);

  const name = (id: string) => clients?.find((c) => c.id === id)?.name || "Client";
  const started = useMemo(() => new Set(services.map((s) => s.client_id)), [services]);
  const today = todayISO();
  const r = rollup(items);
  const headline = headlineMetric(slug)!;
  const headTotal = (p: string) => metrics.filter((x) => x.metric === headline.k && x.period === p).reduce((n, x) => n + x.value, 0);
  const now = monthKey(new Date());

  const shown = items.filter((i) => (clientFilter === "all" || i.client_id === clientFilter) && (
    show === "done" ? i.status === "done" : i.status !== "done" && (show === "open" || (show === "late" ? isLate(i, today) : awaitingClient(i)))));

  const start = async (c: SvcClient) => {
    setBusy(c.id);
    try { const n = await startService(c.id, slug, user?.id); toast.success(`${m.title} started for ${c.name}${n ? `: ${n} pieces of starter work on the board` : ""}`); await load(); }
    catch (e: any) { toast.error(e?.message || "Couldn't start"); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-4">
      {/* numbers for this service */}
      <div className="grid gap-3 sm:grid-cols-5">
        {[
          { l: "Clients on it", v: clients ? `${started.size} / ${clients.length}` : "…", sub: !clients ? "" : clients.length === 0 ? "no live clients yet" : clients.length > started.size ? `${clients.length - started.size} not started` : "all started" },
          { l: "Open work", v: r.open, sub: `${r.dueSoon} due this week` },
          { l: "Late", v: r.late, sub: r.late ? "needs attention" : "none", warn: r.late > 0 },
          { l: "Waiting on clients", v: r.waiting, sub: r.waitingOld ? `${r.waitingOld} over a week` : "approvals", warn: r.waitingOld > 0 },
          { l: `${headline.l} · ${new Date().toLocaleDateString("en-US", { month: "short" })}`, v: fmt(headTotal(now), headline.unit), sub: `last month ${fmt(headTotal(prevMonth(now)), headline.unit)}` },
        ].map((k) => (
          <div key={k.l} className={`${card} p-4`}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">{k.l}</p>
            <p className={`mt-1 text-2xl font-bold ${k.warn ? "text-amber-300" : "text-white"}`}>{k.v}</p>
            <p className="text-[11px] text-white/45">{k.sub}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["board", "clients", "results", "playbook"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize ${tab === t ? "text-white" : "text-white/55 hover:text-white"}`}
            style={tab === t ? { background: accent(0.18), boxShadow: `inset 0 0 0 1px ${accent(0.45)}` } : undefined}>{t}</button>
        ))}
        <button onClick={load} title="Refresh" className="ml-auto rounded-lg p-1.5 text-white/40 hover:text-white"><RefreshCw className="h-4 w-4" /></button>
      </div>
      {err && <p className="text-sm text-red-300">{err}</p>}
      {!clients && !err && <p className="text-sm text-white/45">Loading…</p>}
      {clients && clients.length === 0 && (
        <div className="space-y-3">
          <div className={`${card} p-4 text-sm text-white/60`}>No live client pays for {m.step === "Step One" ? "Step One (Get Found)" : "Step Two (Fill the Calendar)"} yet. Clients show here once Activation Meeting (4) activates them on a package that includes it. Here's what it will look like:</div>
          {tab === "board" && <ExampleBoard m={m} accent={accent} />}
          {tab === "clients" && <div className={`${card} p-4`}><ExampleRows note="Each client on this service:" rows={[{ primary: "Cedar Point Wealth", secondary: `Stage 2 of ${m.stages.length} · 3 open · results logged this month`, meta: "Running" }, { primary: "Summit Shield Insurance", secondary: "In plan, not started", meta: "Start" }]} /></div>}
          {tab === "results" && <div className={`${card} p-4`}><ExampleRows note="This month's numbers per client:" rows={[{ primary: "Cedar Point Wealth", secondary: "Leads 14 · booked 5 · cost per booked meeting $92", meta: "Dec" }]} /></div>}
        </div>
      )}

      {/* BOARD */}
      {clients && clients.length > 0 && tab === "board" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="rounded-lg border border-white/10 bg-[hsl(218,35%,12%)] px-2 py-1.5 text-xs text-white">
              <option value="all">All clients</option>{clients.filter((c) => started.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {([["open", "Open"], ["late", `Late · ${r.late}`], ["waiting", `Waiting on client · ${r.waiting}`], ["done", "Done lately"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setShow(k)} className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${show === k ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/55 hover:text-white"}`}>{l}</button>
            ))}
          </div>
          {started.size === 0 ? <div className="space-y-3"><div className={`${card} p-4 text-sm text-white/60`}>Nobody's started yet. Go to Clients and press Start for each client: their starter work lands here.</div><ExampleBoard m={m} accent={accent} /></div> : (
            <div className="grid gap-3 lg:grid-cols-4">
              {m.stages.map((st, si) => {
                const col = shown.filter((i) => i.stage === si);
                return (
                  <div key={st.title} className={`${card} p-3`}>
                    <div className="mb-2 flex items-center gap-2">
                      <span className="grid h-6 w-6 place-items-center rounded-md text-[11px] font-bold text-white" style={{ background: accent(0.25) }}>{si + 1}</span>
                      <p className="text-sm font-bold text-white">{st.title}</p>
                      <span className="text-[11px] text-white/40">{col.length}</span>
                      <button onClick={() => setOpen({ client_id: clientFilter !== "all" ? clientFilter : [...started][0], module: slug, stage: si, due_on: today })} title="Add work" className="ml-auto rounded p-1 text-white/40 hover:bg-white/10 hover:text-white"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="space-y-2">
                      {col.map((i) => <ItemCard key={i.id} i={i} client={name(i.client_id)} today={today} onOpen={() => setOpen(i)} />)}
                      {!col.length && <ExampleRows note="Nothing here yet:" rows={[{ primary: `${st.title} task`, secondary: "Client · owner", meta: "Due" }]} />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CLIENTS */}
      {clients && clients.length > 0 && tab === "clients" && (
        <div className="space-y-2">
          {clients.map((c) => {
            const svc = services.find((s) => s.client_id === c.id);
            const mine = items.filter((i) => i.client_id === c.id);
            const rr = rollup(mine);
            const stage = currentStage(mine, m.stages.length);
            const h = change(metrics, c.id, slug, headline.k, now);
            return (
              <div key={c.id} className={`${card} p-4`}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[180px] flex-1">
                    <p className="text-sm font-semibold text-white">{c.name}{svc?.paused && <span className="ml-2 rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-white/50">paused</span>}</p>
                    <p className="text-[11px] text-white/45">{svc ? `Started ${new Date(svc.started_on + "T12:00:00").toLocaleDateString()} · ${rr.open} open · ${rr.late} late · ${rr.waiting} waiting on them` : "Not started"}</p>
                  </div>
                  {svc && (
                    <div className="flex items-center gap-1" title={`Stage ${stage + 1}: ${m.stages[stage]?.title}`}>
                      {m.stages.map((s, i) => <span key={s.title} className="h-1.5 w-8 rounded-full" style={{ background: i < stage ? accent(0.9) : i === stage ? accent(0.5) : "rgba(255,255,255,.1)" }} />)}
                      <span className="ml-2 text-[11px] text-white/60">{m.stages[stage]?.title}</span>
                    </div>
                  )}
                  {svc && <span className="text-[11px] text-white/60">{headline.l}: <b className="text-white">{fmt(h.now, headline.unit)}</b>{h.delta != null && <span className={h.delta >= 0 ? "text-emerald-300" : "text-red-300"}> {h.delta >= 0 ? "▲" : "▼"} {fmt(Math.abs(h.delta), headline.unit)}</span>}</span>}
                  {!svc ? (
                    <button disabled={busy === c.id} onClick={() => start(c)} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ background: accent(0.35) }}><Play className="h-3.5 w-3.5" />{busy === c.id ? "Starting…" : "Start"}</button>
                  ) : (
                    <>
                      <button onClick={() => { setClientFilter(c.id); setShow("open"); setTab("board"); }} className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/5">Their board</button>
                      <button onClick={async () => { await setPaused(svc.id, !svc.paused); load(); }} title={svc.paused ? "Resume" : "Pause"} className="rounded-lg border border-white/10 p-1.5 text-white/50 hover:text-white">{svc.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}</button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* RESULTS */}
      {clients && clients.length > 0 && tab === "results" && (
        <div className={`${card} overflow-x-auto p-4`}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-white">Numbers for</p>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="rounded-lg border border-white/10 bg-[hsl(218,35%,12%)] px-2 py-1.5 text-xs text-white">
              {[0, 1, 2].map((k) => { let p = now; for (let j = 0; j < k; j++) p = prevMonth(p); return <option key={p} value={p}>{monthLabel(p)}</option>; })}
            </select>
            <p className="text-[11px] text-white/45">Enter by the 10th of the next month. Blank clears a number. Saves when you leave the box.</p>
          </div>
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-white/45"><th className="py-2 pr-3 font-semibold">Client</th>{METRICS[slug].map((md) => <th key={md.k} className="py-2 pr-3 font-semibold">{md.l}{md.unit !== "n" ? ` (${md.unit})` : ""}</th>)}</tr></thead>
            <tbody>
              {clients.filter((c) => started.has(c.id)).map((c) => (
                <tr key={c.id} className="border-t border-white/[0.06]">
                  <td className="py-2 pr-3 font-semibold text-white">{c.name}</td>
                  {METRICS[slug].map((md) => {
                    const ch = change(metrics, c.id, slug, md.k, period);
                    return (
                      <td key={md.k} className="py-2 pr-3">
                        <MetricInput key={`${c.id}-${md.k}-${period}-${ch.now}`} value={ch.now} onSave={async (v) => {
                          try { await saveMetric(c.id, slug, md.k, period, v, user?.id); setMetrics((rows) => [...rows.filter((x) => !(x.client_id === c.id && x.metric === md.k && x.period === period)), ...(v == null ? [] : [{ client_id: c.id, module: slug, metric: md.k, period, value: v }])]); }
                          catch (e: any) { toast.error(e?.message || "Couldn't save"); }
                        }} />
                        {ch.prev != null && <p className="mt-0.5 text-[10px] text-white/40">last month {fmt(ch.prev, md.unit)}</p>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {started.size === 0 && <tr><td colSpan={9} className="py-4 text-white/50">Start the service for a client first.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* PLAYBOOK */}
      {tab === "playbook" && (
        <div className="grid gap-3 lg:grid-cols-4">
          {m.stages.map((st, si) => (
            <div key={st.title} className={`${card} p-4`}>
              <span className="grid h-7 w-7 place-items-center rounded-lg text-xs font-bold text-white" style={{ background: accent(0.25) }}>{si + 1}</span>
              <p className="mt-2 text-sm font-bold text-white">{st.title}</p>
              <p className="mt-1 text-xs text-white/55">{st.body}</p>
              <ul className="mt-3 space-y-1.5">
                {STARTER[slug].filter((t) => t.stage === si).map((t) => (
                  <li key={t.title} className="text-[12px] leading-snug text-white/75">• {t.title}<span className="text-white/40"> · day {t.days}{t.approval ? " · client approves" : ""}{t.monthly ? " · monthly" : ""}</span></li>
                ))}
              </ul>
            </div>
          ))}
          <div className={`${card} p-4 lg:col-span-4`}>
            <p className="text-xs font-bold uppercase tracking-wider text-white/55">What's included</p>
            <p className="mt-2 text-sm text-white/75">{m.includes.join(" · ")}</p>
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-white/55">Numbers tracked monthly</p>
            <p className="mt-2 text-sm text-white/75">{METRICS[slug].map((x) => x.l).join(" · ")}</p>
          </div>
        </div>
      )}

      <WorkItemSheet item={open} clientName={open ? name(open.client_id) : undefined} open={!!open} onClose={() => setOpen(null)} onChanged={load} />
    </div>
  );
}

function ItemCard({ i, client, today, onOpen }: { i: WorkItem; client: string; today: string; onOpen: () => void }) {
  const late = isLate(i, today);
  return (
    <button onClick={onOpen} className={`w-full rounded-xl border p-2.5 text-left transition-colors hover:bg-white/[0.06] ${late ? "border-red-400/40 bg-red-500/[0.06]" : "border-white/10 bg-white/[0.03]"}`}>
      <p className="text-[11px] font-semibold text-white/50">{client}</p>
      <p className={`text-[13px] leading-snug ${i.status === "done" ? "text-white/45 line-through" : "text-white"}`}>{i.title}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
        {i.due_on && <span className={`inline-flex items-center gap-1 ${late ? "text-red-300" : "text-white/45"}`}>{late ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}{new Date(i.due_on + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>}
        {i.status === "doing" && <span className="rounded bg-white/10 px-1.5 py-0.5 text-white/70">{STATUS_LABEL.doing}</span>}
        {i.approval_status === "pending" && <span className="inline-flex items-center gap-1 rounded bg-sky-400/15 px-1.5 py-0.5 text-sky-200"><Send className="h-2.5 w-2.5" />with client {daysWaiting(i)}d</span>}
        {i.approval_status === "changes" && <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-amber-200">changes asked</span>}
        {i.approval_status === "approved" && <span className="inline-flex items-center gap-1 rounded bg-emerald-400/15 px-1.5 py-0.5 text-emerald-200"><CheckCircle2 className="h-2.5 w-2.5" />approved</span>}
        {i.needs_approval && !i.approval_status && <span className="rounded border border-white/15 px-1.5 py-0.5 text-white/50">needs approval</span>}
        {i.recurrence && <span className="rounded border border-white/15 px-1.5 py-0.5 text-white/50">monthly</span>}
      </div>
    </button>
  );
}

function MetricInput({ value, onSave }: { value: number | null; onSave: (v: number | null) => void }) {
  const [v, setV] = useState(value == null ? "" : String(value));
  return (
    <input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^0-9.-]/g, ""))}
      onBlur={() => { const n = v.trim() === "" ? null : Number(v); if ((n ?? null) !== (value ?? null)) onSave(n); }}
      className="w-24 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-sm text-white outline-none focus:border-white/30" placeholder="—" />
  );
}

/** The board's shape with example cards, shown before any client is on this service (Dec 17 2026: always show the UI). */
function ExampleBoard({ m, accent }: { m: OutreachModule; accent: (a: number) => string }) {
  return (
    <div className="grid gap-3 lg:grid-cols-4">
      {m.stages.map((st, si) => (
        <div key={st.title} className={`${card} p-3`}>
          <div className="mb-2 flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-md text-[11px] font-bold text-white" style={{ background: accent(0.25) }}>{si + 1}</span>
            <p className="text-sm font-bold text-white">{st.title}</p>
          </div>
          <ExampleRows note={st.body} rows={[{ primary: `${st.title}: example task`, secondary: "Cedar Point Wealth · Jordan", meta: "Due Fri" }]} />
        </div>
      ))}
    </div>
  );
}
