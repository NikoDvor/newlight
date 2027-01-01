import { TeamContact } from "@/components/firm/TeamContact";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CalendarClock, CheckCheck, ClipboardCheck, Eye, Gauge, LayoutDashboard, PencilLine, Send, ShieldCheck, Sparkles, Target, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { ExampleRows } from "@/components/ui/ExampleRows";
import { ContentVault } from "@/components/service/ContentVault";
import { MonthlyReport } from "@/components/service/MonthlyReport";
import { WeeklyReviews } from "@/components/service/WeeklyReviews";
import { ContributionSection } from "@/components/insights/ContributionSection";
import { ComplianceGuide } from "@/components/compliance/ComplianceGuide";
import { OUTREACH_MODULES } from "@/lib/outreachModules";
import { awaitingClient, guarantee, isLate, isOpen, modulesForSteps, moduleTitle, todayISO, type WorkItem } from "@/lib/serviceOps";
import { CONTENT_KINDS, DELIVERABLE_KINDS, STAGES, contentText, deliverableProgress, stageOf, type Deliverable } from "@/lib/contentVault";

/**
 * AI Growth Advisor inside a firm account (Dec 18 2026, Niko): the same service view NewLight's team works from,
 * for this firm only (no all-accounts overview). Overview (their services, work, what's waiting on them,
 * deliverables, Content Vault, check-ins, 90-day return), Services, Reports, Content Vault, Compliance.
 * Edit vs view only comes from the per-service access NewLight sets (svc_client_services.client_access).
 */
