import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, ListChecks, TrendingUp, Sparkles, Snowflake, Flame, Thermometer, Trophy, X, CalendarClock, ClipboardCheck, UserX, Repeat2, ArrowRight } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, money, db, NotReady } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { monitorAlerts } from "@/lib/firmWorkspace";
import { scoreboard } from "@/lib/firmDialRules";
import { firmInsights } from "@/lib/firmInsights";
import { PeriodBar, PeriodSelect } from "@/components/pipeline/SalesmanTrackingTable";
import { periodAt, type Period } from "@/lib/periods";
import { CHANNELS, channelStatus, STATUS_CLS } from "@/lib/firmChannels";
import { useFirmDraft } from "./firmDraftHook";
import { FirmLiveBelt, ZONE, RED, type BeltStep, type Zone } from "@/components/firm/FirmLiveBelt";

/**
 * Firm AI Insights (rebuilt Dec 15 2026 as a variation of NewLight's AI Insights page, AdminPipeline):
 * Dashboard tab = live Cold/Warm/Hot/Won belt, overdue alert, revenue opportunity headline, Meetings & tasks,
 * Cold/Warm/Hot/Won stage widgets that open into tables, No-shows & follow-ups, salesmen tracking, setup needed.
 * Today switch (everything shows today) or a period per section; salesman filter. Second tab: AI Growth Advisor.
 * Oversight only: the firm's salesmen do the dialing in their own accounts.
 */
type SectionKey = "belt" | "meetings" | "tasks" | "stages" | "noshows" | "salesmen";
const within = (iso: string | null | undefined, p: Period) => !!iso && new Date(iso) >= p.start && new Date(iso) < p.end;
const TALK = ["talked", "callback", "booked", "not_interested"];
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const PANEL = "rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,7%,.88)] backdrop-blur-xl";
const SUB = { background: "hsla(0,0%,100%,.03)", border: "1px solid hsla(0,0%,100%,.08)" };

