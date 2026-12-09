import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { OverdueAlert } from "@/components/insights/StatisticsRevenue";
import { supabase } from "@/integrations/supabase/client";
import { PipelineRevenueOpportunity } from "@/components/pipeline/PipelineRevenueOpportunity";
import TodayStrip from "@/components/pipeline/TodayStrip";
import LiveBelt from "@/components/pipeline/LiveBelt";
import StageWidgets from "@/components/pipeline/StageWidgets";
import MeetingsWidget from "@/components/pipeline/MeetingsWidget";
import TaskBox from "@/components/pipeline/TaskBox";
import SalesmanTrackingTable from "@/components/pipeline/SalesmanTrackingTable";
import NoShowsFollowUpsWidget from "@/components/pipeline/NoShowsFollowUpsWidget";
import ServiceDashboard from "@/components/service/ServiceDashboard";
const AdminCompanyCalendar = lazy(() => import("@/pages/admin/AdminCompanyCalendar"));
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/hooks/useEmployeeClientId";
import { type RangeKey } from "@/components/insights/PipelineInsightsView";

// One filter bar for every tab; remembered while you switch tabs.
const FILTER_KEY = "nl_admin_pipeline_filter";
function loadFilter(): { rep: string; range: RangeKey } {
  try {
    const v = JSON.parse(sessionStorage.getItem(FILTER_KEY) || "{}");
    return { rep: typeof v.rep === "string" ? v.rep : "", range: ["30", "90", "365", "all"].includes(v.range) ? v.range : "90" };
  } catch { return { rep: "", range: "90" }; }
}

/**
 * Admin home ("Dashboard" in the sidebar since Dec 8 2026) — the daily hub (Dec 9 2026).
 *   Pipeline — the live belt on top (today per stop; tap a stop for its list), then the widgets below.
 *   Service  — the service side's day (unchanged).
 *   Calendar — every meeting across the company (Company Calendar).
 *   Board and Meetings tabs removed Dec 9 2026: the board is Sales Tools → Deals; meetings needing an outcome
 *   are on the belt (Discovery / Closing stops) and the Calendar tab. Old history of this header:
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
  { key: "calendar", label: "Calendar", to: "/admin/pipeline/calendar" },
] as const;

export default function AdminPipeline() {
  const { tab = "overview" } = useParams<{ tab?: string }>();
  const [reps, setReps] = useState<{ user_id: string; full_name: string }[]>([]);
  const [rep, setRep] = useState<string>(() => loadFilter().rep);
  const [range] = useState<RangeKey>(() => loadFilter().range);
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
  if (tab === "results") return <Navigate to="/admin/statistics" replace />;
  if (tab === "board") return <Navigate to="/admin/sales-pipeline" replace />;
  if (tab === "meetings") return <Navigate to="/admin/pipeline/calendar" replace />;
  if (!TABS.some((t) => t.key === tab)) return <Navigate to="/admin" replace />;

  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="Dashboard" subtitle="Your day: what's moving through the pipeline today, what's late and who's on it" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
          {TABS.map((t) => (
            <NavLink key={t.key} to={t.to} end
              className={() => `px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${tab === t.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>
              {t.label}
            </NavLink>
          ))}
        </div>
        {tab === "overview" && <div className="flex items-center gap-2">
          <select value={rep} onChange={(e) => setRep(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
            <option value="" className="bg-[hsl(215,35%,12%)]">All salesmen</option>
            {reps.map((r) => <option key={r.user_id} value={r.user_id} className="bg-[hsl(215,35%,12%)]">{r.full_name}</option>)}
          </select>
        </div>}
      </div>

      {tab === "overview" && <LiveBelt repUserId={rep || undefined} />}

      {tab === "overview" && <TodayStrip scope="team" repUserId={rep || undefined} />}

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
      {tab === "calendar" && <Suspense fallback={null}><AdminCompanyCalendar /></Suspense>}
    </div>
  );
}
