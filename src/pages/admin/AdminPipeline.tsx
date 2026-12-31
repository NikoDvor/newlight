import { ListTodo } from "lucide-react";
import { CommissionAllowedButton } from "@/components/sales/CommissionAllowedButton";
import { TodoBoard } from "@/components/todos/TodoBoard";
import { TodoReminderBanner } from "@/components/todos/TodoReminderBanner";
import { SalesLiveItems } from "@/components/todos/SalesLiveItems";
import { ContributionSection } from "@/components/insights/ContributionSection";
import { useEffect, useMemo, useState } from "react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { OverdueAlert } from "@/components/insights/StatisticsRevenue";
import { supabase } from "@/integrations/supabase/client";
import { PipelineRevenueOpportunity } from "@/components/pipeline/PipelineRevenueOpportunity";
import LiveBelt from "@/components/pipeline/LiveBelt";
import { PeriodBar, PeriodSelect } from "@/components/pipeline/SalesmanTrackingTable";
import { periodAt, type Period } from "@/lib/periods";
import SetupNeeded from "@/components/admin/SetupNeeded";
import { getAccountScope } from "@/lib/accountScope";
import StageWidgets from "@/components/pipeline/StageWidgets";
import MeetingsWidget from "@/components/pipeline/MeetingsWidget";
import TaskBox from "@/components/pipeline/TaskBox";
import SalesmanTrackingTable from "@/components/pipeline/SalesmanTrackingTable";
import NoShowsFollowUpsWidget from "@/components/pipeline/NoShowsFollowUpsWidget";
import { loadSalesmen } from "@/lib/salesBoard";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/hooks/useEmployeeClientId";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";

// The salesman filter, remembered while you switch tabs.
const FILTER_KEY = "nl_admin_pipeline_filter";
function loadFilter(): { rep: string } {
  try { const v = JSON.parse(sessionStorage.getItem(FILTER_KEY) || "{}"); return { rep: typeof v.rep === "string" ? v.rep : "" }; }
  catch { return { rep: "" }; }
}

/**
 * Admin home ("Dashboard" in the sidebar since Dec 8 2026) — the daily hub (Dec 9 2026).
 *   Pipeline — the live belt on top (today per stop; tap a stop for its list), then the widgets below.
 *   (The AI Growth Advisor tab moved to its own page, /admin/growth-advisor, Dec 17 2026.)
 *   Calendar — every meeting across the company (Company Calendar).
 *   Board and Meetings tabs removed Dec 9 2026: the board is Sales Tools → Deals; meetings needing an outcome
 *   are on the belt (Discovery / Closing stops) and the Calendar tab.
 */
const TABS = [
  { key: "overview", label: "Dashboard", to: "/admin" },
] as const;

