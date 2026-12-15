import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Info, ChevronRight, ListChecks, TrendingUp, Sparkles } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, card, money, db, NotReady } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { monitorAlerts } from "@/lib/firmWorkspace";
import { scoreboard } from "@/lib/firmDialRules";
import { firmInsights } from "@/lib/firmInsights";
import { PeriodBar, PeriodSelect } from "@/components/pipeline/SalesmanTrackingTable";
import { periodAt, type Period } from "@/lib/periods";

/**
 * Firm admin home, built like NewLight's AI Insights (Dec 14 2026): Today switch (every section shows today) or each
 * section on its own Day/Week/Month/Quarter/Year/All picker; salesman filter; the live belt on top, then Overdue,
 * the revenue headline, Meetings & tasks, Cold/Warm/Hot/Won stages, No-shows/Follow-ups, Salesmen, Setup needed.
 * Second tab: AI Growth Advisor (insights from the firm's own data). Oversight only; salesmen do the work.
 */
type SectionKey = "belt" | "meetings" | "tasks" | "stages" | "noshows" | "salesmen";
const within = (iso: string | null | undefined, p: Period) => !!iso && new Date(iso) >= p.start && new Date(iso) < p.end;

function Section({ title, control, children, id }: { title: string; control?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className={`${card} p-5 scroll-mt-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{title}</p>
        {control}
      </div>
      {children}
    </section>
  );
}

export default function FirmOverview() {
  const { firm, steps, words } = useFirm();
  const d = useFirmData(firm.id);
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const [tab, setTab] = useState<"overview" | "advisor">("overview");
  const [todayMode, setTodayMode] = useState(true);
  const [rep, setRep] = useState("");
  const [periods, setPeriods] = useState<Record<SectionKey, Period>>(() => ({ belt: periodAt("week"), meetings: periodAt("week"), tasks: periodAt("week"), stages: periodAt("week"), noshows: periodAt("week"), salesmen: periodAt("week") }));
  const [calls, setCalls] = useState<any[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [poolNew, setPoolNew] = useState(0);
  const [tasks, setTasks] = useState<any[]>([]);
  const [reps, setReps] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(0);
  const [beltOpen, setBeltOpen] = useState<string | null>(null);
  const has3 = steps.includes(3);

  // Live like ours: quiet reload every 2 minutes and when you come back to the tab.
  useEffect(() => {
    const bump = () => { if (document.visibilityState === "visible") setTick((t) => t + 1); };
    const i = setInterval(bump, 120_000);
    document.addEventListener("visibilitychange", bump);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", bump); };
  }, []);
  useEffect(() => {
    (async () => {
      const [c, m, p, t] = await Promise.all([
        db.from("firm_calls").select("rep_id, outcome, called_at, objection, lead_id").eq("client_id", firm.id).order("called_at", { ascending: false }).limit(20000),
        db.from("firm_meetings").select("id, rep_id, household_id, kind, starts_at, outcome, next_stage, objections").eq("client_id", firm.id).limit(10000),
        db.from("firm_lead_pool").select("id", { count: "exact", head: true }).eq("client_id", firm.id).eq("status", "new"),
        db.from("firm_monitor_items").select("id, kind, title, due_at, household_id, created_at").eq("client_id", firm.id).eq("status", "open"),
      ]);
      setCalls(c.data || []); setMeetings(m.data || []); setPoolNew(p.count || 0); setTasks(t.data || []);
      const ids = [...new Set([...(c.data || []), ...(m.data || [])].map((x: any) => x.rep_id).filter(Boolean))];
      if (ids.length) { const [{ data: e }, { data: lr }] = await Promise.all([db.from("employee_profiles").select("user_id, full_name").in("user_id", ids), db.from("firm_lead_rules").select("rep_user_id, rep_name").eq("client_id", firm.id)]); setReps({ ...Object.fromEntries((lr || []).filter((x: any) => x.rep_user_id).map((x: any) => [x.rep_user_id, x.rep_name])), ...Object.fromEntries((e || []).map((x: any) => [x.user_id, x.full_name])) }); }
    })();
  }, [firm.id, tick]);

  const alerts = useMemo(() => monitorAlerts(d.households, d.members, d.holdings), [d.households, d.members, d.holdings]);
  const insights = useMemo(() => firmInsights({ calls, meetings, households: d.households, poolNew, alerts: alerts.length, stages }), [calls, meetings, d.households, poolNew, alerts.length, stages]);
  if (d.missing) return <><PageHeader title="AI Insights" /><NotReady /></>;

  const today = periodAt("day");
  const rangeOf = (k: SectionKey) => (todayMode ? today : periods[k]);
  const controlOf = (k: SectionKey) => (todayMode ? undefined : k === "tasks" || k === "meetings"
    ? <PeriodSelect value={periods[k]} onChange={(p) => setPeriods((o) => ({ ...o, [k]: p }))} />
    : <PeriodBar value={periods[k]} onChange={(p) => setPeriods((o) => ({ ...o, [k]: p }))} />);
  const mine = <T extends { rep_id?: string | null }>(l: T[]) => (rep ? l.filter((x) => x.rep_id === rep) : l);
  const C = mine(calls); const M = mine(meetings);
  const hhName = (id: string) => d.households.find((h) => h.id === id)?.name || "—";
  const repName = (id?: string | null) => (id && reps[id]) || (id ? "Rep" : "Unassigned");
  const won = stages[stages.length - 1];
  const clients = d.households.filter((h) => h.status === "client");
  const prospects = d.households.filter((h) => h.status === "prospect");

  // Live belt: Dials → Conversations → Booked → Held → Won, in the belt's range.
  const bR = rangeOf("belt");
  const bCalls = C.filter((c) => within(c.called_at, bR)); const bMeet = M.filter((m) => within(m.starts_at, bR));
  const belt = [
    { k: "dials", l: "Dials", rows: bCalls.map((c) => `${new Date(c.called_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · ${c.outcome.replace("_", " ")} · ${repName(c.rep_id)}`) },
    { k: "talks", l: "Conversations", rows: bCalls.filter((c) => ["talked", "callback", "booked", "not_interested"].includes(c.outcome)).map((c) => `${c.outcome.replace("_", " ")} · ${repName(c.rep_id)}`) },
    { k: "booked", l: "Booked", rows: bCalls.filter((c) => c.outcome === "booked").map((c) => `Booked · ${repName(c.rep_id)}`) },
    { k: "held", l: "Held", rows: bMeet.filter((m) => m.outcome === "attended").map((m) => `${hhName(m.household_id)} · ${m.kind}`) },
    { k: "won", l: "Won", rows: bMeet.filter((m) => m.outcome === "attended" && m.next_stage === won).map((m) => `${hhName(m.household_id)} → ${won}`) },
  ];
  const overdue = M.filter((m) => !m.outcome && new Date(m.starts_at) < new Date());
  const mR = rangeOf("meetings"); const meetList = M.filter((m) => within(m.starts_at, mR)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const tR = rangeOf("tasks"); const taskList = tasks.filter((t) => t.kind !== "setup" && (!t.due_at || within(t.due_at + "T12:00:00Z", tR) || new Date(t.due_at) < new Date()));
  const setup = tasks.filter((t) => t.kind === "setup");
  const sR = rangeOf("stages");
  // Cold / Warm / Hot / Won, like ours: first third of stages, middle, late, last.
  const zone = (s: string | null) => { const i = Math.max(0, stages.indexOf(s || stages[0])); if (i >= stages.length - 1) return "Won"; const f = i / Math.max(1, stages.length - 1); return f < 0.34 ? "Cold" : f < 0.67 ? "Warm" : "Hot"; };
  // Current stage of everyone active in the period (last contact or added); All time = everyone.
  const stageRows = [...prospects, ...clients].filter((h) => sR.grain === "all" || within(h.last_contact_at || h.created_at, sR));
  const zones = ["Cold", "Warm", "Hot", "Won"].map((z) => ({ z, list: stageRows.filter((h) => (h.status === "client" ? "Won" : zone(h.stage)) === z) }));
  const nR = rangeOf("noshows");
  const noShows = M.filter((m) => m.outcome === "no_show" && within(m.starts_at, nR));
  const followUps = M.filter((m) => m.outcome === "rescheduled" && within(m.starts_at, nR));
  const salR = rangeOf("salesmen");
  const repIds = [...new Set([...C, ...M].map((x) => x.rep_id || ""))];
  const repList = Object.entries(reps);
  const toneIcon = { bad: AlertTriangle, warn: AlertTriangle, info: Info, good: CheckCircle2 };
  const toneCls = { bad: "border-rose-500/30 bg-rose-500/[0.06] text-rose-300", warn: "border-amber-500/30 bg-amber-500/[0.06] text-amber-300", info: "border-sky-500/30 bg-sky-500/[0.06] text-sky-300", good: "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300" };
  const advisorLabel = steps.includes(2) ? "AI Growth Advisor" : "Insights";

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="AI Insights" sub="Your day: what's moving through the pipeline, what's late and who's on it." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
          {[{ k: "overview", l: "Dashboard" }, { k: "advisor", l: advisorLabel }].map((t) => (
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
            <select value={rep} onChange={(e) => setRep(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
              <option value="" className="bg-[hsl(215,35%,12%)]">All salesmen</option>
              {repList.map(([id, n]) => <option key={id} value={id} className="bg-[hsl(215,35%,12%)]">{n}</option>)}
            </select>
          </div>
        )}
      </div>

      {tab === "overview" && (
        <>
          {has3 && (
            <Section title="Live pipeline" control={controlOf("belt")}>
              <div className="flex items-stretch gap-1 overflow-x-auto">
                {belt.map((s, i) => (
                  <div key={s.k} className="flex items-center gap-1">
                    <button onClick={() => setBeltOpen(beltOpen === s.k ? null : s.k)} className={`min-w-[7.5rem] rounded-xl border px-3 py-2.5 text-left ${beltOpen === s.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}>
                      <p className="text-[11px] text-white/50">{s.l}</p><p className="text-2xl font-bold text-white">{s.rows.length}</p>
                    </button>
                    {i < belt.length - 1 && <ChevronRight className="h-4 w-4 shrink-0 text-white/25" />}
                  </div>
                ))}
              </div>
              {beltOpen && <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-white/10">{(belt.find((b) => b.k === beltOpen)?.rows || []).map((r, i) => <p key={i} className="border-t border-white/5 px-3 py-1.5 text-xs text-white/75 first:border-0">{r}</p>)}{!belt.find((b) => b.k === beltOpen)?.rows.length && <p className="px-3 py-2 text-xs text-white/40">Nothing here yet.</p>}</div>}
            </Section>
          )}

          {overdue.length > 0 && (
            <Link to="/firm/meetings" className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/[0.07] p-3 text-sm text-rose-200"><AlertTriangle className="h-4 w-4" /> {overdue.length} meeting outcome{overdue.length > 1 ? "s" : ""} overdue</Link>
          )}

          <Section title="Revenue">
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
              {[{ l: words.clients, v: clients.length }, { l: words.value, v: money(clients.reduce((s, h) => s + (h.value_amount || 0), 0)) }, { l: "Prospects", v: prospects.length }, { l: "Pipeline value", v: money(prospects.reduce((s, h) => s + (h.value_amount || 0), 0)) }].map((x) => (
                <div key={x.l} className="rounded-xl border border-white/10 bg-white/[0.03] p-3"><p className="text-[11px] text-white/50">{x.l}</p><p className="text-xl font-bold text-white">{x.v}</p></div>
              ))}
            </div>
          </Section>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Meetings & tasks</p>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Section title="Meetings" control={controlOf("meetings")}>
                {meetList.length ? meetList.slice(0, 10).map((m) => <div key={m.id} className="flex justify-between border-t border-white/5 py-2 text-sm first:border-0"><span className="text-white/85">{hhName(m.household_id)} <span className="text-white/40">· {m.kind}</span></span><span className={`text-xs ${m.outcome ? "text-white/50" : new Date(m.starts_at) < new Date() ? "text-rose-300" : "text-white/50"}`}>{m.outcome ? m.outcome.replace("_", "-") : new Date(m.starts_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</span></div>) : <p className="text-sm text-white/45">No meetings in this period.</p>}
              </Section>
              <Section title="Tasks" control={controlOf("tasks")}>
                {taskList.length || alerts.length ? (
                  <>{taskList.slice(0, 6).map((t) => <p key={t.id} className="border-t border-white/5 py-2 text-sm text-white/80 first:border-0">{t.title}{t.household_id ? <span className="text-white/40"> · {hhName(t.household_id)}</span> : null}</p>)}
                    {alerts.slice(0, Math.max(0, 6 - taskList.length)).map((a) => <p key={a.key} className="border-t border-white/5 py-2 text-sm text-white/80">{a.title} <span className="text-white/40">· {a.household}</span></p>)}
                    <Link to="/firm/monitoring" className="mt-2 inline-block text-xs text-[hsl(197,92%,68%)] hover:underline">See all</Link></>
                ) : <p className="text-sm text-white/45">Nothing due.</p>}
              </Section>
            </div>
          </div>

          <Section title="Cold / Warm / Hot / Won" control={controlOf("stages")}>
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
              {zones.map(({ z, list }) => (
                <Link key={z} to="/firm/pipeline" className="rounded-xl border border-white/10 bg-white/[0.03] p-3 hover:bg-white/[0.06]">
                  <p className={`text-[11px] font-semibold ${z === "Won" ? "text-emerald-300" : z === "Hot" ? "text-rose-300" : z === "Warm" ? "text-amber-300" : "text-sky-300"}`}>{z}</p>
                  <p className="text-2xl font-bold text-white">{list.length}</p><p className="text-[11px] text-white/40">{money(list.reduce((t, h) => t + (h.value_amount || 0), 0))}</p>
                </Link>
              ))}
            </div>
          </Section>

          {has3 && (
            <Section title="No-shows & follow-ups" control={controlOf("noshows")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><p className="mb-1 text-xs text-rose-300">No-shows ({noShows.length})</p>{noShows.slice(0, 6).map((m) => <p key={m.id} className="border-t border-white/5 py-1.5 text-sm text-white/80">{hhName(m.household_id)} <span className="text-white/40">· {repName(m.rep_id)}</span></p>)}</div>
                <div><p className="mb-1 text-xs text-amber-300">Rescheduled ({followUps.length})</p>{followUps.slice(0, 6).map((m) => <p key={m.id} className="border-t border-white/5 py-1.5 text-sm text-white/80">{hhName(m.household_id)} <span className="text-white/40">· {repName(m.rep_id)}</span></p>)}</div>
              </div>
            </Section>
          )}

          {has3 && (
            <Section title="Salesmen" control={controlOf("salesmen")}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm"><thead><tr>{["Rep", "Dials", "Talks", "Booked", "Held", "Won", "Show", "Close"].map((h) => <th key={h} className="pb-2 text-left text-[11px] font-semibold text-white/45">{h}</th>)}</tr></thead>
                  <tbody>{repIds.map((id) => { const r = scoreboard(calls.filter((c) => (c.rep_id || "") === id).filter((c) => new Date(c.called_at) < salR.end), meetings.filter((m) => (m.rep_id || "") === id).filter((m) => new Date(m.starts_at) < salR.end), won, salR.start); return <tr key={id || "none"} className="border-t border-white/5 text-white/80"><td className="py-2">{repName(id || null)}</td><td>{r.dials}</td><td>{r.conversations}</td><td>{r.booked}</td><td>{r.held}</td><td>{r.won}</td><td>{r.showRate == null ? "—" : `${r.showRate}%`}</td><td>{r.closeRate == null ? "—" : `${r.closeRate}%`}</td></tr>; })}</tbody></table>
                {!repIds.length && <p className="text-sm text-white/45">No sales activity yet.</p>}
              </div>
            </Section>
          )}

          {setup.length > 0 && (
            <Section title="Setup needed"><div className="space-y-1">{setup.map((s) => <p key={s.id} className="flex items-center gap-2 text-sm text-white/80"><ListChecks className="h-3.5 w-3.5 text-sky-300" /> {s.title}</p>)}</div></Section>
          )}
        </>
      )}

      {tab === "advisor" && (
        <>
          <div className="flex items-center gap-2 text-xs text-white/50"><Sparkles className="h-3.5 w-3.5" /> Built from your calls, meetings, pipeline and clients. Updates as your team works.</div>
          <div className="grid gap-3 md:grid-cols-2">
            {insights.map((i) => { const Icon = toneIcon[i.tone]; return (
              <div key={i.key} className={`rounded-2xl border p-4 ${toneCls[i.tone]}`}>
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
