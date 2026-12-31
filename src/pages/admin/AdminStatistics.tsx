import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { StatisticsRevenue } from "@/components/insights/StatisticsRevenue";
import AdminBdrMeetingAnalytics from "@/pages/admin/AdminBdrMeetingAnalytics";
import AdminRepScorecard from "@/pages/admin/AdminRepScorecard";
import { FunnelView } from "@/components/results/FunnelView";
import { ColdOutreachView } from "@/components/results/ColdOutreachView";
import { HowItWorks } from "@/components/results/ResultsParts";
import { SalesHistoryStats } from "@/components/insights/SalesHistoryStats";
import { CloseRatesView } from "@/components/insights/CloseRatesView";
import { ConversionView } from "@/components/insights/ConversionView";
import { PeriodPicker, initialPicker, type PickerState } from "@/components/insights/PeriodPicker";
import { useResultsData, type DateWindow } from "@/lib/resultsData";
import { loadSalesHistory } from "@/lib/salesHistory";
import { customPeriod, pacificYmd, periodAt } from "@/lib/periods";
import { TrendPanel, type TrendKey } from "@/components/insights/TrendPanel";
import { useLiveRefresh, useLiveVersion } from "@/hooks/useLiveRefresh";

/**
 * Statistics (Dec 8 2026): Statistics + Results merged into one module, one period picker.
 *   Overview      — the period at a glance vs a comparison period, trend, objections, lost reasons
 *   Revenue       — MRR, cash this month, due / overdue, all-time collected, revenue by period (was Revenue & Cash)
 *   Close Rates   — real close rates for the picked period (booked → won, per meeting, show-up, stage to stage), trend, all-time, by salesman; planning model below
 *   Funnel        — dials → conversations → meetings → paid clients
 *   Cold Outreach — call outcomes, texts and LinkedIn
 *   Meetings      — how leads move between Discovery Meeting (1), 2 and 3, extra meetings, show-up and reschedules
 *   Losses        — where, on which meeting and why leads are lost; objections
 *   By Salesman   — each salesman's meeting effort, discovery numbers and lead journeys
 *   Scorecard     — every salesman side by side with coaching notes (all-time)
 * Old /admin/results/* links redirect here.
 */
