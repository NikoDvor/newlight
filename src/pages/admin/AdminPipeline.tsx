import { useEffect, useMemo, useState } from "react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { OverdueAlert } from "@/components/insights/StatisticsRevenue";
import { supabase } from "@/integrations/supabase/client";
import { PipelineRevenueOpportunity } from "@/components/pipeline/PipelineRevenueOpportunity";
import PipelineBoard from "@/components/pipeline/PipelineBoard";
import TodayStrip from "@/components/pipeline/TodayStrip";
import LiveBelt from "@/components/pipeline/LiveBelt";
import StageWidgets from "@/components/pipeline/StageWidgets";
import MeetingsWidget from "@/components/pipeline/MeetingsWidget";
import TaskBox from "@/components/pipeline/TaskBox";
import SalesmanTrackingTable from "@/components/pipeline/SalesmanTrackingTable";
import NoShowsFollowUpsWidget from "@/components/pipeline/NoShowsFollowUpsWidget";
import ServiceDashboard from "@/components/service/ServiceDashboard";
import AdminPipelineMeetings from "@/components/admin/AdminPipelineMeetings";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/hooks/useEmployeeClientId";
import { RANGE_OPTIONS, rangeStart, type RangeKey } from "@/components/insights/PipelineInsightsView";

// One filter bar for every tab; remembered while you switch tabs.
const FILTER_KEY = "nl_admin_pipeline_filter";
function loadFilter(): { rep: string; range: RangeKey } {
  try {
    const v = JSON.parse(sessionStorage.getItem(FILTER_KEY) || "{}");
    return { rep: typeof v.rep === "string" ? v.rep : "", range: ["30", "90", "365", "all"].includes(v.range) ? v.range : "90" };
  } catch { return { rep: "", range: "90" }; }
}

/**
 * Admin home ("Dashboard" in the sidebar since Dec 8 2026): NewLight's sales pipeline (every salesman's
 * leads, meetings, Forms 1–3 and outcomes), in three tabs:
 *   Pipeline — revenue headline, meetings + today's tasks, Cold / Warm / Hot / Won widgets with one shared
 *              table, Salesman tracking table (profile popup per salesman)
 *              (the rest of the old Overview moved to /admin/statistics; "Lost" to the NewLight AI Growth Advisor)
 *   Board    — every lead by stage
 *   Meetings — meetings needing an outcome + upcoming
 *   (Results and the Rep Scorecard now live together in the Results module: /admin/results)
 */
const TABS = [
  { key: "overview", label: "Pipeline", to: "/admin" },
  { key: "service", label: "Service", to: "/admin/pipeline/service" },
  { key: "board", label: "Board", to: "/admin/pipeline/board" },
  { key: "meetings", label: "Meetings", to: "/admin/pipeline/meetings" },
] as const;

export default function AdminPipeline() {
  const { tab = "overview" } = useParams<{ tab?: string }>();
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

  // Names for everyone on staff (salesmen and admins) — task assignees and lead owners.
  const [staff, setStaff] = useState<Record<string, string>>({});
  useEffect(() => {
    (supabase as any).from("employee_profiles").select("user_id, full_name").eq("status", "active").then(({ data }: any) => {
      setStaff(Object.fromEntries((data || []).filter((e: any) => e.full_name).map((e: any) => [e.user_id, e.full_name])));
    });
  }, []);
  const repNames = useMemo(() => ({ ...staff, ...Object.fromEntries(reps.map((r) => [r.user_id, r.full_name])) }), [reps, staff]);
  const dateApplies = tab === "meetings";
  const since = useMemo(() => rangeStart(range), [range]);

  if (tab === "results") return <Navigate to="/admin/statistics" replace />;

  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="Dashboard" subtitle="What needs doing today and this week — leads Cold → Warm → Hot → Won, meetings and salesmen" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
          {TABS.map((t) => (
            <NavLink key={t.key} to={t.to} end
              className={() => `px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${tab === t.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>
              {t.label}
            </NavLink>
          ))}
        </div>
        {tab !== "service" && <div className="flex items-center gap-2">
          <select value={rep} onChange={(e) => setRep(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
            <option value="" className="bg-[hsl(215,35%,12%)]">All salesmen</option>
            {reps.map((r) => <option key={r.user_id} value={r.user_id} className="bg-[hsl(215,35%,12%)]">{r.full_name}</option>)}
          </select>
          <select value={range} onChange={(e) => setRange(e.target.value as RangeKey)} disabled={!dateApplies}
            title={dateApplies ? undefined : "Dates don't apply here — this tab shows where things stand right now"}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white disabled:opacity-40">
            {RANGE_OPTIONS.map((o) => <option key={o.key} value={o.key} className="bg-[hsl(215,35%,12%)]">{o.label}</option>)}
          </select>
        </div>}
      </div>

      {tab === "overview" && <LiveBelt repUserId={rep || undefined} />}

      {tab !== "service" && <TodayStrip scope="team" repUserId={rep || undefined} />}

      {tab === "overview" && (
        <>
          {rep && <p className="text-[11px] text-white/45 -mb-2">The revenue headline always shows the whole team; the widgets below follow the salesman filter.</p>}
          <OverdueAlert />
          <PipelineRevenueOpportunity clientId={NEWLIGHT_INTERNAL_CLIENT_ID} variant="admin" source="bdr" sections={["headline"]} />
          <div id="dash-meetings" className="grid gap-4 lg:grid-cols-2 scroll-mt-4">
            <MeetingsWidget repUserId={rep || undefined} repNames={repNames} />
            <TaskBox repNames={staff} />
          </div>
          <div id="dash-stages" className="scroll-mt-4"><StageWidgets repUserId={rep || undefined} repNames={repNames} /></div>
          <div id="dash-noshows" className="scroll-mt-4"><NoShowsFollowUpsWidget repUserId={rep || undefined} repNames={repNames} /></div>
          <div id="dash-salesmen" className="scroll-mt-4"><SalesmanTrackingTable /></div>
        </>
      )}
      {tab === "service" && <ServiceDashboard />}
      {tab === "board" && <PipelineBoard scope="team" repUserId={rep || undefined} />}
      {tab === "meetings" && <AdminPipelineMeetings repUserId={rep || undefined} since={since} />}
    </div>
  );
}
