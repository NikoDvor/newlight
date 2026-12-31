import { LIVE_STAGES, deadByStage, diedAtLabel, diedAtStage, type LiveStage } from "@/lib/deadStage";
import { leadCallStats, type LeadCallStats } from "@/lib/bdrOutcomes";
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useIsContractor } from "@/hooks/useIsContractor";
import { getAccountScope } from "@/lib/accountScope";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ptMidnight } from "@/lib/pacific";
import { dtf } from "@/lib/intlCache";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlarmClock, ArrowDown, ArrowUp, Bookmark, CalendarClock, Check, CheckSquare, ChevronRight, ClipboardCheck, Clock, Columns3, Copy, EyeOff, Flame, LayoutGrid, ListChecks,
  Loader2, MessageCircleReply, Phone, RefreshCw, Search, Send, Skull, Snowflake, Sun, Table2, Target, Trophy, Users, Video, X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import FormsMenu from "@/components/employee/FormsMenu";
import LeadProfileSheet from "@/components/leadorg/LeadProfileSheet";
import { DEAD_LABELS, REPAIR_LABELS, ago, buildTouches, reviveAfterDays, summarize, type Touch, type TouchSummary } from "@/components/leadorg/touches";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useLiveRefresh, useLiveVersion } from "@/hooks/useLiveRefresh";

/* ───────────────────────── types & constants ───────────────────────── */

type Stage = "cold" | "warm" | "hot" | "won" | "expired" | "dead";
interface Lead {
  id: string; user_id: string; client_id: string | null; front_desk_phone: string | null; website: string | null; notes: string | null; objection_category: string | null; closed_out_reason: string | null;
  business_name: string | null; owner_name: string | null; phone: string | null; owner_direct_phone: string | null;
  email: string | null; city: string | null; state: string | null; niche: string | null; list_name: string | null;
  pipeline_stage: string | null; status: string | null; called: boolean | null; callback_at: string | null;
  crm_deal_id: string | null; created_at: string; updated_at: string; outcome_history: { label: string; timestamp: string }[] | null;
  unattended_since: string | null; estimated_annual_value: number | null; closed_out_at: string | null;
  dead_at?: string | null; dead_stage?: string | null; dead_reason?: string | null; dead_meetings?: number | null;
}
interface Ev {
  id: string; user_id?: string; lead_id: string | null; title: string | null; starts_at: string; ends_at: string | null; meeting_kind: string | null;
  attendance: string | null; source: string | null; zoom_join_url: string | null; zoom_start_url: string | null; is_external: boolean | null;
  reschedule_count?: number | null;
}
interface Deal { id: string; pay_sign_status: string | null; close_prep_completed_at: string | null; initial_fee: number | null; recurring_fee: number | null; billing_cadence: string | null }
interface Task { id: string; title: string; due_date: string | null; related_id: string | null; priority: string | null; assigned_user?: string | null }

const STAGES: { key: Stage; label: string; c: string; icon: any; note: string }[] = [
  { key: "cold", label: "Cold", c: "hsl(210,25%,62%)", icon: Snowflake, note: "Not booked yet" },
  { key: "warm", label: "Warm", c: "hsl(45,100%,55%)", icon: Sun, note: "Discovery Meeting (1) booked" },
  { key: "hot", label: "Hot", c: "hsl(0,85%,60%)", icon: Flame, note: "Onboarding Prep (2) done" },
  { key: "won", label: "Won", c: "hsl(142,72%,50%)", icon: Trophy, note: "Paid & signed" },
  { key: "expired", label: "Expired", c: "hsl(215,12%,55%)", icon: Clock, note: "No Onboarding Prep (2) in 24h" },
  { key: "dead", label: "Dead", c: "hsl(270,15%,58%)", icon: Skull, note: "Lost / closed" },
];
const STAGE = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<Stage, (typeof STAGES)[number]>;
const KIND: Record<string, string> = { discovery: "Discovery", closing: "Closing", onboarding: "Onboarding", check_in: "Check-in" };

