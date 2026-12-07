import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlarmClock, ArrowDown, ArrowUp, CalendarClock, CheckSquare, ChevronRight, Clock, Columns3, Flame, LayoutGrid, ListChecks,
  Loader2, Phone, RefreshCw, Search, Snowflake, Sun, Table2, Trophy, Video, X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import FormsMenu from "@/components/employee/FormsMenu";

/* ───────────────────────── types & constants ───────────────────────── */

type Stage = "cold" | "warm" | "hot" | "won" | "expired";
interface Lead {
  id: string; business_name: string | null; owner_name: string | null; phone: string | null; owner_direct_phone: string | null;
  email: string | null; city: string | null; state: string | null; niche: string | null; list_name: string | null;
  pipeline_stage: string | null; status: string | null; called: boolean | null; callback_at: string | null;
  crm_deal_id: string | null; created_at: string; updated_at: string; outcome_history: { label: string; timestamp: string }[] | null;
  unattended_since: string | null; estimated_annual_value: number | null; closed_out_at: string | null;
}
interface Ev {
  id: string; lead_id: string | null; title: string | null; starts_at: string; ends_at: string | null; meeting_kind: string | null;
  attendance: string | null; source: string | null; zoom_join_url: string | null; zoom_start_url: string | null; is_external: boolean | null;
}
interface Deal { id: string; pay_sign_status: string | null; close_prep_completed_at: string | null; initial_fee: number | null; recurring_fee: number | null; billing_cadence: string | null }
interface Task { id: string; title: string; due_date: string | null; related_id: string | null; priority: string | null }

const STAGES: { key: Stage; label: string; c: string; icon: any; note: string }[] = [
  { key: "cold", label: "Cold", c: "hsl(210,25%,62%)", icon: Snowflake, note: "Not booked yet" },
  { key: "warm", label: "Warm", c: "hsl(45,100%,55%)", icon: Sun, note: "Form 1 booked" },
  { key: "hot", label: "Hot", c: "hsl(0,85%,60%)", icon: Flame, note: "Form 2 done" },
  { key: "won", label: "Won", c: "hsl(142,72%,50%)", icon: Trophy, note: "Paid & signed" },
  { key: "expired", label: "Expired", c: "hsl(215,12%,55%)", icon: Clock, note: "No Form 2 in 24h" },
];
const STAGE = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<Stage, (typeof STAGES)[number]>;
const KIND: Record<string, string> = { discovery: "Discovery", closing: "Closing", onboarding: "Onboarding", check_in: "Check-in" };

