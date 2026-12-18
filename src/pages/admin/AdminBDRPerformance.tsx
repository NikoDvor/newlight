import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Download, ChevronDown, ChevronUp, BookOpen, Clock } from "lucide-react";
import { fetchRepNames } from "@/lib/repNames";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useNavigate, Link } from "react-router-dom";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import SystemHealthPanel from "@/components/training/SystemHealthPanel";
import { useCallQuotas } from "@/hooks/useCallQuotas";
import { fetchRows } from "@/lib/salesBoard";
import { ymd as pacificDay } from "@/lib/pacific";
import { bookingSystemState, bookingSystemPlatform } from "@/lib/bookingSystem";


/** Group dial timestamps by Pacific day and split hit vs missed against that salesman's daily quota. */
function computeDaysHitMissed(timestamps: string[], goal: number) {
  const byDay = new Map<string, number>();
  for (const ts of timestamps) {
    if (!ts) continue;
    const key = pacificDay(new Date(ts));
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }
  let hit = 0, missed = 0;
  byDay.forEach((count) => {
    if (count <= 0) return;
    if (count >= goal) hit++;
    else missed++;
  });
  return { hit, missed, activeDays: hit + missed };
}

/* ─── constants ─── */
const OBJECTION_CATEGORIES = [
  { key: "WALL", chapter: "5.1" }, { key: "AUTOPILOT", chapter: "5.2" }, { key: "STALL", chapter: "5.3" },
  { key: "VALUE_GAP", chapter: "5.4" }, { key: "COST", chapter: "5.5" }, { key: "TRUST_DEFICIT", chapter: "5.6" },
  { key: "STATUS_QUO", chapter: "5.7" }, { key: "PROOF_DEMAND", chapter: "5.8" }, { key: "STACKED", chapter: "5.9" },
  { key: "WE_WILL_REACH_OUT", chapter: "19" },
];

type DateRangeKey = "today" | "week" | "month" | "all";

const DATE_FILTERS = [
  { key: "today", label: "Today" }, { key: "week", label: "This Week" },
  { key: "month", label: "This Month" }, { key: "all", label: "All Time" },
] as const satisfies readonly { key: DateRangeKey; label: string }[];

const cardStyle = { background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.12)" };