const db = supabase as any;
const card = "rounded-2xl border border-white/10 bg-white/[0.04]";
type View = "overview" | "services" | "reports" | "vault" | "compliance";
const VIEWS: { k: View; l: string; I: any }[] = [
  { k: "overview", l: "Overview", I: LayoutDashboard }, { k: "services", l: "Services", I: Gauge },
  { k: "reports", l: "Reports", I: ClipboardCheck }, { k: "compliance", l: "Compliance & approvals", I: AlertTriangle },
];
const usd = (n: number | null | undefined) => (n == null ? "—" : `$${Math.round(n).toLocaleString("en-US")}`);
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function FirmGrowthAdvisor() {
  const scope = getAccountScope();
  const { view: v } = useParams();
  // Dec 18 2026: the Content Vault is the first tab of Compliance; old /vault links land there.
  const view = (v === "vault" ? "compliance" : VIEWS.some((x) => x.k === v) ? v : "overview") as View;
  const navigate = useNavigate();
  const clientId = scope?.clientId || "";
  const [isStaffViewer, setIsStaffViewer] = useState(false);
  useEffect(() => { (supabase as any).rpc("is_nl_staff_me").then(({ data }: any) => setIsStaffViewer(!!data), () => setIsStaffViewer(false)); }, []);
  const [steps, setSteps] = useState<number[]>([]);
  const [svc, setSvc] = useState<{ module: string; client_access: string; started_on: string | null; paused: boolean }[] | null>(null);
  const [work, setWork] = useState<WorkItem[]>([]);
  const [targets, setTargets] = useState<Deliverable[]>([]);
  const [vault, setVault] = useState<{ module: string; kind: string; meta: any; status: string; text: string; title: string }[]>([]);
  const [deal, setDeal] = useState<any>(null);
  const [pipeline, setPipeline] = useState(0);
  const [checkins, setCheckins] = useState<any[]>([]);

  const load = useCallback(async () => {
    if (!clientId) return;
    const [cl, sv, wk, pl, rs, as, dl, mt, ci] = await Promise.all([
      db.from("clients").select("active_steps").eq("id", clientId).maybeSingle(),
      db.from("svc_client_services").select("module, client_access, started_on, paused").eq("client_id", clientId),
      db.from("svc_work_items").select("*").eq("client_id", clientId).limit(1000),
      db.from("svc_client_plan").select("deliverables").eq("client_id", clientId).maybeSingle(),
      db.from("svc_records").select("module, kind, title, status, data").eq("client_id", clientId).in("kind", CONTENT_KINDS).neq("status", "archived").limit(1000),
      db.from("svc_assets").select("module, kind, name, status, note, meta").eq("client_id", clientId).neq("status", "archived").is("parent_id", null).limit(1000),
      db.from("crm_deals").select("initial_fee, guarantee_started_at, fully_activated_at, package").eq("provisioned_client_id", clientId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("svc_metrics").select("value, period").eq("client_id", clientId).eq("module", "overall").eq("metric", "pipeline_value"),
      db.rpc("firm_my_checkins", { p_client_id: clientId }),
    ]);
    setSteps(((cl.data?.active_steps || []) as any[]).map(Number));
    setSvc(sv.data || []); setWork(wk.data || []);
    setTargets(Array.isArray(pl.data?.deliverables) ? pl.data.deliverables : []);
    setVault([
      ...((rs.data || []) as any[]).map((r) => ({ module: r.module, kind: r.kind, title: r.title, meta: r.data || {}, status: r.status, text: contentText({ title: r.title, data: r.data }) })),
      ...((as.data || []) as any[]).map((a) => ({ module: a.module, kind: a.kind, title: a.name, meta: a.meta || {}, status: a.status, text: contentText({ title: a.name, data: { caption: a.meta?.caption, copy: a.meta?.copy, alt: a.meta?.alt }, note: a.note }) })),
    ]);
    setDeal(dl.data || null);
    const start = dl.data?.guarantee_started_at || dl.data?.fully_activated_at || null;
    setPipeline(((mt.data || []) as any[]).filter((m) => !start || `${m.period}-31` >= String(start).slice(0, 10)).reduce((n, m) => n + Number(m.value || 0), 0));
    setCheckins(ci.error ? [] : (ci.data || []));
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  const mods = useMemo(() => modulesForSteps(steps), [steps]);
  const today = todayISO();
  const month = new Date().toISOString().slice(0, 7);
  const open = work.filter(isOpen), late = work.filter((i) => isLate(i, today)), waiting = work.filter(awaitingClient);
  const vaultWaiting = vault.filter((i) => stageOf(i) === "checked" && i.status === "in_review");
  const progress = deliverableProgress(targets, vault, month);
  const counts = STAGES.map((s) => ({ ...s, n: vault.filter((i) => stageOf(i) === s.k).length }));
  const g = guarantee({ startedAt: deal?.guarantee_started_at || deal?.fully_activated_at || null, target: deal?.initial_fee != null ? Number(deal.initial_fee) : null, generated: pipeline });
  const edit = (svc || []).some((s) => s.client_access === "collaborate");
  const base = "/firm/growth";

  if (!scope) return <p className="text-sm text-white/50">Open a firm account to see its AI Growth Advisor.</p>;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <NewLightHero title="AI Growth Advisor" subtitle="Your services, the work in progress, what's waiting on you and the results, kept up to date by NewLight.">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-xs text-white/70">{edit ? <><PencilLine className="h-3.5 w-3.5" />You can edit</> : <><Eye className="h-3.5 w-3.5" />View and approve</>}</span>
      </NewLightHero>

      <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
        {VIEWS.map((x) => (
          <button key={x.k} type="button" onClick={() => navigate(x.k === "overview" ? base : `${base}/${x.k}`)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${view === x.k ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.2)]" : "text-white/55 hover:text-white"}`}>
            <x.I className="h-3.5 w-3.5" />{x.l}{x.k === "compliance" && vaultWaiting.length ? <span className="ml-1 rounded-full bg-violet-400/20 px-1.5 text-[10px] text-violet-200">{vaultWaiting.length}</span> : null}
          </button>
        ))}
      </div>

      {/* Dec 18 2026: Growth-only firms open here, not AI Insights, so they see what NewLight brought them here too. */}
      {view === "overview" && getAccountScope() && <TeamContact clientId={getAccountScope()!.clientId} />}
      {view === "overview" && <ContributionSection />}
      {view === "overview" && <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            { l: "Services running", v: svc ? `${svc.filter((s) => !s.paused).length}/${mods.length}` : "…", s: mods.length ? `Step ${steps.filter((x) => x < 3).join(" + ")}` : "no growth steps" },
            { l: "Work in progress", v: open.length, s: `${work.filter((i) => i.status === "done" && String(i.done_at || "").slice(0, 7) === month).length} done this month` },
            { l: "Waiting on you", v: waiting.length + vaultWaiting.length, s: "approvals", warn: waiting.length + vaultWaiting.length > 0 },
            { l: "Late", v: late.length, s: "past due", warn: late.length > 0 },
            { l: "Deliverables", v: progress.length ? `${progress.reduce((n, p) => n + Math.min(p.done, p.per_month), 0)}/${progress.reduce((n, p) => n + p.per_month, 0)}` : "—", s: "this month" },
            { l: "90-day return", v: g.state === "not_started" ? "—" : `${g.pct}%`, s: g.state === "not_started" ? g.label : `${usd(g.generated)} of ${usd(g.target)} · day ${g.day}` },
          ].map((k) => (
            <div key={k.l} className={`${card} p-3.5`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">{k.l}</p>
              <p className={`mt-1 text-xl font-bold ${(k as any).warn ? "text-amber-300" : "text-white"}`}>{k.v}</p>
              <p className="text-[10.5px] text-white/45">{k.s}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className={`${card} p-4 lg:col-span-2`}>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">Waiting on you</p>
            {waiting.length + vaultWaiting.length === 0
              ? <ExampleRows note="Nothing waiting on you. Work NewLight sends for your approval shows here:" rows={[{ primary: "December LinkedIn posts (4)", secondary: "Social Media · approve or ask for changes", meta: "Review" }]} />
              : <>
                {vaultWaiting.map((i, n) => <button key={`v${n}`} type="button" onClick={() => navigate(`${base}/compliance`)} className="flex w-full items-center gap-2 border-t border-white/[0.06] py-2 text-left hover:bg-white/[0.03]"><CheckCheck className="h-3.5 w-3.5 text-sky-300" /><span className="flex-1 truncate text-[13px] text-white">{i.title}</span><span className="text-[11px] text-white/45">{moduleTitle(i.module)} · approve</span></button>)}
                {waiting.map((i) => <Link key={i.id} to={`/firm/outreach/${i.module}`} className="flex w-full items-center gap-2 border-t border-white/[0.06] py-2 hover:bg-white/[0.03]"><ClipboardCheck className="h-3.5 w-3.5 text-amber-300" /><span className="flex-1 truncate text-[13px] text-white">{i.title}</span><span className="text-[11px] text-white/45">{moduleTitle(i.module)} · approve</span></Link>)}
              </>}
            <p className="mt-4 mb-2 text-xs font-bold uppercase tracking-wider text-white/60">In progress</p>
            {open.length === 0 ? <p className="text-[12px] text-white/40">Nothing in progress right now.</p>
              : open.slice(0, 8).map((i) => <div key={i.id} className="flex items-center gap-2 border-t border-white/[0.06] py-1.5 text-[12.5px]"><span className={`w-20 shrink-0 text-[11px] ${isLate(i, today) ? "text-red-300" : "text-white/45"}`}>{i.due_on ? new Date(i.due_on + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—"}</span><span className="flex-1 truncate text-white/85">{i.title}</span><span className="text-[11px] text-white/40">{moduleTitle(i.module)}</span></div>)}
          </div>
          <div className="space-y-4">
            <div className={`${card} p-4`}>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/60"><CalendarClock className="h-3.5 w-3.5" />Next check-ins</p>
              {checkins.length === 0 ? <p className="text-[12px] text-white/40">None booked yet.</p> : checkins.map((c: any) => (
                <div key={c.id} className="flex items-center gap-2 py-1 text-[12.5px] text-white/85">
                  <span className="flex-1">{when(c.starts_at)}</span>
                  {c.zoom_join_url && <a href={c.zoom_join_url} target="_blank" rel="noreferrer" title="Join on Zoom" className="text-sky-300"><Video className="h-3.5 w-3.5" /></a>}
                  {c.reschedule_token && <a href={`/checkin/${c.reschedule_token}`} className="text-[11px] text-sky-300 hover:underline">Move</a>}
                </div>
              ))}
            </div>
            <div className={`${card} p-4`}>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/60"><Target className="h-3.5 w-3.5" />This month's deliverables</p>
              {progress.length === 0 ? <p className="text-[12px] text-white/40">NewLight sets these with you.</p> : progress.map((p, n) => (
                <p key={n} className="flex items-center gap-2 py-0.5 text-[12.5px]"><span className="flex-1 text-white/80">{DELIVERABLE_KINDS.find((k) => k.k === p.kind)?.l || p.kind} <span className="text-white/40">· {moduleTitle(p.module)}</span></span><span className={p.behind ? "text-amber-200" : "text-emerald-300"}>{p.done}/{p.per_month}</span></p>
              ))}
            </div>
            <div className={`${card} p-4`}>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/60"><ShieldCheck className="h-3.5 w-3.5" />Content Vault</p>
              <div className="grid grid-cols-5 gap-1 text-center">
                {counts.map((c) => <button key={c.k} type="button" onClick={() => navigate(`${base}/compliance`)} className="rounded-lg bg-white/[0.03] py-1.5"><p className="text-base font-bold text-white">{c.n}</p><p className="text-[9px] leading-tight text-white/45">{c.l}</p></button>)}
              </div>
            </div>
          </div>
        </div>
      </>}

      {view === "services" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {OUTREACH_MODULES.map((m) => {
            const s = (svc || []).find((x) => x.module === m.slug);
            const included = mods.includes(m.slug as any);
            const w = work.filter((i) => i.module === m.slug);
            return (
              <Link key={m.slug} to={`/firm/outreach/${m.slug}`} className={`${card} block p-4 transition hover:bg-white/[0.07] ${included ? "" : "opacity-45"}`}>
                <p className="flex items-center gap-2 text-sm font-semibold text-white"><m.icon className="h-4 w-4" style={{ color: `hsl(${m.hue},90%,62%)` }} />{m.title}</p>
                <p className="mt-1 text-[11px] text-white/45">{m.step === "Step One" ? "Step One · Get Found" : "Step Two · Fill the Calendar"}</p>
                <p className="mt-3 text-[12px] text-white/75">{!included ? "Not in your plan" : !s ? "Starting soon" : s.paused ? "Paused" : `${w.filter(isOpen).length} in progress · ${w.filter(awaitingClient).length} waiting on you`}</p>
                {s && <p className="mt-1 text-[10.5px] text-white/40">{s.client_access === "collaborate" ? "You can edit" : s.client_access === "approve" ? "You approve" : "View only"}</p>}
              </Link>
            );
          })}
        </div>
      )}

      {view === "reports" && <WeeklyReviews fixedClientId={clientId} clients={[{ id: clientId, name: scope.name }]} canEdit={!!scope.asUserId || isStaffViewer} />}
      {view === "reports" && <MonthlyReport fixedClientId={clientId} clients={[{ id: clientId, name: scope.name, services: mods, guaranteeStart: deal?.guarantee_started_at || deal?.fully_activated_at || null, initialFee: deal?.initial_fee != null ? Number(deal.initial_fee) : null }]} />}
      {view === "compliance" && <ComplianceGuide clientId={clientId} firmType={scope.firmType} defaultTab="approvals" approvals={<ContentVault clientId={clientId} />} />}
      {view === "overview" && <p className="flex items-center gap-1.5 text-[11px] text-white/35"><Sparkles className="h-3 w-3" />Do the work and see the details in each service under Outreach in the sidebar.</p>}
    </div>
  );
}
