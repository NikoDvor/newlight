import { useEffect, useMemo, useState, type ReactNode } from "react";
import { NavLink, Navigate, useParams, Link } from "react-router-dom";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, LineChart, Line } from "recharts";
import { Download, ChevronDown, Clock, Flame, Phone, Trophy, AlertTriangle } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { card, db, NotReady, inputCls, money, useFirmData } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { usePlaybook } from "./firmPlaybookHook";
import { findPlay } from "@/lib/firmPlaybook";
import { Blanks } from "@/components/firm/PlaybookEditor";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { HowItWorks } from "@/components/results/ResultsParts";
import { PeriodPicker, Delta, initialPicker, type PickerState } from "@/components/insights/PeriodPicker";
import { OUTCOMES } from "@/lib/firmDialRules";
import { comparePeriod, type Period } from "@/lib/periods";
import {
  funnel, outcomeMix, trend, heatmap, objectionImpact, sourcePerf, meetingsByType, stageStats, between, logCsv,
  revenueStats, closeByMonth, lossStats, coachNotes, type SCall, type SMeeting, type SLead,
} from "@/lib/firmOutcomeStats";

/**
 * Firm Statistics (Dec 15 2026), structured like NewLight's Statistics module: same hero, same period picker
 * (any day/week/month/quarter/year/all, compared with the previous period or last year, salesman filter),
 * "How this page works" notes and the same tabs, computed from the firm's own calls, meetings, leads and clients.
 */
