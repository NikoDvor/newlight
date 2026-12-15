import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { ArrowDownRight, ArrowUpRight, Download, ChevronDown, Clock, Filter, Flame, Phone } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { PageHeader, card, db, NotReady, inputCls } from "./firmUi";
import { useFirmTemplate } from "./firmTemplateHook";
import { usePlaybook } from "./firmPlaybookHook";
import { findPlay } from "@/lib/firmPlaybook";
import { Blanks } from "@/components/firm/PlaybookEditor";
import { OUTCOMES } from "@/lib/firmDialRules";
import { PeriodBar } from "@/components/pipeline/SalesmanTrackingTable";
import { periodAt, comparePeriod, type Period } from "@/lib/periods";
import { funnel, delta, outcomeMix, trend, heatmap, objectionImpact, sourcePerf, meetingsByType, between, logCsv, type SCall, type SMeeting, type SLead } from "@/lib/firmOutcomeStats";

/**
 * Firm Outcome Stats (Dec 15 2026), built like NewLight's statistics: one period picker with "vs previous",
 * dropdown filters (salesman, lead source, meeting type), funnel, outcome mix, trend, best time to call,
 * objections (with the firm's playbook answer), lead sources, meeting outcomes, salesmen and the outcome log.
 */
const TONE: Record<string, string> = { sky: "bg-sky-500", slate: "bg-slate-400", amber: "bg-amber-500", emerald: "bg-emerald-500", rose: "bg-rose-500" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const sel = `rounded-lg border px-2.5 py-1.5 text-xs ${inputCls}`;
const opt = "bg-[hsl(220,35%,12%)]";
const hr = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? "a" : "p"}`;

function Panel({ title, right, children, className = "" }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`${card} p-5 ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{title}</p>{right}</div>
      {children}
    </section>
  );
}
function Kpi({ label, value, d, suffix = "" }: { label: string; value: number | null; d: number | null; suffix?: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">{label}</p>
      <p className="mt-1.5 text-2xl font-bold text-white">{value == null ? "—" : `${value.toLocaleString()}${suffix}`}</p>
      {d != null && <p className={`mt-0.5 flex items-center gap-0.5 text-[11px] font-semibold ${d >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{d >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}{Math.abs(d)}% vs previous</p>}
    </div>
  );
}

export default function FirmOutcomes() {
  const { firm } = useFirm();
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const { pb } = usePlaybook(firm.id, firm.firm_type);
  const won = stages[stages.length - 1];
  const [period, setPeriod] = useState<Period>(() => periodAt("month"));
  const [compare, setCompare] = useState(true);
  const [rep, setRep] = useState("");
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
  const repName = (id?: string | null) => (id && reps[id]) || (id ? "Salesman" : "Unassigned");
  const filt = (p: Period | null) => {
    if (!p) return null;
    const C = calls.filter((c) => between(c.called_at, p.start, p.end) && (!rep || c.rep_id === rep) && (!source || leadById.get(c.lead_id || "")?.source === source));
    const M = meetings.filter((m) => between(m.starts_at, p.start, p.end) && (!rep || m.rep_id === rep) && (!mtype || m.kind === mtype));
    return { C, M };
  };
  const cur = filt(period)!;
  const prevP = compare ? comparePeriod(period, "previous") : null;
  const prev = filt(prevP);
  const f = funnel(cur.C, cur.M, won);
  const pf = prev ? funnel(prev.C, prev.M, won) : null;
  const dl = (k: keyof typeof f) => (pf ? delta(f[k] as number | null, pf[k] as number | null) : null);
  const mix = outcomeMix(cur.C);
  const tr = trend(cur.C, cur.M, period.start, period.end);
  const heat = heatmap(cur.C);
  const objs = objectionImpact(cur.C, cur.M);
  const src = sourcePerf(source ? leads.filter((l) => l.source === source) : leads, cur.C);
  const byType = meetingsByType(cur.M, won);
  const repIds = [...new Set([...cur.C, ...cur.M].map((x) => x.rep_id || ""))];
  const repRows = repIds.map((id) => ({ id, ...funnel(cur.C.filter((c) => (c.rep_id || "") === id), cur.M.filter((m) => (m.rep_id || "") === id), won) })).sort((a, b) => b.booked - a.booked);
  const log = cur.C.filter((c) => !logOutcome || c.outcome === logOutcome);
  const maxHeat = Math.max(1, ...heat.grid.flat().map((c) => c.dials));
  const label = (k: string) => OUTCOMES.find((o) => o.k === k)?.l || k;

  if (missing) return <><PageHeader title="Outcome Stats" /><NotReady /></>;
  const exportLog = () => {
    const csv = logCsv(log.map((c) => { const l = leadById.get(c.lead_id || ""); return { at: new Date(c.called_at).toLocaleString(), rep: repName(c.rep_id), lead: l?.business_name || l?.contact_name || "", outcome: label(c.outcome), objection: c.objection || "", notes: c.notes || "" }; }));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `${firm.business_name} outcome log.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const steps = [{ l: "Dials", v: f.dials }, { l: "Conversations", v: f.conversations, r: f.connectRate }, { l: "Booked", v: f.booked, r: f.bookRate }, { l: "Held", v: f.held, r: f.showRate }, { l: "Won", v: f.won, r: f.closeRate }];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Outcome Stats" sub="Every call and meeting outcome: what's working, where deals stall, and when to call." />
      <div className={`${card} mb-5 flex flex-wrap items-center gap-2 p-3`}>
        <Filter className="h-4 w-4 text-white/40" />
        <PeriodBar value={period} onChange={setPeriod} />
        <select className={sel} value={rep} onChange={(e) => setRep(e.target.value)}><option className={opt} value="">All salesmen</option>{Object.entries(reps).map(([id, n]) => <option className={opt} key={id} value={id}>{n}</option>)}</select>
        <select className={sel} value={source} onChange={(e) => setSource(e.target.value)}><option className={opt} value="">All lead sources</option>{sources.map((s) => <option className={opt} key={s} value={s}>{s.toUpperCase()}</option>)}</select>
        <select className={sel} value={mtype} onChange={(e) => setMtype(e.target.value)}><option className={opt} value="">All meeting types</option>{kinds.map((k) => <option className={opt} key={k} value={k}>{k}</option>)}</select>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-white/60"><input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Compare with previous</label>
      </div>
      {loading ? <p className="text-sm text-white/40">Loading…</p> : <>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Kpi label="Dials" value={f.dials} d={dl("dials")} />
        <Kpi label="Conversations" value={f.conversations} d={dl("conversations")} />
        <Kpi label="Connect rate" value={f.connectRate} d={dl("connectRate")} suffix="%" />
        <Kpi label="Booked" value={f.booked} d={dl("booked")} />
        <Kpi label="Dials per booking" value={f.dialsPerBooking} d={null} />
        <Kpi label="Held" value={f.held} d={dl("held")} />
        <Kpi label="Show rate" value={f.showRate} d={dl("showRate")} suffix="%" />
        <Kpi label="Won" value={f.won} d={dl("won")} />
      </div>

      <Panel title="Funnel" className="mb-5">
        <div className="grid grid-cols-5 gap-2">
          {steps.map((s, i) => (
            <div key={s.l} className="relative">
              <div className="rounded-xl border border-white/10 bg-gradient-to-b from-[hsla(211,96%,60%,.18)] to-transparent p-3 text-center" style={{ opacity: 1 - i * 0.08 }}>
                <p className="text-[10px] uppercase tracking-wider text-white/50">{s.l}</p>
                <p className="text-xl font-bold text-white">{s.v.toLocaleString()}</p>
              </div>
              {"r" in s && <p className="mt-1 text-center text-[10px] text-sky-200/80">{s.r == null ? "—" : `${s.r}%`} from previous step</p>}
            </div>
          ))}
        </div>
      </Panel>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Panel title="Outcome mix" className="lg:col-span-1">
          {!mix.length ? <p className="text-sm text-white/40">No calls in this range.</p> : <div className="space-y-2">
            {mix.map((o) => (
              <button key={o.k} onClick={() => setLogOutcome(logOutcome === o.k ? "" : o.k)} className="block w-full text-left">
                <div className="flex justify-between text-xs"><span className={logOutcome === o.k ? "text-white font-semibold" : "text-white/75"}>{o.l}</span><span className="text-white/50">{o.count} · {o.pct}%</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full ${TONE[o.tone]}`} style={{ width: `${o.pct}%` }} /></div>
              </button>
            ))}
            <p className="pt-1 text-[10px] text-white/35">Click an outcome to filter the log below.</p>
          </div>}
        </Panel>
        <Panel title={`Trend · by ${tr.grain}`} className="lg:col-span-2">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tr.rows.map((r) => ({ ...r, other: r.dials - r.conversations, talks: r.conversations - r.booked }))}>
                <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                <XAxis dataKey="key" tick={{ fill: "rgba(255,255,255,.45)", fontSize: 10 }} tickFormatter={(k: string) => k.slice(5)} />
                <YAxis tick={{ fill: "rgba(255,255,255,.45)", fontSize: 10 }} width={28} />
                <Tooltip contentStyle={{ background: "hsl(218,42%,10%)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 10, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="other" stackId="a" name="No conversation" fill="hsl(215,20%,45%)" />
                <Bar dataKey="talks" stackId="a" name="Conversation" fill="hsl(197,92%,55%)" />
                <Bar dataKey="booked" stackId="a" name="Booked" fill="hsl(152,70%,45%)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Best time to call (Pacific)" right={heat.best && <span className="flex items-center gap-1 text-[11px] text-amber-200"><Flame className="h-3.5 w-3.5" /> Best: {DAYS[heat.best.wd]} {hr(heat.best.h)} · {Math.round(heat.best.rate * 100)}% reach</span>}>
          <div className="overflow-x-auto">
            <table className="text-[10px]">
              <thead><tr><th />{heat.hours.map((h) => <th key={h} className="px-0.5 font-normal text-white/40">{hr(h)}</th>)}</tr></thead>
              <tbody>{heat.grid.map((row, wd) => (
                <tr key={wd}><td className="pr-2 text-white/50">{DAYS[wd]}</td>{row.map((c, i) => {
                  const rate = c.dials ? c.conv / c.dials : 0;
                  return <td key={i} className="p-0.5"><div title={`${c.dials} dials · ${Math.round(rate * 100)}% reached`} className="h-6 w-7 rounded" style={{ background: c.dials ? `hsla(${152 - (1 - rate) * 152},75%,50%,${0.15 + (c.dials / maxHeat) * 0.75})` : "rgba(255,255,255,.04)" }} /></td>;
                })}</tr>
              ))}</tbody>
            </table>
          </div>
          <p className="mt-2 text-[10px] text-white/35">Brighter = more dials. Green = more conversations, red = fewer.</p>
        </Panel>
        <Panel title="Objections">
          {!objs.length ? <p className="text-sm text-white/40">No objections logged in this range.</p> : <div className="space-y-1.5">
            {objs.slice(0, 8).map((o) => { const play = findPlay(pb, o.objection); return (
              <div key={o.objection} className="rounded-lg border border-white/10 bg-white/[0.03]">
                <button onClick={() => setOpenObj(openObj === o.objection ? null : o.objection)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
                  <span className="flex-1 text-sm text-white/85">{o.objection}</span>
                  <span className="text-[11px] text-white/45">{o.total}×</span>
                  <span className={`text-[11px] font-semibold ${o.saveRate != null && o.saveRate >= 30 ? "text-emerald-300" : "text-amber-300"}`}>{o.saveRate == null ? "—" : `${o.saveRate}% saved`}</span>
                  <ChevronDown className={`h-3.5 w-3.5 text-white/40 transition-transform ${openObj === o.objection ? "rotate-180" : ""}`} />
                </button>
                {openObj === o.objection && <div className="border-t border-white/10 px-3 py-2 text-[12px] leading-5">
                  <p className="text-white/50">{o.calls} on calls · {o.meetings} in meetings · {o.saved} still booked or called back · {o.lost} not interested</p>
                  {play ? <p className="mt-1 text-white/80"><span className="text-sky-200">Playbook answer: </span><Blanks text={play.response} values={pb.profile} preview /></p> : <p className="mt-1 text-amber-200/80">No playbook answer yet. Add one in Templates → Sales playbook.</p>}
                </div>}
              </div>
            ); })}
            <p className="pt-1 text-[10px] text-white/35">"Saved" = the call still ended in a booking or callback after this objection.</p>
          </div>}
        </Panel>
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Lead sources">
          <table className="w-full text-sm"><thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40"><th className="pb-2">Source</th><th>Leads</th><th>Dialed</th><th>Talks</th><th>Booked</th><th>Book rate</th></tr></thead>
            <tbody>{src.map((s) => <tr key={s.source} className="border-t border-white/5 text-white/80"><td className="py-2 font-semibold uppercase">{s.source}</td><td>{s.leads}</td><td>{s.dialed}</td><td>{s.conversations}</td><td>{s.booked}</td><td>{s.bookRate == null ? "—" : `${s.bookRate}%`}</td></tr>)}</tbody></table>
        </Panel>
        <Panel title="Meeting outcomes by type">
          {!byType.length ? <p className="text-sm text-white/40">No meetings in this range.</p> : <table className="w-full text-sm"><thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40"><th className="pb-2">Meeting</th><th>Held</th><th>No-show</th><th>Moved</th><th>Upcoming</th><th>Show</th><th>Won</th></tr></thead>
            <tbody>{byType.map((t) => <tr key={t.kind} className="border-t border-white/5 text-white/80"><td className="py-2">{t.kind}</td><td className="text-emerald-300">{t.attended}</td><td className="text-rose-300">{t.no_show}</td><td>{t.rescheduled}</td><td className="text-white/50">{t.upcoming}</td><td>{t.showRate == null ? "—" : `${t.showRate}%`}</td><td>{t.won}</td></tr>)}</tbody></table>}
        </Panel>
      </div>

      <Panel title="Salesmen" className="mb-5">
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40"><th className="pb-2">Salesman</th><th>Dials</th><th>Talks</th><th>Connect</th><th>Booked</th><th>Dials / booking</th><th>Held</th><th>Show</th><th>Won</th><th>Close</th></tr></thead>
          <tbody>{repRows.map((r, i) => <tr key={r.id || "none"} className="border-t border-white/5 text-white/80"><td className="py-2 font-semibold">{i === 0 && r.booked > 0 ? "🏆 " : ""}{repName(r.id || null)}</td><td>{r.dials}</td><td>{r.conversations}</td><td>{r.connectRate ?? "—"}{r.connectRate != null && "%"}</td><td className="text-emerald-300">{r.booked}</td><td>{r.dialsPerBooking ?? "—"}</td><td>{r.held}</td><td>{r.showRate ?? "—"}{r.showRate != null && "%"}</td><td>{r.won}</td><td>{r.closeRate ?? "—"}{r.closeRate != null && "%"}</td></tr>)}</tbody></table></div>
      </Panel>

      <Panel title={`Outcome log · ${log.length}`} right={<div className="flex items-center gap-2">
        <select className={sel} value={logOutcome} onChange={(e) => setLogOutcome(e.target.value)}><option className={opt} value="">All outcomes</option>{OUTCOMES.map((o) => <option className={opt} key={o.k} value={o.k}>{o.l}</option>)}</select>
        <button onClick={exportLog} disabled={!log.length} className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-white/75 disabled:opacity-40"><Download className="h-3.5 w-3.5" /> CSV</button>
      </div>}>
        {!log.length ? <p className="text-sm text-white/40">Nothing logged with these filters.</p> : <>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40"><th className="pb-2">When</th><th>Salesman</th><th>Lead</th><th>Outcome</th><th>Objection</th></tr></thead>
            <tbody>{log.slice(0, logLimit).map((c, i) => { const l = leadById.get(c.lead_id || ""); const o = OUTCOMES.find((x) => x.k === c.outcome); return (
              <tr key={c.id || i} className="border-t border-white/5 text-white/80"><td className="whitespace-nowrap py-2 text-white/55"><Clock className="mr-1 inline h-3 w-3" />{new Date(c.called_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td><td>{repName(c.rep_id)}</td><td className="max-w-[220px] truncate"><Phone className="mr-1 inline h-3 w-3 text-white/35" />{l?.business_name || l?.contact_name || "—"}</td><td><span className={`inline-block h-2 w-2 rounded-full ${TONE[o?.tone || "slate"]} mr-1.5`} />{o?.l || c.outcome}</td><td className="text-white/55">{c.objection || ""}</td></tr>
            ); })}</tbody></table></div>
          {log.length > logLimit && <button onClick={() => setLogLimit((n) => n + 100)} className="mt-3 text-xs text-sky-300 hover:underline">Show more ({log.length - logLimit} left)</button>}
        </>}
      </Panel>
      </>}
    </div>
  );
}
