import { getAccountScope } from "@/lib/accountScope";
import { useIsContractor } from "@/hooks/useIsContractor";
import { memo, useEffect, useMemo, useState } from "react";
import { NEWLIGHT_SCOPE_FILTER } from "@/lib/newlightInternal";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Award, BarChart3, CalendarClock, DollarSign, GraduationCap, ListChecks, PhoneCall, Sparkles, Target, TrendingUp } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getTrainingStatsForUser, type TrainingStats } from "@/lib/trainingStatsService";
import { YourForms } from "@/components/employee/YourForms";
import { RecentDiscoveryBookings } from "@/components/employee/RecentDiscoveryBookings";
import { DAILY_DIAL_GOAL, startOfCurrentMonth, startOfCurrentWeek, startOfToday } from "@/lib/bdrCalendar";
import { Link } from "react-router-dom";
import { MeetingsNeedingOutcomeCard } from "@/components/employee/MeetingOutcomeSheet";
import PipelineBoard from "@/components/pipeline/PipelineBoard";
import LiveBelt from "@/components/pipeline/LiveBelt";
import TodayStrip from "@/components/pipeline/TodayStrip";
import WhyStrip from "@/components/pipeline/WhyStrip";
import { CallbacksSection } from "@/components/employee/CallbacksSection";
import { isoDay, WORKED } from "@/lib/salesBoard";
import { RepScorecard } from "@/components/employee/RepScorecard";

/* ── Glass panel class shared across cards ── */
const GLASS =
  "border border-primary/20 bg-card/60 backdrop-blur-xl shadow-[0_0_0_1px_hsla(211,96%,60%,0.05),0_8px_32px_-12px_hsla(211,96%,40%,0.25),inset_0_1px_0_hsla(200,100%,80%,0.06)]";

/* ── Reveal wrapper: fade+slide as sections enter viewport ── */
function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/* ── Pulsing number: soft glow on value change ── */
function PulseNumber({ value, className }: { value: number | string; className?: string }) {
  return (
    <motion.span
      key={String(value)}
      initial={{ textShadow: "0 0 14px hsla(197,92%,70%,0.9)", opacity: 0.75 }}
      animate={{ textShadow: "0 0 0px hsla(197,92%,70%,0)", opacity: 1 }}
      transition={{ duration: 0.9, ease: "easeOut" }}
      className={className}
    >
      {value}
    </motion.span>
  );
}


const iso = (d: Date) => d.toISOString();
const startOfMonth = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); };

function formatRemaining(ms: number) {
  const abs = Math.abs(ms);
  const days = Math.floor(abs / 86400000);
  const hours = Math.floor((abs % 86400000) / 3600000);
  const minutes = Math.floor((abs % 3600000) / 60000);
  const seconds = Math.floor((abs % 60000) / 1000);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  return `${minutes}m ${seconds}s`;
}

type Row = {
  id: string;
  kind: "Callback" | "Meeting";
  title: string;
  when: string; // ISO
  status: string;
};