function filterByDate(dateStr: string, range: DateRangeKey) {
  const d = new Date(dateStr);
  const now = new Date();
  if (range === "all") return true;
  if (range === "today") return d.toDateString() === now.toDateString();
  if (range === "week") { const s = new Date(now); s.setDate(now.getDate() - now.getDay()); s.setHours(0,0,0,0); return d >= s; }
  if (range === "month") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  return true;
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

/* Date bucket helpers for call metrics */
function inBucket(dateStr: string, bucket: "today" | "week" | "month" | "all") {
  if (!dateStr) return false;
  if (bucket === "all") return true;
  const d = new Date(dateStr);
  const now = new Date();
  if (bucket === "today") return d.toDateString() === now.toDateString();
  if (bucket === "week") {
    const s = new Date(now); s.setDate(now.getDate() - now.getDay()); s.setHours(0, 0, 0, 0);
    return d >= s;
  }
  if (bucket === "month") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  return false;
}

const SCHED_OUTCOME = "Schedule Callback";

function computeCallMetrics(rows: any[]) {
  const buckets: DateRangeKey[] = ["today", "week", "month", "all"];
  const out: Record<DateRangeKey, { total: number; sched: number; schedPct: number; breakdown: Array<{ outcome: string; count: number; pct: number }> }> = { today: { total: 0, sched: 0, schedPct: 0, breakdown: [] }, week: { total: 0, sched: 0, schedPct: 0, breakdown: [] }, month: { total: 0, sched: 0, schedPct: 0, breakdown: [] }, all: { total: 0, sched: 0, schedPct: 0, breakdown: [] } };
  for (const b of buckets) {
    const filtered = rows.filter(r => inBucket(r.logged_at, b));
    const total = filtered.length;
    const sched = filtered.filter(r => r.outcome === SCHED_OUTCOME).length;
    const counts: Record<string, number> = {};
    filtered.forEach(r => { const k = r.outcome || "—"; counts[k] = (counts[k] || 0) + 1; });
    const breakdown = Object.entries(counts)
      .map(([outcome, count]) => ({ outcome, count, pct: total ? Math.round((count / total) * 100) : 0 }))
      .sort((a, b) => b.count - a.count);
    out[b] = { total, sched, schedPct: total ? Math.round((sched / total) * 100) : 0, breakdown };
  }
  return out;
}

type OutcomeBreakdown = ReturnType<typeof computeCallMetrics>[DateRangeKey]["breakdown"];

function OutcomeMixTable({ breakdown }: { breakdown: OutcomeBreakdown }) {
  return (
    <Table className="min-w-0">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="h-8 px-3 text-xs">Outcome</TableHead>
          <TableHead className="h-8 px-3 text-xs text-right w-16">Count</TableHead>
          <TableHead className="h-8 px-3 text-xs text-right w-16">%</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {breakdown.length === 0 ? (
          <TableRow className="hover:bg-transparent"><TableCell colSpan={3} className="px-3 py-3 text-xs text-muted-foreground">No outcomes in this period.</TableCell></TableRow>
        ) : breakdown.map(o => (
          <TableRow key={o.outcome}>
            <TableCell className="px-3 py-1.5 text-xs text-foreground break-words">{o.outcome}</TableCell>
            <TableCell className="px-3 py-1.5 text-xs text-right tabular-nums text-foreground">{o.count}</TableCell>
            <TableCell className="px-3 py-1.5 text-xs text-right tabular-nums text-muted-foreground">{o.pct}%</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function computeDialCounts(rows: { dialed_at: string }[]) {
  const buckets: DateRangeKey[] = ["today", "week", "month", "all"];
  const out: Record<DateRangeKey, number> = { today: 0, week: 0, month: 0, all: 0 };
  for (const b of buckets) {
    out[b] = rows.filter(r => inBucket(r.dialed_at, b)).length;
  }
  return out;
}

/* ─── page ─── */
export default function AdminBDRPerformance() {
  const { isAdmin } = useWorkspace();
  const [leads, setLeads] = useState<any[]>([]);
  const [objections, setObjections] = useState<any[]>([]);
  const [calls, setCalls] = useState<any[]>([]);
  const [dialEvents, setDialEvents] = useState<{ user_id: string; starts_at: string }[]>([]);
  const [dialLog, setDialLog] = useState<{ bdr_user_id: string; dialed_at: string }[]>([]);
  const [firstMeetings, setFirstMeetings] = useState<{ user_id: string; reschedule_count: number | null }[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRangeKey>("all");
  const [expandedCallBdr, setExpandedCallBdr] = useState<string | null>(null);
  const [selectedBdr, setSelectedBdr] = useState<string | null>(null);
  const [selectedObjection, setSelectedObjection] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      // Every row, 1,000 at a time (one request returns at most 1,000 — the page showed "1000 leads" for 1,059).
      const db = supabase as any;
      const all = (make: () => any) => fetchRows(make, 500000).then((data) => ({ data })).catch(() => ({ data: [] as any[] }));
      const [{ data: l }, { data: o }, { data: c }, { data: dEvts }, { data: dLog }, { data: fm }] = await Promise.all([
        all(() => db.from("nl_bdr_leads").select("*").order("created_at", { ascending: false }).order("id")),
        all(() => db.from("nl_bdr_objections").select("*").order("created_at", { ascending: false }).order("id")),
        all(() => db.from("bdr_call_outcomes").select("*").order("logged_at", { ascending: false }).order("id")),
        all(() => db.from("bdr_calendar_events").select("user_id, starts_at").eq("source", "dialer").order("id")),
        all(() => db.from("nl_bdr_dial_log").select("bdr_user_id, dialed_at").order("id")),
        all(() => db.from("bdr_calendar_events").select("user_id, reschedule_count").eq("meeting_kind", "discovery").eq("is_extra", false).order("id")),
      ]);
      setFirstMeetings((fm || []).filter((m: any) => !m.reschedule_count));
      setLeads(l || []);
      setObjections(o || []);
      setCalls(c || []);
      setDialEvents(dEvts || []);
      setDialLog((dLog || []).map((r: any) => ({ bdr_user_id: r.bdr_user_id, dialed_at: r.dialed_at })));

      // Fetch BDR names
      const userIds = [...new Set([
        ...(l || []).map((x: any) => x.user_id),
        ...(o || []).map((x: any) => x.user_id),
        ...(c || []).map((x: any) => x.bdr_user_id),
      ].filter(Boolean))];
      if (userIds.length) {
        const map = await fetchRepNames(userIds as string[]);
        setProfiles(prev => ({ ...prev, ...map }));
      }
      setLoading(false);
    })();
  }, []);




  const filteredLeads = useMemo(() => leads.filter(l => filterByDate(l.created_at, dateRange)), [leads, dateRange]);
  const filteredObjections = useMemo(() => objections.filter(o => filterByDate(o.created_at, dateRange)), [objections, dateRange]);

  const bdrIds = useMemo(() => [...new Set(leads.map(l => l.user_id))], [leads]);

  const teamStats = useMemo(() => {
    const total = filteredLeads.length;
    const booked = filteredLeads.filter(l => l.status === "appointment_booked").length;
    const won = filteredLeads.filter(l => l.status === "closed_won").length;
    const bookingYes = filteredLeads.filter(l => bookingSystemState(l) === "yes").length;
    const bookingNo = filteredLeads.filter(l => bookingSystemState(l) === "no").length;
    const bookingUnknown = total - bookingYes - bookingNo;
    return {
      total, booked, won,
      rate: total ? Math.round((booked / total) * 100) : 0,
      objections: filteredObjections.length,
      bookingYes, bookingNo, bookingUnknown,
    };
  }, [filteredLeads, filteredObjections]);


  const bdrRows = useMemo(() => bdrIds.map(uid => {
    const bl = filteredLeads.filter(l => l.user_id === uid);
    const bo = filteredObjections.filter(o => o.user_id === uid);
    const contacted = bl.filter(l => l.status === "contacted").length;
    const booked = bl.filter(l => l.status === "appointment_booked").length;
    const won = bl.filter(l => l.status === "closed_won").length;
    const lost = bl.filter(l => l.status === "closed_lost").length;
    const objCounts: Record<string, number> = {};
    bo.forEach(o => { objCounts[o.objection_category] = (objCounts[o.objection_category] || 0) + 1; });
    const topObj = Object.entries(objCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
    const allHistory = bl.flatMap((l: any) => (l.outcome_history || []).map((h: any) => h.timestamp)).filter(Boolean);
    const lastActive = allHistory.length ? allHistory.sort().reverse()[0] : bl[0]?.created_at;
    return { uid, name: profiles[uid] || uid.slice(0, 8), total: bl.length, contacted, booked, won, lost, rate: bl.length ? Math.round((booked / bl.length) * 100) : 0, topObj, lastActive };
  }).sort((a, b) => b.total - a.total), [bdrIds, filteredLeads, filteredObjections, profiles]);

  const { quotas, quotaOf } = useCallQuotas();
  // Team-wide call metrics (independent of date filter — buckets are today/week/month/all)
  const teamCallMetrics = useMemo(() => computeCallMetrics(calls), [calls]);
  // Raw dial counts come from nl_bdr_dial_log (canonical dial source of truth)
  const teamDialCounts = useMemo(() => computeDialCounts(dialLog), [dialLog]);

  // Per-BDR call metrics + daily-dial-goal days hit/missed (from bdr_calendar_events source='dialer')
  const bdrCallRows = useMemo(() => {
    const uids = [...new Set([
      ...calls.map((c: any) => c.bdr_user_id).filter(Boolean),
      ...dialEvents.map((e) => e.user_id).filter(Boolean),
      ...dialLog.map((d) => d.bdr_user_id).filter(Boolean),
    ])];
    return uids.map(uid => ({
      uid,
      name: profiles[uid] || uid.slice(0, 8),
      metrics: computeCallMetrics(calls.filter((c: any) => c.bdr_user_id === uid)),
      dialCounts: computeDialCounts(dialLog.filter(d => d.bdr_user_id === uid)),
      dialDays: computeDaysHitMissed(dialEvents.filter((e) => e.user_id === uid).map((e) => e.starts_at), quotaOf(uid)),
      quota: quotaOf(uid),
      // Connect rate = calls where they reached someone (not no answer / gatekeeper) ÷ dials; dials per first meeting booked.
      connect: (() => {
        const dials = dialLog.filter(d => d.bdr_user_id === uid).length;
        const talks = calls.filter((c: any) => c.bdr_user_id === uid && c.direction !== "inbound" && !["Didn't Answer", "Left a Voicemail", "Gatekeeper", "Didn't Get Past Gatekeeper"].includes(c.outcome)).length;
        const meetings = firstMeetings.filter((m) => m.user_id === uid).length;
        return {
          rate: dials ? Math.round((talks / dials) * 1000) / 10 : null,
          perMeeting: meetings ? Math.round((dials / meetings) * 10) / 10 : null,
        };
      })(),
    })).sort((a, b) => b.dialCounts.all - a.dialCounts.all);
  }, [calls, dialEvents, dialLog, profiles, firstMeetings, quotas]); // eslint-disable-line react-hooks/exhaustive-deps

  // Objection leaderboard
  const objLeaderboard = useMemo(() => {
    const now = new Date();
    const weekStart = new Date(now); weekStart.setDate(now.getDate() - now.getDay()); weekStart.setHours(0,0,0,0);
    const lastWeekStart = new Date(weekStart); lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    return OBJECTION_CATEGORIES.map(cat => {
      const all = filteredObjections.filter(o => o.objection_category === cat.key);
      const thisWeek = objections.filter(o => o.objection_category === cat.key && new Date(o.created_at) >= weekStart).length;
      const lastWeek = objections.filter(o => o.objection_category === cat.key && new Date(o.created_at) >= lastWeekStart && new Date(o.created_at) < weekStart).length;
      const bdrCounts: Record<string, number> = {};
      all.forEach(o => { bdrCounts[o.user_id] = (bdrCounts[o.user_id] || 0) + 1; });
      const topBdrs = Object.entries(bdrCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([uid, c]) => ({ name: profiles[uid] || uid.slice(0, 8), count: c }));
      return { ...cat, count: all.length, thisWeek, lastWeek, topBdrs };
    }).sort((a, b) => b.count - a.count);
  }, [filteredObjections, objections, profiles]);

  // Pipeline feed
  const pipelineFeed = useMemo(() => {
    const events: { text: string; time: string; color: string }[] = [];
    filteredLeads.forEach(l => {
      const history = (l.outcome_history || []) as any[];
      history.forEach((h: any) => {
        const name = profiles[l.user_id] || l.user_id?.slice(0, 8);
        const isBooked = /booked|won/i.test(h.label);
        const isClosed = /closed|wasn't|didn't|bad|business closed|wrong/i.test(h.label);
        events.push({
          text: `${name} logged "${h.label}" for ${l.business_name}`,
          time: h.timestamp,
          color: isBooked ? "hsl(142,72%,42%)" : isClosed ? "hsl(0,0%,60%)" : "hsl(38,92%,50%)",
        });
      });
    });
    return events.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 50);
  }, [filteredLeads, profiles]);

  // CSV export
  const exportCSV = () => {
    const esc = (s: any) => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const rows = [["Salesman", "Business", "Owner", "Phone", "Status", "Objection", "Booking System", "Booking Platform", "Detection Methods", "Created", "Outcome History"].join(",")];
    filteredLeads.forEach(l => {
      const history = (l.outcome_history || []).map((h: any) => `${h.label} (${new Date(h.timestamp).toLocaleDateString()})`).join("; ");
      const state = bookingSystemState(l);
      rows.push([
        esc(profiles[l.user_id] || l.user_id), esc(l.business_name), esc(l.owner_name || ""), esc(l.phone || ""),
        esc(l.status), esc(l.objection_category || ""),
        esc(state === "unknown" ? "Unknown" : state === "yes" ? "Yes" : "No"),
        esc(bookingSystemPlatform(l) || ""),
        esc((l.booking_system_methods || []).join(" | ")),
        esc(new Date(l.created_at).toLocaleDateString()), esc(history),
      ].join(","));
    });

    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `bdr-report-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <div className="p-10 text-center text-muted-foreground">Loading salesman data...</div>;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {isAdmin && <SystemHealthPanel />}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Link to="/admin/statistics/cold" className="text-xs font-medium text-primary hover:underline">
            Sales team results →
          </Link>
          <h1 className="text-2xl font-bold text-foreground">Dialer Activity</h1>
          <p className="text-sm text-muted-foreground">Lead activity, outcomes, and objection data across all salesmen</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {DATE_FILTERS.map(f => (
            <button key={f.key} onClick={() => setDateRange(f.key)}
              className="px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
              style={{ background: dateRange === f.key ? "hsl(211,96%,56%)" : "hsla(211,96%,60%,.08)", color: dateRange === f.key ? "#fff" : "hsl(211,96%,56%)" }}>
              {f.label}
            </button>
          ))}
          <Button variant="outline" size="sm" onClick={exportCSV}><Download className="h-4 w-4 mr-1" /> Export</Button>
        </div>
      </div>

      {/* Team stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {[
          { label: "Total Leads", value: teamStats.total },
          { label: "Booked", value: teamStats.booked },
          { label: "Won", value: teamStats.won },
          { label: "Conv %", value: `${teamStats.rate}%` },
          { label: "Objections", value: teamStats.objections },
          { label: "Booking Sys: Yes", value: teamStats.bookingYes },
          { label: "Booking Sys: No", value: teamStats.bookingNo },
          { label: "Booking Unchecked", value: teamStats.bookingUnknown },
        ].map(s => (

          <div key={s.label} className="rounded-2xl p-3 text-center" style={cardStyle}>
            <p className="text-lg font-bold text-foreground">{s.value}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Team call stats */}
      <div>
        <h2 className="text-sm font-bold text-foreground mb-3">Team Call Activity</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: "Total Calls", value: teamDialCounts.all },
            { label: "Calls Today", value: teamDialCounts.today },
            { label: "Calls This Week", value: teamDialCounts.week },
            { label: "Calls This Month", value: teamDialCounts.month },
          ].map(s => (
            <div key={s.label} className="rounded-2xl p-3 text-center" style={cardStyle}>
              <p className="text-lg font-bold text-foreground">{s.value}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
          {(["today", "week", "month", "all"] as const).map(b => (
            <div key={b} className="rounded-2xl p-3 text-center" style={cardStyle}>
              <p className="text-lg font-bold text-foreground">{teamCallMetrics[b].schedPct}%</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Sched Appt % ({b === "all" ? "Total" : b})</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{teamCallMetrics[b].sched}/{teamCallMetrics[b].total}</p>
            </div>
          ))}
        </div>
        {/* Outcome breakdown for the selected date range */}
        <div className="mt-3">
          <h3 className="text-xs font-semibold text-foreground mb-1">Outcome Mix · {DATE_FILTERS.find(f => f.key === dateRange)?.label}</h3>
          <OutcomeMixTable breakdown={teamCallMetrics[dateRange].breakdown} />
        </div>
      </div>

      {/* Per-BDR table */}
      <div>
        <h2 className="text-sm font-bold text-foreground mb-3">Per-Salesman Breakdown</h2>
        {bdrRows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No salesman activity yet.</p>
        ) : (
          <div className="space-y-1.5">
            {/* Header */}
            <div className="hidden sm:grid grid-cols-9 gap-2 px-4 py-2 text-[10px] text-muted-foreground uppercase tracking-wide">
              <span className="col-span-2">Salesman</span><span>Leads</span><span>Contacted</span><span>Booked</span><span>Won</span><span>Lost</span><span>Conv %</span><span>Top Objection</span>
            </div>
            {bdrRows.map(row => (
              <button key={row.uid} onClick={() => setSelectedBdr(row.uid)}
                className="grid-preserve w-full text-left rounded-xl px-4 py-3 grid grid-cols-3 gap-x-3 gap-y-1.5 sm:grid-cols-9 sm:gap-2 sm:items-center transition-colors hover:bg-primary/5"
                style={cardStyle}>
                <span className="col-span-3 sm:col-span-2 font-medium text-foreground truncate">{row.name}</span>
                <span className="text-sm text-foreground"><MobileLabel>Leads</MobileLabel>{row.total}</span>
                <span className="text-sm text-foreground"><MobileLabel>Contacted</MobileLabel>{row.contacted}</span>
                <span className="text-sm text-foreground"><MobileLabel>Booked</MobileLabel>{row.booked}</span>
                <span className="text-sm text-foreground"><MobileLabel>Won</MobileLabel>{row.won}</span>
                <span className="text-sm text-foreground"><MobileLabel>Lost</MobileLabel>{row.lost}</span>
                <span className="text-sm text-foreground"><MobileLabel>Conv</MobileLabel>{row.rate}%</span>
                <span className="col-span-3 sm:col-span-1 text-xs text-muted-foreground truncate"><MobileLabel>Top objection</MobileLabel>{row.topObj.replace("_", " ")}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Per-BDR call breakdown */}
      <div>
        <h2 className="text-sm font-bold text-foreground mb-3">Per-Salesman Call Activity</h2>
        {bdrCallRows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No calls logged yet.</p>
        ) : (
          <div className="space-y-1.5">
            <div className="hidden sm:grid grid-cols-11 gap-2 px-4 py-2 text-[10px] text-muted-foreground uppercase tracking-wide">
              <span className="col-span-2">Salesman</span>
              <span>Today</span><span>Week</span><span>Month</span><span>Total</span>
              <span>Connect %</span><span>Dials / mtg</span>
              <span>Sched % (Total)</span><span>Days at quota / other</span><span>Top Outcome</span>
            </div>
            {bdrCallRows.map(row => {
              const top = row.metrics.all.breakdown[0];
              const dd = row.dialDays;
              return (
                <div key={row.uid} className="rounded-xl px-4 py-3" style={cardStyle}>
                  <div className="grid-preserve grid grid-cols-3 gap-x-3 gap-y-1.5 sm:grid-cols-11 sm:gap-2 sm:items-center">
                    <span className="col-span-3 sm:col-span-2 font-medium text-foreground truncate">{row.name}</span>
                    <span className="text-sm text-foreground"><MobileLabel>Today</MobileLabel>{row.dialCounts.today}</span>
                    <span className="text-sm text-foreground"><MobileLabel>Week</MobileLabel>{row.dialCounts.week}</span>
                    <span className="text-sm text-foreground"><MobileLabel>Month</MobileLabel>{row.dialCounts.month}</span>
                    <span className="text-sm text-foreground"><MobileLabel>Total</MobileLabel>{row.dialCounts.all}</span>
                    <span className="text-sm text-foreground"><MobileLabel>Connect %</MobileLabel>{row.connect.rate == null ? "—" : `${row.connect.rate}%`}</span>
                    <span className="text-sm text-foreground"><MobileLabel>Dials / mtg</MobileLabel>{row.connect.perMeeting ?? "—"}</span>
                    <span className="text-sm text-foreground"><MobileLabel>Sched %</MobileLabel>{row.metrics.all.schedPct}%</span>
                    <span className="text-xs whitespace-nowrap" title={`${row.quota}+ dials (their daily quota) = hit; 1–${row.quota - 1} = missed; 0 = not counted`}>
                      <span className="text-emerald-400 font-semibold tabular-nums">{dd.hit}</span>
                      <span className="text-muted-foreground"> at quota / </span>
                      <span className="text-[hsl(0,72%,65%)] font-semibold tabular-nums">{dd.missed}</span>
                      <span className="text-muted-foreground"> other</span>
                    </span>
                    <span className="col-span-3 sm:col-span-1 text-xs text-muted-foreground truncate"><MobileLabel>Top outcome</MobileLabel>{top ? `${top.outcome} (${top.pct}%)` : "—"}</span>
                  </div>
                   <Button
                     variant="ghost" size="sm"
                     className="mt-2 h-8 px-1 text-xs text-muted-foreground hover:text-foreground"
                     aria-expanded={expandedCallBdr === row.uid}
                     aria-controls={`outcome-mix-${row.uid}`}
                     onClick={() => setExpandedCallBdr(prev => prev === row.uid ? null : row.uid)}
                   >
                     {expandedCallBdr === row.uid ? <ChevronUp className="h-3.5 w-3.5 mr-1" /> : <ChevronDown className="h-3.5 w-3.5 mr-1" />}
                     Outcome Mix
                   </Button>
                   {expandedCallBdr === row.uid && (
                     <div id={`outcome-mix-${row.uid}`} className="mt-1 pt-2 border-t border-primary/10">
                       <p className="text-[10px] text-muted-foreground mb-1">{DATE_FILTERS.find(f => f.key === dateRange)?.label} · {row.metrics[dateRange].total} calls · Sched {row.metrics[dateRange].schedPct}%</p>
                       <OutcomeMixTable breakdown={row.metrics[dateRange].breakdown} />
                     </div>
                   )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Objection leaderboard */}
      <div>
        <h2 className="text-sm font-bold text-foreground mb-3">Team Objection Breakdown</h2>
        <div className="space-y-1.5">
          {objLeaderboard.filter(o => o.count > 0).length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No objections logged yet.</p>
          ) : objLeaderboard.filter(o => o.count > 0).map(cat => (
            <button key={cat.key} onClick={() => setSelectedObjection(cat.key)}
              className="w-full text-left rounded-xl p-4 transition-colors hover:bg-primary/5" style={cardStyle}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-foreground">{cat.key.replace("_", " ")}</span>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>This wk: {cat.thisWeek}</span><span>Last wk: {cat.lastWeek}</span>
                  <span className="font-bold text-foreground">{cat.count} total</span>
                </div>
              </div>
              {cat.topBdrs.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {cat.topBdrs.map(b => (
                    <span key={b.name} className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "hsla(211,96%,56%,.1)", color: "hsl(211,96%,56%)" }}>
                      {b.name} ({b.count})
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Pipeline feed */}
      <div>
        <h2 className="text-sm font-bold text-foreground mb-3">Pipeline Activity</h2>
        {pipelineFeed.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No pipeline activity yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-[400px] overflow-y-auto">
            {pipelineFeed.map((ev, i) => (
              <div key={i} className="rounded-xl px-4 py-3 flex items-start gap-3" style={cardStyle}>
                <div className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: ev.color }} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-foreground">{ev.text}</p>
                  <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5"><Clock className="h-2.5 w-2.5" />{timeAgo(ev.time)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* BDR Detail Sheet */}
      <BdrDetailSheet uid={selectedBdr} leads={leads} objections={objections} profiles={profiles} onClose={() => setSelectedBdr(null)} />

      {/* Objection Detail Sheet */}
      <ObjectionDetailSheet category={selectedObjection} objections={objections} profiles={profiles} onClose={() => setSelectedObjection(null)} />
    </div>
  );
}

/* ═══════════════════════════════════════════════ */
/* BDR Detail Sheet                                */
/* ═══════════════════════════════════════════════ */
function BdrDetailSheet({ uid, leads, objections, profiles, onClose }: { uid: string | null; leads: any[]; objections: any[]; profiles: Record<string, string>; onClose: () => void }) {
  const navigate = useNavigate();
  if (!uid) return null;
  const name = profiles[uid] || uid.slice(0, 8);
  const bl = leads.filter(l => l.user_id === uid);
  const bo = objections.filter(o => o.user_id === uid);
  const objCounts: Record<string, number> = {};
  bo.forEach(o => { objCounts[o.objection_category] = (objCounts[o.objection_category] || 0) + 1; });
  const statusCounts: Record<string, number> = {};
  bl.forEach(l => { statusCounts[l.status] = (statusCounts[l.status] || 0) + 1; });

  return (
    <Dialog open={!!uid} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>{bl.length} leads · {bo.length} objections logged</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {/* Outcome breakdown */}
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Outcome Breakdown</p>
            <div className="grid grid-cols-2 gap-1.5">
              {Object.entries(statusCounts).map(([s, c]) => (
                <div key={s} className="rounded-lg px-3 py-2 text-xs" style={cardStyle}>
                  <span className="text-foreground font-medium">{s.replace("_", " ")}</span>
                  <span className="float-right text-muted-foreground">{c}</span>
                </div>
              ))}
            </div>
          </div>
          {/* Objection breakdown */}
          {bo.length > 0 && (
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Objection Breakdown</p>
              {OBJECTION_CATEGORIES.filter(cat => objCounts[cat.key]).map(cat => (
                <div key={cat.key} className="flex items-center justify-between rounded-lg px-3 py-2 mb-1" style={cardStyle}>
                  <span className="text-xs text-foreground">{cat.key.replace("_", " ")} ({objCounts[cat.key]})</span>
                  <button onClick={() => navigate("/admin/training-center/team")} className="text-[10px] font-medium flex items-center gap-1 px-2 py-0.5 rounded-md"
                    style={{ color: "hsl(211,96%,56%)", background: "hsla(211,96%,56%,.08)" }}>
                    <BookOpen className="h-3 w-3" /> Ch {cat.chapter}
                  </button>
                </div>
              ))}
            </div>
          )}
          {/* Lead list */}
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Lead List</p>
            <div className="space-y-1 max-h-60 overflow-y-auto">
              {bl.map((l: any) => (
                <div key={l.id} className="rounded-lg px-3 py-2 text-xs flex items-center justify-between" style={cardStyle}>
                  <div>
                    <span className="text-foreground font-medium">{l.business_name}</span>
                    {l.owner_name && <span className="text-muted-foreground ml-2">— {l.owner_name}</span>}
                  </div>
                  <span className="text-muted-foreground">{l.status.replace("_", " ")}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════════ */
/* Objection Detail Sheet                          */
/* ═══════════════════════════════════════════════ */
function ObjectionDetailSheet({ category, objections, profiles, onClose }: { category: string | null; objections: any[]; profiles: Record<string, string>; onClose: () => void }) {
  if (!category) return null;
  const filtered = objections.filter(o => o.objection_category === category);
  return (
    <Dialog open={!!category} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{category.replace("_", " ")}</DialogTitle>
          <DialogDescription>{filtered.length} logged across team</DialogDescription>
        </DialogHeader>
        <div className="space-y-1 max-h-80 overflow-y-auto">
          {filtered.map((o: any) => (
            <div key={o.id} className="rounded-lg px-3 py-2 text-xs" style={cardStyle}>
              <div className="flex items-center justify-between">
                <span className="text-foreground font-medium">{profiles[o.user_id] || o.user_id?.slice(0, 8)}</span>
                <span className="text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</span>
              </div>
              <p className="text-muted-foreground mt-0.5">{o.business_name || "—"} · {o.outcome_logged || "—"}</p>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Column name shown above a number on phones (the header row is hidden there). */
function MobileLabel({ children }: { children: ReactNode }) {
  return <span className="block text-[10px] uppercase tracking-wide text-muted-foreground sm:hidden">{children}</span>;
}
