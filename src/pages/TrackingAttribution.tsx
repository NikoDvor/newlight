import { GrowthWorkPanel } from "@/components/growth/GrowthWorkPanel";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useState } from "react";
import { SiteTrafficCard, useSiteTraffic } from "@/components/growth/SiteTrafficCard";
import { LeadFunnelCard, useLeadFunnel } from "@/components/growth/LeadFunnelCard";

// Real data only: website visits, sources and form submissions come from the NewLight
// website tracker (website_events). Leads, booked meetings and won clients per lead source come
// from the CRM (growth_lead_funnel).

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="border-0 bg-white/[0.03]">
      <CardContent className="p-4">
        <p className="text-[10px] uppercase tracking-wider text-white/50 font-semibold">{label}</p>
        <p className="text-2xl font-bold mt-1 tabular-nums">{value}</p>
        {sub && <p className="text-[11px] text-white/45 mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function TrackingAttribution() {
  const { activeClientId } = useWorkspace();
  const { totals, channels } = useSiteTraffic(activeClientId, 30);
  const [funnelDays, setFunnelDays] = useState(90);
  const funnel = useLeadFunnel(activeClientId, funnelDays);
  const fLabel = funnelDays === 365 ? "1y" : `${funnelDays}d`;
  const usd = (v: number) => `$${Math.round(v).toLocaleString()}`;
  const has = channels.length > 0;
  const conv = totals.sessions > 0 ? `${((totals.form_submits / totals.sessions) * 100).toFixed(1)}%` : "—";

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Tracking & Attribution"
        description="Where visitors come from, and which channels turn into leads, booked meetings and clients."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Website visits (30d)" value={has ? totals.sessions.toLocaleString() : "—"} />
        <StatCard label="Form submits (30d)" value={has ? totals.form_submits.toLocaleString() : "—"} sub={has ? `${conv} of visits` : undefined} />
        <StatCard label={`Booked meetings (${fLabel} leads)`} value={funnel.totals.leads ? funnel.totals.booked.toLocaleString() : "—"}
          sub={funnel.totals.leads ? `of ${funnel.totals.leads.toLocaleString()} leads` : undefined} />
        <StatCard label={`Won clients (${fLabel} leads)`} value={funnel.totals.leads ? funnel.totals.won.toLocaleString() : "—"}
          sub={funnel.totals.won_value ? usd(funnel.totals.won_value) : undefined} />
      </div>

      <GrowthWorkPanel module="tracking" />

      {activeClientId && <LeadFunnelCard clientId={activeClientId} days={funnelDays} onDaysChange={setFunnelDays} />}

      {activeClientId && <SiteTrafficCard clientId={activeClientId} title="Website traffic by channel" />}
    </div>
  );
}