function StatCard({ label, value, icon: Icon, tone }: { label: string; value: string | number; icon: typeof PhoneCall; tone?: "primary" | "success" | "warn" }) {
  const bg = tone === "success" ? "bg-emerald-500/15 text-emerald-400"
    : tone === "warn" ? "bg-amber-500/15 text-amber-400"
    : "bg-primary/15 text-primary";
  return (
    <Card className={`${GLASS} p-4 transition-all hover:border-primary/40`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-bold text-foreground tabular-nums">
            <PulseNumber value={value} />
          </p>
        </div>
        <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${bg}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

function SectionCard({ title, icon: Icon, right, children }: { title: string; icon?: typeof PhoneCall; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className={`${GLASS} p-5`}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
          {Icon && <Icon className="h-4 w-4 text-primary" />} {title}
        </h2>
        {right}
      </div>
      {children}
    </Card>
  );
}


/**
 * section="home" (default): the salesman's My Pipeline page — Today strip,
 * meetings needing an outcome, the board, Your Forms, today's dial goal.
 * section="stats": the month stats, objections, outcomes, practice, training
 * and 14-day activity — shown on My Stats.
 */
export function GenericPipelineDashboard({ section = "home" }: { section?: "home" | "stats" } = {}) {
  const { user } = useWorkspace();
  const userId = user?.id;

  const [rows, setRows] = useState<Row[]>([]);
  const [monthMeetings, setMonthMeetings] = useState(0);
  const [monthProposals, setMonthProposals] = useState<any[]>([]);
  const [monthObjections, setMonthObjections] = useState(0);
  const [monthCalls, setMonthCalls] = useState(0);
  const [objectionCounts, setObjectionCounts] = useState<{ category: string; count: number }[]>([]);
  const [outcomeCounts, setOutcomeCounts] = useState<{ outcome: string; count: number }[]>([]);
  const [unlocks, setUnlocks] = useState<any[]>([]);
  const [training, setTraining] = useState<TrainingStats | null>(null);
  const [dailyActivity, setDailyActivity] = useState<{ day: string; count: number }[]>([]);
  const [dialCounts, setDialCounts] = useState({ today: 0, week: 0, month: 0 });
  // Per-salesman daily call quota (set by admin, default 250). Dec 9 2026: a day is worked when he dials —
  // the first dial logs it automatically (with the time and his time zone).
  const [dialGoal, setDialGoal] = useState<number>(DAILY_DIAL_GOAL);
  const contractor = useIsContractor();
  const goalWord = contractor ? "suggested pace" : "daily quota";
  const [workingToday, setWorkingToday] = useState(false);
  useEffect(() => {
    if (!user?.id) return;
    const db = supabase as any;
    db.from("employee_profiles").select("daily_call_target").eq("user_id", user.id).maybeSingle()
      .then(({ data }: any) => data?.daily_call_target && setDialGoal(data.daily_call_target));
    db.from("sales_rep_days_off").select("id").eq("user_id", user.id).eq("day", isoDay(new Date())).eq("reason", WORKED).maybeSingle()
      .then(({ data }: any) => setWorkingToday(!!data));
  }, [user?.id]);
  const [pipelineValue, setPipelineValue] = useState(0);


  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const monthStart = iso(startOfMonth());
      const fourteen = new Date(Date.now() - 13 * 86400000);
      fourteen.setHours(0, 0, 0, 0);

      const yesterdayIso = new Date(Date.now() - 86400000).toISOString();
      const fourteenIso = fourteen.toISOString();
      const eventsSince = yesterdayIso < monthStart ? yesterdayIso : monthStart;
      const outcomesSince = fourteenIso < monthStart ? fourteenIso : monthStart;
      // Consolidated: one leads query, one calendar query, one outcomes query
      // (previously 2 + 3 + 2 separate round trips), split client-side below.
      const [
        { data: leadRows },
        { data: allEvents },
        { data: proposals },
        { data: objections },
        { data: allOutcomes },
        { data: unlockRows },
        { data: repDeals },
      ] = await Promise.all([
        (supabase as any).from("nl_bdr_leads").select("id, business_name, owner_name, callback_at, status, crm_deal_id, estimated_annual_value").eq("user_id", userId).is("released_at", null).or("callback_at.not.is.null,and(crm_deal_id.is.null,estimated_annual_value.not.is.null)"),
        (supabase as any).from("bdr_calendar_events").select("id, title, starts_at, stage, outcome, source, lead_id").eq("user_id", userId).gte("starts_at", eventsSince),
        (supabase as any).from("proposals").select("id, accepted_at, proposal_status, created_at").eq("assigned_salesman_user_id", userId).gte("created_at", monthStart),
        (supabase as any).from("nl_bdr_objections").select("objection_category, created_at").eq("user_id", userId),
        (supabase as any).from("bdr_call_outcomes").select("id, logged_at, outcome").eq("bdr_user_id", userId).gte("logged_at", outcomesSince),
        (supabase as any).from("nl_objection_unlocks").select("objection_category, foundation_unlocked, intermediate_unlocked, advanced_unlocked, foundation_passed, intermediate_passed, advanced_passed").eq("user_id", userId),
        (supabase as any).from("crm_deals").select("id, deal_value, pipeline_stage").eq("assigned_user", userId).or(NEWLIGHT_SCOPE_FILTER),
      ]);
      const ms = new Date(monthStart).getTime();
      const callbacks = (leadRows || []).filter((l: any) => l.callback_at);
      const estLeads = (leadRows || []).filter((l: any) => !l.crm_deal_id && l.estimated_annual_value != null);
      // Defensive: drop calendar events whose lead_id no longer resolves to a lead.
      const upcomingRaw = (allEvents || []).filter((e: any) => new Date(e.starts_at).getTime() >= Date.parse(yesterdayIso));
      const refLeadIds = Array.from(new Set(upcomingRaw.map((e: any) => e.lead_id).filter(Boolean))) as string[];
      let liveLeadIds = new Set<string>();
      if (refLeadIds.length) {
        const { data: live } = await (supabase as any).from("nl_bdr_leads").select("id").is("released_at", null).in("id", refLeadIds);
        liveLeadIds = new Set((live || []).map((l: any) => l.id));
      }
      const events = upcomingRaw.filter((e: any) => !e.lead_id || liveLeadIds.has(e.lead_id));
      const monthEvents = (allEvents || []).filter((e: any) => new Date(e.starts_at).getTime() >= ms);
      const outcomes = (allOutcomes || []).filter((o: any) => o.logged_at && new Date(o.logged_at).getTime() >= ms);
      const outcomes14 = (allOutcomes || []).filter((o: any) => o.logged_at && new Date(o.logged_at).getTime() >= Date.parse(fourteenIso));

      if (cancelled) return;

      // Combined "Est. Pipeline Value": open deal_value for leads with a deal,
      // plus estimated_annual_value for leads that don't have a deal yet.
      const openDealValue = (repDeals || [])
        .filter((d: any) => !["closed_won", "closed_lost"].includes(d.pipeline_stage))
        .reduce((s: number, d: any) => s + (Number(d.deal_value) || 0), 0);
      const estLeadValue = (estLeads || []).reduce((s: number, l: any) => s + (Number(l.estimated_annual_value) || 0), 0);
      setPipelineValue(openDealValue + estLeadValue);

      const merged: Row[] = [];
      (callbacks || []).forEach((c: any) => {
        merged.push({
          id: `cb-${c.id}`,
          kind: "Callback",
          title: c.business_name || c.owner_name || "Lead",
          when: c.callback_at,
          status: c.status || "scheduled",
        });
      });
      (events || []).forEach((e: any) => {
        merged.push({
          id: `ev-${e.id}`,
          kind: "Meeting",
          title: e.title || "Meeting",
          when: e.starts_at,
          status: e.outcome || e.stage || "scheduled",
        });
      });
      merged.sort((a, b) => new Date(a.when).getTime() - new Date(b.when).getTime());
      setRows(merged);

      setMonthMeetings((monthEvents || []).length);
      setMonthProposals(proposals || []);
      const monthObj = (objections || []).filter((o: any) => o.created_at && new Date(o.created_at) >= startOfMonth()).length;
      setMonthObjections(monthObj);
      setMonthCalls((outcomes || []).length);
      const oc = new Map<string, number>();
      (outcomes || []).forEach((o: any) => {
        const k = o.outcome || "Unspecified";
        oc.set(k, (oc.get(k) ?? 0) + 1);
      });
      setOutcomeCounts(Array.from(oc.entries()).map(([outcome, count]) => ({ outcome, count })).sort((a, b) => b.count - a.count));

      const counts = new Map<string, number>();
      (objections || []).forEach((o: any) => {
        const k = o.objection_category || "unknown";
        counts.set(k, (counts.get(k) ?? 0) + 1);
      });
      setObjectionCounts(Array.from(counts.entries()).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count));

      setUnlocks(unlockRows || []);

      // daily activity 14d
      const bucket = new Map<string, number>();
      for (let i = 13; i >= 0; i--) {
        const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
        bucket.set(d.toISOString().slice(0, 10), 0);
      }
      (outcomes14 || []).forEach((o: any) => {
        if (!o.logged_at) return;
        const k = new Date(o.logged_at).toISOString().slice(0, 10);
        if (bucket.has(k)) bucket.set(k, (bucket.get(k) ?? 0) + 1);
      });
      setDailyActivity(Array.from(bucket.entries()).map(([day, count]) => ({ day: day.slice(5), count })));

      const stats = await getTrainingStatsForUser(userId);
      if (!cancelled) setTraining(stats);

      // Dials: bdr_calendar_events where source='dialer', bucketed today/week/month
      const monthStartD = startOfCurrentMonth();
      const monthStartIso = monthStartD.toISOString();
      const dialEvents = (allEvents || []).filter((e: any) => e.source === "dialer" && new Date(e.starts_at).getTime() >= Date.parse(monthStartIso));
      if (cancelled) return;
      const todayD = startOfToday();
      const weekD = startOfCurrentWeek();
      let dToday = 0, dWeek = 0, dMonth = 0;
      (dialEvents || []).forEach((e: any) => {
        const t = new Date(e.starts_at);
        dMonth++;
        if (t >= weekD) dWeek++;
        if (t >= todayD) dToday++;
      });
      setDialCounts({ today: dToday, week: dWeek, month: dMonth });
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const closedMonth = useMemo(
    () => monthProposals.filter((p) => p.accepted_at || p.proposal_status === "accepted").length,
    [monthProposals]
  );
  const closeRate = monthMeetings ? Math.round((closedMonth / monthMeetings) * 1000) / 10 : 0;

  const topObjection = objectionCounts[0];
  const topUnlock = topObjection ? unlocks.find((u) => u.objection_category === topObjection.category) : null;
  const nextThreshold = topObjection ? (topObjection.count < 50 ? 50 : topObjection.count < 100 ? 100 : topObjection.count < 150 ? 150 : Math.ceil((topObjection.count + 1) / 50) * 50) : 50;
  const untilNext = topObjection ? Math.max(0, nextThreshold - topObjection.count) : 50;

  const activeModules = training?.moduleProgress.filter((m) => m.pct > 0).length ?? 0;
  const overallTrainingPct = training && training.moduleProgress.length
    ? Math.round(training.moduleProgress.reduce((s, m) => s + m.pct, 0) / training.moduleProgress.length)
    : 0;

  return (
    <div className="relative space-y-6">

      {section === "home" && <>
      {/* Goal countdown + daily quote (Training Module 9) */}
      {/* Dec 22 2026: goals are for NewLight salesmen only, not firm accounts. */}
      {!getAccountScope() && <WhyStrip />}

      {/* The salesman's own live belt: every stop with today's number, late in red; tap a stop for the list (Dec 9 2026). */}
      {user?.id && <LiveBelt repUserId={getAccountScope()?.asUserId || user.id} mine />}

      {/* TODAY — the numbers to act on first */}
      <TodayStrip scope="mine" />

      <RepScorecard />

      {/* Meetings needing an outcome + stalled Pay & Sign */}
      <MeetingsNeedingOutcomeCard />
      <div className="flex justify-end -mt-3">
        <Link to="/employee/my-stats" className="text-xs text-primary hover:underline">My close rates →</Link>
      </div>


      {/* MY PIPELINE — every lead by stage (the home page's main thing).
          Dec 31 2026 (Niko): inside a firm the pipeline board and callbacks live in Lead Organization; the Dashboard
          links there instead of showing them twice. */}
      {getAccountScope() ? <Reveal><LeadOrgShortcuts /></Reveal> : (
      <Reveal>
        <SectionCard title="My Pipeline" icon={Target} right={<Link to="/employee/leads" className="text-xs text-primary hover:underline">All my leads →</Link>}>
          <PipelineBoard scope="mine" />
        </SectionCard>
      </Reveal>)}

      {/* 0. YOUR FORMS — NewLight 5-form structure quick-links */}
      <Reveal><YourForms /></Reveal>


      {/* 0.5 DIALS — the rep's daily call quota (Option C, Dec 8 2026: a real quota with attendance tracking) */}
      <Reveal delay={0.05}>
      {(() => {
        if (getAccountScope()) return null; // Dec 24 2026: NewLight's daily call quota; firms don't run one here
        const hit = dialCounts.today >= dialGoal;
        const remaining = Math.max(0, dialGoal - dialCounts.today);
        const pct = Math.min(100, Math.round((dialCounts.today / dialGoal) * 100));
        const tone = hit
          ? { border: "hsl(142,72%,42%)", bg: "hsla(142,72%,42%,.08)", text: "text-emerald-400", bar: "hsl(142,72%,42%)", glow: "0 0 0 1px hsla(142,72%,42%,0.25), 0 12px 40px -12px hsla(142,72%,42%,0.35)" }
          : { border: "hsl(45,95%,55%)", bg: "hsla(45,95%,55%,.08)", text: "text-[hsl(45,95%,60%)]", bar: "hsl(45,95%,55%)", glow: "0 0 0 1px hsla(45,95%,55%,0.28), 0 12px 40px -12px hsla(45,95%,55%,0.35)" };
        return (
          <Card
            className="border p-4 backdrop-blur-xl relative overflow-hidden"
            style={{ borderColor: tone.border, background: tone.bg, boxShadow: tone.glow }}
          >
            {/* Static glow: an infinitely pulsing layer under backdrop-blur cards forced full re-blur every frame. */}
            <div
              aria-hidden
              className="absolute -top-16 -right-16 h-40 w-40 rounded-full opacity-30 pointer-events-none"
              style={{ background: `radial-gradient(circle, ${tone.bar} 0%, transparent 70%)` }}
            />
            <div className="flex items-center justify-between gap-4 flex-wrap relative">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`h-10 w-10 rounded-lg flex items-center justify-center bg-background/40 ${tone.text}`}>
                  <PhoneCall className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Dials Today</p>
                  <div className="flex items-baseline gap-2">
                    <span className={`text-2xl font-bold tabular-nums ${tone.text}`}>
                      <PulseNumber value={dialCounts.today} />
                    </span>
                    <span className="text-xs text-muted-foreground">/ {dialGoal} {goalWord}</span>
                  </div>
                </div>
              </div>
              <div className={`text-sm font-semibold ${tone.text}`}>
                {contractor
                  ? (!workingToday && dialCounts.today === 0 ? "Suggested pace only — you set your own hours and schedule" : hit ? `✓ Pace reached — ${dialCounts.today - dialGoal} over` : `${remaining} to the suggested pace`)
                  : (!workingToday && dialCounts.today === 0 ? "Your quota starts with your first dial today" : hit ? `✓ Quota reached — ${dialCounts.today - dialGoal} over` : `${remaining} to your daily quota`)}
              </div>
              <p className="text-xs text-muted-foreground" title="Your first dial of the day logs it as a worked day automatically. The call quota counts only on days you dial.">
                {workingToday || dialCounts.today > 0 ? "✓ Working today — logged with your first dial" : "Not dialing yet today"}
              </p>
              <div className="flex gap-4 text-xs">
                <div><span className="text-muted-foreground">Week</span> <span className="text-foreground font-semibold ml-1 tabular-nums"><PulseNumber value={dialCounts.week} /></span></div>
                <div><span className="text-muted-foreground">Month</span> <span className="text-foreground font-semibold ml-1 tabular-nums"><PulseNumber value={dialCounts.month} /></span></div>
              </div>
            </div>
            <div className="mt-3 h-1.5 w-full rounded-full bg-background/50 overflow-hidden">
              <motion.div
                className="h-full"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.9, ease: "easeOut" }}
                style={{ background: tone.bar, boxShadow: `0 0 12px ${tone.bar}` }}
              />
            </div>
          </Card>
        );
      })()}
      </Reveal>

      {/* CALLBACKS — scheduled call-backs with date & time, bottom of the home page (firms: in Lead Organization → Follow-ups) */}
      {!getAccountScope() && <Reveal><CallbacksSection /></Reveal>}

      </>}

      {section === "stats" && <>
      {/* 2. STATS ROW */}
      <Reveal delay={0.05}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Meetings → wins (month)" value={`${closeRate}%`} icon={TrendingUp} tone="success" />
        <StatCard label="Deals Closed (Month)" value={closedMonth} icon={Target} tone="success" />
        <StatCard label="Objections Logged (Month)" value={monthObjections} icon={AlertTriangle} tone="warn" />
        <StatCard label="Calls / Meetings (Month)" value={monthCalls + monthMeetings} icon={PhoneCall} />
      </div>
      </Reveal>


      {/* 3. OBJECTIONS BREAKDOWN */}
      <Reveal>
      <SectionCard title="Objections Breakdown" icon={BarChart3}>
        {objectionCounts.length === 0 ? (
          <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-6 text-sm text-muted-foreground text-center">No objections logged yet.</div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={objectionCounts} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                <XAxis dataKey="category" stroke="hsl(var(--muted-foreground))" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="hsl(190,90%,55%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </SectionCard>
      </Reveal>

      {/* 3b. OUTCOME BREAKDOWN */}
      <Reveal>
      <SectionCard title="Outcome Breakdown" icon={ListChecks} right={<span className="text-xs text-muted-foreground">This month</span>}>
        {outcomeCounts.length === 0 ? (
          <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-6 text-sm text-muted-foreground text-center">No calls logged yet this month.</div>
        ) : (
          <div className="max-h-80 overflow-y-auto rounded-lg border border-border/60">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Outcome</TableHead>
                  <TableHead className="text-right w-24">Count</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {outcomeCounts.map((o) => (
                  <TableRow key={o.outcome}>
                    <TableCell className="py-2">{o.outcome}</TableCell>
                    <TableCell className="py-2 text-right tabular-nums">{o.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>
      </Reveal>


      {/* 4. RECOMMENDED PRACTICE */}
      {topObjection && (
        <Reveal>
        <Card className={`${GLASS} border-2 p-5 relative overflow-hidden`} style={{ borderColor: "hsl(190,90%,55%)", background: "linear-gradient(135deg, hsla(190,90%,55%,.08), hsla(230,90%,55%,.04))" }}>
          <motion.div
            aria-hidden
            className="absolute -top-16 -right-16 h-40 w-40 rounded-full opacity-20"
            style={{ background: "radial-gradient(circle, hsl(190,90%,55%) 0%, transparent 70%)" }}
            animate={{ scale: [1, 1.2, 1], opacity: [0.15, 0.3, 0.15] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          />
          <div className="flex items-start justify-between gap-4 relative">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[hsl(190,90%,65%)]">
                <Sparkles className="h-3.5 w-3.5" /> Recommended Practice Today
              </div>
              <h2 className="mt-2 text-2xl font-bold text-foreground capitalize">{topObjection.category.replace(/_/g, " ")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Your most-heard objection — logged <span className="text-foreground font-semibold">{topObjection.count}×</span>. Reps who master their top objection close 2× more.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge className={topUnlock?.foundation_unlocked ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "bg-muted text-muted-foreground"}>Foundation {topUnlock?.foundation_passed ? "✓" : topUnlock?.foundation_unlocked ? "Unlocked" : "Locked"}</Badge>
                <Badge className={topUnlock?.intermediate_unlocked ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "bg-muted text-muted-foreground"}>Intermediate {topUnlock?.intermediate_passed ? "✓" : topUnlock?.intermediate_unlocked ? "Unlocked" : "Locked"}</Badge>
                <Badge className={topUnlock?.advanced_unlocked ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "bg-muted text-muted-foreground"}>Advanced {topUnlock?.advanced_passed ? "✓" : topUnlock?.advanced_unlocked ? "Unlocked" : "Locked"}</Badge>
              </div>
              {untilNext > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  <span className="text-[hsl(45,95%,60%)] font-semibold">{untilNext} more</span> logged instances until the next unlock threshold ({nextThreshold}).
                </p>
              )}
            </div>
          </div>
        </Card>
        </Reveal>
      )}


      {/* 5. TRAINING PROGRESS */}
      <Reveal>
      <SectionCard title="Training Progress" icon={GraduationCap} right={training && (
        <span className="text-xs text-muted-foreground">
          Cert: <span className={training.certStatus === "passed" ? "text-emerald-400 font-semibold" : training.certStatus === "failed" ? "text-[hsl(0,72%,65%)] font-semibold" : "text-muted-foreground"}>{training.certStatus.replace("_", " ")}</span>
        </span>
      )}>
        {!training ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <Award className="h-4 w-4 text-primary" />
                <span className="text-foreground font-medium">Overall</span>
                <span className="text-muted-foreground">· {activeModules} of {training.moduleProgress.length} modules started</span>
              </div>
              <span className="text-xl font-bold text-primary"><PulseNumber value={`${overallTrainingPct}%`} /></span>
            </div>
            <Progress value={overallTrainingPct} />
            <div className="h-52 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={training.moduleProgress} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                  <XAxis dataKey="module" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} formatter={(v: any) => [`${v}%`, "Complete"]} />
                  <Bar dataKey="pct" fill="hsl(230,90%,60%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </SectionCard>
      </Reveal>

      {/* 6. 14-DAY ACTIVITY */}
      <Reveal>
      <SectionCard title="Activity — Last 14 Days" icon={TrendingUp} right={<span className="text-xs text-muted-foreground">Calls logged</span>}>
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyActivity} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
              <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={10} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} allowDecimals={false} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="count" fill="hsl(190,90%,55%)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>
      </Reveal>

      </>}
    </div>
  );
}

// Owns the 1-second countdown tick so only this table re-renders each second,
// not the whole dashboard (charts, stats, cards).
const UpcomingPipelineCard = memo(function UpcomingPipelineCard({ rows }: { rows: Row[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
      <SectionCard title="Pipeline — Upcoming Callbacks & Meetings" icon={CalendarClock} right={<span className="text-xs text-muted-foreground">{rows.length} items</span>}>
        {rows.length === 0 ? (
          <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-6 text-sm text-muted-foreground text-center">No upcoming callbacks or meetings.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-muted-foreground border-b border-border/60">
                  <th className="text-left font-medium py-2 pr-3">Contact / Lead</th>
                  <th className="text-left font-medium py-2 pr-3">Type</th>
                  <th className="text-left font-medium py-2 pr-3">Date & Time</th>
                  <th className="text-left font-medium py-2 pr-3">Countdown</th>
                  <th className="text-left font-medium py-2 pr-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 25).map((r) => {
                  const target = new Date(r.when).getTime();
                  const diff = target - now;
                  const overdue = diff <= 0;
                  const withinHour = !overdue && diff <= 3600000;
                  const within24 = !overdue && !withinHour && diff <= 86400000;
                  const rowStyle = overdue || withinHour
                    ? { background: "hsla(0,72%,55%,.10)", borderLeft: "3px solid hsl(0,72%,55%)" }
                    : within24
                    ? { background: "hsla(45,95%,55%,.08)", borderLeft: "3px solid hsl(45,95%,55%)" }
                    : { borderLeft: "3px solid transparent" };
                  const countdownColor = overdue || withinHour
                    ? "text-[hsl(0,72%,65%)]"
                    : within24
                    ? "text-[hsl(45,95%,60%)]"
                    : "text-[hsl(190,90%,65%)]";
                  return (
                    <tr key={r.id} style={rowStyle} className="border-b border-border/40">
                      <td className="py-2.5 px-3 font-medium text-foreground truncate max-w-[220px]">{r.title}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {r.kind}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap">
                        {new Date(r.when).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </td>
                      <td className={`py-2.5 pr-3 font-mono font-bold tabular-nums ${countdownColor}`}>
                        {overdue ? <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" />Overdue {formatRemaining(diff)}</span> : formatRemaining(diff)}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-muted-foreground capitalize">{r.status?.replace(/_/g, " ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
  );
});

/** Dec 31 2026 (Niko): inside a firm the Dashboard points to the salesperson's Lead Organization tabs. */
function LeadOrgShortcuts() {
  const items: [string, string, string][] = [
    ["Pipeline", "/employee/lead-organization?tab=pipeline", "Your leads by stage"],
    ["Follow-ups", "/employee/lead-organization?tab=followups", "Callbacks, outcomes to log, rebooks"],
    ["My Meetings", "/employee/lead-organization?tab=meetings", "Everything you have booked"],
    ["All my leads", "/employee/lead-organization?tab=table", "Search and sort every lead"],
  ];
  return (
    <SectionCard title="Lead Organization" icon={Target}>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {items.map(([t, to, d]) => (
          <Link key={t} to={to} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 hover:bg-white/[0.06]">
            <p className="text-sm font-semibold text-white">{t} →</p>
            <p className="text-[11px] text-white/50">{d}</p>
          </Link>
        ))}
      </div>
    </SectionCard>
  );
}
