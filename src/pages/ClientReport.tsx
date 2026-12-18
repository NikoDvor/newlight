import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { useResolvedClientId } from "@/hooks/useResolvedClientId";
import { supabase } from "@/integrations/supabase/client";
import { MonthlyReport, type ReportClient } from "@/components/service/MonthlyReport";
import { modulesForSteps } from "@/lib/serviceOps";

/**
 * The client's own results report (Dec 17 2026). Replaces the hard-coded "TechCorp" demo with the same live
 * monthly report NewLight's team sees in AI Growth Advisor → Reports.
 */
const db = supabase as any;

export default function ClientReport() {
  const { effectiveClientId } = useResolvedClientId();
  const [client, setClient] = useState<ReportClient | null>(null);

  useEffect(() => {
    if (!effectiveClientId) { setClient(null); return; }
    (async () => {
      const [{ data: c }, { data: d }] = await Promise.all([
        db.from("clients").select("id, business_name, active_steps").eq("id", effectiveClientId).maybeSingle(),
        db.from("crm_deals").select("initial_fee, guarantee_started_at, fully_activated_at").eq("provisioned_client_id", effectiveClientId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (!c) { setClient(null); return; }
      setClient({
        id: c.id, name: c.business_name, services: modulesForSteps((c.active_steps || []).map(Number)),
        guaranteeStart: d?.guarantee_started_at || d?.fully_activated_at || null, initialFee: d?.initial_fee != null ? Number(d.initial_fee) : null,
      });
    })();
  }, [effectiveClientId]);

  return (
    <div className="max-w-5xl mx-auto dark">
      <PageHeader title="Performance Report" description="Your results each month, from live data." />
      <div className="rounded-2xl p-3" style={{ background: "hsl(218 35% 10%)" }}>
        <MonthlyReport clients={client ? [client] : []} fixedClientId={client?.id} />
      </div>
    </div>
  );
}
