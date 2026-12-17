// AI Growth Advisor (Dec 17 2026): its own always-visible page, second in the sidebar under AI Insights, in the
// place Growth Systems had. It used to be a tab on AI Insights. Every client's services, results and Activation Meeting (4)
// activations; the work itself is done in Outreach. Content: src/components/service/GrowthAdvisor.tsx.
import { NewLightHero } from "@/components/admin/NewLightHero";
import GrowthAdvisor from "@/components/service/GrowthAdvisor";

export default function AdminGrowthAdvisor() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="AI Growth Advisor" subtitle="Every client's services, results, payments and activations. Do the work in Outreach; track it here." />
      <GrowthAdvisor />
    </div>
  );
}