const lastOutcomeOf = (l: Lead) => (l.outcome_history || [])[(l.outcome_history || []).length - 1];
/** Why a lead is dead, or null if it isn't. Expired leads are shown in their own column, not as dead. */
const deadReason = (l: Lead): string | null => {
  const lo = lastOutcomeOf(l)?.label || "";
  if (l.dead_at) return l.dead_reason || l.closed_out_reason || lo || "Lost";
  if (l.closed_out_at) return l.closed_out_reason || lo || "Closed out";
  if (l.status === "closed_lost") return lo || "Lost";
  if (DEAD_LABELS.includes(lo.toLowerCase()) || /^lost at /i.test(lo)) return lo;
  return null;
};
const stageOf = (l: Lead): Stage => {
  const s = (l.pipeline_stage || "").toLowerCase();
  if (s === "won" || l.status === "closed_won") return "won";
  if (l.dead_at) return "dead"; // dead overrides Warm/Hot; the stage it died at is kept in dead_stage (src/lib/deadStage.ts)
  if (s === "hot") return "hot";
  if (s === "warm" || l.status === "appointment_booked") return "warm";
  if (s === "expired_no_close_prep") return "expired";
  if (deadReason(l)) return "dead";
  return "cold";
};
const isMeeting = (e: Ev) => !!e.meeting_kind && e.source !== "dialer" && !["cancelled", "rescheduled"].includes(e.attendance || "");
const needsOutcome = (e: Ev, now: number) => isMeeting(e) && new Date(e.starts_at).getTime() < now - 15 * 60_000 && (!e.attendance || e.attendance === "pending");
const dealValue = (d?: Deal) => !d ? 0 : (Number(d.initial_fee) || 0) + (Number(d.recurring_fee) || 0) * (d.billing_cadence === "annual" ? 9 : 12);
const money = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n).toLocaleString()}`;
const fmtWhen = (iso: string) => dtf(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const fmtDay = (iso: string | null) => (iso ? dtf(undefined, { month: "short", day: "numeric" }).format(new Date(iso)) : "—");

/** One clock for the whole page (not one timer per card). */
function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Days : hours : minutes : seconds until (or since) a moment. */
function Countdown({ to, now, size = "md", overdueLabel = "overdue" }: { to: string; now: number; size?: "sm" | "md" | "lg"; overdueLabel?: string }) {
  const diff = new Date(to).getTime() - now;
  const past = diff < 0;
  let s = Math.floor(Math.abs(diff) / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const tone = past ? "hsl(0,85%,65%)" : diff < 15 * 60_000 ? "hsl(0,85%,65%)" : diff < 3600_000 ? "hsl(38,95%,60%)" : diff < 86400_000 ? "hsl(197,100%,68%)" : "hsl(210,30%,80%)";
  const cell = size === "lg" ? "min-w-[44px] text-xl" : size === "md" ? "min-w-[34px] text-[15px]" : "min-w-[26px] text-[12px]";
  const parts: [number, string][] = [[d, "d"], [h, "h"], [m, "m"], [s, "s"]];
  return (
    <span className="inline-flex flex-col items-start" aria-label={`${past ? overdueLabel : "in"} ${d} days ${h} hours ${m} minutes`}>
      <span className="inline-flex items-center gap-1 tabular-nums" style={{ color: tone }}>
        {past && <span className="mr-0.5 text-[10px] font-bold uppercase tracking-wider">{overdueLabel}</span>}
        {parts.map(([v, u]) => (
          <span key={u} className={`${cell} rounded-md border border-white/10 bg-black/25 px-1 py-0.5 text-center font-bold leading-none`}>
            {String(v).padStart(2, "0")}<span className="ml-0.5 text-[0.6em] font-semibold opacity-60">{u}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

const box = "rounded-xl border border-white/10 bg-[hsla(215,40%,12%,.72)] backdrop-blur-md";
const chip = (on: boolean) => `inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-semibold transition ${on ? "border-[hsla(197,100%,60%,.6)] bg-[hsla(197,100%,55%,.16)] text-white" : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"}`;

/* ───────────────────────── data ───────────────────────── */

/** admin = every salesman's leads (admin/operator RLS); otherwise only the signed-in salesman's. */
function useOrgData(admin = false) {
  const { user } = useWorkspace();
  const [state, setState] = useState<{ loading: boolean; leads: Lead[]; events: Ev[]; deals: Record<string, Deal>; tasks: Task[]; touches: Record<string, Touch[]>; sums: Record<string, TouchSummary>; linkedin: Record<string, string>; calls: Record<string, LeadCallStats> }>({ loading: true, leads: [], events: [], deals: {}, tasks: [], touches: {}, sums: {}, linkedin: {}, calls: {} });
  const load = useCallback(async () => {
    if (!user?.id) return;
    const db = supabase as any;
    // Dec 31 2026: inside a firm, NewLight managing as someone sees that person's own leads, never everyone's.
    const me = getAccountScope()?.asUserId || user.id;
    const mine = (q: any, col: string) => (admin ? q : q.eq(col, me));
    const leadCols = "id,user_id,client_id,front_desk_phone,website,notes,objection_category,closed_out_reason,business_name,owner_name,phone,owner_direct_phone,email,city,state,niche,list_name,pipeline_stage,status,called,callback_at,crm_deal_id,created_at,updated_at,outcome_history,unattended_since,estimated_annual_value,closed_out_at,dead_at,dead_stage,dead_reason,dead_meetings";
    const pageLeads = async () => {
      const out: Lead[] = [];
      for (let from = 0; from < 50000; from += 1000) {
        const { data } = await mine(db.from("nl_bdr_leads").select(leadCols).is("released_at", null), "user_id").order("updated_at", { ascending: false }).range(from, from + 999);
        out.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return out;
    };
    const since = new Date(Date.now() - 365 * 86400_000).toISOString();
    const all = async (build: (from: number) => any) => {
      const out: any[] = [];
      for (let from = 0; from < 50000; from += 1000) { const { data } = await build(from); out.push(...(data || [])); if (!data || data.length < 1000) break; }
      return out;
    };
    // Every source of a touch, read at the same time (see components/leadorg/touches.ts).
    const [leads, events, { data: tasks }, callOuts, dials, dialerTexts, outreach, manual] = await Promise.all([
      pageLeads(),
      all((f) => mine(db.from("bdr_calendar_events").select("id,user_id,lead_id,title,starts_at,ends_at,meeting_kind,attendance,source,zoom_join_url,zoom_start_url,is_external,reschedule_count"), "user_id")
        .or("source.is.null,source.neq.dialer").gte("starts_at", since).order("starts_at", { ascending: true }).range(f, f + 999)),
      // Sales tasks only: on a lead, or NewLight's own (no client workspace) — never the training demo's or a client's tasks.
      mine(db.from("crm_tasks").select("id,title,due_date,related_id,priority,assigned_user"), "assigned_user").eq("status", "open")
        .or("related_type.eq.bdr_lead,client_id.is.null").order("due_date", { ascending: true }).limit(2000),
      all((f) => mine(db.from("bdr_call_outcomes").select("lead_id,outcome,logged_at,direction"), "bdr_user_id").order("logged_at").range(f, f + 999)),
      all((f) => mine(db.from("nl_bdr_dial_log").select("lead_id,dialed_at"), "bdr_user_id").order("dialed_at").range(f, f + 999)),
      all((f) => mine(db.from("nl_lead_texts").select("lead_id,created_at"), "rep_user_id").order("created_at").range(f, f + 999)),
      all((f) => mine(db.from("nl_text_leads").select("lead_id,linkedin_url,text_sent_at,li_sent_at,li_accepted_at,outcome,outcome_at,outcome_channel"), "rep_user_id").not("lead_id", "is", null).range(f, f + 999)),
      // Touches on a lead count whoever logged them (an admin's note shows in the salesman's view too);
      // rows for other salesmen's leads are simply never matched to one of this salesman's leads.
      all((f) => db.from("crm_activities").select("related_id,activity_type,activity_note,created_at").eq("related_type", "bdr_lead").order("created_at").range(f, f + 999)),
    ]);
    const group = (rows: any[]) => { const m: Record<string, any[]> = {}; rows.forEach((r) => { const k = r.lead_id || r.related_id; if (k) (m[k] ||= []).push(r); }); return m; };
    const gCalls = group(callOuts), gDials = group(dials), gTexts = group(dialerTexts), gOut = group(outreach), gMan = group(manual), gEv = group(events.filter((e: Ev) => isMeeting(e)));
    const touches: Record<string, Touch[]> = {};
    const sums: Record<string, TouchSummary> = {};
    // Dec 18 2026: calls, answered and voicemails per lead (shared rule in src/lib/bdrOutcomes.ts).
    const calls = Object.fromEntries(leadCallStats(dials, callOuts));
    const linkedin: Record<string, string> = {};
    for (const l of leads) {
      touches[l.id] = buildTouches({
        outcomeHistory: l.outcome_history, callOutcomes: gCalls[l.id] || [], dials: gDials[l.id] || [], dialerTexts: gTexts[l.id] || [],
        outreach: gOut[l.id] || [], meetings: gEv[l.id] || [], manual: gMan[l.id] || [],
      });
      sums[l.id] = summarize(touches[l.id]);
      const li = (gOut[l.id] || []).find((o: any) => o.linkedin_url)?.linkedin_url; if (li) linkedin[l.id] = li;
    }
    const dealIds = [...new Set(leads.map((l) => l.crm_deal_id).filter(Boolean))] as string[];
    const deals: Record<string, Deal> = {};
    const chunks: string[][] = [];
    for (let i = 0; i < dealIds.length; i += 200) chunks.push(dealIds.slice(i, i + 200));
    const res = await Promise.all(chunks.map((ids) => db.from("crm_deals").select("id,pay_sign_status,close_prep_completed_at,initial_fee,recurring_fee,billing_cadence").in("id", ids)));
    res.forEach(({ data }: any) => (data || []).forEach((d: Deal) => { deals[d.id] = d; }));
    setState({ loading: false, leads, events: (events || []) as Ev[], deals, tasks: (tasks || []) as Task[], touches, sums, linkedin, calls });
  }, [user?.id, admin]);
  useEffect(() => { load(); }, [load]);
  // Live: re-reads when leads, meetings, outcomes, deals or tasks change.
  useLiveRefresh(load, ["nl_bdr_leads", "bdr_calendar_events", "bdr_meeting_outcomes", "crm_deals", "crm_tasks"], { debounceMs: 3000 });
  return { ...state, reload: load };
}

/* ───────────────────────── page ───────────────────────── */

const TABS = [
  { key: "overview", label: "Overview", icon: LayoutGrid },
  { key: "pipeline", label: "Pipeline", icon: Columns3 },
  { key: "table", label: "All leads", icon: Table2 },
  { key: "meetings", label: "Meetings", icon: CalendarClock },
  { key: "followups", label: "Follow-ups", icon: ListChecks },
  { key: "dead", label: "Dead leads", icon: Skull },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function LeadOrganization({ admin = false }: { admin?: boolean } = {}) {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get("tab")) ? params.get("tab") : "overview") as Tab;
  const repParam = params.get("rep") || "all";
  const go = (t: Tab, extra: Record<string, string> = {}) => setParams({ tab: t, ...(admin && repParam !== "all" ? { rep: repParam } : {}), ...extra });
  const setRep = (r: string) => setParams({ tab, ...(r !== "all" ? { rep: r } : {}) });
  const raw = useOrgData(admin);
  const [reps, setReps] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!admin) return;
    (supabase as any).from("employee_profiles").select("user_id,full_name,email").then(({ data }: any) => {
      const m: Record<string, string> = {}; (data || []).forEach((r: any) => { if (r.user_id) m[r.user_id] = r.full_name || r.email || "Salesman"; }); setReps(m);
    });
  }, [admin]);
  // Admin: narrow everything to one salesman when picked.
  const data = useMemo(() => {
    if (!admin || repParam === "all") return raw;
    return { ...raw, leads: raw.leads.filter((l) => l.user_id === repParam), events: raw.events.filter((e) => e.user_id === repParam), tasks: raw.tasks.filter((t) => t.assigned_user === repParam) };
  }, [raw, admin, repParam]);
  const repIds = useMemo(() => [...new Set(raw.leads.map((l) => l.user_id))].sort((a, b) => (reps[a] || "").localeCompare(reps[b] || "")), [raw.leads, reps]);
  const now = useNow(1000);
  const [profile, setProfile] = useState<string | null>(null); // Lead profile sheet
  // ?lead=<id> opens that lead (used by the notification bell).
  useEffect(() => { const id = params.get("lead"); if (id) setProfile(id); }, [params]);
  const [full, setFull] = useState<string | null>(null);       // full record (edit) panel

  // Per-lead facts used on every page
  const facts = useMemo(() => {
    const byLead: Record<string, { next?: Ev; last?: Ev; open: Ev[] }> = {};
    for (const e of data.events) {
      if (!e.lead_id || !isMeeting(e)) continue;
      const f = (byLead[e.lead_id] ||= { open: [] });
      const t = new Date(e.starts_at).getTime();
      if (t >= now - 60 * 60_000 && (!e.attendance || e.attendance === "pending")) { if (!f.next || t < new Date(f.next.starts_at).getTime()) f.next = e; }
      if (t < now) f.last = e;
      if (needsOutcome(e, now)) f.open.push(e);
    }
    return byLead;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.events, Math.floor(now / 60_000)]);
  const leadById = useMemo(() => Object.fromEntries(raw.leads.map((l) => [l.id, l])), [raw.leads]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[hsl(197,100%,65%)]">Work the pipeline</p>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Lead Organization</h1>
          <p className="text-xs text-white/50">{admin ? "Every salesman's leads, meetings and follow-ups in one place." : "Every lead, meeting and follow-up in one place — nothing slips."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {admin && (
            <select aria-label="Salesman" value={repParam} onChange={(e) => setRep(e.target.value)}
              className="h-9 rounded-lg border border-white/10 bg-[hsl(215,40%,12%)] px-2 text-[13px] text-white outline-none">
              <option value="all">All salesmen</option>
              {repIds.map((id) => <option key={id} value={id}>{reps[id] || "Salesman"}</option>)}
            </select>
          )}
          <button onClick={() => data.reload()} className={chip(false)}><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-1" aria-label="Lead Organization pages">
        {TABS.map((t) => {
          const Icon = t.icon; const on = t.key === tab;
          return (
            <button key={t.key} onClick={() => go(t.key)} aria-current={on ? "page" : undefined}
              className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition ${on ? "bg-[hsla(197,100%,55%,.18)] text-white shadow-[inset_0_0_0_1px_hsla(197,100%,60%,.5)]" : "text-white/55 hover:text-white"}`}>
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </nav>

      {data.loading ? (
        <div className="grid place-items-center py-24"><Loader2 className="h-6 w-6 animate-spin text-white/40" /></div>
      ) : (
        <>
          {tab === "overview" && admin && repParam === "all" && <SalesmenBoard data={raw} now={now} reps={reps} repIds={repIds} onPick={setRep} openLead={setProfile} />}
          {tab === "overview" && <Overview data={data} facts={facts} now={now} go={go} openLead={setProfile} leadById={leadById} admin={admin} />}
          {tab === "pipeline" && <Pipeline data={data} facts={facts} now={now} openLead={setProfile} initialStage={params.get("stage") as Stage | null} />}
          {tab === "table" && <LeadTable data={data} facts={facts} now={now} openLead={setProfile} preset={params.get("preset")} stageParam={params.get("stage")} admin={admin} />}
          {tab === "meetings" && <Meetings data={data} now={now} openLead={setProfile} leadById={leadById} />}
          {tab === "followups" && <FollowUps data={data} facts={facts} now={now} openLead={setProfile} leadById={leadById} />}
          {tab === "dead" && <DeadLeads data={data} now={now} openLead={setProfile} />}
        </>
      )}

      {(() => {
        const l = profile ? leadById[profile] : null;
        const f = profile ? facts[profile] : undefined;
        const st = l ? STAGE[stageOf(l)] : STAGE.cold;
        const dr = l ? deadReason(l) : null;
        const rv = dr ? reviveAfterDays(dr) : null;
        return (
          <LeadProfileSheet open={!!l} onClose={() => setProfile(null)} lead={l as any} stageLabel={st.label} stageColor={st.c}
            touches={l ? data.touches[l.id] || [] : []} summary={l ? data.sums[l.id] : null} nextMeeting={f?.next as any}
            countdown={f?.next ? <Countdown to={f.next.starts_at} now={now} size="sm" /> : null}
            linkedin={l ? data.linkedin[l.id] : null}
            dead={dr ? { reason: dr, revive: rv?.days == null ? rv?.angle || "" : `Revive: ${rv.angle}.` } : null}
            onLogged={() => data.reload()} onOpenFull={() => { setFull(profile); setProfile(null); }} />
        );
      })()}
      <CustomerProfilePanel open={!!full} onOpenChange={(v) => { if (!v) setFull(null); }} leadId={full} onUpdated={() => data.reload()} />
    </div>
  );
}

type Data = ReturnType<typeof useOrgData>;
type Facts = Record<string, { next?: Ev; last?: Ev; open: Ev[] }>;

/* ───────────────────────── shared bits ───────────────────────── */

function StagePill({ stage }: { stage: Stage }) {
  const s = STAGE[stage];
  return <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider" style={{ color: s.c, borderColor: s.c }}>{s.label}</span>;
}
const lastOutcome = (l: Lead) => (l.outcome_history || [])[(l.outcome_history || []).length - 1];
const leadPhone = (l: Lead) => l.owner_direct_phone || l.phone || "";
const formsLead = (l: Lead) => ({ id: l.id, business_name: l.business_name, owner_name: l.owner_name, phone: leadPhone(l), email: l.email, crm_deal_id: l.crm_deal_id });

function MeetingCard({ e, lead, now, onOpen, onPrep, confirm }: { e: Ev; lead?: Lead; now: number; onOpen: () => void; onPrep?: () => void; confirm?: { done: number; total: number; due: boolean } }) {
  const join = e.zoom_start_url || e.zoom_join_url;
  const live = new Date(e.starts_at).getTime() <= now && now <= new Date(e.ends_at || e.starts_at).getTime() + 5 * 60_000;
  return (
    <div className={`${box} flex flex-col gap-2 p-3`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[hsl(197,100%,68%)]">{KIND[e.meeting_kind || ""] || "Meeting"}{e.is_external ? " · away" : ""}</p>
          <button onClick={onOpen} className="block truncate text-left text-[14px] font-semibold text-white hover:underline">{lead?.business_name || e.title || "Meeting"}</button>
          <p className="truncate text-[11px] text-white/45">{[lead?.owner_name, fmtWhen(e.starts_at)].filter(Boolean).join(" · ")}</p>
        </div>
        {lead && <StagePill stage={stageOf(lead)} />}
      </div>
      {live ? <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-[hsla(0,85%,60%,.18)] px-2 py-1 text-[12px] font-bold text-[hsl(0,85%,72%)]"><span className="h-2 w-2 animate-pulse rounded-full bg-[hsl(0,85%,60%)]" /> Live now</span>
        : <Countdown to={e.starts_at} now={now} />}
      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {join && !e.is_external && <a href={join} target="_blank" rel="noopener noreferrer" className={chip(false)}><Video className="h-3.5 w-3.5" /> Zoom</a>}
        {lead && leadPhone(lead) && <a href={`tel:${leadPhone(lead)}`} className={chip(false)}><Phone className="h-3.5 w-3.5" /> Call</a>}
        {lead && <FormsMenu lead={formsLead(lead)} className="h-8" />}
        {lead && onPrep && (
          <button onClick={onPrep} className={chip(!!confirm?.due)} title="Confirmations and prep">
            <ClipboardCheck className="h-3.5 w-3.5" /> Confirm & prep{confirm && confirm.total > 0 && <span className="tabular-nums text-white/55">{confirm.done}/{confirm.total}</span>}
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Overview ───────────────────────── */

interface Acct { lead: Lead; why: string; due?: string; overdueLabel?: string }

/** Accounts (not dollars) that are at risk right now, or that slipped away this week — each one clickable. */
function useRiskBuckets(data: Data, facts: Facts, now: number) {
  return useMemo(() => {
    const L = data.leads;
    const weekAgo = now - 7 * 86400_000;
    const atRisk: { k: string; items: Acct[] }[] = [
      { k: "Onboarding Prep (2) about to expire", items: L.filter((l) => stageOf(l) === "warm").flatMap((l) => {
        const f = facts[l.id]; if (!f?.last || f.next || f.last.meeting_kind !== "discovery") return [];
        const exp = new Date(f.last.starts_at).getTime() + 24 * 3600_000; if (exp < now) return [];
        return [{ lead: l, why: "Discovery done — Onboarding Prep (2) not filled", due: new Date(exp).toISOString() }];
      }) },
      { k: "No-shows to rebook", items: L.filter((l) => l.unattended_since).map((l) => ({ lead: l, why: "No-show — drops to Cold at 72h", due: new Date(new Date(l.unattended_since!).getTime() + 72 * 3600_000).toISOString(), overdueLabel: "dropped" })) },
      { k: "Hot — waiting on Pay & Sign", items: L.filter((l) => stageOf(l) === "hot").flatMap((l) => {
        const d = l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined; if (d?.pay_sign_status === "paid_signed") return [];
        return [{ lead: l, why: `Pay & Sign ${(d?.pay_sign_status || "not sent").replace(/_/g, " ")}`, due: facts[l.id]?.next?.starts_at }];
      }) },
      { k: "Meetings with no outcome", items: L.filter((l) => facts[l.id]?.open.length).map((l) => ({ lead: l, why: `${KIND[facts[l.id]!.open[0].meeting_kind || ""] || "Meeting"} not logged`, due: facts[l.id]!.open[0].starts_at, overdueLabel: "since" })) },
      { k: "Replies waiting on you", items: L.flatMap((l) => {
        const s = data.sums[l.id]; if (!s?.lastReply || (s.lastOutbound && s.lastOutbound.at > s.lastReply.at)) return [];
        return [{ lead: l, why: s.lastReply.label, due: s.lastReply.at, overdueLabel: "waiting" }];
      }) },
      { k: "Warm/Hot with no next step", items: L.filter((l) => ["warm", "hot"].includes(stageOf(l)) && !facts[l.id]?.next && !l.callback_at && !facts[l.id]?.open.length).map((l) => ({ lead: l, why: "Nothing scheduled" })) },
    ];
    const diedAt = (l: Lead) => l.dead_at || lastOutcomeOf(l)?.timestamp || l.closed_out_at || l.updated_at;
    const lost: { k: string; items: Acct[] }[] = [
      { k: "Expired (no Onboarding Prep (2))", items: L.filter((l) => stageOf(l) === "expired" && new Date(l.updated_at).getTime() >= weekAgo).map((l) => ({ lead: l, why: "Discovery held, Onboarding Prep (2) never filled" })) },
      { k: "Went dead", items: L.filter((l) => stageOf(l) === "dead" && new Date(diedAt(l)).getTime() >= weekAgo).map((l) => ({ lead: l, why: deadReason(l) || "Lost" })) },
      { k: "Dead after too few touches", items: L.filter((l) => stageOf(l) === "dead" && data.sums[l.id]?.killedEarly && new Date(diedAt(l)).getTime() >= weekAgo).map((l) => ({ lead: l, why: `${data.sums[l.id].calls} calls · ${data.sums[l.id].total} touches` })) },
      { k: "Never touched yet", items: L.filter((l) => stageOf(l) === "cold" && !data.sums[l.id]?.total).map((l) => ({ lead: l, why: `Added ${fmtDay(l.created_at)}` })) },
    ];
    return { atRisk, lost };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.leads, data.deals, data.sums, facts, Math.floor(now / 60_000)]);
}

function AccountsDialog({ title, items, now, onClose, openLead }: { title: string; items: Acct[]; now: number; onClose: () => void; openLead: (id: string) => void }) {
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto border-white/10 bg-[hsl(215,45%,9%)] text-white">
        <DialogHeader><DialogTitle>{title} · {items.length}</DialogTitle></DialogHeader>
        <div className="space-y-1.5">
          {items.length === 0 && <p className="py-6 text-center text-sm text-white/45">None right now.</p>}
          {items.map((it) => (
            <button key={it.lead.id + it.why} onClick={() => { onClose(); openLead(it.lead.id); }}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-left transition hover:border-[hsla(197,100%,60%,.5)]">
              <span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{it.lead.business_name || "Unnamed"}</span><span className="block truncate text-[11px] text-white/50">{[it.lead.owner_name, it.why].filter(Boolean).join(" · ")}</span></span>
              <span className="flex shrink-0 items-center gap-2">{it.due && <Countdown to={it.due} now={now} size="sm" overdueLabel={it.overdueLabel || "overdue"} />}<StagePill stage={stageOf(it.lead)} /></span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Today's activity against the daily targets + the first-client countdown (Dec 12 2026). */
const TARGETS: { ch: "call" | "text" | "linkedin" | "email"; label: string; target: number | null }[] = [
  { ch: "call", label: "Calls", target: null }, { ch: "text", label: "Texts", target: 40 }, { ch: "linkedin", label: "LinkedIn", target: 40 }, { ch: "email", label: "Emails", target: 100 },
];
const FIRST_CLIENT_BY = "2027-02-01T08:00:00Z";
function Scoreboard({ data, counts, now, showGoal }: { data: Data; counts: Record<Stage, number>; now: number; showGoal: boolean }) {
  const contractor = useIsContractor();
  const d0 = ptMidnight(new Date(now)).getTime();
  const today = useMemo(() => {
    const c: Record<string, number> = { call: 0, text: 0, linkedin: 0, email: 0, held: 0 };
    for (const id in data.touches) for (const t of data.touches[id]) {
      const at = new Date(t.at).getTime(); if (at < d0 || at > now) continue;
      if (t.outbound && t.channel in c && t.label !== "Dialed") c[t.channel]++;
      if (t.channel === "meeting" && t.reached) c.held++;
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.touches, d0, Math.floor(now / 60_000)]);
  const daysLeft = Math.max(0, Math.ceil((new Date(FIRST_CLIENT_BY).getTime() - now) / 86400_000));
  const won = counts.won;
  return (
    <section className={`${box} grid gap-3 p-4 ${showGoal ? "md:grid-cols-[1fr_auto]" : ""}`}>
      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">Today{contractor ? <span className="normal-case tracking-normal font-normal text-white/40"> · numbers after a slash are a suggested pace, not a requirement</span> : null}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {TARGETS.filter((x) => !getAccountScope() || x.ch === "call").map(({ ch, label, target }) => {
            const v = today[ch]; const pct = target ? Math.min(100, Math.round((v / target) * 100)) : null;
            return (
              <div key={ch} className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
                <p className="text-[11px] text-white/55">{label}</p>
                <p className="text-xl font-black tabular-nums text-white">{v}{target ? <span className="text-xs font-semibold text-white/40"> / {target}</span> : null}</p>
                {pct != null && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 100 ? "hsl(142,72%,50%)" : "hsl(197,100%,60%)" }} /></div>}
              </div>
            );
          })}
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
            <p className="text-[11px] text-white/55">Meetings held</p>
            <p className="text-xl font-black tabular-nums text-white">{today.held}</p>
          </div>
        </div>
      </div>
      {/* Dec 22 2026 (Niko): goals are for salesmen only — admins and firm accounts never see them. */}
      {showGoal && <div className="rounded-lg border border-[hsla(142,72%,50%,.35)] bg-[hsla(142,72%,40%,.08)] p-3 md:min-w-[210px]">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">First client by Feb 1</p>
        {won > 0 ? <p className="text-2xl font-black text-[hsl(142,72%,60%)]">Done — {won} won</p> : <p className="text-2xl font-black tabular-nums text-white">{daysLeft} days left</p>}
        <p className="mt-1 text-[11px] text-white/55">{counts.warm} warm · {counts.hot} hot in the pipeline</p>
      </div>}
    </section>
  );
}

function Overview({ data, facts, now, go, openLead, leadById, admin = false }: { data: Data; facts: Facts; now: number; go: (t: Tab, x?: Record<string, string>) => void; openLead: (id: string) => void; leadById: Record<string, Lead>; admin?: boolean }) {
  const counts = useMemo(() => {
    const c: Record<Stage, number> = { cold: 0, warm: 0, hot: 0, won: 0, expired: 0, dead: 0 };
    data.leads.forEach((l) => { c[stageOf(l)]++; });
    return c;
  }, [data.leads]);
  const [allUp, setAllUp] = useState(false);
  const [dlg, setDlg] = useState<{ title: string; items: Acct[] } | null>(null);
  const { atRisk, lost } = useRiskBuckets(data, facts, now);
  const upcoming = data.events.filter((e) => isMeeting(e) && new Date(e.starts_at).getTime() >= now - 60 * 60_000 && (!e.attendance || e.attendance === "pending"));
  // Whole Pacific day, including meetings already held — same count as the My Pipeline "Meetings today" tile.
  const d0 = ptMidnight(new Date(now)).getTime(), d1 = ptMidnight(new Date(now), 1).getTime();
  const today = data.events.filter((e) => { const t = new Date(e.starts_at).getTime(); return isMeeting(e) && t >= d0 && t < d1; }).length;
  const next24 = upcoming.filter((e) => new Date(e.starts_at).getTime() - now < 86400_000).length;
  const uniq = (b: { items: Acct[] }[]) => new Set(b.flatMap((x) => x.items.map((i) => i.lead.id))).size;
  const riskN = uniq(atRisk), lostN = uniq(lost.filter((b) => b.k !== "Never touched yet"));

  const tiles: { k: string; v: number; sub: string; c: string; on: () => void }[] = [
    { k: "All leads", v: data.leads.length, sub: "everything you own", c: "hsl(197,100%,68%)", on: () => go("table") },
    ...STAGES.map((s) => ({ k: s.label, v: counts[s.key], sub: s.note, c: s.c, on: () => (s.key === "dead" ? go("dead") : go("pipeline", { stage: s.key })) })),
    { k: "Meetings today", v: today, sub: `${next24} in the next 24h`, c: "hsl(197,100%,68%)", on: () => go("meetings") },
  ];
  const total = Math.max(1, data.leads.length);
  const funnel = (["cold", "warm", "hot", "won"] as Stage[]).map((k) => ({ ...STAGE[k], n: counts[k] }));
  const reached = (i: number) => funnel.slice(i).reduce((a, f) => a + f.n, 0);
  const shownUp = allUp ? upcoming : upcoming.slice(0, 5);

  const Bucket = ({ title, n, tone, groups, note }: { title: string; n: number; tone: string; groups: { k: string; items: Acct[] }[]; note: string }) => (
    <section className={`${box} p-4`} style={{ borderTop: `3px solid ${tone}` }}>
      <button onClick={() => setDlg({ title, items: groups.flatMap((g) => g.items) })} className="block w-full text-left">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">{title}</p>
        <p className="text-4xl font-black tabular-nums" style={{ color: tone }}>{n}<span className="ml-1.5 text-sm font-semibold text-white/45">accounts</span></p>
        <p className="text-[11px] text-white/45">{note}</p>
      </button>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {groups.map((g) => (
          <button key={g.k} onClick={() => setDlg({ title: g.k, items: g.items })} disabled={!g.items.length}
            className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left text-[12px] transition hover:border-[hsla(197,100%,60%,.5)] disabled:opacity-45">
            <span className="text-white/75">{g.k}</span><b className="tabular-nums" style={{ color: g.items.length ? tone : undefined }}>{g.items.length}</b>
          </button>
        ))}
      </div>
    </section>
  );

  // Soonest deadline across every lead (Onboarding Prep (2) expiry, no-show drop, callback, next meeting).
  const nextDl = useMemo(() => {
    const all: Deadline[] = [];
    for (const l of data.leads) {
      all.push(...leadDeadlines(l, facts[l.id], now));
      const nx = facts[l.id]?.next; if (nx) all.push({ leadId: l.id, label: `${KIND[nx.meeting_kind || ""] || "Meeting"} starts`, due: nx.starts_at, overdueLabel: "started" });
    }
    return all.filter((d) => new Date(d.due).getTime() > now - 3600_000).sort((a, b) => a.due.localeCompare(b.due))[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.leads, facts, Math.floor(now / 30_000)]);

  return (
    <div className="space-y-4">
      {nextDl && (
        <button onClick={() => openLead(nextDl.leadId)} className={`${box} flex w-full flex-wrap items-center justify-between gap-3 p-3 text-left transition hover:border-[hsla(197,100%,60%,.45)]`}>
          <span className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">Next deadline</span>
            <span className="block truncate text-sm font-semibold text-white">{nextDl.label} · {leadById[nextDl.leadId]?.business_name || "Lead"}</span>
          </span>
          <Countdown to={nextDl.due} now={now} size="md" overdueLabel={nextDl.overdueLabel} />
        </button>
      )}
      <Scoreboard data={data} counts={counts} now={now} showGoal={!admin && !getAccountScope()} />
      <GamePlan data={data} facts={facts} now={now} openLead={openLead} />
      <div className="grid gap-4 md:grid-cols-2">
        <Bucket title="Accounts at risk now" n={riskN} tone="hsl(0,85%,65%)" groups={atRisk} note="Act on these today or they slip" />
        <Bucket title="Left on the table · last 7 days" n={lostN} tone="hsl(38,95%,60%)" groups={lost} note="Accounts that slipped, plus leads nobody has touched" />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {tiles.map((t) => (
          <button key={t.k} onClick={t.on} className={`${box} aspect-square p-3 text-left transition hover:border-[hsla(197,100%,60%,.45)]`}>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">{t.k}</p>
            <p className="mt-1 text-3xl font-black tabular-nums" style={{ color: t.c }}>{t.v.toLocaleString()}</p>
            <p className="mt-1 text-[11px] text-white/45">{t.sub}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className={`${box} p-4`}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Up next · {upcoming.length}</h2>
            <button onClick={() => go("meetings")} className="inline-flex items-center gap-1 text-[12px] text-[hsl(197,100%,68%)] hover:underline">Meetings page <ChevronRight className="h-3.5 w-3.5" /></button>
          </div>
          {upcoming.length === 0 ? <ExampleRows className="py-2" note="No meetings booked. Every booking shows here in order with a countdown:" rows={[{ primary: "Discovery · Summit Wealth Partners", secondary: "Dana Lee · confirm text sent", meta: "Tomorrow 10:00 AM · in 21h" }]} /> : (
            <>
              <ul className="divide-y divide-white/[0.07]">
                {shownUp.map((e) => {
                  const l = e.lead_id ? leadById[e.lead_id] : undefined; const join = e.zoom_start_url || e.zoom_join_url;
                  return (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <button onClick={() => e.lead_id && openLead(e.lead_id)} className="min-w-0 flex-1 text-left">
                        <p className="truncate text-[13px] font-semibold text-white hover:underline">{l?.business_name || e.title || "Meeting"}</p>
                        <p className="truncate text-[11px] text-white/50">{KIND[e.meeting_kind || ""] || "Meeting"} · {fmtWhen(e.starts_at)}{l?.owner_name ? ` · ${l.owner_name}` : ""}</p>
                      </button>
                      <span className="flex items-center gap-1.5">
                        <Countdown to={e.starts_at} now={now} size="sm" overdueLabel="started" />
                        {join && !e.is_external && <a href={join} target="_blank" rel="noopener noreferrer" aria-label="Join Zoom" className="grid h-7 w-7 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><Video className="h-3.5 w-3.5" /></a>}
                        {l && <FormsMenu lead={formsLead(l)} />}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {upcoming.length > 5 && <button onClick={() => setAllUp((v) => !v)} className="mt-2 w-full rounded-lg border border-white/10 py-2 text-[12px] font-semibold text-white/70 hover:text-white">{allUp ? "Show less" : `See all ${upcoming.length} meetings`}</button>}
            </>
          )}
        </section>

        <section className={`${box} p-4`}>
          <h2 className="mb-3 text-sm font-bold text-white">Pipeline</h2>
          <div className="space-y-2">
            {funnel.map((f, i) => (
              <button key={f.key} onClick={() => go("pipeline", { stage: f.key })} className="block w-full text-left">
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="font-semibold" style={{ color: f.c }}>{f.label}</span>
                  <span className="tabular-nums text-white/60">{f.n.toLocaleString()}{i > 0 && reached(i - 1) > 0 ? <span className="ml-2 text-white/35">{Math.round((reached(i) / reached(i - 1)) * 100)}% reach</span> : null}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.max(f.n ? 2 : 0, (f.n / total) * 100)}%` }} transition={{ duration: 0.8 }} style={{ background: f.c }} />
                </div>
              </button>
            ))}
          </div>
          <WeekMap events={data.events} now={now} />
        </section>
      </div>

      <Insights data={data} facts={facts} now={now} />
      <FollowUps data={data} facts={facts} now={now} openLead={openLead} leadById={leadById} compact go={go} />
      {dlg && <AccountsDialog title={dlg.title} items={dlg.items} now={now} onClose={() => setDlg(null)} openLead={openLead} />}
    </div>
  );
}

