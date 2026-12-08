import { NewLightHero } from "@/components/admin/NewLightHero";
import PipelineRevenueOpportunity from "@/components/pipeline/PipelineRevenueOpportunity";
import { RevenueByPeriod } from "@/components/pipeline/RevenueByPeriod";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";

/**
 * Statistics (holding page, Dec 8 2026). The sections that left the Dashboard live here unchanged
 * until the Statistics page is designed: close-rate model, First / Second / Final close rates,
 * show-up rate, salesman leaderboard & capacity, win-back candidates, revenue by period.
 * "Lost · why we're losing" moved to the NewLight Workspace AI Growth Advisor instead.
 */
export default function AdminStatistics() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="Statistics" subtitle="Close rates, show-up, salesman capacity and revenue by period" />
      <PipelineRevenueOpportunity
        clientId={NEWLIGHT_INTERNAL_CLIENT_ID}
        variant="admin"
        source="bdr"
        sections={["model", "stages", "showup", "leaderboard", "winback"]}
      />
      <RevenueByPeriod clientId={NEWLIGHT_INTERNAL_CLIENT_ID} />
    </div>
  );
}
