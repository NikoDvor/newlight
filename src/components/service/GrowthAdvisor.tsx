import { HealthCheckTodo } from "@/components/todos/HealthCheckTodo";
// AI Insights → AI Growth Advisor (Dec 17 2026): where NewLight tracks every client's services. The work itself is
// done in Outreach (one module per service); this page is the overview and operations:
//   Activations    paid & signed clients waiting for Activation Meeting (4), activation meetings in progress, prospect demos.
//   Numbers        live clients, monthly revenue, work late / due / waiting on clients, at-risk, the 90-day return.
//   Client monitor one row per client: health, services and stages, work, results vs goal, the 90-day return,
//                  payments and contract; open a client for the reasons, each service, their goal and check-in.
//   Services       the eight services in Step One · Get Found and Step Two · Fill the Calendar.
//   Results        this month across every client, by step.
// Below it: the automatic checks, my meetings and service tasks (ServiceDashboard).
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ComplianceGuide } from "@/components/compliance/ComplianceGuide";
import { MonthlyReport } from "@/components/service/MonthlyReport";
import { WeeklyReviews } from "@/components/service/WeeklyReviews";
import { ContentVault } from "@/components/service/ContentVault";
import { ClientExtras } from "@/components/service/ClientExtras";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, Building2, CalendarCheck, ChevronDown, ClipboardCheck, Clock, Gauge, ListTodo, RefreshCw, Rocket, Search, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { OUTREACH_MODULES } from "@/lib/outreachModules";
import { loadActivationQueue, type QueueRow } from "@/lib/firmGoLive";
import { firmHealth, type FirmOverview } from "@/lib/firmHealth";
import {
  FLAG_RANK, change, contract, currentStage, fmt, guarantee, headlineMetric, isLate, moduleStages, moduleTitle, moneyFor, monthKey, monthLabel,
  prevMonth, rollup, serviceHealth, todayISO, awaitingClient, type ChargeRow, type Flag, type MetricRow, type WorkItem,
} from "@/lib/serviceOps";
import { loadMetrics, loadPlans, loadServices, loadSvcClients, loadWork, saveMetric, savePlan, type SvcClient, type SvcPlan, type SvcService } from "@/lib/serviceData";
import WorkItemSheet from "@/components/outreach/WorkItemSheet";
import ServiceDashboard from "@/components/service/ServiceDashboard";
import { IssuesQueue } from "@/components/service/IssuesQueue";
import { TodoBoard } from "@/components/todos/TodoBoard";
import ModuleOverview from "@/components/service/ModuleOverview";
import TodayHub from "@/components/service/TodayHub";
import { RangePicker } from "@/components/service/RangePicker";
import { pacificDay, rangeAt, type DayRange } from "@/lib/dayRange";
import { TodoReminderBanner } from "@/components/todos/TodoReminderBanner";
import { CommissionReview } from "@/components/service/CommissionReview";
import { LookNotes } from "@/components/firm/LookNotes";
import { FirmSetupBoard } from "@/components/service/FirmSetupBoard";
import { AdSpendPanel } from "@/components/service/AdSpendPanel";
import { FirmComplianceBoard } from "@/components/service/FirmComplianceBoard";
import { getAccountScope } from "@/lib/accountScope";

const db = supabase as any;
const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const DOT: Record<Flag, string> = { red: "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,.8)]", yellow: "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,.7)]", green: "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.6)]" };
const usd = (n: number | null | undefined) => (n == null ? "—" : `$${Math.round(n).toLocaleString("en-US")}`);
const short = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—");
const PKG: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
const G_TONE: Record<string, string> = { hit: "text-emerald-300", on_track: "text-sky-200", behind: "text-amber-300", past_90: "text-red-300", not_started: "text-white/45" };

interface Row {
  c: SvcClient; flag: Flag; reasons: { flag: "red" | "yellow"; text: string }[]; work: ReturnType<typeof rollup>; started: string[];
  g: ReturnType<typeof guarantee>; money: ReturnType<typeof moneyFor>; renews: string | null; daysToRenewal: number | null; plan: SvcPlan | null; pipelineMonth: number | null;
}
export interface GoLive { client_id: string; name: string; finished: boolean; ticked: number; updated_at: string }

export type AdvisorView = "today" | "services" | "clients" | "activations" | "results" | "reports" | "vault" | "compliance";
/** Tabs grouped by job (Dec 17 2026 cleanup): the day's work, clients, and content & compliance. */
const VIEW_GROUPS: { g: string; views: { k: AdvisorView; l: string; I: any }[] }[] = [
  // Dec 18 2026 (Niko): Clients moved to the sidebar's Clients → Health, Activations live on Today (card + "Activate a firm"),
  // and the Content Vault is the first tab of Compliance ("what needs to be approved").
  { g: "Work", views: [{ k: "today", l: "Today", I: CalendarCheck }, { k: "services", l: "Services", I: Gauge }] },
  { g: "Results", views: [{ k: "results", l: "Results", I: Sparkles }, { k: "reports", l: "Reports", I: ClipboardCheck }] },
  { g: "Content", views: [{ k: "compliance", l: "Compliance & approvals", I: AlertTriangle }] },
];
const VIEWS = VIEW_GROUPS.flatMap((g) => g.views);

