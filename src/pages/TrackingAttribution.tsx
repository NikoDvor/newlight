import { useEffect, useState } from "react";
import { GrowthWorkPanel } from "@/components/growth/GrowthWorkPanel";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";

// Real data only. Sources come from website_traffic_sources, which the NewLight
// website tracker fills. Until the tracker is live on the client's site, the page
// says so instead of showing example numbers.

interface SourceRow { id: string; source_name: string; visits: number | null; percentage: number | null; period: string | null }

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
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeClientId) { setLoading(false); return; }
    setLoading(true);
    supabase.from("website_traffic_sources").select("id, source_name, visits, percentage, period")
      .eq("client_id", activeClientId).order("visits", { ascending: false })
      .then(({ data }) => { setSources((data as SourceRow[]) || []); setLoading(false); });
  }, [activeClientId]);

  const totalVisits = sources.reduce((s, r) => s + (Number(r.visits) || 0), 0);
  const hasData = sources.length > 0;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Tracking & Attribution"
        description="Where visitors come from, and which channels turn into booked meetings and clients."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Website visits" value={hasData ? totalVisits.toLocaleString() : "—"} />
        <StatCard label="Leads" value="—" sub="Coming with form tracking" />
        <StatCard label="Booked meetings" value="—" sub="Coming with form tracking" />
        <StatCard label="Won clients" value="—" sub="Coming with form tracking" />
      </div>

      <GrowthWorkPanel module="tracking" />

      <Card className="border-0 bg-white/[0.03]">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-semibold text-white/70 uppercase tracking-wider">Traffic sources</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {loading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
          ) : !hasData ? (
            <div className="py-10 text-center">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                <Activity className="h-6 w-6 text-primary" />
              </div>
              <p className="text-sm font-medium">No tracking data yet</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                This fills in once the NewLight tracker is live on the client's website. It records visits, where they came from and form submissions.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sources.map((s) => {
                const pct = totalVisits > 0 ? Math.round(((Number(s.visits) || 0) / totalVisits) * 100) : 0;
                return (
                  <div key={s.id}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium">{s.source_name}</span>
                      <span className="text-muted-foreground tabular-nums">{(Number(s.visits) || 0).toLocaleString()} · {pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