export default function AdminPipeline() {
  const { tab = "overview" } = useParams<{ tab?: string }>();
  const [reps, setReps] = useState<{ user_id: string; full_name: string }[]>([]);
  const [rep, setRep] = useState<string>(() => loadFilter().rep);
  // Dashboard periods (Dec 9 2026, Niko): the Today switch forces every section to today. Off, each section has its own
  // Day/Week/Month/Quarter/Year/All time picker, set independently.
  // Drives the belt, Meetings, Cold/Warm/Hot/Won, No-shows/Follow-ups and the Salesmen table. Priority Actions,
  // the revenue headline (a right-now snapshot) and today's tasks don't follow it; the AI Growth Advisor tab neither.
  const [todayMode, setTodayMode] = useState(true);
  type SectionKey = "belt" | "meetings" | "tasks" | "stages" | "noshows" | "salesmen";
  const [periods, setPeriods] = useState<Record<SectionKey, Period>>(() => ({
    belt: periodAt("week"), meetings: periodAt("week"), tasks: periodAt("week"), stages: periodAt("week"), noshows: periodAt("week"), salesmen: periodAt("week"),
  }));
  const today = periodAt("day");
  // Live data (Dec 9 2026): every widget reloads quietly every 2 minutes and whenever you come back to the tab.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => { if (document.visibilityState === "visible") setTick((t) => t + 1); };
    const i = setInterval(bump, 120_000);
    document.addEventListener("visibilitychange", bump);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", bump); };
  }, []);
  // Dec 10 2026: and within seconds of any change to the sales data (realtime), batched.
  useLiveRefresh(() => setTick((t) => t + 1), ["nl_bdr_leads", "bdr_calendar_events", "bdr_meeting_outcomes", "crm_deals", "nl_billing_schedule", "nl_bdr_dial_log", "crm_tasks", "sales_rep_days_off"], { debounceMs: 2000, fallbackMs: 600_000 });
  const rangeOf = (k: SectionKey): Period => (todayMode ? today : periods[k]);
  const setPeriod = (k: SectionKey) => (p: Period) => setPeriods((o) => ({ ...o, [k]: p }));
  const controlOf = (k: SectionKey) => (todayMode ? undefined : k === "tasks" || k === "meetings"
    ? <PeriodSelect value={periods[k]} onChange={setPeriod(k)} />
    : <PeriodBar value={periods[k]} onChange={setPeriod(k)} />);
  useEffect(() => {
    try { sessionStorage.setItem(FILTER_KEY, JSON.stringify({ rep })); } catch { /* per-viewer convenience only */ }
  }, [rep]);

  useEffect(() => {
    (async () => {
      // Same list as the belt and the salesman table: people on the sales board (Team → Salesmen).
      const men = await loadSalesmen().catch(() => []);
      setReps(men.map((m) => ({ user_id: m.user_id, full_name: m.full_name })));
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
  // Calendar moved to its own page (Dec 9 2026): Calendars → Meetings / Team calendars.
  if (tab === "meetings" || tab === "calendar") return <Navigate to="/admin/staff-calendars" replace />;
  if (!TABS.some((t) => t.key === tab)) return <Navigate to="/admin" replace />;

  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="AI Insights" subtitle="Your day: what's moving through the pipeline today, what's late and who's on it" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Dec 17 2026: the AI Growth Advisor moved to its own page (sidebar, under AI Insights). */}
        {TABS.length > 1 ? <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
          {TABS.map((t) => (
            <NavLink key={t.key} to={t.to} end
              className={() => `px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${tab === t.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>
              {t.label}
            </NavLink>
          ))}
        </div> : <span />}
        {tab === "overview" && <div className="flex items-center gap-2">
          {!getAccountScope() && <CommissionAllowedButton />}
          {!getAccountScope() && <a href="/admin?tour=admin" className="rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-400/10">Tour the app</a>}
          <button type="button" role="switch" aria-checked={todayMode} onClick={() => setTodayMode((v) => !v)}
            title={todayMode ? "Every section shows today only" : "Each section uses its own time filter"}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold text-white ${todayMode ? "border-[hsla(197,100%,60%,.5)] bg-[hsla(197,100%,55%,.15)]" : "border-white/10 bg-white/5"}`}>
            <span className={`relative h-3.5 w-6 shrink-0 rounded-full transition-colors ${todayMode ? "bg-[hsl(197,100%,45%)]" : "bg-white/20"}`}>
              <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all ${todayMode ? "left-[12px]" : "left-0.5"}`} />
            </span>
            Today
          </button>
          <select value={rep} onChange={(e) => setRep(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
            <option value="" className="bg-[hsl(215,35%,12%)]">All salesmen</option>
            {reps.map((r) => <option key={r.user_id} value={r.user_id} className="bg-[hsl(215,35%,12%)]">{r.full_name}</option>)}
          </select>
        </div>}
      </div>

      {tab === "overview" && <LiveBelt repUserId={rep || undefined} range={rangeOf("belt")} control={controlOf("belt")} />}

      {tab === "overview" && (
        <>
          {rep && <p className="text-[11px] text-white/45 -mb-2">The revenue headline always shows the whole team; the widgets below follow the salesman filter.</p>}
          <OverdueAlert />
          <PipelineRevenueOpportunity clientId={NEWLIGHT_INTERNAL_CLIENT_ID} variant="admin" source="bdr" sections={["headline"]} />
          {/* Dec 18 2026 (Niko): the sales to-do list (separate from AI Growth Advisor's service list), with live pipeline items on top. */}
          {!getAccountScope() && (
            <section id="dash-todos" className="scroll-mt-4 space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[hsl(152,70%,60%)]"><ListTodo className="h-3.5 w-3.5" />My to-do list · sales</p>
              <TodoReminderBanner />
              <SalesLiveItems />
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><TodoBoard list="sales" /></div>
            </section>
          )}
          {/* Dec 18 2026 (Niko): what NewLight's work brought (a firm's own, or every client's on NewLight's side) + tracking set-up. */}
          {/* Dec 30 2026 (Niko): firm accounts don't show the "from us" numbers on AI Insights. */}
          {!getAccountScope() && <ContributionSection />}
          <section id="dash-meetings" className="scroll-mt-4 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Meetings & tasks</p>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <MeetingsWidget repUserId={rep || undefined} repNames={repNames} range={rangeOf("meetings")} control={controlOf("meetings")} tick={tick} />
              <TaskBox repNames={staff} range={rangeOf("tasks")} control={controlOf("tasks")} tick={tick} />
            </div>
          </section>
          <div id="dash-stages" className="scroll-mt-4"><StageWidgets repUserId={rep || undefined} repNames={repNames} range={rangeOf("stages")} control={controlOf("stages")} tick={tick} /></div>
          <div id="dash-noshows" className="scroll-mt-4"><NoShowsFollowUpsWidget repUserId={rep || undefined} repNames={repNames} range={rangeOf("noshows")} control={controlOf("noshows")} tick={tick} /></div>
          <div id="dash-salesmen" className="scroll-mt-4"><SalesmanTrackingTable range={rangeOf("salesmen")} control={controlOf("salesmen")} repUserId={rep || undefined} tick={tick} /></div>
          {/* Settings only the owner can fill that something already depends on — last, so the day's work comes first. */}
          {!getAccountScope() && <SetupNeeded />}
        </>
      )}
    </div>
  );
}