export const STAT_TABS = [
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
type TabKey = (typeof STAT_TABS)[number]["key"];

/** Dec 31 2026 (Niko): every tab has the period picker and a trend. Revenue and Scorecard keep their all-time cards below the trend. */
const ALL_TIME: TabKey[] = [];
const TRENDS: Partial<Record<TabKey, { keys: TrendKey[]; note?: string }>> = {
  revenue: { keys: ["won", "wonValue"], note: "The cards below are all-time and this month." },
  "close-rates": { keys: ["cohortClose", "winRate", "showRate"] },
  funnel: { keys: ["newLeads", "firstMeetingsBooked", "meetingsHeld", "won"] },
  cold: { keys: ["dials", "firstMeetingsBooked", "warm"] },
  meetings: { keys: ["firstMeetingsBooked", "meetingsHeld", "noShows", "showRate"] },
  losses: { keys: ["lost", "objectionTotal", "objectionsPerMeeting", "winRate"] },
  reps: { keys: ["meetingsHeld", "won", "cohortClose"], note: "Pick one person in the picker to see only theirs." },
  scorecard: { keys: ["won", "cohortClose", "meetingsHeld"], note: "The scorecard below is all-time." },
};

const HOW: Partial<Record<TabKey, string[]>> = {
  overview: ["The chosen period at a glance, compared with the previous period or the same period last year.", "Use the arrows to step back through any past day, week, month, quarter or year. The trend chart shows whether it's improving."],
  revenue: ["The trend shows wins and their value for the period you pick. Below: MRR, cash collected this month, what's due and what's overdue, plus revenue by period."],
  "close-rates": ["Real close rates for the period you pick: of the leads whose first meeting was booked in that period, how many became paid + signed clients (whenever they closed). Also per meeting held, show-up, Discovery → Onboarding Prep (2) and Onboarding Prep (2) → paid & signed.", "Top: conversion at every stage, Cold → Warm → Hot → Won, for the company, a team or one salesman, with every call outcome, each channel and each meeting number (1, 2, 3 … as many as a lead has). Below: the close rate by booking date with its trend. Nothing is estimated: a rate shows — until there's a real number."],
  meetings: ["How leads move through the meeting stages: show-up rates, reschedules, extra meetings and how many advance."],
  losses: ["Where leads are lost, on which meeting, and the reason the salesman recorded.", "Use it to find the objection costing you the most deals and coach against it."],
  reps: ["Each salesman's meeting effort, discovery numbers and lead journeys. Pick a salesman in the picker to see only theirs."],
  scorecard: ["The trend follows the period you pick. Below: every salesman side by side with coaching notes, all-time."],
};

const PICK_KEY = "nl_admin_statistics_period";
function loadPicker(): PickerState {
  try {
    const v = JSON.parse(sessionStorage.getItem(PICK_KEY) || "null");
    if (v?.grain === "custom" && v.from && v.to) return { period: customPeriod(v.from, v.to), compare: v.compare || "previous", rep: v.rep || "all" };
    if (v?.grain) return { period: periodAt(v.grain, new Date(v.at)), compare: v.compare || "previous", rep: v.rep || "all" };
  } catch { /* ignore */ }
  return initialPicker("month");
}

function Live({ tab, win, rep }: { tab: "funnel" | "cold"; win: DateWindow; rep: string }) {
  const data = useResultsData("all", rep, win);
  const [stage, setStage] = useState("");
  const [result, setResult] = useState("");
  const [outcome, setOutcome] = useState("");
  return tab === "funnel"
    ? <FunnelView data={data} stage={stage} setStage={setStage} result={result} setResult={setResult} byRep={!rep} />
    : <ColdOutreachView data={data} outcome={outcome} setOutcome={setOutcome} byRep={!rep} adminLinks sinceIso={win.since} />;
}

export default function AdminStatistics() {
  const { tab = "overview" } = useParams<{ tab?: string }>();
  const [pick, setPick] = useState<PickerState>(loadPicker);
  const [reps, setReps] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { loadSalesHistory().then((d) => setReps(d.reps)); }, []);
  useEffect(() => {
    try { sessionStorage.setItem(PICK_KEY, JSON.stringify({ grain: pick.period.grain, at: pick.period.start.getTime() + 3600_000, from: pacificYmd(pick.period.start), to: pacificYmd(new Date(pick.period.end.getTime() - 86400_000)), compare: pick.compare, rep: pick.rep })); } catch { /* ignore */ }
  }, [pick]);

  const win: DateWindow = useMemo(() => (pick.period.grain === "all"
    ? { since: null, until: null }
    : { since: pick.period.start.toISOString(), until: pick.period.end.toISOString() }), [pick.period]);
  const rep = pick.rep === "all" ? "" : pick.rep;
  // Live: re-read the numbers when sales data changes (batched, so a burst of activity is one reload).
  const live = useLiveVersion(["nl_bdr_leads", "bdr_calendar_events", "bdr_meeting_outcomes", "crm_deals", "nl_billing_schedule", "nl_bdr_dial_log"], { debounceMs: 10_000, fallbackMs: 300_000 });

  if (!STAT_TABS.some((t) => t.key === tab)) return <Navigate to="/admin/statistics" replace />;
  const t = tab as TabKey;

  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="Statistics" subtitle="Every sales number: any period, compared, with trends, close rates, funnel, losses and salesmen" />
      <div className="flex gap-1 overflow-x-auto -mx-1 px-1">
        {STAT_TABS.map((x) => (
          <NavLink key={x.key} to={x.key === "overview" ? "/admin/statistics" : `/admin/statistics/${x.key}`} end
            className={() => `whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${t === x.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>
            {x.label}
          </NavLink>
        ))}
      </div>

      {!ALL_TIME.includes(t) && <PeriodPicker value={pick} onChange={setPick} reps={reps} />}
      {HOW[t] && <HowItWorks id={`statistics-${t}`}>{HOW[t]!.map((s, i) => <p key={i}>{s}</p>)}</HowItWorks>}
      <Fragment key={live}>
      {TRENDS[t] && <TrendPanel pick={pick} keys={TRENDS[t]!.keys} note={TRENDS[t]!.note} />}

      {t === "overview" && (
        <>
          <SalesHistoryStats state={pick} onState={setPick} />
          <AdminBdrMeetingAnalytics key="summary" embedded section="summary" range="all" window={win} repUserId={rep}
            onRepChange={(id) => setPick({ ...pick, rep: id || "all" })} />
        </>
      )}
      {t === "revenue" && <StatisticsRevenue />}
      {t === "close-rates" && (
        <>
          {/* Dec 18 2026 (Niko): the what-if planning model is gone; conversion at every stage, by salesman / team / company. */}
          <ConversionView pick={pick} reps={reps} onRep={(id) => setPick({ ...pick, rep: id })} />
          <p className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">Close rate by booking date · trend</p>
          <CloseRatesView pick={pick} reps={reps} />
        </>
      )}
      {(t === "funnel" || t === "cold") && <Live key={`${t}-${win.since}-${rep}`} tab={t} win={win} rep={rep} />}
      {t === "reps" && (
        <p className="text-xs text-white/50">Want to hear the calls behind the numbers? <Link to="/admin/recordings" className="text-[hsl(var(--nl-sky))] hover:underline">Open meeting recordings →</Link> · Dials, hours, quota days and training per salesman: <Link to="/admin/salesmen-performance" className="text-[hsl(var(--nl-sky))] hover:underline">Salesmen Performance →</Link></p>
      )}
      {(t === "meetings" || t === "losses" || t === "reps") && (
        <AdminBdrMeetingAnalytics key={t} embedded section={t} range="all" window={win} repUserId={rep}
          onRepChange={(id) => setPick({ ...pick, rep: id || "all" })} />
      )}
      {t === "scorecard" && <>
        <p className="text-xs text-white/50">Each salesman's full numbers for any period — dials, hours dialing, quota days, meetings, closes and training — are on <Link to="/admin/salesmen-performance" className="text-[hsl(var(--nl-sky))] hover:underline">Team → Salesmen Performance →</Link></p>
        <AdminRepScorecard />
      </>}
    </Fragment>
    </div>
  );
}