/** This week's movement, commission on the line, and when calls connect (Dec 12 2026). */
const COMMISSION_RATE = 0.35; // 15% booking + 20% closing, of the setup fee
function Insights({ data, facts, now }: { data: Data; facts: Facts; now: number }) {
  const weekStart = useMemo(() => { const d = ptMidnight(new Date(now)); const wd = dtf("en-US", { timeZone: "America/Los_Angeles", weekday: "short" }).format(d); const back = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].indexOf(wd); return d.getTime() - Math.max(0, back) * 86400_000; }, [Math.floor(now / 3600_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const week = useMemo(() => {
    const inWk = (iso?: string | null) => !!iso && new Date(iso).getTime() >= weekStart && new Date(iso).getTime() <= now;
    const booked = data.events.filter((e) => isMeeting(e) && e.meeting_kind === "discovery" && inWk((e as any).created_at || e.starts_at)).length;
    const held = data.events.filter((e) => isMeeting(e) && e.attendance === "attended" && inWk(e.starts_at)).length;
    const noShows = data.events.filter((e) => isMeeting(e) && e.attendance === "no_show" && inWk(e.starts_at)).length;
    const won = data.leads.filter((l) => stageOf(l) === "won" && inWk(l.updated_at)).length;
    const died = data.leads.filter((l) => stageOf(l) === "dead" && inWk(l.dead_at || l.closed_out_at || l.updated_at)).length;
    const expired = data.leads.filter((l) => stageOf(l) === "expired" && inWk(l.updated_at)).length;
    return [
      { k: "Meetings booked", v: booked, c: "hsl(197,100%,68%)" }, { k: "Meetings held", v: held, c: "hsl(142,72%,60%)" },
      { k: "No-shows", v: noShows, c: "hsl(0,85%,68%)" }, { k: "Expired", v: expired, c: "hsl(45,100%,60%)" },
      { k: "Won", v: won, c: "hsl(142,72%,60%)" }, { k: "Went dead", v: died, c: "hsl(0,0%,70%)" },
    ];
  }, [data.events, data.leads, weekStart, Math.floor(now / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const onLine = useMemo(() => data.leads.filter((l) => stageOf(l) === "hot" && l.crm_deal_id).reduce((a, l) => {
    const d = data.deals[l.crm_deal_id!]; if (!d || d.pay_sign_status === "paid_signed") return a; return a + (Number(d.initial_fee) || 0) * COMMISSION_RATE;
  }, 0), [data.leads, data.deals]);
  // Call connects by Pacific weekday × hour, from your own logged calls.
  const heat = useMemo(() => {
    const g: number[][] = Array.from({ length: 5 }, () => Array(10).fill(0));
    const tot: number[][] = Array.from({ length: 5 }, () => Array(10).fill(0));
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "short", hour: "numeric", hour12: false });
    for (const id in data.touches) for (const t of data.touches[id]) {
      if (t.channel !== "call" || t.label === "Dialed") continue;
      const parts = Object.fromEntries(fmt.formatToParts(new Date(t.at)).map((p) => [p.type, p.value]));
      const di = ["Mon","Tue","Wed","Thu","Fri"].indexOf(parts.weekday); const hi = (Number(parts.hour) % 24) - 8;
      if (di < 0 || hi < 0 || hi > 9) continue;
      tot[di][hi]++; if (t.reached) g[di][hi]++;
    }
    return { g, tot, n: tot.flat().reduce((a, b) => a + b, 0) };
  }, [data.touches]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <section className={`${box} p-4`}>
        <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold text-white">This week</h2><span className="text-[11px] text-white/45">since Monday</span></div>
        <div className="grid grid-cols-3 gap-2">
          {week.map((w) => (<div key={w.k} className="rounded-lg border border-white/10 bg-white/[0.03] p-2"><p className="text-[11px] text-white/55">{w.k}</p><p className="text-xl font-black tabular-nums" style={{ color: w.v ? w.c : undefined }}>{w.v}</p></div>))}
        </div>
        {/* Dec 31 2026: NewLight's own 35% setup-fee pay; never inside a firm account. */}
        {!getAccountScope() && <div className="mt-3 rounded-lg border border-[hsla(142,72%,50%,.35)] bg-[hsla(142,72%,40%,.08)] p-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">Commission on the line</p>
          <p className="text-2xl font-black tabular-nums text-[hsl(142,72%,60%)]">{money(onLine)}</p>
          <p className="text-[11px] text-white/50">35% of the setup fee on Hot deals not yet paid &amp; signed</p>
        </div>}
      </section>
      <section className={`${box} p-4`}>
        <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold text-white">When calls connect</h2><span className="text-[11px] text-white/45">Pacific time · {heat.n} calls</span></div>
        {heat.n < 30 ? <p className="py-6 text-center text-[12px] text-white/45">Fills in once you've logged about 30 calls. Darker = more conversations per call in that hour.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-[10px] text-white/55">
              <thead><tr><th />{Array.from({ length: 10 }, (_, i) => <th key={i} className="font-medium">{((i + 8) % 12) || 12}{i + 8 < 12 ? "a" : "p"}</th>)}</tr></thead>
              <tbody>{["Mon","Tue","Wed","Thu","Fri"].map((d, di) => (
                <tr key={d}><td className="pr-1 font-medium">{d}</td>{heat.g[di].map((v, hi) => {
                  const t = heat.tot[di][hi]; const r = t ? v / t : 0;
                  return <td key={hi} title={`${d} ${hi + 8}:00 — ${v} of ${t} calls connected`} className="h-6 rounded" style={{ background: t ? `hsla(142,72%,50%,${0.12 + r * 0.8})` : "rgba(255,255,255,.04)" }} />;
                })}</tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/** Next 7 days × morning / midday / afternoon / evening — darker = more meetings. */
function WeekMap({ events, now }: { events: Ev[]; now: number }) {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86400_000));
  const slots = [["Morning", 0, 11], ["Midday", 11, 14], ["Afternoon", 14, 17], ["Evening", 17, 24]] as const;
  const grid = days.map((d) => slots.map(([, a, b]) => events.filter((e) => {
    if (!isMeeting(e)) return false; const t = new Date(e.starts_at);
    return t.toDateString() === d.toDateString() && t.getHours() >= a && t.getHours() < b;
  }).length));
  const max = Math.max(1, ...grid.flat());
  return (
    <div className="mt-4">
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/45">Next 7 days</p>
      <div className="grid grid-cols-[64px_repeat(7,1fr)] gap-1 text-[10px]">
        <span />
        {days.map((d) => <span key={d.toISOString()} className="text-center text-white/50">{d.toLocaleDateString([], { weekday: "short" })}</span>)}
        {slots.map(([label], si) => (
          <div key={label} className="contents">
            <span className="self-center text-white/45">{label}</span>
            {grid.map((col, di) => {
              const n = col[si];
              return <span key={di} title={`${n} meeting${n === 1 ? "" : "s"}`} className="grid aspect-square place-items-center rounded-md border border-white/[0.06] font-bold text-white/85"
                style={{ background: n ? `hsla(197,100%,55%,${0.15 + (n / max) * 0.6})` : "rgba(255,255,255,.02)" }}>{n || ""}</span>;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── Pipeline (board) ───────────────────────── */

function Pipeline({ data, facts, now, openLead, initialStage }: { data: Data; facts: Facts; now: number; openLead: (id: string) => void; initialStage: Stage | null }) {
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState<Stage | null>(initialStage);
  const [limit, setLimit] = useState<Record<string, number>>({});
  const match = (l: Lead) => !q.trim() || [l.business_name, l.owner_name, l.email, l.phone, l.city].some((v) => (v || "").toLowerCase().includes(q.trim().toLowerCase()));
  const cols = STAGES.filter((s) => !focus || s.key === focus);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} />
        <button className={chip(!focus)} onClick={() => setFocus(null)}>All stages</button>
        {STAGES.map((s) => <button key={s.key} className={chip(focus === s.key)} onClick={() => setFocus(s.key)}><span className="h-2 w-2 rounded-full" style={{ background: s.c }} />{s.label}</button>)}
      </div>
      <p className="text-[11px] text-white/40">Leads move up only when the next form is filled in (Discovery Meeting (1) → Warm, Onboarding Prep (2) → Hot, Pay & Sign (3) → Won). Use <b>Forms ▾</b> on a card to do the next step.</p>
      <div className={`grid gap-3 ${cols.length === 1 ? "" : "md:grid-cols-3 xl:grid-cols-6"}`}>
        {cols.map((s) => {
          const list = data.leads.filter((l) => stageOf(l) === s.key && match(l))
            .sort((a, b) => (facts[a.id]?.next ? new Date(facts[a.id]!.next!.starts_at).getTime() : 9e15) - (facts[b.id]?.next ? new Date(facts[b.id]!.next!.starts_at).getTime() : 9e15)
              || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
          const n = limit[s.key] ?? (cols.length === 1 ? 60 : 25);
          const value = list.reduce((a, l) => a + dealValue(l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined), 0);
          return (
            <section key={s.key} className={`${box} flex max-h-[78vh] flex-col overflow-hidden`} style={{ borderTop: `3px solid ${s.c}` }}>
              <header className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-[13px] font-bold" style={{ color: s.c }}><s.icon className="h-4 w-4" />{s.label}</span>
                <span className="text-[11px] tabular-nums text-white/55">{list.length.toLocaleString()}{value ? ` · ${money(value)}` : ""}</span>
              </header>
              <div className={`flex-1 space-y-2 overflow-y-auto p-2 ${cols.length === 1 ? "grid gap-2 space-y-0 sm:grid-cols-2 lg:grid-cols-4" : ""}`}>
                {list.slice(0, n).map((l) => <LeadCard key={l.id} l={l} f={facts[l.id]} sum={data.sums[l.id]} now={now} deal={l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined} onOpen={() => openLead(l.id)} />)}
                {list.length === 0 && <p className="py-6 text-center text-[12px] text-white/35">None</p>}
                {list.length > n && <button onClick={() => setLimit((x) => ({ ...x, [s.key]: n + 50 }))} className="w-full rounded-lg border border-white/10 py-2 text-[12px] text-white/60 hover:text-white">Show {Math.min(50, list.length - n)} more of {list.length - n}</button>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* Prospect's local time from their state (Dec 12 2026). Greyed out when it's a bad time to call. */
const TZ_BY_STATE: Record<string, string> = {
  CA: "America/Los_Angeles", WA: "America/Los_Angeles", OR: "America/Los_Angeles", NV: "America/Los_Angeles",
  AZ: "America/Phoenix", CO: "America/Denver", UT: "America/Denver", NM: "America/Denver", MT: "America/Denver", WY: "America/Denver", ID: "America/Boise",
  TX: "America/Chicago", IL: "America/Chicago", MN: "America/Chicago", WI: "America/Chicago", MO: "America/Chicago", IA: "America/Chicago", KS: "America/Chicago",
  OK: "America/Chicago", NE: "America/Chicago", LA: "America/Chicago", AR: "America/Chicago", MS: "America/Chicago", AL: "America/Chicago", TN: "America/Chicago",
  ND: "America/Chicago", SD: "America/Chicago", HI: "Pacific/Honolulu", AK: "America/Anchorage",
};
function localCallTime(state: string | null | undefined, now: number): { text: string; good: boolean; why: string } | null {
  const st = (state || "").trim().toUpperCase(); if (!/^[A-Z]{2}$/.test(st)) return null;
  const tz = TZ_BY_STATE[st] || "America/New_York";
  const parts = Object.fromEntries(dtf("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  const h = Number(parts.hour) % 24, m = Number(parts.minute), wd = parts.weekday;
  const text = dtf("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(now));
  const t = h + m / 60;
  const why = wd === "Sat" || wd === "Sun" ? "weekend" : t < 9 ? "too early" : t >= 17 ? "after hours" : t >= 12 && t < 13 ? "lunch" : wd === "Fri" && t >= 14 ? "Friday afternoon" : "";
  return { text, good: !why, why };
}

/** Next Friday 9 PM Pacific, when untouched pulled leads go back to the pool. */
function nextReleaseAt(now: number): number {
  for (let i = 0; i < 8; i++) {
    const d = new Date(now + i * 86400_000);
    const wd = dtf("en-US", { timeZone: "America/Los_Angeles", weekday: "short" }).format(d);
    if (wd !== "Fri") continue;
    const t = ptMidnight(d).getTime() + 21 * 3600_000;
    if (t > now) return t;
  }
  return now + 7 * 86400_000;
}
function workdaysBetween(a: number, b: number): number {
  let n = 0;
  for (let t = a; t < b; t += 86400_000) { const wd = new Date(t).getUTCDay(); if (wd !== 0 && wd !== 6) n++; }
  return n;
}
/** Same rule as nl_pool_release_untouched: pulled 10+ workdays, never called, still Cold, no outcomes. */
function releasesFriday(l: Lead, now: number, releaseAt = nextReleaseAt(now)): boolean {
  if (stageOf(l) !== "cold" || l.called || (l.outcome_history && (l.outcome_history as any[]).length)) return false;
  return workdaysBetween(new Date(l.created_at).getTime(), releaseAt) >= 10;
}

/** Every hard deadline on a lead (Dec 12 2026): Onboarding Prep (2) expiry, no-show drop to Cold, callback. Soonest first. */
type Deadline = { leadId: string; label: string; due: string; overdueLabel: string };
function leadDeadlines(l: Lead, f: Facts[string] | undefined, now: number): Deadline[] {
  const out: Deadline[] = [];
  const st = stageOf(l);
  if (st === "warm" && f?.last && !f.next && f.last.meeting_kind === "discovery") {
    const exp = new Date(f.last.starts_at).getTime() + 24 * 3600_000;
    if (exp > now - 3600_000) out.push({ leadId: l.id, label: "Onboarding Prep (2) expires", due: new Date(exp).toISOString(), overdueLabel: "expired" });
  }
  if (l.unattended_since) out.push({ leadId: l.id, label: "No-show drops to Cold", due: new Date(new Date(l.unattended_since).getTime() + 72 * 3600_000).toISOString(), overdueLabel: "dropped" });
  if (l.callback_at) out.push({ leadId: l.id, label: "Callback", due: l.callback_at, overdueLabel: "late" });
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

function LeadCard({ l, f, sum, now, deal, onOpen }: { l: Lead; f?: Facts[string]; sum?: TouchSummary; now: number; deal?: Deal; onOpen: () => void }) {
  const lo = lastOutcome(l);
  const idleH = sum?.lastOutbound ? (now - new Date(sum.lastOutbound.at).getTime()) / 3600_000 : null;
  const st = stageOf(l);
  const idleLimit = st === "hot" ? 12 : st === "warm" ? 24 : null;
  const idle = idleLimit != null && !f?.next && (idleH == null || idleH > idleLimit);
  // Pulled but never touched for 48h (Cold).
  const untouched = st === "cold" && !f?.next && !l.callback_at && (!sum || sum.total === 0) && now - new Date(l.created_at).getTime() > 48 * 3600_000;
  const dl = leadDeadlines(l, f, now).filter((d) => d.label !== "Callback")[0];
  const pushes = f?.next?.reschedule_count || 0;
  const lt = localCallTime(l.state, now);
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.035] p-2.5 transition hover:border-[hsla(197,100%,60%,.45)]">
      <div className="flex items-start justify-between gap-2">
        <button onClick={onOpen} className="min-w-0 text-left">
          <p className="truncate text-[13px] font-semibold text-white">{l.business_name || "Unnamed"}</p>
          <p className="truncate text-[11px] text-white/45">{[l.owner_name, l.city].filter(Boolean).join(" · ")}</p>
          {lt && <p className={`text-[10.5px] ${lt.good ? "text-[hsl(142,72%,60%)]" : "text-white/35"}`} title={lt.good ? "Good time to call" : `Not a great time: ${lt.why}`}>Their time {lt.text}{lt.good ? "" : ` · ${lt.why}`}</p>}
        </button>
        <FormsMenu lead={formsLead(l)} />
      </div>
      {f?.next && <div className="mt-2"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">{KIND[f.next.meeting_kind || ""] || "Meeting"} in</p><Countdown to={f.next.starts_at} now={now} size="sm" /></div>}
      {dl && <div className="mt-2"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">{dl.label} in</p><Countdown to={dl.due} now={now} size="sm" overdueLabel={dl.overdueLabel} /></div>}
      {pushes >= 2 && <p className="mt-2 rounded-md bg-[hsla(0,85%,60%,.12)] px-2 py-1 text-[11px] font-semibold text-[hsl(0,85%,72%)]">Rescheduled {pushes}× — at risk, confirm it</p>}
      {f && f.open.length > 0 && <p className="mt-2 rounded-md bg-[hsla(0,85%,60%,.12)] px-2 py-1 text-[11px] font-semibold text-[hsl(0,85%,72%)]">Log outcome · {KIND[f.open[0].meeting_kind || ""] || "meeting"} {fmtDay(f.open[0].starts_at)}</p>}
      {l.callback_at && <p className="mt-2 flex items-center gap-1 text-[11px] text-[hsl(38,95%,65%)]"><AlarmClock className="h-3.5 w-3.5" /> Callback {fmtWhen(l.callback_at)}</p>}
      {deal && stageOf(l) === "hot" && <p className="mt-2 text-[11px] text-white/55">Pay &amp; Sign: <b className="text-white/80">{(deal.pay_sign_status || "not sent").replace(/_/g, " ")}</b> · {money(dealValue(deal))}</p>}
      {sum && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-white/50">
          <span className={sum.calls < 6 && st === "cold" ? "text-[hsl(38,95%,65%)]" : ""}>Calls {sum.calls}/6</span>
          <span>Touches {sum.total}/8</span>
          <span>Last {ago(sum.lastOutbound?.at, now)}</span>
          {sum.reached && <span className="text-[hsl(142,72%,60%)]">Reached</span>}
        </p>
      )}
      {untouched && <p className="mt-1.5 rounded-md bg-[hsla(38,95%,55%,.14)] px-2 py-1 text-[11px] font-semibold text-[hsl(38,95%,68%)]">Untouched 48h+ since pulled</p>}
      {idle && <p className="mt-1.5 rounded-md bg-[hsla(38,95%,55%,.14)] px-2 py-1 text-[11px] font-semibold text-[hsl(38,95%,68%)]">Idle — no touch in {idleLimit}h and nothing booked</p>}
      {lo && <p className="mt-1.5 truncate text-[10.5px] text-white/40">Last: {lo.label} · {fmtDay(lo.timestamp)}</p>}
    </div>
  );
}

function SearchBox({ value, onChange, placeholder = "Search client, owner, email, phone, city" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="relative min-w-[220px] flex-1">
      <span className="sr-only">Search</span>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-white/10 bg-white/[0.04] pl-8 pr-8 text-[13px] text-white outline-none placeholder:text-white/30 focus:border-[hsla(197,100%,60%,.6)]" />
      {value && <button onClick={() => onChange("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"><X className="h-4 w-4" /></button>}
    </label>
  );
}

/* ───────────────────────── Table ───────────────────────── */

type SortKey = "business" | "stage" | "next" | "last" | "added" | "updated" | "value" | "touches" | "touched" | "calls";
interface SavedView { name: string; q: string; stages: Stage[]; list: string; state: string; firm: string; flag: string; dateField: "next" | "added" | "updated"; from: string; to: string; sort: { k: SortKey; dir: 1 | -1 } }
const VIEWS_KEY = "nl_leadorg_views_v1";
const readViews = (): SavedView[] => { try { const v = JSON.parse(localStorage.getItem(VIEWS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const writeViews = (v: SavedView[]) => { try { localStorage.setItem(VIEWS_KEY, JSON.stringify(v)); } catch { /* ignore */ } };
function LeadTable({ data, facts, now, openLead, preset, stageParam, admin }: { data: Data; facts: Facts; now: number; openLead: (id: string) => void; preset: string | null; stageParam: string | null; admin?: boolean }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [stages, setStages] = useState<Set<Stage>>(new Set(stageParam ? [stageParam as Stage] : []));
  const [list, setList] = useState("all");
  const [state, setState] = useState("all");
  const [firm, setFirm] = useState("all");
  const [flag, setFlag] = useState<string>(preset || "all");
  const [dateField, setDateField] = useState<"next" | "added" | "updated">("next");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "next", dir: 1 });
  const [page, setPage] = useState(0);
  const PER = 50;
  const opts = (f: (l: Lead) => string | null) => [...new Set(data.leads.map(f).filter(Boolean) as string[])].sort();
  const lists = useMemo(() => opts((l) => l.list_name), [data.leads]); // eslint-disable-line react-hooks/exhaustive-deps
  const states = useMemo(() => opts((l) => l.state), [data.leads]); // eslint-disable-line react-hooks/exhaustive-deps
  const firms = useMemo(() => opts((l) => l.niche), [data.leads]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const fromT = from ? new Date(from + "T00:00").getTime() : null, toT = to ? new Date(to + "T23:59:59").getTime() : null;
    const out = data.leads.filter((l) => {
      const f = facts[l.id];
      if (qq && ![l.business_name, l.owner_name, l.email, l.phone, l.owner_direct_phone, l.city].some((v) => (v || "").toLowerCase().includes(qq))) return false;
      if (stages.size && !stages.has(stageOf(l))) return false;
      if (list !== "all" && l.list_name !== list) return false;
      if (state !== "all" && l.state !== state) return false;
      if (firm !== "all" && l.niche !== firm) return false;
      if (flag === "meeting" && !f?.next) return false;
      if (flag === "nomeeting" && f?.next) return false;
      if (flag === "outcome" && !(f && f.open.length)) return false;
      if (flag === "callback" && !l.callback_at) return false;
      if (flag === "notcalled" && l.called) return false;
      if (flag === "called" && !l.called) return false;
      const sm = data.sums[l.id];
      if (flag === "undertouched" && !(sm && sm.total < 8 && !["won", "dead"].includes(stageOf(l)))) return false;
      if (flag === "never" && sm?.total) return false;
      if (flag === "reached" && !sm?.reached) return false;
      if (flag === "notreached" && sm?.reached) return false;
      if (flag === "idle" && !(sm?.lastOutbound && now - new Date(sm.lastOutbound.at).getTime() > 7 * 86400_000)) return false;
      const cs = data.calls[l.id];
      if (flag === "called1" && (cs?.calls || 0) !== 1) return false;
      if (flag === "called2" && (cs?.calls || 0) !== 2) return false;
      if (flag === "called3" && (cs?.calls || 0) < 3) return false;
      if (flag === "answered" && !(cs?.answered)) return false;
      if (flag === "neveranswered" && !(cs && cs.calls > 0 && cs.answered === 0)) return false;
      if (flag === "voicemail" && !(cs?.voicemails)) return false;
      if (fromT || toT) {
        const iso = dateField === "next" ? f?.next?.starts_at : dateField === "added" ? l.created_at : l.updated_at;
        if (!iso) return false; const t = new Date(iso).getTime();
        if (fromT && t < fromT) return false; if (toT && t > toT) return false;
      }
      return true;
    });
    const val = (l: Lead): number | string => {
      switch (sort.k) {
        case "business": return (l.business_name || "").toLowerCase();
        case "stage": return ["won", "hot", "warm", "expired", "cold"].indexOf(stageOf(l));
        case "next": return facts[l.id]?.next ? new Date(facts[l.id]!.next!.starts_at).getTime() : sort.dir === 1 ? 9e15 : -9e15;
        case "last": { const o = lastOutcome(l); return o ? new Date(o.timestamp).getTime() : 0; }
        case "added": return new Date(l.created_at).getTime();
        case "updated": return new Date(l.updated_at).getTime();
        case "value": return dealValue(l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined);
        case "touches": return data.sums[l.id]?.total || 0;
        case "touched": return data.sums[l.id]?.lastOutbound ? new Date(data.sums[l.id].lastOutbound!.at).getTime() : 0;
        case "calls": return (data.calls[l.id]?.calls || 0) * 1000 + (data.calls[l.id]?.answered || 0);
      }
    };
    return out.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  }, [data.leads, data.deals, data.sums, data.calls, facts, q, stages, list, state, firm, flag, dateField, from, to, sort]);
  useEffect(() => setPage(0), [q, stages, list, state, firm, flag, dateField, from, to]);

  // Saved views: this browser only (localStorage). Each one is a set of filters + sort.
  const [views, setViews] = useState<SavedView[]>(readViews);
  const [naming, setNaming] = useState<string | null>(null);
  const current = (): Omit<SavedView, "name"> => ({ q, stages: [...stages], list, state, firm, flag, dateField, from, to, sort });
  const [activeView, setActiveView] = useState<string | null>(null);
  const applyView = (v: SavedView) => { setQ(v.q); setStages(new Set(v.stages)); setList(v.list); setState(v.state); setFirm(v.firm); setFlag(v.flag); setDateField(v.dateField); setFrom(v.from); setTo(v.to); setSort(v.sort); setActiveView(v.name); };
  const saveView = () => {
    const name = (naming || "").trim(); if (!name) return;
    const next = [...views.filter((v) => v.name !== name), { name, ...current() }];
    setViews(next); writeViews(next); setNaming(null); setActiveView(name);
    toast({ title: "View saved", description: name });
  };
  const deleteView = (name: string) => { const next = views.filter((v) => v.name !== name); setViews(next); writeViews(next); if (activeView === name) setActiveView(null); };
  const sendToDialer = () => {
    const ids = rows.filter((l) => !["won", "dead"].includes(stageOf(l))).slice(0, 500).map((l) => l.id);
    if (!ids.length) { toast({ title: "Nothing to dial", description: "No open leads in this view." }); return; }
    try { sessionStorage.setItem("nl_dialer_queue", JSON.stringify({ name: activeView || "Lead Organization view", ids })); } catch { /* ignore */ }
    navigate("/employee/dialer");
  };

  const Th = ({ k, children, className = "" }: { k: SortKey; children: any; className?: string }) => (
    <th className={`px-3 py-2 text-left ${className}`}>
      <button onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : 1 }))} className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-white/55 hover:text-white">
        {children}{sort.k === k && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );
  const sel = "h-9 rounded-lg border border-white/10 bg-[hsl(215,40%,12%)] px-2 text-[12.5px] text-white outline-none";
  const presets: [string, string][] = [["all", "All"], ["meeting", "Has a meeting"], ["nomeeting", "No meeting"], ["outcome", "Needs outcome"], ["callback", "Callback set"], ["never", "Never touched"], ["undertouched", "Under 8 touches"], ["idle", "No touch in 7+ days"], ["reached", "Reached"], ["notreached", "Never reached"], ["notcalled", "Not called"], ["called", "Called"], ["called1", "Called once"], ["called2", "Called twice"], ["called3", "Called 3+ times"], ["answered", "Answered at least once"], ["neveranswered", "Called, never answered"], ["voicemail", "Voicemail left"]];

  return (
    <div className="space-y-3">
      <div className={`${box} space-y-2 p-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} />
          {STAGES.map((s) => (
            <button key={s.key} className={chip(stages.has(s.key))} onClick={() => setStages((x) => { const n = new Set(x); n.has(s.key) ? n.delete(s.key) : n.add(s.key); return n; })}>
              <span className="h-2 w-2 rounded-full" style={{ background: s.c }} />{s.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="List / territory" value={list} onChange={(e) => setList(e.target.value)} className={sel}><option value="all">All lists</option>{lists.map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="State" value={state} onChange={(e) => setState(e.target.value)} className={sel}><option value="all">All states</option>{states.map((x) => <option key={x}>{x}</option>)}</select>
          {firms.length > 0 && <select aria-label="Firm type" value={firm} onChange={(e) => setFirm(e.target.value)} className={sel}><option value="all">All firm types</option>{firms.map((x) => <option key={x}>{x}</option>)}</select>}
          <select aria-label="Show" value={flag} onChange={(e) => setFlag(e.target.value)} className={sel}>{presets.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <span className="mx-1 h-5 w-px bg-white/10" />
          <select aria-label="Date to filter by" value={dateField} onChange={(e) => setDateField(e.target.value as any)} className={sel}>
            <option value="next">Meeting date</option><option value="added">Date added</option><option value="updated">Last activity</option>
          </select>
          <input aria-label="From date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={sel} />
          <span className="text-white/40">–</span>
          <input aria-label="To date" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={sel} />
          {(q || stages.size || list !== "all" || state !== "all" || firm !== "all" || flag !== "all" || from || to) ? (
            <button className={chip(false)} onClick={() => { setQ(""); setStages(new Set()); setList("all"); setState("all"); setFirm("all"); setFlag("all"); setFrom(""); setTo(""); setActiveView(null); }}><X className="h-3.5 w-3.5" /> Clear</button>
          ) : null}
          <span className="ml-auto text-[12px] tabular-nums text-white/50">{rows.length.toLocaleString()} leads</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-2">
          <Bookmark className="h-3.5 w-3.5 text-white/40" />
          {views.length === 0 && naming === null && <span className="text-[12px] text-white/40">No saved views yet</span>}
          {views.map((v) => (
            <span key={v.name} className={`${chip(activeView === v.name)} pr-1`}>
              <button onClick={() => applyView(v)}>{v.name}</button>
              <button onClick={() => deleteView(v.name)} aria-label={`Delete view ${v.name}`} className="grid h-5 w-5 place-items-center rounded text-white/40 hover:text-white"><X className="h-3 w-3" /></button>
            </span>
          ))}
          {naming === null ? (
            <button className={chip(false)} onClick={() => setNaming(activeView || "")}>+ Save this view</button>
          ) : (
            <span className="inline-flex items-center gap-1">
              <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveView(); if (e.key === "Escape") setNaming(null); }}
                placeholder="Name this view" aria-label="View name" className="h-8 w-44 rounded-lg border border-white/15 bg-[hsl(215,40%,12%)] px-2 text-[12.5px] text-white outline-none" />
              <button className={chip(true)} onClick={saveView}>Save</button>
              <button className={chip(false)} onClick={() => setNaming(null)}>Cancel</button>
            </span>
          )}
          {!admin && (
            <button onClick={sendToDialer} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-[hsl(197,100%,45%)] px-3 text-[12px] font-bold text-white hover:bg-[hsl(197,100%,50%)]" title="Open these leads in the Dialer, in this order (up to 500)">
              <Send className="h-3.5 w-3.5" /> Send to Dialer
            </button>
          )}
        </div>
      </div>

      <div className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[1180px] text-[13px]">
          <thead className="border-b border-white/10 bg-white/[0.03]">
            <tr><Th k="business">Client</Th><Th k="stage">Stage</Th><Th k="next">Next meeting</Th><Th k="calls">Calls</Th><Th k="touches">Touches</Th><Th k="touched">Last touch</Th><Th k="last">Last outcome</Th><th className="px-3 py-2 text-left text-[10.5px] font-bold uppercase tracking-wider text-white/55">Follow-up</th><Th k="value">Value</Th><Th k="added">Added</Th><th className="px-3 py-2" /></tr>
          </thead>
          <tbody>
            {rows.slice(page * PER, page * PER + PER).map((l) => {
              const f = facts[l.id]; const lo = lastOutcome(l); const d = l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined;
              return (
                <tr key={l.id} className="border-b border-white/[0.06] hover:bg-white/[0.03]">
                  <td className="px-3 py-2"><button onClick={() => openLead(l.id)} className="text-left"><p className="font-semibold text-white hover:underline">{l.business_name || "Unnamed"}</p><p className="text-[11px] text-white/45">{[l.owner_name, l.city && `${l.city}${l.state ? `, ${l.state}` : ""}`, l.list_name].filter(Boolean).join(" · ")}</p></button></td>
                  <td className="px-3 py-2"><StagePill stage={stageOf(l)} /></td>
                  <td className="px-3 py-2">{f?.next ? <div><p className="mb-1 text-[11px] text-white/55">{KIND[f.next.meeting_kind || ""] || "Meeting"} · {fmtWhen(f.next.starts_at)}</p><Countdown to={f.next.starts_at} now={now} size="sm" /></div> : <span className="text-white/30">—</span>}</td>
                  <td className="px-3 py-2 text-[11.5px] tabular-nums text-white/70">{(() => { const cs = data.calls[l.id]; return cs?.calls ? <><b className="text-white">Called {cs.calls}</b><p className={`text-[10.5px] ${cs.answered ? "text-emerald-300/80" : "text-white/40"}`}>Answered {cs.answered}{cs.voicemails ? ` · VM ${cs.voicemails}` : ""}</p></> : <span className="text-white/30">Not called</span>; })()}</td>
                  <td className="px-3 py-2 text-[11.5px] tabular-nums text-white/70">{(() => { const sm = data.sums[l.id]; return sm ? <><b className="text-white">{sm.total}</b><p className="text-[10.5px] text-white/40">{sm.calls}c · {sm.texts}t · {sm.linkedin}li · {sm.emails}e</p></> : "—"; })()}</td>
                  <td className="px-3 py-2 text-[11.5px] text-white/65">{(() => { const t = data.sums[l.id]?.lastOutbound; return t ? <>{ago(t.at, now)}<p className="text-[10.5px] text-white/40">{t.channel}</p></> : <span className="text-white/30">never</span>; })()}</td>
                  <td className="px-3 py-2 text-[12px] text-white/70">{lo ? <>{lo.label}<p className="text-[10.5px] text-white/40">{fmtDay(lo.timestamp)}</p></> : <span className="text-white/30">—</span>}</td>
                  <td className="px-3 py-2 text-[12px]">
                    {f && f.open.length > 0 ? <span className="font-semibold text-[hsl(0,85%,72%)]">Log outcome</span>
                      : l.callback_at ? <span className="text-[hsl(38,95%,65%)]">Callback {fmtWhen(l.callback_at)}</span> : <span className="text-white/30">—</span>}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-white/75">{d ? money(dealValue(d)) : <span className="text-white/30">—</span>}</td>
                  <td className="px-3 py-2 text-[12px] text-white/55">{fmtDay(l.created_at)}</td>
                  <td className="px-3 py-2 text-right"><div className="flex items-center justify-end gap-1.5">{leadPhone(l) && <a href={`tel:${leadPhone(l)}`} aria-label={`Call ${l.business_name}`} className="grid h-7 w-7 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><Phone className="h-3.5 w-3.5" /></a>}<FormsMenu lead={formsLead(l)} /></div></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={11} className="py-10 text-center text-white/40">No leads match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > PER && (
        <div className="flex items-center justify-center gap-2 text-[12px] text-white/60">
          <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className={chip(false)}>Previous</button>
          <span className="tabular-nums">{page * PER + 1}–{Math.min(rows.length, page * PER + PER)} of {rows.length.toLocaleString()}</span>
          <button disabled={(page + 1) * PER >= rows.length} onClick={() => setPage((p) => p + 1)} className={chip(false)}>Next</button>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Meetings ───────────────────────── */

function Meetings({ data, now, openLead, leadById }: { data: Data; now: number; openLead: (id: string) => void; leadById: Record<string, Lead> }) {
  const [kind, setKind] = useState("all");
  const [prep, setPrep] = useState<Ev | null>(null);
  const up = data.events.filter((e) => isMeeting(e) && new Date(e.starts_at).getTime() >= now - 60 * 60_000 && (!e.attendance || e.attendance === "pending") && (kind === "all" || e.meeting_kind === kind));
  const startOf = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const t0 = startOf(new Date(now));
  const groups: [string, Ev[]][] = [
    ["Today", up.filter((e) => startOf(new Date(e.starts_at)) === t0)],
    ["Tomorrow", up.filter((e) => startOf(new Date(e.starts_at)) === t0 + 86400_000)],
    ["This week", up.filter((e) => { const s = startOf(new Date(e.starts_at)); return s > t0 + 86400_000 && s < t0 + 7 * 86400_000; })],
    ["Later", up.filter((e) => startOf(new Date(e.starts_at)) >= t0 + 7 * 86400_000)],
  ];
  const next = up[0];
  return (
    <div className="space-y-4">
      {next && (
        <section className={`${box} flex flex-wrap items-center justify-between gap-4 p-5`} style={{ borderLeft: "3px solid hsl(197,100%,60%)" }}>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[hsl(197,100%,68%)]">Next meeting · {KIND[next.meeting_kind || ""] || "Meeting"}</p>
            <button onClick={() => next.lead_id && openLead(next.lead_id)} className="text-left text-xl font-bold text-white hover:underline">{(next.lead_id && leadById[next.lead_id]?.business_name) || next.title}</button>
            <p className="text-[12px] text-white/50">{fmtWhen(next.starts_at)}</p>
          </div>
          <Countdown to={next.starts_at} now={now} size="lg" />
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        {[["all", "All"], ["discovery", "Discovery"], ["closing", "Closing"], ["onboarding", "Onboarding"], ["check_in", "Check-in"]].map(([v, l]) => <button key={v} className={chip(kind === v)} onClick={() => setKind(v)}>{l}</button>)}
      </div>
      {up.length === 0 && <div className={box}><ExampleRows note="No upcoming meetings. They list like this:" rows={[{ primary: "Discovery · Summit Wealth Partners", secondary: "Dana Lee · Niko Dvortcsak", meta: "Thu 10:00 AM" }, { primary: "Closing · Harbor Financial", secondary: "Sam Ortiz · Niko Dvortcsak", meta: "Fri 2:30 PM" }]} /></div>}
      {groups.filter(([, l]) => l.length).map(([label, list]) => (
        <section key={label}>
          <h2 className="mb-2 text-[12px] font-bold uppercase tracking-[0.14em] text-white/55">{label} · {list.length}</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((e) => {
              const lead = e.lead_id ? leadById[e.lead_id] : undefined;
              const st = lead ? confirmSteps(e, data.touches[lead.id] || [], now) : [];
              const live = st.filter((x) => !x.skipped);
              return <MeetingCard key={e.id} e={e} lead={lead} now={now} onOpen={() => e.lead_id && openLead(e.lead_id)} onPrep={() => setPrep(e)}
                confirm={{ done: live.filter((x) => x.done).length, total: live.length, due: live.some((x) => x.dueNow) }} />;
            })}
          </div>
        </section>
      ))}
      {prep && prep.lead_id && leadById[prep.lead_id] && <MeetingPrep e={prep} lead={leadById[prep.lead_id]} data={data} now={now} onClose={() => setPrep(null)} openLead={openLead} />}
    </div>
  );
}

/* ───────────────────────── Follow-ups ───────────────────────── */

interface Item { key: string; leadId?: string | null; title: string; sub: string; due?: string; tone: string; overdueLabel?: string; ladder?: { label: string; done: boolean }[] }

function FollowUps({ data, facts, now, openLead, leadById, compact, go }: { data: Data; facts: Facts; now: number; openLead: (id: string) => void; leadById: Record<string, Lead>; compact?: boolean; go?: (t: Tab) => void }) {
  const lanes = useMemo(() => {
    const L = (id?: string | null) => (id ? leadById[id] : undefined);
    const name = (id?: string | null) => L(id)?.business_name || "Lead";
    const outcomes: Item[] = data.events.filter((e) => needsOutcome(e, now)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((e) => ({ key: `o${e.id}`, leadId: e.lead_id, title: name(e.lead_id), sub: `${KIND[e.meeting_kind || ""] || "Meeting"} on ${fmtWhen(e.starts_at)} — log what happened`, due: e.starts_at, tone: "hsl(0,85%,65%)", overdueLabel: "since" }));
    const callbacks: Item[] = data.leads.filter((l) => l.callback_at).sort((a, b) => a.callback_at!.localeCompare(b.callback_at!))
      .map((l) => ({ key: `c${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: `Call back ${l.owner_name || ""}`.trim(), due: l.callback_at!, tone: "hsl(38,95%,60%)" }));
    const expiring: Item[] = data.leads.filter((l) => stageOf(l) === "warm").flatMap((l) => {
      const f = facts[l.id]; if (!f?.last || f.next || f.last.meeting_kind !== "discovery") return [];
      const exp = new Date(new Date(f.last.starts_at).getTime() + 24 * 3600_000).toISOString();
      return [{ key: `x${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: "Discovery done — fill Onboarding Prep (2) before it expires", due: exp, tone: "hsl(45,100%,55%)", overdueLabel: "expired" }];
    });
    const paysign: Item[] = data.leads.filter((l) => stageOf(l) === "hot").flatMap((l) => {
      const d = l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined; if (!d || d.pay_sign_status === "paid_signed") return [];
      const f = facts[l.id];
      return [{ key: `p${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: `Pay & Sign ${(d.pay_sign_status || "not sent").replace(/_/g, " ")} · ${money(dealValue(d))}`, due: f?.next?.starts_at, tone: "hsl(0,85%,65%)" }];
    });
    const noshow: Item[] = data.leads.filter((l) => l.unattended_since).map((l) => {
      const lad = noShowLadder(l, data.touches[l.id] || [], now);
      return {
        key: `n${l.id}`, leadId: l.id, title: l.business_name || "Lead",
        sub: lad.next ? `Next: ${lad.next.label}${lad.next.due > now ? ` · ${fmtWhen(new Date(lad.next.due).toISOString())}` : ""}` : "Ladder done — rebook or let it drop to Cold",
        due: new Date(new Date(l.unattended_since!).getTime() + 72 * 3600_000).toISOString(), tone: "hsl(0,85%,65%)", overdueLabel: "dropped",
        ladder: lad.steps.map((x) => ({ label: x.label, done: x.done })),
      };
    });
    const replies: Item[] = data.leads.flatMap((l) => {
      const sm = data.sums[l.id]; if (!sm?.lastReply || (sm.lastOutbound && sm.lastOutbound.at > sm.lastReply.at)) return [];
      return [{ key: `r${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: sm.lastReply.label, due: sm.lastReply.at, tone: "hsl(142,72%,55%)", overdueLabel: "waiting" }];
    });
    const nostep: Item[] = data.leads.filter((l) => ["warm", "hot"].includes(stageOf(l)) && !facts[l.id]?.next && !l.callback_at && !facts[l.id]?.open.length)
      .map((l) => ({ key: `s${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: `${STAGE[stageOf(l)].label} with nothing scheduled — book the next step`, tone: "hsl(38,95%,60%)" }));
    const tasks: Item[] = data.tasks.map((t) => ({ key: `t${t.id}`, leadId: t.related_id && leadById[t.related_id] ? t.related_id : null, title: t.title, sub: t.related_id && leadById[t.related_id] ? name(t.related_id) : "Task", due: t.due_date || undefined, tone: "hsl(197,100%,65%)" }));
    const relAt = nextReleaseAt(now), rel = new Date(relAt).toISOString();
    // Dec 31 2026 (Niko): inside a firm, a callback nobody made goes back to the pool a week after its day and time
    // (public.firm_release_stale_callbacks, hourly). NewLight's own leads keep the Friday release.
    const WEEK = 7 * 24 * 3600_000;
    const releasing: Item[] = getAccountScope()
      ? data.leads.filter((l) => l.callback_at && new Date(l.callback_at).getTime() < now && !["warm", "hot", "won"].includes(l.pipeline_stage || ""))
          .map((l) => ({ key: `z${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: `Callback was ${fmtWhen(l.callback_at!)} — goes back to the pool a week later unless you call`, due: new Date(new Date(l.callback_at!).getTime() + WEEK).toISOString(), tone: "hsl(38,95%,60%)", overdueLabel: "released" }))
      : data.leads.filter((l) => releasesFriday(l, now, relAt))
          .map((l) => ({ key: `z${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: "Never called — goes back to the pool Friday 9 PM unless you call it", due: rel, tone: "hsl(38,95%,60%)", overdueLabel: "released" }));
    return [
      { k: "Replies waiting on you", icon: MessageCircleReply, items: replies },
      { k: "Needs an outcome", icon: CheckSquare, items: outcomes },
      { k: "Callbacks", icon: Phone, items: callbacks },
      { k: "Onboarding Prep (2) before it expires", icon: Clock, items: expiring },
      { k: "Hot — waiting on Pay & Sign", icon: Flame, items: paysign },
      { k: "No-shows to rebook", icon: AlarmClock, items: noshow },
      { k: "No next step", icon: CalendarClock, items: nostep },
      { k: "Tasks", icon: ListChecks, items: tasks },
      { k: getAccountScope() ? "Released a week after the callback unless called" : "Released Friday unless called", icon: Snowflake, items: releasing },
    ];
  }, [data, facts, leadById, Math.floor(now / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = compact ? lanes.filter((l) => l.items.length) : lanes;
  return (
    <section className={compact ? `${box} p-4` : "space-y-3"}>
      {compact && (
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Don't let these slip</h2>
          {go && <button onClick={() => go("followups")} className="inline-flex items-center gap-1 text-[12px] text-[hsl(197,100%,68%)] hover:underline">All follow-ups <ChevronRight className="h-3.5 w-3.5" /></button>}
        </div>
      )}
      {compact && shown.length === 0 && <p className="py-6 text-center text-sm text-white/45">All caught up.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((lane) => (
          <div key={lane.k} className={`${box} flex max-h-[420px] flex-col overflow-hidden`}>
            <header className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-[13px] font-bold text-white"><lane.icon className="h-4 w-4 text-[hsl(197,100%,65%)]" />{lane.k}</span>
              <span className={`rounded-full px-2 text-[11px] font-bold tabular-nums ${lane.items.length ? "bg-[hsla(0,85%,60%,.18)] text-[hsl(0,85%,75%)]" : "bg-white/[0.06] text-white/45"}`}>{lane.items.length}</span>
            </header>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
              {lane.items.length === 0 && <ExampleRows className="py-1" note="Nothing here. Example:" rows={[{ primary: "Summit Wealth Partners", secondary: "Dana Lee", meta: "due today" }]} />}
              {lane.items.slice(0, compact ? 4 : 200).map((it) => {
                const lead = it.leadId ? leadById[it.leadId] : undefined;
                return (
                  <div key={it.key} className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-2" style={{ borderLeft: `3px solid ${it.tone}` }}>
                    <div className="flex items-start justify-between gap-2">
                      <button onClick={() => it.leadId && openLead(it.leadId)} className="min-w-0 text-left">
                        <p className="truncate text-[13px] font-semibold text-white">{it.title}</p>
                        <p className="truncate text-[11px] text-white/50">{it.sub}</p>
                      </button>
                      {lead && <FormsMenu lead={formsLead(lead)} />}
                    </div>
                    {it.ladder && <Ladder steps={it.ladder} />}
                    {it.due && <div className="mt-1.5"><Countdown to={it.due} now={now} size="sm" overdueLabel={it.overdueLabel || "overdue"} /></div>}
                  </div>
                );
              })}
              {compact && lane.items.length > 4 && <p className="text-center text-[11px] text-white/40">+{lane.items.length - 4} more</p>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ───────────────────────── Dead leads ───────────────────────── */

function DeadLeads({ data, now, openLead }: { data: Data; now: number; openLead: (id: string) => void }) {
  const [view, setView] = useState<"all" | "early" | "due" | "repair" | "reached" | "never">("all");
  const [q, setQ] = useState("");
  const [diedFilter, setDiedFilter] = useState<LiveStage | "any">("any");
  const [busy, setBusy] = useState<string | null>(null);
  const rows = useMemo(() => data.leads.filter((l) => stageOf(l) === "dead").map((l) => {
    const reason = deadReason(l) || "Lost";
    const diedAt = l.dead_at || lastOutcomeOf(l)?.timestamp || l.closed_out_at || l.updated_at;
    const rv = reviveAfterDays(reason);
    const reviveAt = rv.days == null ? null : new Date(new Date(diedAt).getTime() + rv.days * 86400_000).toISOString();
    return { l, reason, diedAt, rv, reviveAt, repair: REPAIR_LABELS.includes(reason.toLowerCase()), sm: data.sums[l.id] };
  }).sort((a, b) => b.diedAt.localeCompare(a.diedAt)), [data.leads, data.sums]);

  const counts = {
    all: rows.length, early: rows.filter((r) => r.sm?.killedEarly && !r.repair).length,
    due: rows.filter((r) => r.reviveAt && new Date(r.reviveAt).getTime() <= now).length, repair: rows.filter((r) => r.repair).length,
    reached: rows.filter((r) => r.sm?.reached).length, never: rows.filter((r) => !r.sm?.reached).length,
  };
  const byStage = deadByStage(rows.map((r) => r.l));
  const qq = q.trim().toLowerCase();
  const shown = rows.filter((r) => {
    if (diedFilter !== "any" && diedAtStage(r.l) !== diedFilter) return false;
    if (qq && ![r.l.business_name, r.l.owner_name, r.l.email, r.l.phone].some((v) => (v || "").toLowerCase().includes(qq))) return false;
    if (view === "early") return !!r.sm?.killedEarly && !r.repair;
    if (view === "due") return !!r.reviveAt && new Date(r.reviveAt).getTime() <= now;
    if (view === "repair") return r.repair;
    if (view === "reached") return !!r.sm?.reached;
    if (view === "never") return !r.sm?.reached;
    return true;
  });

  // Revive: back to work with a callback due now and a note of the angle to use.
  const revive = async (r: (typeof rows)[number]) => {
    setBusy(r.l.id);
    const db = supabase as any;
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await db.from("nl_bdr_leads").update({ status: "contacted", closed_out_at: null, closed_out_reason: null, callback_at: new Date().toISOString(), callback_set_at: new Date().toISOString() }).eq("id", r.l.id);
    if (!error) await db.from("crm_activities").insert({ client_id: r.l.client_id, related_type: "bdr_lead", related_id: r.l.id, activity_type: "note", activity_note: `Revived (was: ${r.reason}). ${r.rv.angle}`, created_by: user?.id ?? null });
    setBusy(null);
    if (error) { toast({ title: "Couldn't revive", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Revived", description: `${r.l.business_name || "Lead"} is in your callbacks now.` });
    data.reload();
  };

  const tabsDef: [typeof view, string][] = [["all", "All dead"], ["early", "Killed early"], ["due", "Revive due"], ["reached", "Were reached"], ["never", "Never reached"], ["repair", "Fix data"]];
  return (
    <div className="space-y-3">
      <div className={`${box} space-y-2 p-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} />
          {tabsDef.map(([k, label]) => <button key={k} className={chip(view === k)} onClick={() => setView(k)}>{label} <b className="tabular-nums">{counts[k]}</b></button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-white/45">Died at</span>
          <button className={chip(diedFilter === "any")} onClick={() => setDiedFilter("any")}>Any stage <b className="tabular-nums">{rows.length}</b></button>
          {LIVE_STAGES.map((s) => <button key={s} className={chip(diedFilter === s)} onClick={() => setDiedFilter(s)}>{STAGE[s].label} <b className="tabular-nums">{byStage[s]}</b></button>)}
        </div>
        <p className="text-[11px] text-white/45"><b className="text-white/70">Killed early</b> = fewer than 6 calls and fewer than 8 total touches before it died — most of these were never really worked. <b className="text-white/70">Revive due</b> = the right time to try again for why it died.</p>
      </div>
      <div className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[1080px] text-[13px]">
          <thead className="border-b border-white/10 bg-white/[0.03] text-[10.5px] font-bold uppercase tracking-wider text-white/55">
            <tr><th className="px-3 py-2 text-left">Client</th><th className="px-3 py-2 text-left">Why it died</th><th className="px-3 py-2 text-left">Reached?</th><th className="px-3 py-2 text-left">Follow-ups</th><th className="px-3 py-2 text-left">Touch dates</th><th className="px-3 py-2 text-left">Revive</th><th className="px-3 py-2" /></tr>
          </thead>
          <tbody>
            {shown.slice(0, 300).map((r) => {
              const t = (data.touches[r.l.id] || []).filter((x) => x.outbound);
              return (
                <tr key={r.l.id} className="border-b border-white/[0.06] align-top hover:bg-white/[0.03]">
                  <td className="px-3 py-2.5"><button onClick={() => openLead(r.l.id)} className="text-left"><p className="font-semibold text-white hover:underline">{r.l.business_name || "Unnamed"}</p><p className="text-[11px] text-white/45">{[r.l.owner_name, r.l.city].filter(Boolean).join(" · ")}</p></button>
                    {r.sm?.killedEarly && !r.repair && <span className="mt-1 inline-block rounded-full bg-[hsla(38,95%,55%,.16)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[hsl(38,95%,68%)]">Killed early</span>}</td>
                  <td className="px-3 py-2.5 text-[12px] text-white/75">{r.reason}<p className="text-[10.5px] font-semibold" style={{ color: STAGE[diedAtStage(r.l)].c }}>{diedAtLabel(r.l)}</p><p className="text-[10.5px] text-white/40">{fmtDay(r.diedAt)}{r.l.objection_category ? ` · ${r.l.objection_category}` : ""}</p></td>
                  <td className="px-3 py-2.5 text-[12px]">{r.sm?.reached ? <span className="text-[hsl(142,72%,60%)]">Yes</span> : <span className="text-white/50">Never</span>}</td>
                  <td className="px-3 py-2.5 text-[11.5px] tabular-nums text-white/70"><b className="text-white">{r.sm?.total || 0}</b> touches<p className="text-[10.5px] text-white/40">{r.sm?.calls || 0} calls · {r.sm?.texts || 0} texts · {r.sm?.linkedin || 0} LinkedIn · {r.sm?.emails || 0} emails · {r.sm?.meetings || 0} mtgs</p></td>
                  <td className="px-3 py-2.5 text-[11px] text-white/60">{t.length ? <ul className="space-y-0.5">{t.slice(0, 4).map((x, i) => <li key={i}>{fmtDay(x.at)} · {x.channel} · <span className="text-white/45">{x.label}</span></li>)}{t.length > 4 && <li className="text-white/40">+{t.length - 4} more (open profile)</li>}</ul> : <span className="text-white/35">No touches logged</span>}</td>
                  <td className="px-3 py-2.5 text-[11.5px]">{r.repair ? <span className="text-white/55">Fix the contact details</span> : r.reviveAt ? <div><Countdown to={r.reviveAt} now={now} size="sm" overdueLabel="due" /><p className="mt-1 max-w-[220px] text-[10.5px] text-white/45">{r.rv.angle}</p></div> : "—"}</td>
                  <td className="px-3 py-2.5 text-right">
                    {r.repair ? <button onClick={() => openLead(r.l.id)} className={chip(false)}>Fix data</button>
                      : <button disabled={busy === r.l.id} onClick={() => revive(r)} className={chip(false)}>{busy === r.l.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Revive"}</button>}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && <tr><td colSpan={7} className="py-4"><ExampleRows note="No dead leads here. A dead lead shows like this:" rows={[{ primary: "Coastline Advisors · Not interested", secondary: "Reached · 6 calls · 3 texts", meta: "Revive in 180 days" }]} /></td></tr>}
          </tbody>
        </table>
      </div>
      {shown.length > 300 && <p className="text-center text-[11px] text-white/40">Showing 300 of {shown.length} — search or pick a filter to narrow it.</p>}
    </div>
  );
}

/* ───────────────────────── Daily game plan ───────────────────────── */

const H = 3600_000;

/** No-show rebook ladder. A step is done once a matching touch is logged after the no-show. */
function noShowLadder(l: Lead, t: Touch[], now: number) {
  const s = new Date(l.unattended_since || 0).getTime();
  const out = (from: number) => t.filter((x) => x.outbound && ["call", "text", "email", "linkedin"].includes(x.channel) && new Date(x.at).getTime() >= from && new Date(x.at).getTime() <= now);
  const a0 = out(s);
  const steps = [
    { label: "Call + text now", due: s, done: a0.some((x) => x.channel === "call") && a0.some((x) => x.channel === "text") },
    { label: "Email the same day", due: s + 3 * H, done: a0.some((x) => x.channel === "email") },
    { label: "Call again (+24h)", due: s + 24 * H, done: out(s + 20 * H).some((x) => x.channel === "call") },
    { label: "Final attempt (+48h)", due: s + 48 * H, done: out(s + 44 * H).length > 0 },
  ];
  return { steps, next: steps.find((x) => !x.done) };
}

function Ladder({ steps }: { steps: { label: string; done: boolean }[] }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1" aria-label="Rebook steps">
      {steps.map((x, i) => (
        <span key={i} title={x.label} className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] ${x.done ? "border-[hsla(142,72%,50%,.5)] text-[hsl(142,72%,65%)]" : "border-white/10 text-white/45"}`}>
          {x.done ? <Check className="h-2.5 w-2.5" /> : <span className="tabular-nums">{i + 1}</span>}{x.label}
        </span>
      ))}
    </div>
  );
}

interface PlanItem { key: string; lead: Lead; rank: number; action: string; why: string; due?: string; overdueLabel?: string; tone: string }
const RANKS = ["Hot deadline", "Reply waiting", "Rebook no-show", "Onboarding Prep (2) expiring", "Callback due", "Log outcome", "Under-touched"];
const SKIP_KEY = "nl_gameplan_skip";
const todayKey = () => new Date().toLocaleDateString("en-CA");
const readSkips = (): Set<string> => { try { const v = JSON.parse(localStorage.getItem(SKIP_KEY) || "null"); return new Set(v?.date === todayKey() ? v.keys : []); } catch { return new Set(); } };

/** One ranked list of what to do today — the most urgent money first. */
function useGamePlan(data: Data, facts: Facts, now: number): PlanItem[] {
  return useMemo(() => {
    const items: PlanItem[] = [];
    const endOfDay = new Date(now); endOfDay.setHours(23, 59, 59, 999);
    for (const l of data.leads) {
      const st = stageOf(l); const f = facts[l.id]; const sm = data.sums[l.id];
      if (st === "hot") {
        const d = l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined;
        if (d?.pay_sign_status !== "paid_signed") items.push({ key: `h${l.id}`, lead: l, rank: 0, action: "Get Pay & Sign done", why: `Pay & Sign ${(d?.pay_sign_status || "not sent").replace(/_/g, " ")}${d ? ` · ${money(dealValue(d))}` : ""}`, due: f?.next?.starts_at, tone: "hsl(0,85%,65%)" });
      }
      if (sm?.lastReply && !(sm.lastOutbound && sm.lastOutbound.at > sm.lastReply.at)) items.push({ key: `r${l.id}`, lead: l, rank: 1, action: "Reply", why: sm.lastReply.label, due: sm.lastReply.at, overdueLabel: "waiting", tone: "hsl(142,72%,55%)" });
      if (l.unattended_since) {
        const lad = noShowLadder(l, data.touches[l.id] || [], now);
        items.push({ key: `n${l.id}`, lead: l, rank: 2, action: lad.next?.label || "Rebook", why: "No-show — drops to Cold at 72h", due: new Date(new Date(l.unattended_since).getTime() + 72 * H).toISOString(), overdueLabel: "dropped", tone: "hsl(0,85%,65%)" });
      }
      if (st === "warm" && f?.last && !f.next && f.last.meeting_kind === "discovery") {
        const exp = new Date(f.last.starts_at).getTime() + 24 * H;
        if (exp > now) items.push({ key: `x${l.id}`, lead: l, rank: 3, action: "Fill Onboarding Prep (2)", why: "Discovery done — expires at 24h", due: new Date(exp).toISOString(), overdueLabel: "expired", tone: "hsl(45,100%,55%)" });
      }
      if (l.callback_at && new Date(l.callback_at).getTime() <= endOfDay.getTime()) items.push({ key: `c${l.id}`, lead: l, rank: 4, action: "Call back", why: `Callback ${fmtWhen(l.callback_at)}`, due: l.callback_at, tone: "hsl(38,95%,60%)" });
      if (f?.open.length) items.push({ key: `o${l.id}`, lead: l, rank: 5, action: "Log the outcome", why: `${KIND[f.open[0].meeting_kind || ""] || "Meeting"} on ${fmtWhen(f.open[0].starts_at)}`, due: f.open[0].starts_at, overdueLabel: "since", tone: "hsl(0,85%,65%)" });
      if (["cold", "warm"].includes(st) && sm && sm.total > 0 && sm.total < 8 && !l.callback_at && !f?.next && sm.lastOutbound && now - new Date(sm.lastOutbound.at).getTime() > 2 * 86400_000)
        items.push({ key: `u${l.id}`, lead: l, rank: 6, action: "Touch again", why: `${sm.total} touch${sm.total === 1 ? "" : "es"} · last ${ago(sm.lastOutbound.at, now)} (${sm.lastOutbound.channel})`, tone: "hsl(197,100%,65%)" });
    }
    const seen = new Set<string>();
    const ts = (x: PlanItem) => (x.due ? new Date(x.due).getTime() : 9e15);
    return items.sort((a, b) => a.rank - b.rank || ts(a) - ts(b)).filter((x) => (seen.has(x.lead.id) ? false : (seen.add(x.lead.id), true)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.leads, data.deals, data.sums, data.touches, facts, Math.floor(now / 60_000)]);
}

function GamePlan({ data, facts, now, openLead }: { data: Data; facts: Facts; now: number; openLead: (id: string) => void }) {
  const all = useGamePlan(data, facts, now);
  const [skips, setSkips] = useState<Set<string>>(readSkips);
  const [more, setMore] = useState(false);
  const list = all.filter((x) => !skips.has(x.key));
  const skip = (k: string) => {
    const n = new Set(skips); n.add(k); setSkips(n);
    try { localStorage.setItem(SKIP_KEY, JSON.stringify({ date: todayKey(), keys: [...n] })); } catch { /* ignore */ }
  };
  const shown = more ? list : list.slice(0, 10);
  const byRank = RANKS.map((r, i) => ({ r, n: list.filter((x) => x.rank === i).length })).filter((x) => x.n);
  return (
    <section className={`${box} p-4`} style={{ borderTop: "3px solid hsl(197,100%,60%)" }}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-white"><Target className="h-4 w-4 text-[hsl(197,100%,65%)]" /> Today's game plan · {list.length}</h2>
        <div className="flex flex-wrap gap-1">{byRank.map((x) => <span key={x.r} className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] text-white/60">{x.r} <b className="tabular-nums text-white">{x.n}</b></span>)}</div>
      </div>
      {list.length === 0 ? <p className="py-6 text-center text-sm text-white/45">Nothing urgent. Work new leads in the Dialer.</p> : (
        <ol className="divide-y divide-white/[0.07]">
          {shown.map((it, i) => (
            <li key={it.key} className="flex flex-wrap items-center gap-2 py-2">
              <span className="w-5 shrink-0 text-right text-[11px] font-bold tabular-nums text-white/35">{i + 1}</span>
              <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: it.tone }} />
              <button onClick={() => openLead(it.lead.id)} className="min-w-0 flex-1 text-left">
                <p className="truncate text-[13px] font-semibold text-white hover:underline"><span style={{ color: it.tone }}>{it.action}</span> · {it.lead.business_name || "Unnamed"}</p>
                <p className="truncate text-[11px] text-white/50">{[it.lead.owner_name, it.why].filter(Boolean).join(" · ")}</p>
              </button>
              <span className="flex shrink-0 items-center gap-1.5">
                {it.due && <Countdown to={it.due} now={now} size="sm" overdueLabel={it.overdueLabel || "overdue"} />}
                {leadPhone(it.lead) && <a href={`tel:${leadPhone(it.lead)}`} aria-label={`Call ${it.lead.business_name}`} className="grid h-7 w-7 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><Phone className="h-3.5 w-3.5" /></a>}
                <FormsMenu lead={formsLead(it.lead)} />
                <button onClick={() => skip(it.key)} title="Skip for today" aria-label="Skip for today" className="grid h-7 w-7 place-items-center rounded-full border border-white/10 text-white/40 hover:text-white"><EyeOff className="h-3.5 w-3.5" /></button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-2 flex gap-2">
        {list.length > 10 && <button onClick={() => setMore((v) => !v)} className="flex-1 rounded-lg border border-white/10 py-2 text-[12px] font-semibold text-white/70 hover:text-white">{more ? "Show top 10" : `See all ${list.length}`}</button>}
        {skips.size > 0 && <button onClick={() => { setSkips(new Set()); try { localStorage.removeItem(SKIP_KEY); } catch { /* ignore */ } }} className="rounded-lg border border-white/10 px-3 py-2 text-[12px] text-white/50 hover:text-white">Show {skips.size} skipped</button>}
      </div>
    </section>
  );
}

/* ───────────────────────── Meeting confirm & prep ───────────────────────── */

const CONFIRMS = [
  { key: "booked", label: "At booking", before: Infinity },
  { key: "24h", label: "24 hours before", before: 24 * H },
  { key: "1h", label: "1 hour before", before: 1 * H },
  { key: "5m", label: "5 minutes before", before: 5 * 60_000 },
];
const confirmNote = (key: string, e: Ev) => `Confirm sent (${key}) · ${fmtWhen(e.starts_at)}`;
function confirmSteps(e: Ev, t: Touch[], now: number) {
  const start = new Date(e.starts_at).getTime();
  return CONFIRMS.map((c) => {
    const dueAt = c.before === Infinity ? 0 : start - c.before;
    const done = t.some((x) => x.label === confirmNote(c.key, e));
    const passed = now > start;
    return { ...c, dueAt, done, skipped: !done && passed, dueNow: !done && !passed && now >= dueAt };
  });
}
function confirmText(key: string, e: Ev, l: Lead) {
  const first = (l.owner_name || "").trim().split(/\s+/)[0] || "there";
  const when = fmtWhen(e.starts_at); const time = new Date(e.starts_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const link = !e.is_external && e.zoom_join_url ? ` Zoom: ${e.zoom_join_url}` : "";
  const what = e.meeting_kind === "closing" ? "our follow-up call" : "our call";
  switch (key) {
    case "booked": return `Hi ${first}, you're confirmed for ${what} on ${when}.${link} Reply here if anything changes.`;
    case "24h": return `Hi ${first}, looking forward to ${what} tomorrow at ${time}.${link}`;
    case "1h": return `Hi ${first}, quick reminder — we're on at ${time}, about an hour from now.${link}`;
    default: return `Hi ${first}, jumping on now.${link}`;
  }
}

function MeetingPrep({ e, lead, data, now, onClose, openLead }: { e: Ev; lead: Lead; data: Data; now: number; onClose: () => void; openLead: (id: string) => void }) {
  const { user } = useWorkspace();
  const [dn, setDn] = useState<any>(null);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    (supabase as any).from("nl_discovery_numbers").select("current_revenue,current_revenue_period,current_clients,new_clients_12m,their_number,goal_revenue,goal_revenue_period").eq("lead_id", lead.id).maybeSingle()
      .then(({ data: d }: any) => setDn(d || false));
  }, [lead.id]);
  const steps = confirmSteps(e, data.touches[lead.id] || [], now).map((x) => (marked.has(x.key) ? { ...x, done: true, dueNow: false, skipped: false } : x));
  const copy = async (key: string) => { try { await navigator.clipboard.writeText(confirmText(key, e, lead)); setCopied(key); setTimeout(() => setCopied(null), 1500); } catch { toast({ title: "Couldn't copy", variant: "destructive" }); } };
  const mark = async (key: string) => {
    setMarked((m) => new Set(m).add(key));
    const { error } = await (supabase as any).from("crm_activities").insert({ client_id: lead.client_id, related_type: "bdr_lead", related_id: lead.id, activity_type: "text", activity_note: confirmNote(key, e), created_by: user?.id ?? null });
    if (error) { setMarked((m) => { const n = new Set(m); n.delete(key); return n; }); toast({ title: "Couldn't log it", description: error.message, variant: "destructive" }); return; }
    data.reload();
  };
  const sm = data.sums[lead.id]; const lo = lastOutcome(lead);
  const resched = data.events.filter((x) => x.lead_id === lead.id && x.attendance === "rescheduled").length;
  const noShows = data.events.filter((x) => x.lead_id === lead.id && x.attendance === "no_show").length;
  const per = (p: string | null) => (p === "month" ? "/mo" : "/yr");
  const num = (v: any) => (v == null ? null : Number(v));
  const facts: [string, string | null][] = dn ? [
    ["Revenue today", num(dn.current_revenue) != null ? `${money(num(dn.current_revenue)!)}${per(dn.current_revenue_period)}` : null],
    ["Clients today", num(dn.current_clients) != null ? String(num(dn.current_clients)) : null],
    ["New clients, last 12 mo", num(dn.new_clients_12m) != null ? String(num(dn.new_clients_12m)) : null],
    ["Their number", num(dn.their_number) != null ? `${money(num(dn.their_number)!)}/yr` : null],
    ["Goal", num(dn.goal_revenue) != null ? `${money(num(dn.goal_revenue)!)}${per(dn.goal_revenue_period)}` : null],
  ] : [];
  const phone = leadPhone(lead);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[88dvh] max-w-xl overflow-y-auto border-white/10 bg-[hsl(215,45%,9%)] text-white">
        <DialogHeader><DialogTitle>{lead.business_name || "Meeting"} · {KIND[e.meeting_kind || ""] || "Meeting"}</DialogTitle></DialogHeader>
        <p className="-mt-2 text-[12px] text-white/55">{[lead.owner_name, fmtWhen(e.starts_at)].filter(Boolean).join(" · ")}</p>
        <div className="flex items-center gap-2"><Countdown to={e.starts_at} now={now} size="sm" overdueLabel="started" />{phone && <a href={`sms:${phone}`} className={chip(false)}>Open text</a>}{phone && <a href={`tel:${phone}`} className={chip(false)}><Phone className="h-3.5 w-3.5" /> Call</a>}</div>

        <section>
          <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">Confirmations</h3>
          <div className="space-y-1.5">
            {steps.map((x) => (
              <div key={x.key} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5" style={{ borderLeft: `3px solid ${x.done ? "hsl(142,72%,50%)" : x.dueNow ? "hsl(38,95%,60%)" : "hsla(0,0%,100%,.15)"}` }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold">{x.label}
                    <span className="ml-2 text-[11px] font-normal text-white/45">{x.done ? "sent" : x.skipped ? "missed" : x.dueNow ? "due now" : x.dueAt ? `at ${fmtWhen(new Date(x.dueAt).toISOString())}` : ""}</span>
                  </span>
                  <span className="flex gap-1.5">
                    <button onClick={() => copy(x.key)} className={chip(false)}>{copied === x.key ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === x.key ? "Copied" : "Copy text"}</button>
                    {!x.done && <button onClick={() => mark(x.key)} className={chip(x.dueNow)}><Check className="h-3.5 w-3.5" /> Mark sent</button>}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-white/50">{confirmText(x.key, e, lead)}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">Prep snapshot</h3>
          <div className="grid grid-cols-2 gap-1.5 text-[12px]">
            {[
              ["Touches", sm ? `${sm.total} · ${sm.calls} calls, ${sm.texts} texts, ${sm.emails} emails` : "—"],
              ["Reached", sm?.reached ? "Yes" : "Never"],
              ["Last outcome", lo ? `${lo.label} · ${fmtDay(lo.timestamp)}` : "—"],
              ["Objection", lead.objection_category || "—"],
              ["Rescheduled", resched ? `${resched}×` : "Never"],
              ["No-shows", noShows ? `${noShows}×` : "None"],
              ...facts.filter(([, v]) => v),
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5"><p className="text-[10px] uppercase tracking-wider text-white/40">{k}</p><p className="text-white/85">{v}</p></div>
            ))}
          </div>
          {dn === false && <p className="mt-1.5 text-[11px] text-white/40">No discovery numbers saved yet — fill them in the Calculator.</p>}
          {lead.notes && <p className="mt-2 whitespace-pre-wrap rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[12px] text-white/70">{lead.notes}</p>}
        </section>
        <div className="flex justify-between gap-2"><button onClick={() => { onClose(); openLead(lead.id); }} className={chip(false)}>Open profile</button><FormsMenu lead={formsLead(lead)} className="h-8" /></div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Admin: salesmen board ───────────────────────── */

function SalesmenBoard({ data, now, reps, repIds, onPick, openLead }: { data: Data; now: number; reps: Record<string, string>; repIds: string[]; onPick: (id: string) => void; openLead: (id: string) => void }) {
  const [dlg, setDlg] = useState<{ title: string; items: Acct[] } | null>(null);
  const rows = useMemo(() => repIds.map((id) => {
    const L = data.leads.filter((l) => l.user_id === id);
    const by: Record<Stage, Lead[]> = { cold: [], warm: [], hot: [], won: [], expired: [], dead: [] };
    L.forEach((l) => by[stageOf(l)].push(l));
    const evs = data.events.filter((e) => e.user_id === id && isMeeting(e));
    const wk = evs.filter((e) => { const t = new Date(e.starts_at).getTime(); return t >= now && t < now + 7 * 86400_000 && (!e.attendance || e.attendance === "pending"); });
    const open = evs.filter((e) => needsOutcome(e, now));
    const byId = Object.fromEntries(L.map((l) => [l.id, l]));
    const never = L.filter((l) => stageOf(l) === "cold" && !data.sums[l.id]?.total);
    const early = by.dead.filter((l) => data.sums[l.id]?.killedEarly);
    const replies = L.filter((l) => { const s = data.sums[l.id]; return s?.lastReply && !(s.lastOutbound && s.lastOutbound.at > s.lastReply.at); });
    return { id, name: reps[id] || "Salesman", total: L.length, by, wk, open, byId, never, early, replies };
  }), [data, repIds, reps, Math.floor(now / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const acct = (ls: Lead[], why: (l: Lead) => string): Acct[] => ls.map((l) => ({ lead: l, why: why(l) }));
  const cell = (n: number, title: string, items: () => Acct[], tone?: string) => (
    <td className="px-2 py-2 text-center">
      <button disabled={!n} onClick={() => setDlg({ title, items: items() })} className="min-w-[2.5rem] rounded-md px-2 py-1 font-bold tabular-nums transition hover:bg-white/[0.06] disabled:font-normal disabled:text-white/25" style={{ color: n ? tone : undefined }}>{n}</button>
    </td>
  );
  const evAcct = (r: (typeof rows)[number], evs: Ev[], label: string): Acct[] => evs.flatMap((e) => (e.lead_id && r.byId[e.lead_id] ? [{ lead: r.byId[e.lead_id], why: `${KIND[e.meeting_kind || ""] || "Meeting"} · ${label}`, due: e.starts_at, overdueLabel: "since" }] : []));
  return (
    <section className={`${box} overflow-x-auto`}>
      <div className="flex items-center gap-1.5 px-4 pt-3 text-sm font-bold text-white"><Users className="h-4 w-4 text-[hsl(197,100%,65%)]" /> Salesmen · click a number to see the accounts, a name to open their view</div>
      <table className="mt-2 w-full min-w-[980px] text-[13px]">
        <thead className="border-y border-white/10 bg-white/[0.03] text-[10.5px] font-bold uppercase tracking-wider text-white/55">
          <tr>
            <th className="px-3 py-2 text-left">Salesman</th><th className="px-2 py-2">Leads</th>
            {STAGES.map((s) => <th key={s.key} className="px-2 py-2" style={{ color: s.c }}>{s.label}</th>)}
            <th className="px-2 py-2">Never touched</th><th className="px-2 py-2">Dead early</th><th className="px-2 py-2">Meetings 7d</th><th className="px-2 py-2">Needs outcome</th><th className="px-2 py-2">Replies waiting</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-white/[0.06] hover:bg-white/[0.03]">
              <td className="px-3 py-2"><button onClick={() => onPick(r.id)} className="font-semibold text-white hover:underline">{r.name}</button></td>
              <td className="px-2 py-2 text-center tabular-nums text-white/75">{r.total.toLocaleString()}</td>
              {STAGES.map((s) => <Fragment key={s.key}>{cell(r.by[s.key].length, `${r.name} · ${s.label}`, () => acct(r.by[s.key], (l) => s.key === "dead" ? deadReason(l) || "Lost" : `${data.sums[l.id]?.total || 0} touches`), s.c)}</Fragment>)}
              {cell(r.never.length, `${r.name} · never touched`, () => acct(r.never, (l) => `Added ${fmtDay(l.created_at)}`), "hsl(38,95%,60%)")}
              {cell(r.early.length, `${r.name} · dead after too few touches`, () => acct(r.early, (l) => `${data.sums[l.id].calls} calls · ${data.sums[l.id].total} touches`), "hsl(0,85%,65%)")}
              {cell(r.wk.length, `${r.name} · meetings next 7 days`, () => evAcct(r, r.wk, "upcoming"), "hsl(197,100%,68%)")}
              {cell(r.open.length, `${r.name} · meetings with no outcome`, () => evAcct(r, r.open, "not logged"), "hsl(0,85%,65%)")}
              {cell(r.replies.length, `${r.name} · replies waiting`, () => acct(r.replies, (l) => data.sums[l.id].lastReply!.label), "hsl(142,72%,55%)")}
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={14} className="py-8 text-center text-white/40">No salesmen with leads yet.</td></tr>}
        </tbody>
      </table>
      {dlg && <AccountsDialog title={dlg.title} items={dlg.items} now={now} onClose={() => setDlg(null)} openLead={openLead} />}
    </section>
  );
}