const stageOf = (l: Lead): Stage => {
  const s = (l.pipeline_stage || "").toLowerCase();
  if (s === "won" || l.status === "closed_won") return "won";
  if (s === "hot") return "hot";
  if (s === "warm" || l.status === "appointment_booked") return "warm";
  if (s === "expired_no_close_prep") return "expired";
  return "cold";
};
const isMeeting = (e: Ev) => !!e.meeting_kind && e.source !== "dialer" && !["cancelled", "rescheduled"].includes(e.attendance || "");
const needsOutcome = (e: Ev, now: number) => isMeeting(e) && new Date(e.starts_at).getTime() < now - 15 * 60_000 && (!e.attendance || e.attendance === "pending");
const dealValue = (d?: Deal) => !d ? 0 : (Number(d.initial_fee) || 0) + (Number(d.recurring_fee) || 0) * (d.billing_cadence === "annual" ? 9 : 12);
const money = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n).toLocaleString()}`;
const fmtWhen = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const fmtDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" }) : "—");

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

function useOrgData() {
  const { user } = useWorkspace();
  const [state, setState] = useState<{ loading: boolean; leads: Lead[]; events: Ev[]; deals: Record<string, Deal>; tasks: Task[] }>({ loading: true, leads: [], events: [], deals: {}, tasks: [] });
  const load = useCallback(async () => {
    if (!user?.id) return;
    const db = supabase as any;
    const leadCols = "id,business_name,owner_name,phone,owner_direct_phone,email,city,state,niche,list_name,pipeline_stage,status,called,callback_at,crm_deal_id,created_at,updated_at,outcome_history,unattended_since,estimated_annual_value,closed_out_at";
    const pageLeads = async () => {
      const out: Lead[] = [];
      for (let from = 0; from < 50000; from += 1000) {
        const { data } = await db.from("nl_bdr_leads").select(leadCols).eq("user_id", user.id).order("updated_at", { ascending: false }).range(from, from + 999);
        out.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return out;
    };
    const since = new Date(Date.now() - 120 * 86400_000).toISOString();
    const [leads, { data: events }, { data: tasks }] = await Promise.all([
      pageLeads(),
      db.from("bdr_calendar_events").select("id,lead_id,title,starts_at,ends_at,meeting_kind,attendance,source,zoom_join_url,zoom_start_url,is_external")
        .eq("user_id", user.id).neq("source", "dialer").gte("starts_at", since).order("starts_at", { ascending: true }).limit(5000),
      db.from("crm_tasks").select("id,title,due_date,related_id,priority").eq("assigned_user", user.id).eq("status", "open").order("due_date", { ascending: true }).limit(500),
    ]);
    const dealIds = [...new Set(leads.map((l) => l.crm_deal_id).filter(Boolean))] as string[];
    const deals: Record<string, Deal> = {};
    const chunks: string[][] = [];
    for (let i = 0; i < dealIds.length; i += 200) chunks.push(dealIds.slice(i, i + 200));
    const res = await Promise.all(chunks.map((ids) => db.from("crm_deals").select("id,pay_sign_status,close_prep_completed_at,initial_fee,recurring_fee,billing_cadence").in("id", ids)));
    res.forEach(({ data }: any) => (data || []).forEach((d: Deal) => { deals[d.id] = d; }));
    setState({ loading: false, leads, events: (events || []) as Ev[], deals, tasks: (tasks || []) as Task[] });
  }, [user?.id]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

/* ───────────────────────── page ───────────────────────── */

const TABS = [
  { key: "overview", label: "Overview", icon: LayoutGrid },
  { key: "pipeline", label: "Pipeline", icon: Columns3 },
  { key: "table", label: "All leads", icon: Table2 },
  { key: "meetings", label: "Meetings", icon: CalendarClock },
  { key: "followups", label: "Follow-ups", icon: ListChecks },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function LeadOrganization() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get("tab")) ? params.get("tab") : "overview") as Tab;
  const go = (t: Tab, extra: Record<string, string> = {}) => setParams({ tab: t, ...extra });
  const data = useOrgData();
  const now = useNow(1000);
  const [profile, setProfile] = useState<string | null>(null);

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
  const leadById = useMemo(() => Object.fromEntries(data.leads.map((l) => [l.id, l])), [data.leads]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[hsl(197,100%,65%)]">Work the pipeline</p>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Lead Organization</h1>
          <p className="text-xs text-white/50">Every lead, meeting and follow-up in one place — nothing slips.</p>
        </div>
        <button onClick={() => data.reload()} className={chip(false)}><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>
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
          {tab === "overview" && <Overview data={data} facts={facts} now={now} go={go} openLead={setProfile} leadById={leadById} />}
          {tab === "pipeline" && <Pipeline data={data} facts={facts} now={now} openLead={setProfile} initialStage={params.get("stage") as Stage | null} />}
          {tab === "table" && <LeadTable data={data} facts={facts} now={now} openLead={setProfile} preset={params.get("preset")} stageParam={params.get("stage")} />}
          {tab === "meetings" && <Meetings data={data} now={now} openLead={setProfile} leadById={leadById} />}
          {tab === "followups" && <FollowUps data={data} facts={facts} now={now} openLead={setProfile} leadById={leadById} />}
        </>
      )}

      <CustomerProfilePanel open={!!profile} onOpenChange={(v) => { if (!v) setProfile(null); }} leadId={profile} onUpdated={() => data.reload()} />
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

function MeetingCard({ e, lead, now, onOpen }: { e: Ev; lead?: Lead; now: number; onOpen: () => void }) {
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
      </div>
    </div>
  );
}

/* ───────────────────────── Overview ───────────────────────── */

function Overview({ data, facts, now, go, openLead, leadById }: { data: Data; facts: Facts; now: number; go: (t: Tab, x?: Record<string, string>) => void; openLead: (id: string) => void; leadById: Record<string, Lead> }) {
  const counts = useMemo(() => {
    const c: Record<Stage, number> = { cold: 0, warm: 0, hot: 0, won: 0, expired: 0 };
    data.leads.forEach((l) => { c[stageOf(l)]++; });
    return c;
  }, [data.leads]);
  const upcoming = data.events.filter((e) => isMeeting(e) && new Date(e.starts_at).getTime() >= now - 60 * 60_000 && (!e.attendance || e.attendance === "pending"));
  const today = upcoming.filter((e) => new Date(e.starts_at).toDateString() === new Date(now).toDateString()).length;
  const next24 = upcoming.filter((e) => new Date(e.starts_at).getTime() - now < 86400_000).length;
  const open = data.events.filter((e) => needsOutcome(e, now)).length;
  const callbacksDue = data.leads.filter((l) => l.callback_at && new Date(l.callback_at).getTime() < now + 86400_000).length;
  const pipelineValue = data.leads.filter((l) => stageOf(l) === "hot").reduce((a, l) => a + dealValue(l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined), 0);
  const wonValue = data.leads.filter((l) => stageOf(l) === "won").reduce((a, l) => a + dealValue(l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined), 0);

  const tiles: { k: string; v: string | number; sub: string; c: string; on: () => void }[] = [
    { k: "All leads", v: data.leads.length, sub: "everything you own", c: "hsl(197,100%,68%)", on: () => go("table") },
    ...STAGES.filter((s) => s.key !== "expired").map((s) => ({ k: s.label, v: counts[s.key], sub: s.note, c: s.c, on: () => go("pipeline", { stage: s.key }) })),
    { k: "Meetings today", v: today, sub: `${next24} in the next 24h`, c: "hsl(197,100%,68%)", on: () => go("meetings") },
    { k: "Need an outcome", v: open, sub: "past meetings not logged", c: open ? "hsl(0,85%,65%)" : "hsl(142,72%,55%)", on: () => go("followups") },
    { k: "Callbacks due", v: callbacksDue, sub: "today or overdue", c: callbacksDue ? "hsl(38,95%,60%)" : "hsl(142,72%,55%)", on: () => go("followups") },
    { k: "Hot pipeline", v: money(pipelineValue), sub: "first-year value at Form 2", c: "hsl(0,85%,65%)", on: () => go("pipeline", { stage: "hot" }) },
    { k: "Won", v: money(wonValue), sub: "first-year value closed", c: "hsl(142,72%,55%)", on: () => go("pipeline", { stage: "won" }) },
  ];
  const total = Math.max(1, data.leads.length);
  const funnel = (["cold", "warm", "hot", "won"] as Stage[]).map((k) => ({ ...STAGE[k], n: counts[k] }));
  const reached = (i: number) => funnel.slice(i).reduce((a, f) => a + f.n, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <button key={t.k} onClick={t.on} className={`${box} aspect-[4/3] p-3 text-left transition hover:border-[hsla(197,100%,60%,.45)]`}>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">{t.k}</p>
            <p className="mt-1 text-3xl font-black tabular-nums" style={{ color: t.c }}>{typeof t.v === "number" ? t.v.toLocaleString() : t.v}</p>
            <p className="mt-1 text-[11px] text-white/45">{t.sub}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className={`${box} p-4`}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Up next</h2>
            <button onClick={() => go("meetings")} className="inline-flex items-center gap-1 text-[12px] text-[hsl(197,100%,68%)] hover:underline">All meetings <ChevronRight className="h-3.5 w-3.5" /></button>
          </div>
          {upcoming.length === 0 ? <p className="py-8 text-center text-sm text-white/45">No meetings booked. Pull leads and dial — every booking shows here with a countdown.</p> : (
            <div className="grid gap-2 sm:grid-cols-2">{upcoming.slice(0, 4).map((e) => <MeetingCard key={e.id} e={e} lead={e.lead_id ? leadById[e.lead_id] : undefined} now={now} onOpen={() => e.lead_id && openLead(e.lead_id)} />)}</div>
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

      <FollowUps data={data} facts={facts} now={now} openLead={openLead} leadById={leadById} compact go={go} />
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
      <p className="text-[11px] text-white/40">Leads move up only when the next form is filled in (Form 1 → Warm, Form 2 → Hot, Form 3 → Won). Use <b>Forms ▾</b> on a card to do the next step.</p>
      <div className={`grid gap-3 ${cols.length === 1 ? "" : "lg:grid-cols-5 md:grid-cols-3"}`}>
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
                {list.slice(0, n).map((l) => <LeadCard key={l.id} l={l} f={facts[l.id]} now={now} deal={l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined} onOpen={() => openLead(l.id)} />)}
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

function LeadCard({ l, f, now, deal, onOpen }: { l: Lead; f?: Facts[string]; now: number; deal?: Deal; onOpen: () => void }) {
  const lo = lastOutcome(l);
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.035] p-2.5 transition hover:border-[hsla(197,100%,60%,.45)]">
      <div className="flex items-start justify-between gap-2">
        <button onClick={onOpen} className="min-w-0 text-left">
          <p className="truncate text-[13px] font-semibold text-white">{l.business_name || "Unnamed"}</p>
          <p className="truncate text-[11px] text-white/45">{[l.owner_name, l.city].filter(Boolean).join(" · ")}</p>
        </button>
        <FormsMenu lead={formsLead(l)} />
      </div>
      {f?.next && <div className="mt-2"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">{KIND[f.next.meeting_kind || ""] || "Meeting"} in</p><Countdown to={f.next.starts_at} now={now} size="sm" /></div>}
      {f && f.open.length > 0 && <p className="mt-2 rounded-md bg-[hsla(0,85%,60%,.12)] px-2 py-1 text-[11px] font-semibold text-[hsl(0,85%,72%)]">Log outcome · {KIND[f.open[0].meeting_kind || ""] || "meeting"} {fmtDay(f.open[0].starts_at)}</p>}
      {l.callback_at && <p className="mt-2 flex items-center gap-1 text-[11px] text-[hsl(38,95%,65%)]"><AlarmClock className="h-3.5 w-3.5" /> Callback {fmtWhen(l.callback_at)}</p>}
      {deal && stageOf(l) === "hot" && <p className="mt-2 text-[11px] text-white/55">Pay &amp; Sign: <b className="text-white/80">{(deal.pay_sign_status || "not sent").replace(/_/g, " ")}</b> · {money(dealValue(deal))}</p>}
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

type SortKey = "business" | "stage" | "next" | "last" | "added" | "updated" | "value";
function LeadTable({ data, facts, now, openLead, preset, stageParam }: { data: Data; facts: Facts; now: number; openLead: (id: string) => void; preset: string | null; stageParam: string | null }) {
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
      }
    };
    return out.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  }, [data.leads, data.deals, facts, q, stages, list, state, firm, flag, dateField, from, to, sort]);
  useEffect(() => setPage(0), [q, stages, list, state, firm, flag, dateField, from, to]);

  const Th = ({ k, children, className = "" }: { k: SortKey; children: any; className?: string }) => (
    <th className={`px-3 py-2 text-left ${className}`}>
      <button onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : 1 }))} className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-white/55 hover:text-white">
        {children}{sort.k === k && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );
  const sel = "h-9 rounded-lg border border-white/10 bg-[hsl(215,40%,12%)] px-2 text-[12.5px] text-white outline-none";
  const presets: [string, string][] = [["all", "All"], ["meeting", "Has a meeting"], ["nomeeting", "No meeting"], ["outcome", "Needs outcome"], ["callback", "Callback set"], ["notcalled", "Not called"], ["called", "Called"]];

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
            <button className={chip(false)} onClick={() => { setQ(""); setStages(new Set()); setList("all"); setState("all"); setFirm("all"); setFlag("all"); setFrom(""); setTo(""); }}><X className="h-3.5 w-3.5" /> Clear</button>
          ) : null}
          <span className="ml-auto text-[12px] tabular-nums text-white/50">{rows.length.toLocaleString()} leads</span>
        </div>
      </div>

      <div className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[980px] text-[13px]">
          <thead className="border-b border-white/10 bg-white/[0.03]">
            <tr><Th k="business">Client</Th><Th k="stage">Stage</Th><Th k="next">Next meeting</Th><Th k="last">Last outcome</Th><th className="px-3 py-2 text-left text-[10.5px] font-bold uppercase tracking-wider text-white/55">Follow-up</th><Th k="value">Value</Th><Th k="added">Added</Th><th className="px-3 py-2" /></tr>
          </thead>
          <tbody>
            {rows.slice(page * PER, page * PER + PER).map((l) => {
              const f = facts[l.id]; const lo = lastOutcome(l); const d = l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined;
              return (
                <tr key={l.id} className="border-b border-white/[0.06] hover:bg-white/[0.03]">
                  <td className="px-3 py-2"><button onClick={() => openLead(l.id)} className="text-left"><p className="font-semibold text-white hover:underline">{l.business_name || "Unnamed"}</p><p className="text-[11px] text-white/45">{[l.owner_name, l.city && `${l.city}${l.state ? `, ${l.state}` : ""}`, l.list_name].filter(Boolean).join(" · ")}</p></button></td>
                  <td className="px-3 py-2"><StagePill stage={stageOf(l)} /></td>
                  <td className="px-3 py-2">{f?.next ? <div><p className="mb-1 text-[11px] text-white/55">{KIND[f.next.meeting_kind || ""] || "Meeting"} · {fmtWhen(f.next.starts_at)}</p><Countdown to={f.next.starts_at} now={now} size="sm" /></div> : <span className="text-white/30">—</span>}</td>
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
            {rows.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-white/40">No leads match these filters.</td></tr>}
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
      {up.length === 0 && <p className={`${box} py-10 text-center text-sm text-white/45`}>No upcoming meetings.</p>}
      {groups.filter(([, l]) => l.length).map(([label, list]) => (
        <section key={label}>
          <h2 className="mb-2 text-[12px] font-bold uppercase tracking-[0.14em] text-white/55">{label} · {list.length}</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((e) => <MeetingCard key={e.id} e={e} lead={e.lead_id ? leadById[e.lead_id] : undefined} now={now} onOpen={() => e.lead_id && openLead(e.lead_id)} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ───────────────────────── Follow-ups ───────────────────────── */

interface Item { key: string; leadId?: string | null; title: string; sub: string; due?: string; tone: string; overdueLabel?: string }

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
      return [{ key: `x${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: "Discovery done — fill Form 2 before it expires", due: exp, tone: "hsl(45,100%,55%)", overdueLabel: "expired" }];
    });
    const paysign: Item[] = data.leads.filter((l) => stageOf(l) === "hot").flatMap((l) => {
      const d = l.crm_deal_id ? data.deals[l.crm_deal_id] : undefined; if (!d || d.pay_sign_status === "paid_signed") return [];
      const f = facts[l.id];
      return [{ key: `p${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: `Pay & Sign ${(d.pay_sign_status || "not sent").replace(/_/g, " ")} · ${money(dealValue(d))}`, due: f?.next?.starts_at, tone: "hsl(0,85%,65%)" }];
    });
    const noshow: Item[] = data.leads.filter((l) => l.unattended_since).map((l) => ({
      key: `n${l.id}`, leadId: l.id, title: l.business_name || "Lead", sub: "No-show — reschedule before it drops to Cold",
      due: new Date(new Date(l.unattended_since!).getTime() + 72 * 3600_000).toISOString(), tone: "hsl(0,85%,65%)", overdueLabel: "dropped",
    }));
    const tasks: Item[] = data.tasks.map((t) => ({ key: `t${t.id}`, leadId: t.related_id && leadById[t.related_id] ? t.related_id : null, title: t.title, sub: t.related_id && leadById[t.related_id] ? name(t.related_id) : "Task", due: t.due_date || undefined, tone: "hsl(197,100%,65%)" }));
    return [
      { k: "Needs an outcome", icon: CheckSquare, items: outcomes },
      { k: "Callbacks", icon: Phone, items: callbacks },
      { k: "Form 2 before it expires", icon: Clock, items: expiring },
      { k: "Hot — waiting on Pay & Sign", icon: Flame, items: paysign },
      { k: "No-shows to rebook", icon: AlarmClock, items: noshow },
      { k: "Tasks", icon: ListChecks, items: tasks },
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
              {lane.items.length === 0 && <p className="py-4 text-center text-[12px] text-white/35">Nothing here</p>}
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