/** embedded: shown inside another page (Clients → Health) without the hub's header and tabs. */
export default function GrowthAdvisor({ view = "today", slug, embedded = false }: { view?: AdvisorView; slug?: string; embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const go = (v: AdvisorView, s?: string) => {
    if (v === "clients") return navigate("/admin/won-clients/health");
    if (v === "vault") return navigate("/admin/growth-advisor/compliance/approvals");
    if (v === "activations") return navigate("/admin/growth-advisor/today");
    navigate(`/admin/growth-advisor/${v}${s ? `/${s}` : ""}`);
  };
  const { user } = useWorkspace();
  const [range, setRange] = useState<DayRange>(() => rangeAt("day", pacificDay(new Date())));
  const [clients, setClients] = useState<SvcClient[] | null>(null);
  const [services, setServices] = useState<SvcService[]>([]);
  const [items, setItems] = useState<WorkItem[]>([]);
  const [metrics, setMetrics] = useState<MetricRow[]>([]);
  const [plans, setPlans] = useState<SvcPlan[]>([]);
  const [charges, setCharges] = useState<ChargeRow[]>([]);
  const [overview, setOverview] = useState<FirmOverview[]>([]);
  const [queue, setQueue] = useState<QueueRow[] | null>(null);
  const [golive, setGolive] = useState<GoLive[]>([]);
  const [demos, setDemos] = useState<{ total: number; ready: number }>({ total: 0, ready: 0 });
  const [err, setErr] = useState<string | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "attention" | "1" | "2">("all");
  const [q, setQ] = useState("");
  const [item, setItem] = useState<WorkItem | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cs = await loadSvcClients({ includeCommandCenterOnly: true });
      const ids = cs.map((c) => c.id);
      const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
      const [sv, wk, mt, pl, ch, ov, qu, gl, dm] = await Promise.all([
        loadServices(ids), loadWork({ clientIds: ids, includeDoneSince: monthStart.toISOString() }),
        loadMetrics({ clientIds: ids, since: prevMonth(prevMonth(monthKey(new Date()))) }), loadPlans(ids),
        ids.length ? db.from("nl_billing_schedule").select("client_id, due_date, amount, status, label").in("client_id", ids).in("status", ["scheduled", "failed"]) : { data: [] },
        db.rpc("admin_firm_overview"), loadActivationQueue().catch(() => []),
        db.from("activation_drafts").select("client_id, form_data, updated_at, clients(business_name)").eq("draft_name", "firm-form-4-golive").order("updated_at", { ascending: false }).limit(30),
        db.rpc("prospect_demo_list"),
      ]);
      setClients(cs); setServices(sv); setItems(wk); setMetrics(mt); setPlans(pl);
      setCharges(((ch as any).data || []).map((r: any) => ({ ...r, amount: r.amount != null ? Number(r.amount) : null })));
      setOverview(((ov as any).data || []) as FirmOverview[]);
      setQueue((qu as QueueRow[]).filter((x) => x.kind === "won"));
      setGolive(((gl as any).data || []).map((r: any) => ({ client_id: r.client_id, name: r.clients?.business_name || "Firm", finished: !!r.form_data?.finished_at, ticked: Object.values(r.form_data?.ticked || {}).filter(Boolean).length, updated_at: r.updated_at })));
      const drows = ((dm as any).data || []) as any[];
      setDemos({ total: drows.length, ready: drows.filter((d) => d.paid).length });
      setErr(null);
    } catch (e: any) { setErr(e?.message || "Couldn't load"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const now = monthKey(new Date());
  const today = todayISO();
  const rows: Row[] = useMemo(() => (clients || []).map((c) => {
    const mine = items.filter((i) => i.client_id === c.id);
    const work = rollup(mine);
    const started = services.filter((s) => s.client_id === c.id && !s.paused).map((s) => s.module);
    const generated = metrics.filter((m) => m.client_id === c.id && m.module === "overall" && m.metric === "pipeline_value").reduce((n, m) => n + m.value, 0);
    const g = guarantee({ startedAt: c.guaranteeStart, target: c.initialFee, generated });
    const money = moneyFor(charges, c.id, today);
    const k = contract(c.signedAt);
    const plan = plans.find((p) => p.client_id === c.id) || null;
    const resultsIn = (p: string) => [...new Set(metrics.filter((m) => m.client_id === c.id && m.period === p && m.module !== "overall").map((m) => m.module))];
    const sh = serviceHealth({ services: c.services, started, work, resultsThisMonth: resultsIn(now), resultsLastMonth: resultsIn(prevMonth(now)), guarantee: g, activatedAt: c.activatedAt, setupOpen: 0, daysToRenewal: k.daysToRenewal });
    const reasons = [...sh.reasons];
    const fo = overview.find((o) => o.id === c.id);
    if (fo) firmHealth(fo, c.steps.includes(3), new Date(), c.activatedAt).reasons.forEach((r) => { if (!reasons.some((x) => x.text === r.text)) reasons.push(r); });
    else {
      if (money.failed) reasons.unshift({ flag: "red", text: `Payment failed (${money.failed})` });
      else if (money.lateCount) reasons.unshift({ flag: "red", text: `${money.lateCount} payment${money.lateCount === 1 ? "" : "s"} late · ${usd(money.lateAmount)}` });
    }
    const flag: Flag = reasons.some((r) => r.flag === "red") ? "red" : reasons.length ? "yellow" : "green";
    const pm = change(metrics, c.id, "overall", "pipeline_value", now).now;
    return { c, flag, reasons, work, started, g, money, renews: k.renews, daysToRenewal: k.daysToRenewal, plan, pipelineMonth: pm };
  }).sort((a, b) => FLAG_RANK[a.flag] - FLAG_RANK[b.flag] || b.reasons.length - a.reasons.length || a.c.name.localeCompare(b.c.name)), [clients, items, services, metrics, charges, plans, overview, now, today]);

  const shownRows = rows.filter((r) => (filter === "all" || (filter === "attention" ? r.flag !== "green" : r.c.steps.includes(Number(filter)))) && (!q.trim() || r.c.name.toLowerCase().includes(q.trim().toLowerCase())));
  const all = rollup(items);
  const name = (id: string) => clients?.find((c) => c.id === id)?.name || "Client";
  const sumMetric = (mods: string[], metric: string, p: string) => metrics.filter((m) => mods.includes(m.module) && m.metric === metric && m.period === p).reduce((n, m) => n + m.value, 0);
  const gCount = (s: string) => rows.filter((r) => r.g.state === s).length;

  if (!embedded && (view === "clients" || view === "activations" || view === "vault")) {
    return <Navigate to={view === "clients" ? "/admin/won-clients/health" : view === "vault" ? "/admin/growth-advisor/compliance/approvals" : "/admin/growth-advisor/today"} replace />;
  }

  return (
    <div className="space-y-5">
      {!embedded && <>
      {/* Dec 18 2026: my to-do reminders that are due, at the very top */}
      <TodoReminderBanner />
      {/* Dec 18 2026: commission held for review before Stripe charges it */}
      <CommissionReview />
      {/* Dec 26 2026: firms' app look notes from Activation Meeting (4), waiting for NewLight to apply */}
      {!getAccountScope() && <FirmSetupBoard />}
      {!getAccountScope() && <LookNotes />}
      {/* header actions */}
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-white/60">Every client's services in one place. Do the work in <b className="text-white/80">Outreach</b>; track it here.</p>
        <button onClick={() => navigate("/admin/firm-activation")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"><Rocket className="h-3.5 w-3.5" />Activate a firm · Activation Meeting (4)</button>
        <Link to="/admin/clients" className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/5">Client Accounts</Link>
        <button onClick={load} title="Refresh" className="rounded-lg p-1.5 text-white/40 hover:text-white"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></button>
      </div>
      {err && <p className="text-sm text-red-300">{err}</p>}

      {/* the hub's tabs (Dec 17 2026): Today is the daily hub; Services opens each module's overview */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
        {VIEW_GROUPS.map((grp, gi) => (<div key={grp.g} className="flex flex-wrap items-center gap-1">
          {gi > 0 && <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />}
          <span className="hidden px-1 text-[9px] font-bold uppercase tracking-wider text-white/30 lg:block">{grp.g}</span>
          {grp.views.map((v) => (
          <button key={v.k} onClick={() => go(v.k)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${view === v.k ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.2)]" : "text-white/55 hover:text-white"}`}>
            <v.I className="h-3.5 w-3.5" />{v.l}{v.k === "today" && (all.late + all.waiting) > 0 ? <span className="ml-1.5 rounded-full bg-amber-400/20 px-1.5 text-[10px] text-amber-200">{all.late + all.waiting}</span> : null}
            {v.k === "activations" && (queue?.length || 0) > 0 ? <span className="ml-1.5 rounded-full bg-emerald-400/20 px-1.5 text-[10px] text-emerald-200">{queue!.length}</span> : null}
          </button>
          ))}
        </div>))}
      </div>
      </>}

      {/* numbers */}
      {(view === "clients" || view === "services") && <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {[
          { l: "Live clients", v: clients ? clients.length : "…", s: `${rows.filter((r) => r.c.steps.includes(1)).length} Step One · ${rows.filter((r) => r.c.steps.includes(2)).length} Step Two`, I: Building2 },
          { l: "Ready for Activation Meeting (4)", v: queue ? queue.length : "…", s: "paid & signed, not live", I: Rocket, warn: (queue?.length || 0) > 0 },
          { l: "Work late", v: all.late, s: `${all.open} open`, I: AlertTriangle, warn: all.late > 0 },
          { l: "Due this week", v: all.dueSoon, s: `${all.doneMonth} done this month`, I: Clock },
          { l: "Waiting on clients", v: all.waiting, s: all.waitingOld ? `${all.waitingOld} over a week` : "approvals", I: Send, warn: all.waitingOld > 0 },
          { l: "Needs attention", v: rows.filter((r) => r.flag === "red").length, s: `${rows.filter((r) => r.flag === "yellow").length} to watch`, I: Gauge, warn: rows.some((r) => r.flag === "red") },
          { l: "90-day return", v: `${gCount("hit")} hit`, s: `${gCount("on_track")} on track · ${gCount("behind") + gCount("past_90")} behind`, I: Sparkles, warn: gCount("behind") + gCount("past_90") > 0 },
        ].map((k) => (
          <div key={k.l} className={`${card} p-3.5`}>
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50"><k.I className="h-3 w-3" />{k.l}</p>
            <p className={`mt-1 text-xl font-bold ${k.warn ? "text-amber-300" : "text-white"}`}>{k.v}</p>
            <p className="text-[10.5px] leading-tight text-white/45">{k.s}</p>
          </div>
        ))}
      </div>}

      {view === "today" && <TodayHub rows={rows} items={items} queue={queue} golive={golive} plans={plans} today={today} userId={user?.id} name={name}
        onItem={setItem} onActivate={(id) => navigate(`/admin/firm-activation/${id}`)} onOpenView={go}
        range={range}
        middle={<div className="space-y-3">
          {/* Dec 18 2026: one time picker drives meetings, done counts, my to-do list (one day = checklist, longer = schedule) and client tasks */}
          <RangePicker value={range} onChange={setRange} today={pacificDay(new Date())} />
          <p className="text-xs font-bold uppercase tracking-wider text-white/60">Needs attention · my day</p>
          {/* Dec 18 2026 (Niko): one place for the day. Left: what needs fixing (automatic checks, then content and client
              issues & approvals). Right: my meetings, then my own to-do list (it replaced the sidebar page and the old
              "Today's service tasks" box: admins can open or add to anyone's list). */}
          <ServiceDashboard hideServiceCards range={range}
            underPriority={<IssuesQueue clientIds={rows.map((r) => r.c.id)} name={name} onOpenView={go} />}
            tasksSlot={<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[hsl(152,70%,60%)]"><ListTodo className="h-3.5 w-3.5" />My to-do list</p><HealthCheckTodo /><TodoBoard compact range={range} /></div>} />
        </div>} />}

      {/* Compliance (Dec 17 2026): the guide, the checker, banned terms, disclosures and the compliance log. */}
      {/* Monthly client reports (Dec 17 2026): real data, print/PDF, copy as email. */}
      {view === "reports" && <WeeklyReviews clients={(clients || []).map((c) => ({ id: c.id, name: c.name }))} />}
      {view === "reports" && <MonthlyReport clients={(clients || []).filter((c) => c.services.length > 0).map((c) => ({ id: c.id, name: c.name, services: c.services, guaranteeStart: c.guaranteeStart, initialFee: c.initialFee }))} />}
      {/* Content Vault (Dec 17 2026): every client's content through compliance → firm → final approval. */}
      {view === "compliance" && !getAccountScope() && <FirmComplianceBoard />}
      {view === "compliance" && <ComplianceGuide defaultTab={slug || "approvals"} key={slug || "approvals"} approvals={<ContentVault />} />}

      {/* activations */}
      {view === "activations" && <div className={`${card} p-4`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><Rocket className="h-3.5 w-3.5 text-emerald-300" />Activations · Activation Meeting (4)</p>
          <span className="text-[11px] text-white/40">Paid and signed → activation meeting → live</span>
          <Link to="/admin/clients" className="ml-auto text-[11px] text-white/50 hover:text-white">{demos.total} prospect demo{demos.total === 1 ? "" : "s"}{demos.ready ? ` · ${demos.ready} paid` : ""} →</Link>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-white/55">Ready for Activation Meeting (4)</p>
            {queue === null ? <p className="text-xs text-white/40">Loading…</p> : queue.length === 0 ? <ExampleRows note="Nobody waiting. A client shows here once they finish Pay & Sign:" rows={[{ primary: "Cedar Point Wealth · Growth", secondary: "Paid & signed · Activation Meeting (4) to book", meta: "Ready" }]} /> : (
              <div className="space-y-1.5">{queue.map((x) => (
                <div key={x.clientId} className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.05] px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{x.name}<span className="text-[11px] text-white/45"> · {PKG[x.pkg || ""] || x.pkg || "—"}{x.paidAt ? ` · paid ${short(x.paidAt)}` : ""}{x.demo ? " · demo built" : ""}</span></span>
                  <button onClick={() => navigate(`/admin/firm-activation/${x.clientId}`)} className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700">Run Activation Meeting (4)</button>
                </div>
              ))}</div>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-white/55">Activation meetings (run sheets)</p>
            {golive.length === 0 ? <ExampleRows note="No activation meetings yet. Each one shows its go-live checklist:" rows={[{ primary: "Cedar Point Wealth", secondary: "Go-live checklist 6 / 9", meta: "In progress" }]} /> : (
              <div className="space-y-1.5">{golive.slice(0, 6).map((x) => (
                <div key={x.client_id} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2">
                  <ClipboardCheck className={`h-3.5 w-3.5 ${x.finished ? "text-emerald-300" : "text-amber-300"}`} />
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{x.name}<span className="text-[11px] text-white/45"> · {x.finished ? "finished" : `${x.ticked} steps ticked · in progress`} · {short(x.updated_at)}</span></span>
                  <button onClick={() => navigate(`/admin/firm-activation/${x.client_id}`)} className="rounded-md border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/5">Open</button>
                </div>
              ))}</div>
            )}
          </div>
        </div>
      </div>}

      {/* client monitor */}
      {view === "clients" && <div className={`${card} p-4`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><Gauge className="h-3.5 w-3.5 text-sky-300" />Client monitor</p>
          {([["all", `All · ${rows.length}`], ["attention", `Needs attention · ${rows.filter((r) => r.flag !== "green").length}`], ["1", "Step One"], ["2", "Step Two"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${filter === k ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/55 hover:text-white"}`}>{l}</button>
          ))}
          <div className="relative ml-auto"><Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients" className="w-44 rounded-lg border border-white/10 bg-white/[0.03] py-1.5 pl-7 pr-2 text-xs text-white outline-none" /></div>
        </div>
        {!clients ? <p className="text-xs text-white/40">Loading…</p> : rows.length === 0 ? (
          <ExampleRows note="No live clients on Step One or Step Two yet. They show here once Activation Meeting (4) activates them:" rows={[{ primary: "Cedar Point Wealth · Growth", secondary: "6/8 services running · 4 open tasks · pipeline $42,000", meta: "Green" }, { primary: "Summit Shield Insurance · Growth", secondary: "3/8 running · 1 late · waiting on client approval", meta: "Yellow" }]} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-sm">
              <thead><tr className="text-left text-[10.5px] uppercase tracking-wider text-white/45">
                <th className="py-2 pr-3 font-semibold">Client</th><th className="py-2 pr-3 font-semibold">Services</th><th className="py-2 pr-3 font-semibold">Work</th>
                <th className="py-2 pr-3 font-semibold">Pipeline · {new Date().toLocaleDateString("en-US", { month: "short" })}</th><th className="py-2 pr-3 font-semibold">90-day return</th>
                <th className="py-2 pr-3 font-semibold">Payments</th><th className="py-2 pr-3 font-semibold">Contract</th><th />
              </tr></thead>
              <tbody>
                {shownRows.map((r) => (
                  <ClientRow key={r.c.id} r={r} open={openRow === r.c.id} onToggle={() => setOpenRow(openRow === r.c.id ? null : r.c.id)}
                    items={items.filter((i) => i.client_id === r.c.id)} metrics={metrics} services={services} now={now} today={today} userId={user?.id}
                    onItem={setItem} onSaved={load} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>}

      {view === "services" && slug && clients && (
        <ModuleOverview slug={slug} rows={rows.map((r) => ({ id: r.c.id, name: r.c.name, flag: r.flag, eligible: r.c.services.includes(slug as any) }))}
          services={services} items={items} metrics={metrics} now={now} today={today} onItem={setItem} onBack={() => go("services")} />
      )}

      {/* services */}
      {view === "services" && !slug && <div className="space-y-3">
        {(["Step One", "Step Two"] as const).map((step) => (
          <div key={step}>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">{step === "Step One" ? "Step One · Get Found" : "Step Two · Fill the Calendar"}</p>
            <div className={`grid gap-3 sm:grid-cols-2 ${step === "Step One" ? "xl:grid-cols-5" : "xl:grid-cols-3"}`}>
              {OUTREACH_MODULES.filter((m) => m.step === step).map((m) => {
                const elig = rows.filter((r) => r.c.services.includes(m.slug as any));
                const on = services.filter((s) => s.module === m.slug && elig.some((r) => r.c.id === s.client_id));
                const rr = rollup(items.filter((i) => i.module === m.slug));
                const hm = headlineMetric(m.slug)!;
                const tot = (p: string) => metrics.filter((x) => x.module === m.slug && x.metric === hm.k && x.period === p).reduce((n, x) => n + x.value, 0);
                return (
                  <Link key={m.slug} to={`/admin/growth-advisor/services/${m.slug}`} className={`${card} block p-3.5 transition-colors hover:bg-white/[0.06]`}>
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: `hsl(${m.hue},90%,70%)` }}><m.icon className="h-3.5 w-3.5" />{m.title}</p>
                    <p className="mt-1.5 text-lg font-bold text-white">{fmt(tot(now), hm.unit)} <span className="text-[11px] font-normal text-white/45">{hm.l.toLowerCase()}</span></p>
                    <p className="text-[11px] text-white/45">last month {fmt(tot(prevMonth(now)), hm.unit)}</p>
                    <p className="mt-2 text-[11px] text-white/60">{on.length}/{elig.length} clients · {rr.open} open{rr.late ? <span className="text-red-300"> · {rr.late} late</span> : ""}{rr.waiting ? <span className="text-sky-200"> · {rr.waiting} waiting</span> : ""}</p>
                    {elig.length > on.length && <p className="text-[11px] text-amber-300">{elig.length - on.length} not started</p>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>}

      {/* results this month */}
      {view === "results" && <div className={`${card} p-4`}>
        <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><CalendarCheck className="h-3.5 w-3.5 text-emerald-300" />Results · {monthLabel(now)}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { l: "Leads (Step One)", mods: ["website", "seo", "social-media"], k: "leads", unit: "n" as const },
            { l: "Meetings booked (Step Two)", mods: ["ads", "funnels"], k: "booked", unit: "n" as const },
            { l: "Showed up", mods: ["funnels"], k: "showed", unit: "n" as const },
            { l: "Ad spend", mods: ["ads"], k: "spend", unit: "$" as const },
            { l: "Pipeline generated", mods: ["overall"], k: "pipeline_value", unit: "$" as const },
          ].map((x) => {
            const a = sumMetric(x.mods, x.k, now), b = sumMetric(x.mods, x.k, prevMonth(now));
            return (
              <div key={x.l} className="rounded-xl border border-white/10 p-3">
                <p className="text-[11px] text-white/55">{x.l}</p>
                <p className="text-xl font-bold text-white">{fmt(a, x.unit)}</p>
                <p className={`text-[11px] ${a >= b ? "text-emerald-300" : "text-red-300"}`}>{b ? `${a >= b ? "▲" : "▼"} from ${fmt(b, x.unit)} last month` : <span className="text-white/40">no numbers last month</span>}</p>
              </div>
            );
          })}
        </div>
        {(() => { const sp = sumMetric(["ads"], "spend", now), bk = sumMetric(["ads", "funnels"], "booked", now); return sp && bk ? <p className="mt-2 text-xs text-white/55">Cost per booked meeting this month: <b className="text-white">{usd(sp / bk)}</b></p> : null; })()}
      </div>}


      {/* Dec 26 2026: ad spend by campaign for any month, quarter or year (live once Google / Meta is connected). */}
      {view === "results" && (getAccountScope() ? <AdSpendPanel fixedClientId={getAccountScope()!.clientId} canEdit={false} /> : <AdSpendPanel clients={(clients || []).map((c) => ({ id: c.id, name: c.name }))} />)}

      <WorkItemSheet item={item} clientName={item ? name(item.client_id) : undefined} open={!!item} onClose={() => setItem(null)} onChanged={load} />
    </div>
  );
}

function ClientRow({ r, open, onToggle, items, metrics, services, now, today, userId, onItem, onSaved }: {
  r: Row; open: boolean; onToggle: () => void; items: WorkItem[]; metrics: MetricRow[]; services: SvcService[]; now: string; today: string;
  userId?: string; onItem: (i: WorkItem) => void; onSaved: () => void;
}) {
  const navigate = useNavigate();
  const { c } = r;
  const [plan, setPlan] = useState<SvcPlan>(r.plan || { client_id: c.id, goal: c.kpi, goal_metric: null, goal_target: null, next_checkin: null, notes: null });
  const [pipe, setPipe] = useState(r.pipelineMonth == null ? "" : String(r.pipelineMonth));
  useEffect(() => { setPlan(r.plan || { client_id: c.id, goal: c.kpi, goal_metric: null, goal_target: null, next_checkin: null, notes: null }); }, [r.plan, c.id, c.kpi]);
  const openFirm = () => { try { sessionStorage.setItem("nl-firm-last", c.id); } catch { /* storage off */ } navigate(c.firm ? "/firm" : `/admin/won-clients/${c.id}`); };
  const pct = Math.min(100, r.g.pct);

  return (
    <>
      <tr onClick={onToggle} className="cursor-pointer border-t border-white/[0.06] align-top hover:bg-white/[0.025]">
        <td className="py-2.5 pr-3">
          <div className="flex items-start gap-2"><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[r.flag]}`} />
            <div><p className="font-semibold text-white">{c.name}{c.services.length === 0 && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/70">Command Center only</span>}</p><p className="text-[11px] text-white/45">{PKG[c.package || ""] || "—"} · {c.services.length ? `Step ${c.steps.filter((s) => s < 3).join(" + ")}${c.steps.includes(3) ? " + 3" : ""}` : "Step 3"}</p>
              {r.reasons[0] && <p className={`text-[11px] ${r.reasons[0].flag === "red" ? "text-red-300" : "text-amber-200"}`}>{r.reasons[0].text}{r.reasons.length > 1 ? ` +${r.reasons.length - 1}` : ""}</p>}</div></div>
        </td>
        <td className="py-2.5 pr-3 text-[12px] text-white/70">{r.started.length}/{c.services.length} running</td>
        <td className="py-2.5 pr-3 text-[12px]"><span className="text-white/70">{r.work.open} open</span>{r.work.late ? <span className="text-red-300"> · {r.work.late} late</span> : ""}{r.work.waiting ? <span className="text-sky-200"> · {r.work.waiting} with client</span> : ""}</td>
        <td className="py-2.5 pr-3 text-[12px] text-white">{usd(r.pipelineMonth)}{r.plan?.next_checkin ? <p className="text-[11px] text-white/45">check-in {short(r.plan.next_checkin)}</p> : null}</td>
        <td className="py-2.5 pr-3">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${r.g.state === "hit" ? "bg-emerald-400" : r.g.state === "behind" || r.g.state === "past_90" ? "bg-amber-400" : "bg-sky-400"}`} style={{ width: `${pct}%` }} /></div>
          <p className={`mt-1 text-[11px] ${G_TONE[r.g.state]}`}>{r.g.state === "not_started" ? r.g.label : `${usd(r.g.generated)} of ${usd(r.g.target)} · day ${r.g.day}`}</p>
        </td>
        <td className="py-2.5 pr-3 text-[12px]">{r.money.lateCount ? <span className="text-red-300">{r.money.lateCount} late · {usd(r.money.lateAmount)}</span> : r.money.next ? <span className="text-white/70">{usd(r.money.next.amount)} on {short(r.money.next.due_date)}</span> : <span className="text-white/40">—</span>}</td>
        <td className="py-2.5 pr-3 text-[12px] text-white/70">{r.renews ? <>renews {short(r.renews)}{r.daysToRenewal != null && r.daysToRenewal <= 60 ? <span className="text-amber-200"> · {r.daysToRenewal}d</span> : ""}</> : "—"}</td>
        <td className="py-2.5"><ChevronDown className={`h-4 w-4 text-white/40 transition-transform ${open ? "rotate-180" : ""}`} /></td>
      </tr>
      {open && (
        <tr className="bg-white/[0.02]"><td colSpan={8} className="p-3">
          <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-3">
              {r.reasons.length > 0 && (
                <div className="rounded-xl border border-white/10 p-3">
                  <p className="mb-1 text-[11px] font-semibold text-white/55">Why it's flagged</p>
                  {r.reasons.map((x) => <p key={x.text} className={`text-[12px] ${x.flag === "red" ? "text-red-300" : "text-amber-200"}`}>• {x.text}</p>)}
                </div>
              )}
              <div className="rounded-xl border border-white/10 p-3">
                <p className="mb-2 text-[11px] font-semibold text-white/55">Services</p>
                <table className="w-full text-[12px]"><tbody>
                  {c.services.map((s) => {
                    const svc = services.find((x) => x.client_id === c.id && x.module === s);
                    const mine = items.filter((i) => i.module === s);
                    const rr = rollup(mine);
                    const hm = headlineMetric(s)!;
                    const ch = change(metrics, c.id, s, hm.k, now);
                    const prev = change(metrics, c.id, s, hm.k, prevMonth(now));
                    return (
                      <tr key={s} className="border-t border-white/[0.05]">
                        <td className="py-1.5 pr-2 font-semibold text-white">{moduleTitle(s)}</td>
                        <td className="py-1.5 pr-2 text-white/60">{svc ? (svc.paused ? "paused" : moduleStages(s)[currentStage(mine, 4)]) : <span className="text-amber-300">not started</span>}</td>
                        <td className="py-1.5 pr-2 text-white/60">{rr.open} open{rr.late ? <span className="text-red-300"> · {rr.late} late</span> : ""}{rr.waiting ? <span className="text-sky-200"> · {rr.waiting} with client</span> : ""}</td>
                        <td className="py-1.5 pr-2 text-white/70">{hm.l}: <b className="text-white">{fmt(ch.now ?? prev.now, hm.unit)}</b>{ch.now == null && prev.now != null ? <span className="text-white/40"> (last month)</span> : ""}</td>
                        <td className="py-1.5 text-right"><Link to={`/admin/outreach/${s}`} className="inline-flex items-center gap-0.5 text-[11px] text-sky-300 hover:underline">Work it<ArrowUpRight className="h-3 w-3" /></Link></td>
                      </tr>
                    );
                  })}
                </tbody></table>
              </div>
              {items.filter((i) => i.status !== "done").length > 0 && (
                <div className="rounded-xl border border-white/10 p-3">
                  <p className="mb-1 text-[11px] font-semibold text-white/55">Next up</p>
                  {items.filter((i) => i.status !== "done").slice(0, 6).map((i) => (
                    <button key={i.id} onClick={() => onItem(i)} className="flex w-full gap-2 py-1 text-left text-[12px] hover:bg-white/[0.03]">
                      <span className={`w-14 shrink-0 ${isLate(i, today) ? "text-red-300" : "text-white/45"}`}>{short(i.due_on)}</span>
                      <span className="flex-1 truncate text-white/85">{i.title}</span><span className="text-white/40">{moduleTitle(i.module)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 p-3">
                <p className="mb-2 text-[11px] font-semibold text-white/55">Goal and check-in</p>
                <textarea rows={2} value={plan.goal || ""} onChange={(e) => setPlan({ ...plan, goal: e.target.value })} placeholder="Their goal (from Onboarding Prep (2) and the activation meeting)" className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-white outline-none" />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="text-[10.5px] text-white/45">Goal number (e.g. meetings a month)<input inputMode="decimal" value={plan.goal_target ?? ""} onChange={(e) => setPlan({ ...plan, goal_target: e.target.value === "" ? null : Number(e.target.value.replace(/[^0-9.]/g, "")) })} className="mt-0.5 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[12px] text-white outline-none" /></label>
                  <label className="text-[10.5px] text-white/45">Next check-in<input type="date" value={plan.next_checkin || ""} onChange={(e) => setPlan({ ...plan, next_checkin: e.target.value || null })} className="mt-0.5 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[12px] text-white outline-none" /></label>
                </div>
                <textarea rows={2} value={plan.notes || ""} onChange={(e) => setPlan({ ...plan, notes: e.target.value })} placeholder="Notes" className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-white outline-none" />
                <button onClick={async () => { try { await savePlan(plan, userId); toast.success("Saved"); onSaved(); } catch (e: any) { toast.error(e?.message || "Couldn't save"); } }} className="mt-2 rounded-lg bg-[hsl(211,96%,55%)] px-3 py-1.5 text-[11px] font-semibold text-white">Save goal</button>
              </div>
              <div className="rounded-xl border border-white/10 p-3">
                <p className="text-[11px] font-semibold text-white/55">90-day return</p>
                <p className={`text-[12px] ${G_TONE[r.g.state]}`}>{r.g.label}</p>
                <p className="mt-1 text-[11px] text-white/45">Initial investment {usd(c.initialFee)} · started {short(c.guaranteeStart)}</p>
                <label className="mt-2 block text-[10.5px] text-white/45">Pipeline generated in {monthLabel(now)} ($)
                  <div className="mt-0.5 flex gap-2"><input inputMode="decimal" value={pipe} onChange={(e) => setPipe(e.target.value.replace(/[^0-9.]/g, ""))} className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[12px] text-white outline-none" />
                    <button onClick={async () => { try { await saveMetric(c.id, "overall", "pipeline_value", now, pipe === "" ? null : Number(pipe), userId); toast.success("Saved"); onSaved(); } catch (e: any) { toast.error(e?.message || "Couldn't save"); } }} className="rounded-lg border border-white/15 px-2.5 text-[11px] font-semibold text-white/80">Save</button></div></label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={openFirm} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white/80 hover:bg-white/5">{c.firm ? "Open their account" : "Open client file"}<ArrowUpRight className="h-3 w-3" /></button>
                <Link to={`/admin/firm-activation/${c.id}`} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white/80 hover:bg-white/5">Activation Meeting (4) & run sheet</Link>
              </div>
            </div>
          </div>
          {/* Dec 18 2026: deliverables, Content Vault, check-ins, billing & guarantee for this client. */}
          <ClientExtras clientId={c.id} dealId={c.dealId} services={c.services} userId={userId} />
        </td></tr>
      )}
    </>
  );
}
