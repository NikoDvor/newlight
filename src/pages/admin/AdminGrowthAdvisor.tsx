// AI Growth Advisor (Dec 17 2026): the hub for the eight growth services. Tabs: Today (the daily hub), Services
// (one overview per module), Clients (monitor), Activations, Results. The work itself is done in each module's
// workspace (Outreach). Routes: /admin/growth-advisor/:view/:slug. Content: src/components/service/GrowthAdvisor.tsx.
import { useParams } from "react-router-dom";
import { NewLightHero } from "@/components/admin/NewLightHero";
import GrowthAdvisor, { type AdvisorView } from "@/components/service/GrowthAdvisor";

const VIEWS: AdvisorView[] = ["today", "services", "clients", "activations", "results", "reports", "vault", "compliance"];

export default function AdminGrowthAdvisor() {
  const { view, slug } = useParams();
  const v = (VIEWS.includes(view as AdvisorView) ? view : "today") as AdvisorView;
  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="AI Growth Advisor" subtitle="Your day across all eight growth services: tasks, approvals, activations, check-ins, client progress and results." />
      <GrowthAdvisor view={v} slug={slug} />
    </div>
  );
}
