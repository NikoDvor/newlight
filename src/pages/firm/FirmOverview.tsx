import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, LayoutDashboard, Sparkles, PhoneCall, CalendarCheck2, AlertTriangle, CheckCircle2, Info, TrendingUp, ListChecks, Radio } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, Stat, card, money, db, NotReady } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { monitorAlerts } from "@/lib/firmWorkspace";
import { scoreboard, OUTCOMES } from "@/lib/firmDialRules";
import { firmInsights } from "@/lib/firmInsights";

// Firm admin home: same shape as NewLight's AI Insights (live feed, dashboard, insights). Oversight, not tasks.
type Tab = "live" | "dashboard" | "insights";
const TABS: { k: Tab; l: string; icon: any }[] = [{ k: "dashboard", l: "Dashboard", icon: LayoutDashboard }, { k: "live", l: "Live", icon: Radio }, { k: "insights", l: "Insights", icon: Sparkles }];
const PERIODS = [{ k: 1, l: "Today" }, { k: 7, l: "7 days" }, { k: 30, l: "30 days" }, { k: 90, l: "90 days" }];

export default function FirmOverview() {
  const { firm, steps, words } = useFirm();
  const d = useFirmData(firm.id);
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const [tab, setTab] = useState<Tab>("dashboard");
  const [days, setDays] = useState(7);
  const [calls, setCalls] = useState<any[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [poolNew, setPoolNew] = useState(0);
  const [setup, setSetup] = useState<any[]>([]);
  const [reps, setReps] = useState<Record<string, string>>({});
  const has3 = steps.includes(3);

  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 90 * 86400000).toISOString();
      const [c, m, p, s] = await Promise.all([
        db.from("firm_calls").select("rep_id, outcome, called_at, objection, lead_id, notes").eq("client_id", firm.id).gte("called_at", since).order("called_at", { ascending: false }).limit(10000),
        db.from("firm_meetings").select("id, rep_id, household_id, kind, starts_at, outcome, next_stage, objections").eq("client_id", firm.id).gte("starts_at", since).limit(5000),
        db.from("firm_lead_pool").select("id", { count: "exact", head: true }).eq("client_id", firm.id).eq("status", "new"),
        db.from("firm_monitor_items").select("id, title").eq("client_id", firm.id).eq("kind", "setup").eq("status", "open"),
      ]);
      setCalls(c.data || []); setMeetings(m.data || []); setPoolNew(p.count || 0); setSetup(s.data || []);
      const ids = [...new Set([...(c.data || []), ...(m.data || [])].map((x: any) => x.rep_id).filter(Boolean))];
      if (ids.length) { const { data: e } = await db.from("employee_profiles").select("user_id, full_name").in("user_id", ids); setReps(Object.fromEntries((e || []).map((x: any) => [x.user_id, x.full_name]))); }
    })();
  }, [firm.id]);

  const alerts = useMemo(() => monitorAlerts(d.households, d.members, d.holdings), [d.households, d.members, d.holdings]);
  const insights = useMemo(() => firmInsights({ calls, meetings, households: d.households, poolNew, alerts: alerts.length, stages }), [calls, meetings, d.households, poolNew, alerts.length, stages]);
  if (d.missing) return <><PageHeader title="AI Insights" /><NotReady /></>;

  const since = new Date(Date.now() - days * 86400000); if (days === 1) since.setHours(0, 0, 0, 0);
  const won = stages[stages.length - 1];
  const total = scoreboard(calls, meetings, won, since);
  const clients = d.households.filter((h) => h.status === "client");
  const prospects = d.households.filter((h) => h.status === "prospect");
  const needs = meetings.filter((m) => !m.outcome && new Date(m.starts_at) < new Date());
  const upcoming = meetings.filter((m) => !m.outcome && new Date(m.starts_at) >= new Date()).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 6);
  const noShows = meetings.filter((m) => m.outcome === "no_show" && new Date(m.starts_at) >= new Date(Date.now() - 14 * 86400000));
  const hhName = (id: string) => d.households.find((h) => h.id === id)?.name || "—";
  const repIds = [...new Set([...calls, ...meetings].map((x) => x.rep_id || "none"))];
  const repName = (id: string) => reps[id] || (id === "none" ? "Unassigned" : "Rep");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const feed = [
    ...calls.filter((c) => new Date(c.called_at) >= today).map((c) => ({ t: c.called_at, rep: c.rep_id, text: OUTCOMES.find((o) => o.k === c.outcome)?.l || c.outcome, kind: "call" })),
    ...meetings.filter((m) => m.outcome && new Date(m.starts_at) >= today).map((m) => ({ t: m.starts_at, rep: m.rep_id, text: `${m.kind}: ${m.outcome.replace("_", "-")} · ${hhName(m.household_id)}`, kind: "meeting" })),
  ].sort((a, b) => b.t.localeCompare(a.t));
  const toneIcon = { bad: AlertTriangle, warn: AlertTriangle, info: Info, good: CheckCircle2 };
  const toneCls = { bad: "border-rose-500/30 bg-rose-500/[0.06] text-rose-300", warn: "border-amber-500/30 bg-amber-500/[0.06] text-amber-300", info: "border-sky-500/30 bg-sky-500/[0.06] text-sky-300", good: "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300" };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="AI Insights" sub={`${firm.business_name} at a glance: the team, the pipeline and your clients.`} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {TABS.map((t) => <button key={t.k} onClick={() => setTab(t.k)} className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${tab === t.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55 hover:text-white"}`}><t.icon className="h-3.5 w-3.5" /> {t.l}</button>)}
        {tab === "dashboard" && <div className="ml-auto flex gap-1">{PERIODS.map((p) => <button key={p.k} onClick={() => setDays(p.k)} className={`rounded-md px-2.5 py-1 text-[11px] ${days === p.k ? "bg-white/15 text-white" : "text-white/45"}`}>{p.l}</button>)}</div>}
      </div>

      {tab === "dashboard" && (
        <div className="space-y-4">
          {(needs.length > 0 || setup.length > 0) && (
            <div className="grid gap-2 sm:grid-cols-2">
              {needs.length > 0 && <Link to="/firm/meetings" className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3 text-sm text-amber-200"><AlertTriangle className="h-4 w-4" /> {needs.length} meeting{needs.length > 1 ? "s" : ""} waiting for an outcome</Link>}
              {setup.length > 0 && <div className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3 text-sm text-sky-200"><ListChecks className="h-4 w-4" /> {setup.length} setup item{setup.length > 1 ? "s" : ""} still open</div>}
            </div>
          )}
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Stat label={words.clients} value={clients.length} />
            <Stat label={words.value} value={money(clients.reduce((s, h) => s + (h.value_amount || 0), 0))} hint="Current clients" />
            <Stat label="Prospects" value={prospects.length} />
            <Stat label="Pipeline value" value={money(prospects.reduce((s, h) => s + (h.value_amount || 0), 0))} />
          </div>
          {has3 && (
            <>
              <div className="grid gap-3 grid-cols-3 lg:grid-cols-6">
                <Stat label="Dials" value={total.dials} /><Stat label="Conversations" value={total.conversations} /><Stat label="Booked" value={total.booked} />
                <Stat label="Held" value={total.held} /><Stat label="Show rate" value={total.showRate == null ? "—" : `${total.showRate}%`} /><Stat label="Close rate" value={total.closeRate == null ? "—" : `${total.closeRate}%`} />
              </div>
              <div className={`${card} p-5`}>
                <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><TrendingUp className="h-3.5 w-3.5" /> Pipeline by stage</p>
                <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {stages.map((s, i) => {
                    const inStage = i === stages.length - 1 ? clients : prospects.filter((h) => (h.stage || stages[0]) === s);
                    return <Link key={s} to="/firm/pipeline" className="rounded-xl border border-white/10 bg-white/[0.03] p-3 hover:bg-white/[0.06]"><p className="text-[11px] text-white/50 truncate">{s}</p><p className="text-xl font-bold text-white">{inStage.length}</p><p className="text-[11px] text-white/40">{money(inStage.reduce((t, h) => t + (h.value_amount || 0), 0))}</p></Link>;
                  })}
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className={`${card} p-5`}>
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><CalendarCheck2 className="h-3.5 w-3.5" /> Upcoming meetings</p>
                  {upcoming.length ? upcoming.map((m) => <div key={m.id} className="flex justify-between border-t border-white/5 py-2 text-sm"><span className="text-white/85">{hhName(m.household_id)} <span className="text-white/40">· {m.kind}</span></span><span className="text-white/50 text-xs">{new Date(m.starts_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</span></div>) : <p className="text-sm text-white/45">Nothing booked yet.</p>}
                </div>
                <div className={`${card} p-5`}>
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">No-shows to rebook (14 days)</p>
                  {noShows.length ? noShows.map((m) => <div key={m.id} className="flex justify-between border-t border-white/5 py-2 text-sm"><span className="text-white/85">{hhName(m.household_id)}</span><span className="text-white/45 text-xs">{repName(m.rep_id || "none")}</span></div>) : <p className="text-sm text-white/45">None.</p>}
                </div>
              </div>
              <div className={`${card} p-5 overflow-x-auto`}>
                <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><PhoneCall className="h-3.5 w-3.5" /> Salesmen</p>
                <table className="w-full text-sm"><thead><tr>{["Rep", "Dials", "Talks", "Booked", "Held", "Won", "Show", "Close"].map((h) => <th key={h} className="pb-2 text-left text-[11px] font-semibold text-white/45">{h}</th>)}</tr></thead>
                  <tbody>{repIds.map((id) => { const r = scoreboard(calls.filter((c) => (c.rep_id || "none") === id), meetings.filter((m) => (m.rep_id || "none") === id), won, since); return <tr key={id} className="border-t border-white/5 text-white/80"><td className="py-2">{repName(id)}</td><td>{r.dials}</td><td>{r.conversations}</td><td>{r.booked}</td><td>{r.held}</td><td>{r.won}</td><td>{r.showRate == null ? "—" : `${r.showRate}%`}</td><td>{r.closeRate == null ? "—" : `${r.closeRate}%`}</td></tr>; })}</tbody></table>
                {!repIds.length && <p className="text-sm text-white/45">No sales activity yet. Salesmen's calls and meetings show here.</p>}
              </div>
            </>
          )}
          <div className={`${card} p-5`}>
            <div className="mb-3 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wider text-white/60">Client health</p><Link to="/firm/monitoring" className="text-xs text-[hsl(197,92%,68%)] hover:underline">See all</Link></div>
            {alerts.length ? alerts.slice(0, 6).map((a) => <div key={a.key} className="flex justify-between border-t border-white/5 py-2 text-sm"><span className="text-white/85">{a.title} <span className="text-white/40">· {a.household}</span></span><span className={`text-xs ${a.tone === "red" ? "text-red-300" : a.tone === "amber" ? "text-amber-300" : "text-sky-300"}`}>{a.due}</span></div>) : <p className="text-sm text-white/45">All clients are on track.</p>}
          </div>
          {setup.length > 0 && (
            <div className={`${card} p-5`}><p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">Setup checklist</p>{setup.map((s) => <p key={s.id} className="border-t border-white/5 py-2 text-sm text-white/75">• {s.title}</p>)}</div>
          )}
        </div>
      )}

      {tab === "live" && (
        <div className={`${card} p-5`}>
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><Activity className="h-3.5 w-3.5" /> Today, as it happens</p>
          {feed.length ? feed.slice(0, 60).map((f, i) => <div key={i} className="flex items-center gap-3 border-t border-white/5 py-2 text-sm"><span className="w-16 text-[11px] text-white/40">{new Date(f.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span><span className="text-white/85 flex-1">{f.text}</span><span className="text-[11px] text-white/45">{repName(f.rep || "none")}</span></div>)
            : <p className="text-sm text-white/45">No activity yet today. Calls and meeting outcomes appear here live.</p>}
        </div>
      )}

      {tab === "insights" && (
        <div className="grid gap-3 md:grid-cols-2">
          {insights.map((i) => { const Icon = toneIcon[i.tone]; return (
            <div key={i.key} className={`rounded-2xl border p-4 ${toneCls[i.tone]}`}>
              <p className="flex items-center gap-2 text-sm font-semibold"><Icon className="h-4 w-4" /> {i.title}</p>
              <p className="mt-1 text-[13px] text-white/70">{i.body}</p>
              <Link to={i.to} className="mt-2 inline-block text-xs font-semibold underline">{i.action}</Link>
            </div>
          ); })}
        </div>
      )}
    </div>
  );
}
