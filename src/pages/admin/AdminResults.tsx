import { useEffect, useMemo, useState } from "react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import AdminBdrMeetingAnalytics from "@/pages/admin/AdminBdrMeetingAnalytics";
import AdminRepScorecard from "@/pages/admin/AdminRepScorecard";
import { RANGE_OPTIONS, type RangeKey } from "@/components/insights/PipelineInsightsView";
import { useResultsData } from "@/lib/resultsData";
import { FunnelView } from "@/components/results/FunnelView";
import { ColdOutreachView } from "@/components/results/ColdOutreachView";
import { HowItWorks } from "@/components/results/ResultsParts";

// Same remembered filter as the Pipeline page, so the rep and date range carry over.
const FILTER_KEY = "nl_admin_pipeline_filter";
function loadFilter(): { rep: string; range: RangeKey } {
  try {
    const v = JSON.parse(sessionStorage.getItem(FILTER_KEY) || "{}");
    return { rep: typeof v.rep === "string" ? v.rep : "", range: ["30", "90", "365", "all"].includes(v.range) ? v.range : "90" };
  } catch { return { rep: "", range: "90" }; }
}

/**
 * Results: the sales team's numbers in one module, in pages.
 *   Summary        — close rates, journey funnel, bottleneck, time to close
 *   Funnel         — dials to conversations to meetings to paid clients, filter by stage and result
 *   Cold Outreach  — call outcomes, texts and LinkedIn, filter by outcome
 *   Meetings       — how leads move between Form 1, 2 and 3, extra meetings, show-up and reschedule rates
 *   Losses         — where, on which meeting, and why leads are lost; objections
 *   By Salesman    — meeting effort, discovery numbers, per-rep performance, lead journeys
 *   Rep Scorecard  — every salesman side by side, with coaching notes
 */
const TABS = [
  { key: "summary", label: "Summary", to: "/admin/results" },
  { key: "funnel", label: "Funnel", to: "/admin/results/funnel" },
  { key: "cold", label: "Cold Outreach", to: "/admin/results/cold" },
  { key: "meetings", label: "Meetings", to: "/admin/results/meetings" },
  { key: "losses", label: "Losses", to: "/admin/results/losses" },
  { key: "reps", label: "By Salesman", to: "/admin/results/reps" },
  { key: "scorecard", label: "Rep Scorecard", to: "/admin/results/scorecard" },
] as const;

const HOW: Record<string, string[]> = {
  summary: ["Your headline numbers: how many leads become paying clients, where they stall, and how long it takes.", "Start here for the big picture, then use the other pages to dig into one area."],
  meetings: ["How leads move through your meeting stages: show-up rates, reschedules, extra meetings and how many advance.", "Every meeting a salesman logs after it happens feeds this page."],
  losses: ["Where leads are lost, on which meeting, and the reason the salesman recorded.", "Use it to find the objection costing you the most deals and coach against it."],
  reps: ["Each salesman's meeting effort, discovery numbers and lead journeys.", "Pick a salesman at the top to see only their numbers."],
  scorecard: ["Every salesman side by side with coaching notes.", "This page ignores the date filter and always shows the full picture."],
};

function Live({ tab, range, rep }: { tab: "funnel" | "cold"; range: RangeKey; rep: string }) {
  const data = useResultsData(range, rep);
  const [stage, setStage] = useState("");
  const [result, setResult] = useState("");
  const [outcome, setOutcome] = useState("");
  return tab === "funnel"
    ? <FunnelView data={data} stage={stage} setStage={setStage} result={result} setResult={setResult} byRep={!rep} />
    : <ColdOutreachView data={data} outcome={outcome} setOutcome={setOutcome} byRep={!rep} adminLinks />;
}

export default function AdminResults() {
  const { tab = "summary" } = useParams<{ tab?: string }>();
  const [reps, setReps] = useState<{ user_id: string; full_name: string }[]>([]);
  const [rep, setRep] = useState<string>(() => loadFilter().rep);
  const [range, setRange] = useState<RangeKey>(() => loadFilter().range);
  useEffect(() => {
    try { sessionStorage.setItem(FILTER_KEY, JSON.stringify({ rep, range })); } catch { /* per-viewer convenience only */ }
  }, [rep, range]);
  useEffect(() => {
    (async () => {
      const { data: leadsReps } = await (supabase as any).from("bdr_calendars").select("user_id").eq("calendar_type", "sales").eq("is_template", false);
      const ids = Array.from(new Set((leadsReps || []).map((r: any) => r.user_id)));
      if (!ids.length) return;
      const { data: emps } = await (supabase as any).from("employee_profiles").select("user_id, full_name").in("user_id", ids);
      setReps((emps || []).filter((e: any) => e.full_name).sort((a: any, b: any) => a.full_name.localeCompare(b.full_name)));
    })();
  }, []);
  const known = useMemo(() => TABS.some((t) => t.key === tab), [tab]);
  if (!known) return <Navigate to="/admin/results" replace />; // old /admin/results/team links land on Summary

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex max-w-full overflow-x-auto rounded-xl p-1 bg-white/[0.04] border border-white/10">
          {TABS.map((t) => (
            <NavLink key={t.key} to={t.to} end
              className={() => `whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${tab === t.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>
              {t.label}
            </NavLink>
          ))}
        </div>
        {tab !== "scorecard" && (
          <div className="flex items-center gap-2">
            <select value={rep} onChange={(e) => setRep(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
              <option value="" className="bg-[hsl(215,35%,12%)]">All salesmen</option>
              {reps.map((r) => <option key={r.user_id} value={r.user_id} className="bg-[hsl(215,35%,12%)]">{r.full_name}</option>)}
            </select>
            <select value={range} onChange={(e) => setRange(e.target.value as RangeKey)} className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
              {RANGE_OPTIONS.map((o) => <option key={o.key} value={o.key} className="bg-[hsl(215,35%,12%)]">{o.label}</option>)}
            </select>
          </div>
        )}
      </div>

      {(tab === "funnel" || tab === "cold") && <Live key={`${tab}-${range}-${rep}`} tab={tab} range={range} rep={rep} />}
      {HOW[tab] && <HowItWorks id={`results-${tab}`}>{HOW[tab].map((t, i) => <p key={i}>{t}</p>)}</HowItWorks>}
      {tab !== "scorecard" && tab !== "funnel" && tab !== "cold" && <AdminBdrMeetingAnalytics key={tab} embedded section={tab as "summary" | "meetings" | "losses" | "reps"} range={range} repUserId={rep} onRepChange={setRep} />}
      {tab === "scorecard" && <AdminRepScorecard />}
    </div>
  );
}