function Panel({ title, icon: Icon, control, children, accent = "hsl(197,92%,68%)", right }: { title: string; icon?: any; control?: ReactNode; children: ReactNode; accent?: string; right?: ReactNode }) {
  return (
    <section className={`${PANEL} p-4 sm:p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">{Icon && <Icon className="h-3.5 w-3.5" style={{ color: accent }} />}{title}</p>
        <div className="flex items-center gap-2">{control}{right}</div>
      </div>
      {children}
    </section>
  );
}

function Rate({ label, a, b, caption, accent }: { label: string; a: number; b: number; caption: string; accent: string }) {
  const r = pct(a, b);
  return (
    <div className="rounded-xl p-3.5" style={SUB}>
      <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold">{label}</p>
      <p className="text-3xl font-bold tabular-nums leading-none mt-2" style={{ color: accent }}>{r == null ? "—" : `${r}%`}</p>
      <p className="text-[10px] text-white/35 tabular-nums mt-1">n={b}{b > 0 && b < 10 ? " · low confidence" : ""}</p>
      <p className="text-[11px] text-white/45 leading-snug mt-1">{caption}</p>
    </div>
  );
}

export default function FirmOverview() {
  const { firm, steps, words } = useFirm();
  const d = useFirmData(firm.id);
  const { draft } = useFirmDraft(firm.id);
  const access = draft ? { ...(draft.access1 || {}), ...(draft.access2 || {}) } : null;
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const [tab, setTab] = useState<"overview" | "advisor">("overview");
  const [todayMode, setTodayMode] = useState(true);
  const [rep, setRep] = useState("");
  const [periods, setPeriods] = useState<Record<SectionKey, Period>>(() => ({ belt: periodAt("week"), meetings: periodAt("week"), tasks: periodAt("week"), stages: periodAt("month"), noshows: periodAt("week"), salesmen: periodAt("month") }));
  const [calls, setCalls] = useState<any[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [pool, setPool] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [reps, setReps] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  const [zoneOpen, setZoneOpen] = useState<Zone | null>(null);
  const has3 = steps.includes(3);
  const ins = firm.firm_type === "insurance";

  // Live like ours: quiet reload every 5 minutes (light on the database) and when you come back to the tab.
  useEffect(() => {
    const bump = () => { if (document.visibilityState === "visible") setTick((t) => t + 1); };
    const i = setInterval(bump, 300_000);
    document.addEventListener("visibilitychange", bump);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", bump); };
  }, []);
  useEffect(() => {
    (async () => {
      const [c, m, p, t, lr] = await Promise.all([
        db.from("firm_calls").select("rep_id, outcome, called_at, objection, lead_id").eq("client_id", firm.id).gte("called_at", new Date(Date.now() - 180 * 864e5).toISOString()).order("called_at", { ascending: false }).limit(10000),
        db.from("firm_meetings").select("id, rep_id, household_id, lead_id, kind, starts_at, outcome, next_stage, objections").eq("client_id", firm.id).gte("starts_at", new Date(Date.now() - 365 * 864e5).toISOString()).limit(5000),
        db.from("firm_lead_pool").select("id, business_name, contact_name, city, state, status, assigned_to, created_at").eq("client_id", firm.id).limit(5000),
        db.from("firm_monitor_items").select("id, kind, title, due_at, household_id, created_at").eq("client_id", firm.id).eq("status", "open"),
        db.from("firm_lead_rules").select("rep_user_id, rep_name").eq("client_id", firm.id),
      ]);
      setCalls(c.data || []); setMeetings(m.data || []); setPool(p.data || []); setTasks(t.data || []);
      const ids = [...new Set([...(c.data || []), ...(m.data || [])].map((x: any) => x.rep_id).filter(Boolean))] as string[];
      const names: Record<string, string> = Object.fromEntries((lr.data || []).filter((r: any) => r.rep_user_id).map((r: any) => [r.rep_user_id, r.rep_name]));
      if (ids.length) { const { data: e } = await db.from("employee_profiles").select("user_id, full_name").in("user_id", ids); for (const x of e || []) if (x.full_name) names[x.user_id] = x.full_name; }
      setReps(names); setLoaded(true);
    })();
  }, [firm.id, tick]);

  const alerts = useMemo(() => monitorAlerts(d.households, d.members, d.holdings), [d.households, d.members, d.holdings]);
  const poolNew = pool.filter((x) => x.status === "new").length;
  const insights = useMemo(() => firmInsights({ calls, meetings, households: d.households, poolNew, alerts: alerts.length, stages, repNames: reps }), [calls, meetings, d.households, poolNew, alerts.length, stages, reps]);
  if (d.missing) return <><PageHeader title="AI Insights" /><NotReady /></>;

  const now = new Date();
  const today = periodAt("day");
  const rangeOf = (k: SectionKey) => (todayMode ? today : periods[k]);
  const setP = (k: SectionKey) => (p: Period) => setPeriods((o) => ({ ...o, [k]: p }));
  const bar = (k: SectionKey) => (todayMode ? undefined : <PeriodBar value={periods[k]} onChange={setP(k)} />);
  const sel = (k: SectionKey) => (todayMode ? undefined : <PeriodSelect value={periods[k]} onChange={setP(k)} />);
  const mine = <T extends { rep_id?: string | null }>(l: T[]) => (rep ? l.filter((x) => x.rep_id === rep) : l);
  const C = mine(calls); const M = mine(meetings);
  const hh = (id?: string | null) => d.households.find((h) => h.id === id);
  const lead = (id?: string | null) => pool.find((p) => p.id === id);
  const who = (m: { household_id?: string | null; lead_id?: string | null }) => hh(m.household_id)?.name || lead(m.lead_id)?.business_name || lead(m.lead_id)?.contact_name || "—";
  const repName = (id?: string | null) => (id && reps[id]) || (id ? "Salesman" : "Unassigned");
  const won = stages[stages.length - 1];
  const clients = d.households.filter((h) => h.status === "client");
  const prospects = d.households.filter((h) => h.status === "prospect");
  const lc = (w: string) => (w === w.toUpperCase() ? w : w.toLowerCase());
  const label = (p: Period) => (todayMode ? "today" : p.grain === "all" ? "all time" : p.label);

  // ── Live belt: the firm's steps, Cold → Warm → Hot → Won ──
  const bR = rangeOf("belt");
  const bCalls = C.filter((c) => within(c.called_at, bR)); const bMeet = M.filter((m) => within(m.starts_at, bR));
  const talks = bCalls.filter((c) => TALK.includes(c.outcome));
  const booked = bCalls.filter((c) => c.outcome === "booked");
  const set = bMeet.filter((m) => !m.outcome);
  const late = set.filter((m) => new Date(m.starts_at) < now);
  const held = bMeet.filter((m) => m.outcome === "attended");
  const wonM = held.filter((m) => m.next_stage === won);
  const hotStages = stages.slice(Math.ceil((stages.length - 1) * 0.67), -1);
  const inHot = prospects.filter((h) => hotStages.includes(h.stage || ""));
  const freshPool = pool.filter((p) => p.status === "new" && (!rep || p.assigned_to === rep));
  const callRow = (c: any) => ({ primary: lead(c.lead_id)?.business_name || lead(c.lead_id)?.contact_name || "Lead", secondary: `${c.outcome.replace(/_/g, " ")} · ${repName(c.rep_id)}`, when: `${fmtDay(c.called_at)} ${fmtTime(c.called_at)}` });
  const meetRow = (m: any) => ({ primary: who(m), secondary: `${m.kind} · ${repName(m.rep_id)}`, when: `${fmtDay(m.starts_at)} ${fmtTime(m.starts_at)}`, late: !m.outcome && new Date(m.starts_at) < now });
  const belt: BeltStep[] = [
    { id: "pool", z: "cold", t: "Fresh leads", small: "in the pool", n: freshPool.length, sub: "not called yet", rows: freshPool.map((p) => ({ primary: p.business_name || p.contact_name || "Lead", secondary: [p.city, p.state].filter(Boolean).join(", "), when: repName(p.assigned_to) })) },
    { id: "dials", z: "cold", t: "Dials", small: "calls made", n: bCalls.length, sub: label(bR), rows: bCalls.map(callRow) },
    { id: "talks", z: "cold", t: "Conversations", small: "reached a person", n: talks.length, sub: `${pct(talks.length, bCalls.length) ?? 0}% of dials`, rows: talks.map(callRow) },
    { id: "booked", z: "warm", t: "Booked", small: "meeting set on a call", n: booked.length, sub: `${pct(booked.length, talks.length) ?? 0}% of conversations`, rows: booked.map(callRow) },
    { id: "set", z: "warm", t: "Meetings set", small: "waiting to happen", n: set.length, sub: "no outcome yet", late: late.length, lateLabel: "outcome late", rows: set.sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(meetRow) },
    { id: "held", z: "hot", t: "Held", small: "meetings attended", n: held.length, sub: label(bR), rows: held.map(meetRow) },
    { id: "late", z: "hot", t: ins ? "Quoting / applied" : "Proposal / paperwork", small: "late stages", n: inHot.length, sub: money(inHot.reduce((t, h) => t + (h.value_amount || 0), 0)), rows: inHot.map((h) => ({ primary: h.name, secondary: h.stage || "", when: money(h.value_amount) })) },
    { id: "won", z: "won", t: `${words.clients} won`, small: `moved to ${won || "won"}`, n: wonM.length, sub: label(bR), rows: wonM.map(meetRow) },
  ];

  // ── Revenue opportunity headline ──
  const allHeld = M.filter((m) => m.outcome === "attended"); const allWon = allHeld.filter((m) => m.next_stage === won);
  const resolved = M.filter((m) => m.outcome === "attended" || m.outcome === "no_show");
  const allTalks = C.filter((c) => TALK.includes(c.outcome)); const allBooked = C.filter((c) => c.outcome === "booked");
  const closeRate = allHeld.length ? allWon.length / allHeld.length : 0;
  const openValue = prospects.reduce((t, h) => t + (h.value_amount || 0), 0);
  const book = clients.reduce((t, h) => t + (h.value_amount || 0), 0);
  const expected = openValue * closeRate;
  // Advisory: AUM × a 1% fee is the usual way to size it; insurance values are already premium.
  const feeNote = ins ? "premium" : "at a 1% advisory fee";
  const toFees = (v: number) => (ins ? v : v * 0.01);

  // ── Meetings & tasks ──
  const mR = rangeOf("meetings"); const meetList = M.filter((m) => within(m.starts_at, mR)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const tR = rangeOf("tasks");
  const taskList = tasks.filter((t) => t.kind !== "setup" && (!t.due_at || within(t.due_at + "T12:00:00Z", tR) || new Date(t.due_at) < now));
  const setup = tasks.filter((t) => t.kind === "setup");

  // ── Stage widgets ──
  const sR = rangeOf("stages");
  const zoneOf = (h: { status: string; stage: string | null }): Zone => {
    if (h.status === "client") return "won";
    const i = Math.max(0, stages.indexOf(h.stage || stages[0])); if (i >= stages.length - 1) return "won";
    const f = i / Math.max(1, stages.length - 1); return f < 0.34 ? "cold" : f < 0.67 ? "warm" : "hot";
  };
  const stageRows = [...prospects, ...clients].filter((h) => sR.grain === "all" || within(h.last_contact_at || h.created_at, sR));
  const META: Record<Zone, { label: string; icon: any; hint: string }> = {
    cold: { label: "Cold", icon: Snowflake, hint: "Early stages: first contact" },
    warm: { label: "Warm", icon: Thermometer, hint: "Meeting booked or held" },
    hot: { label: "Hot", icon: Flame, hint: ins ? "Quoting and applications" : "Proposal and paperwork" },
    won: { label: "Won", icon: Trophy, hint: `${words.clients} (${ins ? "policy issued" : "signed"})` },
  };
  const zoneList = (z: Zone) => stageRows.filter((h) => zoneOf(h) === z);

  // ── No-shows & follow-ups ──
  const nR = rangeOf("noshows");
  const noShows = M.filter((m) => m.outcome === "no_show" && within(m.starts_at, nR));
  const followUps = M.filter((m) => m.outcome === "rescheduled" && within(m.starts_at, nR));

  // ── Salesmen ──
  const salR = rangeOf("salesmen");
  const repIds = [...new Set([...C, ...M].map((x) => x.rep_id || ""))].filter((x) => !rep || x === rep);
  const repRows = repIds.map((id) => ({ id, r: scoreboard(calls.filter((c) => (c.rep_id || "") === id && new Date(c.called_at) < salR.end), meetings.filter((m) => (m.rep_id || "") === id && new Date(m.starts_at) < salR.end), won, salR.start) })).sort((a, b) => b.r.booked - a.r.booked);

  const toneIcon = { bad: AlertTriangle, warn: AlertTriangle, info: Info, good: CheckCircle2 };
  const toneCls = { bad: "border-rose-500/35 text-rose-300", warn: "border-amber-500/35 text-amber-300", info: "border-sky-500/35 text-sky-300", good: "border-emerald-500/35 text-emerald-300" };
  const toneBar = { bad: "hsl(0,85%,66%)", warn: "hsl(38,95%,58%)", info: "hsl(197,92%,68%)", good: "hsl(152,62%,50%)" };
  const repList = Object.entries(reps);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader title="AI Insights" sub={has3 ? "Your day: what's moving through the pipeline today, what's late and who's on it" : "Your growth channels, your book and who needs a touch, at a glance"} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
          {[{ k: "overview", l: "Dashboard" }, { k: "advisor", l: "AI Growth Advisor" }].map((t) => (
            <button key={t.k} onClick={() => setTab(t.k as any)} className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${tab === t.k ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>{t.l}</button>
          ))}
        </div>
        {tab === "overview" && (
          <div className="flex items-center gap-2">
            <button type="button" role="switch" aria-checked={todayMode} onClick={() => setTodayMode((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold text-white ${todayMode ? "border-[hsla(197,100%,60%,.5)] bg-[hsla(197,100%,55%,.15)]" : "border-white/10 bg-white/5"}`}>
              <span className={`relative h-3.5 w-6 shrink-0 rounded-full transition-colors ${todayMode ? "bg-[hsl(197,100%,45%)]" : "bg-white/20"}`}><span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all ${todayMode ? "left-[12px]" : "left-0.5"}`} /></span>
              Today
            </button>
            {has3 && (
              <select value={rep} onChange={(e) => setRep(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
                <option value="" className="bg-[hsl(215,35%,12%)]">All salesmen</option>
                {repList.map(([id, n]) => <option key={id} value={id} className="bg-[hsl(215,35%,12%)]">{n}</option>)}
              </select>
            )}
          </div>
        )}
      </div>

      {tab === "overview" && (
        <>
          {has3 && <FirmLiveBelt steps={belt} loading={!loaded} control={bar("belt")} title={todayMode ? `${rep ? repName(rep) + "'s" : "Today's"} pipeline · live` : `Pipeline · ${label(bR)}`} />}

          {late.length > 0 && (
            <Link to="/firm/meetings" className="flex items-center gap-3 rounded-2xl border p-3.5 text-sm" style={{ borderColor: "hsla(0,85%,60%,.35)", background: "hsla(0,85%,60%,.08)", color: RED }}>
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="flex-1"><b>{late.length} meeting outcome{late.length > 1 ? "s" : ""} overdue.</b> <span className="text-white/60">Log them in the Meeting Vault so the pipeline and statistics stay right.</span></span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}

          {!has3 && (
            <Panel title="Your growth channels" icon={TrendingUp} right={<Link to="/firm/marketing?view=live" className="text-[11px] text-[hsl(197,100%,68%)] hover:underline">Live modules</Link>}>
              {([1, 2] as const).filter((n) => steps.includes(n)).map((n) => (
                <div key={n} className="mb-3 last:mb-0">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">{n === 1 ? "Step One · Get found" : "Step Two · Fill the calendar"}</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {CHANNELS.filter((c) => c.step === n).map((c) => (
                      <Link key={c.k} to={`/firm/marketing?c=${c.k}`} className="group flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-white/[0.06]" style={SUB}>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: `hsla(${c.hue},85%,62%,.14)`, boxShadow: `inset 0 0 0 1px hsla(${c.hue},85%,62%,.35)` }}><c.icon className="h-4 w-4" style={{ color: `hsl(${c.hue},85%,62%)` }} /></span>
                        <span className="min-w-0"><span className="block text-sm font-semibold text-white">{c.l}</span><span className="block text-[11px] leading-snug text-white/45">{c.tagline}</span></span>
                        {(() => { const st = channelStatus(c.k, access); return st ? <span title={st.detail} className={`ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_CLS[st.tone]}`}>{st.label}</span> : null; })()}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3">
                {[{ l: "Book today", v: money(book), s: `${clients.length} ${words.clients.toLowerCase()}` }, { l: ins ? "Annual premium" : "Est. annual fees", v: money(toFees(book)), s: feeNote }, { l: "Prospects", v: prospects.length, s: money(openValue) + " open" }].map((x) => (
                  <div key={x.l}><p className="text-[10px] text-white/45">{x.l}</p><p className="text-lg font-bold tabular-nums text-white">{x.v}</p><p className="text-[10px] text-white/35">{x.s}</p></div>
                ))}
              </div>
            </Panel>
          )}

          {has3 && <Panel title="Revenue opportunity" icon={TrendingUp} right={<Link to="/firm/statistics/revenue" className="text-[11px] text-[hsl(197,100%,68%)] hover:underline">Statistics</Link>}>
            <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr]">
              <div className="rounded-xl p-4" style={{ ...SUB, background: "linear-gradient(135deg, hsla(152,62%,45%,.10), hsla(211,96%,60%,.06))" }}>
                <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold">Expected from today's open pipeline</p>
                <p className="mt-2 text-4xl font-bold tabular-nums leading-none" style={{ color: ZONE.won }}>{d.loading || !loaded ? "—" : money(expected)}</p>
                <p className={`mt-1.5 text-[11px] text-white/50 ${d.loading || !loaded ? "invisible" : ""}`}>{money(openValue)} open {ins ? "premium" : lc(words.value)} across {prospects.length} prospects × your {Math.round(closeRate * 100)}% close rate after a held meeting{!ins && <> ≈ <b className="text-white/75">{money(toFees(expected))}/yr</b> {feeNote}</>}.</p>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3">
                  {[{ l: "Book today", v: money(book), s: `${clients.length} ${words.clients.toLowerCase()}` }, { l: ins ? "Annual premium" : "Est. annual fees", v: money(toFees(book)), s: feeNote }, { l: "Avg. " + words.client.toLowerCase(), v: money(clients.length ? book / clients.length : null), s: lc(words.value) }].map((x) => (
                    <div key={x.l}><p className="text-[10px] text-white/45">{x.l}</p><p className="text-lg font-bold tabular-nums text-white">{x.v}</p><p className="text-[10px] text-white/35">{x.s}</p></div>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Rate label="Booking rate" a={allBooked.length} b={allTalks.length} caption="Conversations that booked a meeting (6 months)" accent={ZONE.warm} />
                <Rate label="Show rate" a={allHeld.length} b={resolved.length} caption="Booked meetings that happened" accent={ZONE.hot} />
                <Rate label="Close rate" a={allWon.length} b={allHeld.length} caption={`Held meetings that became ${words.clients.toLowerCase()}`} accent={ZONE.won} />
                <Rate label="Reach rate" a={allTalks.length} b={C.length} caption="Dials that reached a person" accent={ZONE.cold} />
              </div>
            </div>
          </Panel>}

          <div>
            <p className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{has3 ? "Meetings & tasks" : "Tasks"}</p>
            <div className={`grid items-start gap-4 ${has3 ? "lg:grid-cols-2" : ""}`}>
              {has3 && <Panel title="Meetings" icon={CalendarClock} control={sel("meetings")} right={<Link to="/firm/calendar" className="text-[11px] text-[hsl(197,100%,68%)] hover:underline">Calendar</Link>}>
                {meetList.length ? (
                  <div className="space-y-1.5">
                    {meetList.slice(0, 8).map((m) => {
                      const isLate = !m.outcome && new Date(m.starts_at) < now;
                      const st = m.outcome === "attended" ? { t: "Held", c: ZONE.won } : m.outcome === "no_show" ? { t: "No-show", c: RED } : m.outcome === "rescheduled" ? { t: "Moved", c: ZONE.warm } : m.outcome === "cancelled" ? { t: "Cancelled", c: "hsla(0,0%,100%,.4)" } : isLate ? { t: "Log outcome", c: RED } : { t: "Upcoming", c: ZONE.cold };
                      return (
                        <div key={m.id} className="flex items-center gap-3 rounded-xl px-3 py-2" style={SUB}>
                          <div className="w-14 shrink-0 text-center"><p className="text-[10px] uppercase text-white/40">{fmtDay(m.starts_at)}</p><p className="text-xs font-bold tabular-nums text-white">{fmtTime(m.starts_at)}</p></div>
                          <div className="min-w-0 flex-1"><p className="truncate text-sm text-white">{who(m)}</p><p className="truncate text-[11px] text-white/45">{m.kind} · {repName(m.rep_id)}</p></div>
                          <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: st.c, background: "hsla(0,0%,100%,.05)", boxShadow: `inset 0 0 0 1px ${st.c}` }}>{st.t}</span>
                        </div>
                      );
                    })}
                    {meetList.length > 8 && <Link to="/firm/meetings" className="block pt-1 text-xs text-[hsl(197,100%,68%)] hover:underline">See all {meetList.length}</Link>}
                  </div>
                ) : <p className="text-sm text-white/45">No meetings {label(mR)}.</p>}
              </Panel>}
              <Panel title="Tasks" icon={ClipboardCheck} control={sel("tasks")} right={<Link to="/firm/monitoring" className="text-[11px] text-[hsl(197,100%,68%)] hover:underline">Monitoring</Link>}>
                {taskList.length || alerts.length ? (
                  <div className="space-y-1.5">
                    {taskList.slice(0, 5).map((t) => {
                      const over = t.due_at && new Date(t.due_at + "T23:59:59") < now;
                      return (
                        <div key={t.id} className="flex items-center gap-3 rounded-xl px-3 py-2" style={SUB}>
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: over ? RED : ZONE.cold }} />
                          <p className="min-w-0 flex-1 truncate text-sm text-white/85">{t.title}{t.household_id && <span className="text-white/40"> · {hh(t.household_id)?.name}</span>}</p>
                          {t.due_at && <span className="text-[11px] tabular-nums" style={{ color: over ? RED : "hsla(0,0%,100%,.5)" }}>{fmtDay(t.due_at + "T12:00:00")}</span>}
                        </div>
                      );
                    })}
                    {alerts.slice(0, Math.max(0, 6 - Math.min(5, taskList.length))).map((a) => (
                      <div key={a.key} className="flex items-center gap-3 rounded-xl px-3 py-2" style={SUB}>
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ZONE.warm }} />
                        <p className="min-w-0 flex-1 truncate text-sm text-white/85">{a.title} <span className="text-white/40">· {a.household}</span></p>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-white/45">Nothing due.</p>}
              </Panel>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Pipeline stages · {label(sR)}</p>
              {bar("stages")}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {(["cold", "warm", "hot", "won"] as Zone[]).map((z) => {
                const Mt = META[z]; const active = zoneOpen === z; const list = zoneList(z);
                return (
                  <button key={z} type="button" onClick={() => setZoneOpen(active ? null : z)}
                    className={`group relative text-left rounded-2xl p-4 border transition-all overflow-hidden backdrop-blur-xl ${active ? "bg-white/[0.07]" : "bg-[hsla(222,44%,7%,.88)] hover:bg-white/[0.05]"}`}
                    style={{ borderColor: active ? ZONE[z] : "hsla(0,0%,100%,.1)" }}>
                    <div className="absolute inset-x-0 top-0 h-0.5" style={{ background: ZONE[z], opacity: active ? 1 : 0.5 }} />
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold" style={{ color: ZONE[z] }}><Mt.icon className="h-3.5 w-3.5" /> {Mt.label}</span>
                      <span className="text-[10px] text-white/35">{active ? "Hide" : "Open"}</span>
                    </div>
                    <div className="text-3xl font-bold tabular-nums mt-2 text-white">{d.loading ? "—" : list.length}</div>
                    <div className="text-[11px] text-white/45">{Mt.hint}</div>
                    <div className="mt-1 text-[11px] font-semibold tabular-nums" style={{ color: ZONE[z] }}>{money(list.reduce((t, h) => t + (h.value_amount || 0), 0))}</div>
                  </button>
                );
              })}
            </div>
            <AnimatePresence initial={false}>
              {zoneOpen && (
                <motion.div key="zone" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  className="rounded-2xl border bg-[hsla(222,44%,6%,.72)] backdrop-blur-xl overflow-hidden" style={{ borderColor: ZONE[zoneOpen] }}>
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                    <span className="text-sm font-semibold" style={{ color: ZONE[zoneOpen] }}>{META[zoneOpen].label} · {zoneList(zoneOpen).length}</span>
                    <button type="button" onClick={() => setZoneOpen(null)} className="p-1 text-white/45 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="max-h-80 overflow-auto">
                    <table className="w-full text-xs">
                      <thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40">{[words.client, "Stage", "City", words.value, "Last contact"].map((h) => <th key={h} className="px-4 py-2 font-semibold">{h}</th>)}</tr></thead>
                      <tbody>
                        {zoneList(zoneOpen).sort((a, b) => (b.value_amount || 0) - (a.value_amount || 0)).map((h) => (
                          <tr key={h.id} className="border-t border-white/[0.06] hover:bg-white/[0.03]">
                            <td className="px-4 py-2"><Link to={`/firm/clients?open=${h.id}`} className="text-white hover:underline">{h.name}</Link></td>
                            <td className="px-4 py-2 text-white/70">{h.status === "client" ? words.client : h.stage || "—"}</td>
                            <td className="px-4 py-2 text-white/70">{[h.city, h.state].filter(Boolean).join(", ") || "—"}</td>
                            <td className="px-4 py-2 tabular-nums text-white/80">{money(h.value_amount)}</td>
                            <td className="px-4 py-2 text-white/60">{h.last_contact_at ? fmtDay(h.last_contact_at) : "—"}</td>
                          </tr>
                        ))}
                        {!zoneList(zoneOpen).length && <tr><td colSpan={5} className="px-4 py-4 text-center text-white/40">Nobody here {label(sR)}.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {has3 && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Panel title={`No-shows · ${noShows.length}`} icon={UserX} accent={RED} control={sel("noshows")}>
                {noShows.length ? <div className="space-y-1.5">{noShows.slice(0, 6).map((m) => <div key={m.id} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm" style={SUB}><span className="truncate text-white/85">{who(m)} <span className="text-white/40">· {repName(m.rep_id)}</span></span><span className="text-[11px] text-white/50">{fmtDay(m.starts_at)}</span></div>)}</div> : <p className="text-sm text-white/45">No no-shows {label(nR)}.</p>}
              </Panel>
              <Panel title={`Follow-ups · ${followUps.length}`} icon={Repeat2} accent={ZONE.warm}>
                {followUps.length ? <div className="space-y-1.5">{followUps.slice(0, 6).map((m) => <div key={m.id} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm" style={SUB}><span className="truncate text-white/85">{who(m)} <span className="text-white/40">· rescheduled</span></span><span className="text-[11px] text-white/50">{fmtDay(m.starts_at)}</span></div>)}</div> : <p className="text-sm text-white/45">Nothing to follow up {label(nR)}.</p>}
              </Panel>
            </div>
          )}

          {has3 && (
            <Panel title="Salesmen" icon={Trophy} control={bar("salesmen")} right={<Link to="/firm/scoreboard" className="text-[11px] text-[hsl(197,100%,68%)] hover:underline">Performance</Link>}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr>{["Salesman", "Dials", "Conversations", "Booked", "Held", "Won", "Show rate", "Close rate"].map((h, i) => <th key={h} className={`whitespace-nowrap pb-2 pl-3 text-[10px] font-semibold uppercase tracking-wider text-white/40 first:pl-0 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
                  <tbody>
                    {repRows.map(({ id, r }, i) => (
                      <tr key={id || "none"} className="border-t border-white/[0.06] text-white/80">
                        <td className="py-2"><span className="mr-2 inline-grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-black" style={{ background: i === 0 ? ZONE.warm : "hsla(0,0%,100%,.5)" }}>{i + 1}</span>{repName(id || null)}</td>
                        {[r.dials, r.conversations, r.booked, r.held, r.won].map((v, j) => <td key={j} className="py-2 pl-3 text-right tabular-nums">{v}</td>)}
                        <td className="py-2 pl-3 text-right tabular-nums">{r.showRate == null ? "—" : `${r.showRate}%`}</td>
                        <td className="py-2 pl-3 text-right tabular-nums" style={{ color: ZONE.won }}>{r.closeRate == null ? "—" : `${r.closeRate}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!repRows.length && <p className="text-sm text-white/45">No sales activity yet.</p>}
              </div>
            </Panel>
          )}

          {setup.length > 0 && (
            <Panel title="Setup needed" icon={ListChecks} accent={ZONE.warm}>
              <div className="grid gap-1.5 sm:grid-cols-2">{setup.map((s) => <p key={s.id} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white/80" style={SUB}><ListChecks className="h-3.5 w-3.5 text-amber-300" /> {s.title}</p>)}</div>
            </Panel>
          )}
        </>
      )}

      {tab === "advisor" && (
        <>
          <div className="flex items-center gap-2 text-xs text-white/50"><Sparkles className="h-3.5 w-3.5" /> Built from your calls, meetings, pipeline and {words.clients.toLowerCase()}. Updates as your team works.</div>
          <div className="grid gap-3 md:grid-cols-2">
            {insights.map((i) => { const Icon = toneIcon[i.tone]; return (
              <div key={i.key} className={`relative overflow-hidden rounded-2xl border bg-[hsla(222,44%,7%,.9)] p-4 pl-5 backdrop-blur-xl ${toneCls[i.tone]}`}>
                <div className="absolute inset-y-0 left-0 w-1" style={{ background: toneBar[i.tone] }} />
                <p className="flex items-center gap-2 text-sm font-semibold"><Icon className="h-4 w-4" /> {i.title}</p>
                <p className="mt-1 text-[13px] text-white/70">{i.body}</p>
                <Link to={i.to} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold underline"><TrendingUp className="h-3 w-3" /> {i.action}</Link>
              </div>
            ); })}
          </div>
        </>
      )}
    </div>
  );
}