export const FIRM_STAT_TABS = [
  { key: "overview", label: "Overview" },
  { key: "revenue", label: "Revenue" },
  { key: "close-rates", label: "Close Rates" },
  { key: "funnel", label: "Funnel" },
  { key: "cold", label: "Cold Outreach" },
  { key: "meetings", label: "Meetings" },
  { key: "losses", label: "Losses" },
  { key: "reps", label: "By Salesman" },
  { key: "scorecard", label: "Scorecard" },
] as const;
type TabKey = (typeof FIRM_STAT_TABS)[number]["key"];
const ALL_TIME: TabKey[] = ["revenue", "scorecard"];
const HOW: Record<TabKey, string[]> = {
  overview: ["The chosen period at a glance, compared with the previous period or the same period last year.", "Use the arrows to step back through any past day, week, month, quarter or year."],
  revenue: ["Clients, what they're worth, the open pipeline and new business won by month. Always all-time."],
  "close-rates": ["Of the meetings held in the period, how many were won; show-up rates; stage-to-stage movement; and the last 6 months."],
  funnel: ["Dials → conversations → booked → held → won, with the conversion at each step, plus where open prospects sit in the pipeline."],
  cold: ["Every call outcome, the best time to call, which lead sources book meetings, and the full outcome log you can export."],
  meetings: ["How each meeting type performs: held, no-shows, moved, upcoming, show rate and wins."],
  losses: ["Where prospects are lost and why, with your playbook answer to each objection so salesmen can coach against it."],
  reps: ["Each salesman's numbers for the period. Pick a salesman in the picker to see only theirs."],
  scorecard: ["Every salesman side by side with coaching notes. Always all-time, the period picker doesn't apply."],
};
const TONE: Record<string, string> = { sky: "bg-sky-500", slate: "bg-slate-400", amber: "bg-amber-500", emerald: "bg-emerald-500", rose: "bg-rose-500" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const sel = `rounded-lg border px-2.5 py-1.5 text-xs ${inputCls}`;
const opt = "bg-[hsl(220,35%,12%)]";
const hr = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? "a" : "p"}`;
const pctS = (v: number | null) => (v == null ? "—" : `${v}%`);
const tip = { background: "hsl(218,42%,10%)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 10, fontSize: 12 };
const axis = { fill: "rgba(255,255,255,.45)", fontSize: 10 };

function Panel({ title, right, children, className = "" }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`${card} p-5 ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{title}</p>{right}</div>
      {children}
    </section>
  );
}
function Kpi({ label, value, now, before, rate, suffix = "", invert }: { label: string; value: ReactNode; now?: number | null; before?: number | null; rate?: boolean; suffix?: string; invert?: boolean }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">{label}</p>
      <p className="mt-1.5 text-2xl font-bold text-white">{value}{suffix}</p>
      {before !== undefined && <div className="mt-0.5"><Delta now={now ?? null} before={before ?? null} rate={rate} invert={invert} /></div>}
    </div>
  );
}
const Table = ({ head, children }: { head: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40">{head.map((h, i) => <th key={h} className={i ? "" : "pb-2"}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);
const Row = ({ children }: { children: ReactNode }) => <tr className="border-t border-white/5 text-white/80 [&>td]:py-2">{children}</tr>;

export default function FirmStatistics() {
  const { tab = "overview" } = useParams<{ tab?: string }>();
  const { firm, words } = useFirm();
  const d = useFirmData(firm.id);
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const { pb } = usePlaybook(firm.id, firm.firm_type);
  const won = stages[stages.length - 1];
  const [pick, setPick] = useState<PickerState>(() => initialPicker("month"));
  const [source, setSource] = useState("");
  const [mtype, setMtype] = useState("");
  const [logOutcome, setLogOutcome] = useState("");
  const [logLimit, setLogLimit] = useState(50);
  const [openObj, setOpenObj] = useState<string | null>(null);
  const [calls, setCalls] = useState<SCall[]>([]);
  const [meetings, setMeetings] = useState<SMeeting[]>([]);
  const [leads, setLeads] = useState<(SLead & { business_name?: string; contact_name?: string })[]>([]);
  const [reps, setReps] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [c, m, l, lr] = await Promise.all([
        db.from("firm_calls").select("id, rep_id, outcome, called_at, objection, lead_id, notes").eq("client_id", firm.id).order("called_at", { ascending: false }).limit(20000),
        db.from("firm_meetings").select("id, rep_id, household_id, kind, starts_at, outcome, next_stage, objections").eq("client_id", firm.id).limit(10000),
        db.from("firm_lead_pool").select("id, source, status, created_at, business_name, contact_name").eq("client_id", firm.id).limit(20000),
        db.from("firm_lead_rules").select("rep_user_id, rep_name").eq("client_id", firm.id),
      ]);
      if (c.error && /does not exist|schema cache/i.test(c.error.message)) { setMissing(true); return; }
      setCalls(c.data || []); setMeetings(m.data || []); setLeads(l.data || []);
      const ids = [...new Set([...(c.data || []), ...(m.data || [])].map((x: any) => x.rep_id).filter(Boolean))];
      const { data: e } = ids.length ? await db.from("employee_profiles").select("user_id, full_name").in("user_id", ids) : { data: [] };
      setReps({ ...Object.fromEntries((lr.data || []).filter((x: any) => x.rep_user_id).map((x: any) => [x.rep_user_id, x.rep_name])), ...Object.fromEntries((e || []).map((x: any) => [x.user_id, x.full_name])) });
      setLoading(false);
    })();
  }, [firm.id]);

  const leadById = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const sources = useMemo(() => [...new Set(leads.map((l) => l.source))].sort(), [leads]);
  const kinds = useMemo(() => [...new Set(meetings.map((m) => m.kind))].sort(), [meetings]);
  if (!FIRM_STAT_TABS.some((t) => t.key === tab)) return <Navigate to="/firm/statistics" replace />;
  if (missing || d.missing) return <><NewLightHero title="Statistics" subtitle="" /><NotReady /></>;
  const t = tab as TabKey;
  const rep = pick.rep === "all" ? "" : pick.rep;
  const repName = (id?: string | null) => (id && reps[id]) || (id ? "Salesman" : "Unassigned");
  const label = (k: string) => OUTCOMES.find((o) => o.k === k)?.l || k;
  const filt = (p: Period | null, allTime = false) => {
    if (!p && !allTime) return null;
    const inP = (iso: string) => allTime || between(iso, p!.start, p!.end);
    return {
      C: calls.filter((c) => inP(c.called_at) && (!rep || c.rep_id === rep) && (!source || leadById.get(c.lead_id || "")?.source === source)),
      M: meetings.filter((m) => inP(m.starts_at) && (!rep || m.rep_id === rep) && (!mtype || m.kind === mtype)),
    };
  };
  const cur = filt(pick.period)!;
  const prev = filt(comparePeriod(pick.period, pick.compare));
  const all = filt(null, true)!;
  const f = funnel(cur.C, cur.M, won);
  const pf = prev ? funnel(prev.C, prev.M, won) : null;
  const fr = (v: number | null) => (v == null ? null : v / 100);
  const repIds = (C: SCall[], M: SMeeting[]) => [...new Set([...C, ...M].map((x) => x.rep_id || ""))];
  const repRows = (C: SCall[], M: SMeeting[]) => repIds(C, M).map((id) => ({ id, ...funnel(C.filter((c) => (c.rep_id || "") === id), M.filter((m) => (m.rep_id || "") === id), won) })).sort((a, b) => b.booked - a.booked);
  const exportLog = (rows: SCall[]) => {
    const csv = logCsv(rows.map((c) => { const l = leadById.get(c.lead_id || ""); return { at: new Date(c.called_at).toLocaleString(), rep: repName(c.rep_id), lead: l?.business_name || l?.contact_name || "", outcome: label(c.outcome), objection: c.objection || "", notes: c.notes || "" }; }));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `${firm.business_name} outcome log.csv`; a.click(); URL.revokeObjectURL(url);
  };

  // ── Reusable blocks ──
  const funnelBlock = (
    <Panel title="Funnel">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[{ l: "Dials", v: f.dials }, { l: "Conversations", v: f.conversations, r: f.connectRate }, { l: "Booked", v: f.booked, r: f.bookRate }, { l: "Held", v: f.held, r: f.showRate }, { l: "Won", v: f.won, r: f.closeRate }].map((s) => (
          <div key={s.l}>
            <div className="rounded-xl border border-white/10 bg-gradient-to-b from-[hsla(211,96%,60%,.18)] to-transparent p-3 text-center">
              <p className="text-[10px] uppercase tracking-wider text-white/50">{s.l}</p><p className="text-xl font-bold text-white">{s.v.toLocaleString()}</p>
            </div>
            {"r" in s && <p className="mt-1 text-center text-[10px] text-sky-200/80">{pctS(s.r ?? null)} from previous step</p>}
          </div>
        ))}
      </div>
    </Panel>
  );
  const tr = trend(cur.C, cur.M, pick.period.start, pick.period.end);
  const trendBlock = (
    <Panel title={`Trend · by ${tr.grain}`}>
      <div className="h-56"><ResponsiveContainer width="100%" height="100%">
        <BarChart data={tr.rows.map((r) => ({ ...r, other: r.dials - r.conversations, talks: r.conversations - r.booked }))}>
          <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} /><XAxis dataKey="key" tick={axis} tickFormatter={(k: string) => k.slice(5)} /><YAxis tick={axis} width={28} />
          <Tooltip contentStyle={tip} /><Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="other" stackId="a" name="No conversation" fill="hsl(215,20%,45%)" /><Bar dataKey="talks" stackId="a" name="Conversation" fill="hsl(197,92%,55%)" />
          <Bar dataKey="booked" stackId="a" name="Booked" fill="hsl(152,70%,45%)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer></div>
    </Panel>
  );
  const objs = objectionImpact(cur.C, cur.M);
  const objectionsBlock = (
    <Panel title="Objections">
      {!objs.length ? <p className="text-sm text-white/40">No objections logged in this range.</p> : <div className="space-y-1.5">
        {objs.slice(0, 10).map((o) => { const play = findPlay(pb, o.objection); return (
          <div key={o.objection} className="rounded-lg border border-white/10 bg-white/[0.03]">
            <button onClick={() => setOpenObj(openObj === o.objection ? null : o.objection)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
              <span className="flex-1 text-sm text-white/85">{o.objection}</span><span className="text-[11px] text-white/45">{o.total}×</span>
              <span className={`text-[11px] font-semibold ${o.saveRate != null && o.saveRate >= 30 ? "text-emerald-300" : "text-amber-300"}`}>{o.saveRate == null ? "—" : `${o.saveRate}% saved`}</span>
              <ChevronDown className={`h-3.5 w-3.5 text-white/40 transition-transform ${openObj === o.objection ? "rotate-180" : ""}`} />
            </button>
            {openObj === o.objection && <div className="border-t border-white/10 px-3 py-2 text-[12px] leading-5">
              <p className="text-white/50">{o.calls} on calls · {o.meetings} in meetings · {o.saved} still booked or called back · {o.lost} not interested</p>
              {play ? <p className="mt-1 text-white/80"><span className="text-sky-200">Playbook answer: </span><Blanks text={play.response} values={pb.profile} preview /></p> : <p className="mt-1 text-amber-200/80">No playbook answer yet. <Link to="/firm/templates" className="underline">Add one in Templates → Sales playbook</Link>.</p>}
            </div>}
          </div>
        ); })}
        <p className="pt-1 text-[10px] text-white/35">"Saved" = the call still ended in a booking or callback after this objection.</p>
      </div>}
    </Panel>
  );
  const salesmenTable = (rows: ReturnType<typeof repRows>) => (
    <Table head={["Salesman", "Dials", "Talks", "Connect", "Booked", "Dials / booking", "Held", "Show", "Won", "Close"]}>
      {rows.map((r, i) => <Row key={r.id || "none"}><td className="font-semibold">{i === 0 && r.booked > 0 ? "🏆 " : ""}{repName(r.id || null)}</td><td>{r.dials}</td><td>{r.conversations}</td><td>{pctS(r.connectRate)}</td><td className="text-emerald-300">{r.booked}</td><td>{r.dialsPerBooking ?? "—"}</td><td>{r.held}</td><td>{pctS(r.showRate)}</td><td>{r.won}</td><td>{pctS(r.closeRate)}</td></Row>)}
    </Table>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <NewLightHero title="Statistics" subtitle="Every sales number: any period, compared, with trends, close rates, funnel, losses and salesmen" />
      <div className="flex gap-1 overflow-x-auto -mx-1 px-1">
        {FIRM_STAT_TABS.map((x) => (
          <NavLink key={x.key} to={x.key === "overview" ? "/firm/statistics" : `/firm/statistics/${x.key}`} end
            className={() => `whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${t === x.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>{x.label}</NavLink>
        ))}
      </div>
      {!ALL_TIME.includes(t) && <>
        <PeriodPicker value={pick} onChange={setPick} reps={Object.entries(reps).map(([id, name]) => ({ id, name }))} />
        {(t === "cold" || t === "overview" || t === "funnel") && <div className="flex flex-wrap gap-2">
          <select className={sel} value={source} onChange={(e) => setSource(e.target.value)}><option className={opt} value="">All lead sources</option>{sources.map((s) => <option className={opt} key={s} value={s}>{s.toUpperCase()}</option>)}</select>
          {(t !== "cold") && <select className={sel} value={mtype} onChange={(e) => setMtype(e.target.value)}><option className={opt} value="">All meeting types</option>{kinds.map((k) => <option className={opt} key={k} value={k}>{k}</option>)}</select>}
        </div>}
        {(t === "meetings" || t === "close-rates" || t === "losses") && <div className="flex flex-wrap gap-2">
          <select className={sel} value={mtype} onChange={(e) => setMtype(e.target.value)}><option className={opt} value="">All meeting types</option>{kinds.map((k) => <option className={opt} key={k} value={k}>{k}</option>)}</select>
        </div>}
      </>}
      <HowItWorks id={`firm-statistics-${t}`}>{HOW[t].map((s, i) => <p key={i}>{s}</p>)}</HowItWorks>
      {loading || d.loading ? <p className="text-sm text-white/40">Loading…</p> : <>

      {t === "overview" && <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Dials" value={f.dials} now={f.dials} before={pf?.dials ?? null} />
          <Kpi label="Conversations" value={f.conversations} now={f.conversations} before={pf?.conversations ?? null} />
          <Kpi label="Booked" value={f.booked} now={f.booked} before={pf?.booked ?? null} />
          <Kpi label="Held" value={f.held} now={f.held} before={pf?.held ?? null} />
          <Kpi label="Won" value={f.won} now={f.won} before={pf?.won ?? null} />
          <Kpi label="Connect rate" value={pctS(f.connectRate)} now={fr(f.connectRate)} before={pf ? fr(pf.connectRate) : null} rate />
          <Kpi label="Show rate" value={pctS(f.showRate)} now={fr(f.showRate)} before={pf ? fr(pf.showRate) : null} rate />
          <Kpi label="Close rate" value={pctS(f.closeRate)} now={fr(f.closeRate)} before={pf ? fr(pf.closeRate) : null} rate />
        </div>
        {trendBlock}
        <div className="grid gap-5 lg:grid-cols-2">
          {objectionsBlock}
          <Panel title="Where it's lost">{(() => { const l = lossStats(cur.C, cur.M, d.households as any); return (
            <div className="space-y-2 text-sm">
              {[["Not interested on the call", l.notInterested], ["No-shows", l.noShows], ["Cancelled meetings", l.cancelled], ["Wrong or do-not-call numbers", l.deadNumbers]].map(([k, v]) => <div key={k as string} className="flex justify-between border-b border-white/5 py-1.5"><span className="text-white/70">{k}</span><span className="font-semibold text-white">{v}</span></div>)}
              <Link to="/firm/statistics/losses" className="block pt-1 text-xs text-sky-300 hover:underline">See all losses →</Link>
            </div>); })()}</Panel>
        </div>
      </>}

      {t === "revenue" && (() => { const r = revenueStats(d.households as any, meetings, won); return <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label={`${words.clients}`} value={r.clients} /><Kpi label={`${words.value} under care`} value={money(r.clientValue)} />
          <Kpi label="Average per client" value={money(r.avgClient)} /><Kpi label="Open pipeline" value={money(r.pipelineValue)} />
          <Kpi label="Prospects" value={r.prospects} /><Kpi label="Won (all time)" value={r.wonAllTime} /><Kpi label="Won value (all time)" value={money(r.wonValueAllTime)} /><Kpi label="Former clients" value={r.former} />
        </div>
        <Panel title="New business won · last 6 months">
          <div className="h-56"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={r.byMonth}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} /><XAxis dataKey="month" tick={axis} /><YAxis tick={axis} width={48} tickFormatter={(v: number) => money(v)} />
              <Tooltip contentStyle={tip} formatter={(v: number, n: string) => (n === "value" ? money(v) : v)} /><Bar dataKey="value" name="value" fill="hsl(152,70%,45%)" radius={[4, 4, 0, 0]} /></BarChart>
          </ResponsiveContainer></div>
        </Panel>
        <Panel title="Recent wins">{!r.recentWins.length ? <p className="text-sm text-white/40">No wins recorded yet.</p> :
          <Table head={["Date", words.client, "Salesman", words.value]}>{r.recentWins.map((w, i) => <Row key={i}><td className="text-white/55">{new Date(w.at).toLocaleDateString()}</td><td>{w.name}</td><td>{repName(w.rep_id)}</td><td className="text-emerald-300">{money(w.value)}</td></Row>)}</Table>}
        </Panel>
      </>; })()}

      {t === "close-rates" && (() => { const months = closeByMonth(all.C.filter((c) => !rep || c.rep_id === rep), all.M, won); const st = stageStats(d.households as any, stages); const types = meetingsByType(cur.M, won); return <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Booked → held" value={pctS(f.showRate)} now={fr(f.showRate)} before={pf ? fr(pf.showRate) : null} rate />
          <Kpi label="Held → won" value={pctS(f.closeRate)} now={fr(f.closeRate)} before={pf ? fr(pf.closeRate) : null} rate />
          <Kpi label="Conversation → booked" value={pctS(f.bookRate)} now={fr(f.bookRate)} before={pf ? fr(pf.bookRate) : null} rate />
          <Kpi label="Dials per booking" value={f.dialsPerBooking ?? "—"} now={f.dialsPerBooking} before={pf?.dialsPerBooking ?? null} invert />
        </div>
        <Panel title="Close rate · last 6 months"><div className="h-56"><ResponsiveContainer width="100%" height="100%">
          <LineChart data={months}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} /><XAxis dataKey="month" tick={axis} /><YAxis tick={axis} width={32} unit="%" /><Tooltip contentStyle={tip} /><Legend wrapperStyle={{ fontSize: 11 }} />
            <Line dataKey="closeRate" name="Close rate" stroke="hsl(152,70%,50%)" strokeWidth={2} connectNulls /><Line dataKey="showRate" name="Show rate" stroke="hsl(197,92%,60%)" strokeWidth={2} connectNulls /></LineChart>
        </ResponsiveContainer></div></Panel>
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="By meeting type"><Table head={["Meeting", "Held", "Won", "Close", "Show"]}>{types.map((x) => <Row key={x.kind}><td>{x.kind}</td><td>{x.attended}</td><td>{x.won}</td><td>{pctS(x.attended ? Math.round((x.won / x.attended) * 100) : null)}</td><td>{pctS(x.showRate)}</td></Row>)}</Table></Panel>
          <Panel title="Stage to stage"><Table head={["Stage", "Now", "Reach here", "Avg days"]}>{st.map((x) => <Row key={x.stage}><td>{x.stage}</td><td>{x.count}</td><td>{pctS(x.reachRate)}</td><td>{x.avgDays ?? "—"}</td></Row>)}</Table></Panel>
        </div>
        <Panel title="By salesman">{salesmenTable(repRows(cur.C, cur.M))}</Panel>
      </>; })()}

      {t === "funnel" && (() => { const st = stageStats(d.households as any, stages).slice(0, -1); const max = Math.max(1, ...st.map((x) => x.count)); return <>
        {funnelBlock}
        <Panel title="Open pipeline by stage">
          <div className="flex items-end gap-2 overflow-x-auto">{st.map((x) => (
            <div key={x.stage} className="min-w-[110px] flex-1"><div className="flex h-24 items-end"><div className="w-full rounded-t-lg" style={{ height: `${Math.max(6, (x.count / max) * 100)}%`, background: "linear-gradient(180deg,hsl(211 96% 60%),hsl(211 96% 35%))" }} /></div>
              <p className="mt-1.5 truncate text-[11px] font-semibold text-white">{x.stage}</p><p className="text-[10px] text-white/50">{x.count} · {money(x.value)}</p>{x.stale ? <p className="text-[10px] text-amber-300">{x.stale} quiet 30+ days</p> : null}</div>
          ))}</div>
        </Panel>
        {trendBlock}
      </>; })()}

      {t === "cold" && (() => { const mix = outcomeMix(cur.C); const heat = heatmap(cur.C); const maxHeat = Math.max(1, ...heat.grid.flat().map((c) => c.dials)); const src = sourcePerf(source ? leads.filter((l) => l.source === source) : leads, cur.C); const log = cur.C.filter((c) => !logOutcome || c.outcome === logOutcome); return <>
        <div className="grid gap-5 lg:grid-cols-3">
          <Panel title="Call outcomes">{!mix.length ? <p className="text-sm text-white/40">No calls in this range.</p> : <div className="space-y-2">{mix.map((o) => (
            <button key={o.k} onClick={() => setLogOutcome(logOutcome === o.k ? "" : o.k)} className="block w-full text-left">
              <div className="flex justify-between text-xs"><span className={logOutcome === o.k ? "font-semibold text-white" : "text-white/75"}>{o.l}</span><span className="text-white/50">{o.count} · {o.pct}%</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full ${TONE[o.tone]}`} style={{ width: `${o.pct}%` }} /></div>
            </button>))}<p className="pt-1 text-[10px] text-white/35">Click an outcome to filter the log below.</p></div>}</Panel>
          <Panel title="Best time to call (Pacific)" className="lg:col-span-2" right={heat.best && <span className="flex items-center gap-1 text-[11px] text-amber-200"><Flame className="h-3.5 w-3.5" /> Best: {DAYS[heat.best.wd]} {hr(heat.best.h)} · {Math.round(heat.best.rate * 100)}% reach</span>}>
            <div className="overflow-x-auto"><table className="text-[10px]"><thead><tr><th />{heat.hours.map((h) => <th key={h} className="px-0.5 font-normal text-white/40">{hr(h)}</th>)}</tr></thead>
              <tbody>{heat.grid.map((row, wd) => <tr key={wd}><td className="pr-2 text-white/50">{DAYS[wd]}</td>{row.map((c, i) => { const rate = c.dials ? c.conv / c.dials : 0; return <td key={i} className="p-0.5"><div title={`${c.dials} dials · ${Math.round(rate * 100)}% reached`} className="h-6 w-8 rounded" style={{ background: c.dials ? `hsla(${152 - (1 - rate) * 152},75%,50%,${0.15 + (c.dials / maxHeat) * 0.75})` : "rgba(255,255,255,.04)" }} /></td>; })}</tr>)}</tbody></table></div>
            <p className="mt-2 text-[10px] text-white/35">Brighter = more dials. Green = more conversations, red = fewer.</p>
          </Panel>
        </div>
        <Panel title="Lead sources"><Table head={["Source", "Leads", "Dialed", "Talks", "Booked", "Book rate"]}>{src.map((s) => <Row key={s.source}><td className="font-semibold uppercase">{s.source}</td><td>{s.leads}</td><td>{s.dialed}</td><td>{s.conversations}</td><td>{s.booked}</td><td>{pctS(s.bookRate)}</td></Row>)}</Table></Panel>
        <Panel title={`Outcome log · ${log.length}`} right={<div className="flex items-center gap-2">
          <select className={sel} value={logOutcome} onChange={(e) => setLogOutcome(e.target.value)}><option className={opt} value="">All outcomes</option>{OUTCOMES.map((o) => <option className={opt} key={o.k} value={o.k}>{o.l}</option>)}</select>
          <button onClick={() => exportLog(log)} disabled={!log.length} className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-white/75 disabled:opacity-40"><Download className="h-3.5 w-3.5" /> CSV</button></div>}>
          {!log.length ? <p className="text-sm text-white/40">Nothing logged with these filters.</p> : <>
            <Table head={["When", "Salesman", "Lead", "Outcome", "Objection"]}>{log.slice(0, logLimit).map((c, i) => { const l = leadById.get(c.lead_id || ""); const o = OUTCOMES.find((x) => x.k === c.outcome); return (
              <Row key={c.id || i}><td className="whitespace-nowrap text-white/55"><Clock className="mr-1 inline h-3 w-3" />{new Date(c.called_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td><td>{repName(c.rep_id)}</td><td className="max-w-[220px] truncate"><Phone className="mr-1 inline h-3 w-3 text-white/35" />{l?.business_name || l?.contact_name || "—"}</td><td><span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${TONE[o?.tone || "slate"]}`} />{o?.l || c.outcome}</td><td className="text-white/55">{c.objection || ""}</td></Row>); })}</Table>
            {log.length > logLimit && <button onClick={() => setLogLimit((n) => n + 100)} className="mt-3 text-xs text-sky-300 hover:underline">Show more ({log.length - logLimit} left)</button>}
          </>}
        </Panel>
      </>; })()}

      {t === "meetings" && (() => { const types = meetingsByType(cur.M, won); const resched = cur.M.filter((m) => m.outcome === "rescheduled").length; const upcoming = meetings.filter((m) => !m.outcome && new Date(m.starts_at) > new Date() && (!rep || m.rep_id === rep)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)); return <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Meetings" value={cur.M.length} now={cur.M.length} before={prev?.M.length ?? null} /><Kpi label="Held" value={f.held} now={f.held} before={pf?.held ?? null} />
          <Kpi label="No-shows" value={f.noShows} now={f.noShows} before={pf?.noShows ?? null} invert /><Kpi label="Moved" value={resched} />
        </div>
        <Panel title="By meeting type"><Table head={["Meeting", "Total", "Held", "No-show", "Moved", "Cancelled", "Upcoming", "Show", "Won"]}>{types.map((x) => <Row key={x.kind}><td>{x.kind}</td><td>{x.total}</td><td className="text-emerald-300">{x.attended}</td><td className="text-rose-300">{x.no_show}</td><td>{x.rescheduled}</td><td>{x.cancelled}</td><td className="text-white/50">{x.upcoming}</td><td>{pctS(x.showRate)}</td><td>{x.won}</td></Row>)}</Table></Panel>
        <Panel title="Coming up">{!upcoming.length ? <p className="text-sm text-white/40">Nothing scheduled.</p> : <Table head={["When", "Meeting", words.client, "Salesman"]}>{upcoming.slice(0, 15).map((m) => <Row key={m.id}><td className="text-white/55">{new Date(m.starts_at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td><td>{m.kind}</td><td>{d.households.find((h) => h.id === m.household_id)?.name || "—"}</td><td>{repName(m.rep_id)}</td></Row>)}</Table>}</Panel>
      </>; })()}

      {t === "losses" && (() => { const l = lossStats(cur.C, cur.M, d.households as any); return <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Not interested" value={l.notInterested} now={l.notInterested} before={prev ? lossStats(prev.C, prev.M, d.households as any).notInterested : null} invert />
          <Kpi label="No-shows" value={l.noShows} now={l.noShows} before={pf?.noShows ?? null} invert /><Kpi label="Cancelled" value={l.cancelled} /><Kpi label="Bad numbers" value={l.deadNumbers} />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Why they said no">{!l.reasons.length ? <p className="text-sm text-white/40">No losses in this range.</p> : <div className="space-y-2">{l.reasons.map((r) => (
            <div key={r.reason}><div className="flex justify-between text-xs"><span className="text-white/80">{r.reason}</span><span className="text-white/50">{r.count}</span></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-rose-500" style={{ width: `${(r.count / l.reasons[0].count) * 100}%` }} /></div></div>))}</div>}</Panel>
          <Panel title="No-shows by meeting">{!l.noShowByType.length ? <p className="text-sm text-white/40">No no-shows in this range.</p> : <Table head={["Meeting", "No-shows"]}>{l.noShowByType.map((x) => <Row key={x.kind}><td>{x.kind}</td><td className="text-rose-300">{x.count}</td></Row>)}</Table>}
            <p className="mt-3 flex items-start gap-1.5 text-[11px] text-white/45"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-amber-300" /> Confirm the day before and send the reminder text: it's the cheapest fix for no-shows.</p></Panel>
        </div>
        {objectionsBlock}
      </>; })()}

      {t === "reps" && <>
        <Panel title="Salesmen · this period">{salesmenTable(repRows(cur.C, cur.M))}</Panel>
        <div className="grid gap-5 lg:grid-cols-2">{repRows(cur.C, cur.M).map((r) => (
          <Panel key={r.id || "none"} title={repName(r.id || null)}>
            <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">{[["Dials", r.dials], ["Talks", r.conversations], ["Booked", r.booked], ["Held", r.held], ["Won", r.won]].map(([k, v]) => <div key={k as string} className="rounded-lg border border-white/10 p-2"><p className="text-[9px] uppercase text-white/45">{k}</p><p className="text-lg font-bold text-white">{v}</p></div>)}</div>
            <p className="mt-2 text-[11px] text-white/50">Connect {pctS(r.connectRate)} · book {pctS(r.bookRate)} · show {pctS(r.showRate)} · close {pctS(r.closeRate)}</p>
          </Panel>))}</div>
      </>}

      {t === "scorecard" && (() => { const rows = repRows(all.C, all.M); const team = funnel(all.C, all.M, won); return (
        <div className="grid gap-4 lg:grid-cols-2">{rows.map((r, i) => (
          <Panel key={r.id || "none"} title={`${i + 1}. ${repName(r.id || null)}`} right={i === 0 && r.booked > 0 ? <span className="flex items-center gap-1 text-[11px] text-amber-200"><Trophy className="h-3.5 w-3.5" /> Top booker</span> : undefined}>
            <div className="grid grid-cols-4 gap-2 text-center">{[["Dials", r.dials], ["Booked", r.booked], ["Held", r.held], ["Won", r.won]].map(([k, v]) => <div key={k as string} className="rounded-lg border border-white/10 p-2"><p className="text-[9px] uppercase text-white/45">{k}</p><p className="text-lg font-bold text-white">{v}</p></div>)}</div>
            <div className="mt-2 grid grid-cols-4 gap-2 text-center text-[11px]">{[["Connect", r.connectRate, team.connectRate], ["Book", r.bookRate, team.bookRate], ["Show", r.showRate, team.showRate], ["Close", r.closeRate, team.closeRate]].map(([k, v, tm]) => <div key={k as string}><p className="text-white/45">{k}</p><p className={`font-semibold ${v != null && tm != null && (v as number) >= (tm as number) ? "text-emerald-300" : "text-amber-300"}`}>{pctS(v as number | null)}</p><p className="text-[9px] text-white/30">team {pctS(tm as number | null)}</p></div>)}</div>
            <ul className="mt-3 space-y-1 text-[12px] text-white/70">{coachNotes(r, team).map((n) => <li key={n}>• {n}</li>)}</ul>
          </Panel>))}</div>); })()}
      </>}
    </div>
  );
}
