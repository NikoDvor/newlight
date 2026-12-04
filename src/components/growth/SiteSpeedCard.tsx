import { useCallback, useEffect, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { Button } from "@/components/ui/button";
import { Gauge, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

/** Latest Google PageSpeed results for the client's site (website_speed_checks), plus a Run check button. */

interface SpeedRow {
  id: string; url: string; strategy: "mobile" | "desktop"; performance_score: number | null;
  lcp_ms: number | null; fcp_ms: number | null; tbt_ms: number | null; cls: number | null;
  error: string | null; checked_at: string;
}

const TARGET = 70;
const scoreColor = (s: number | null) =>
  s === null ? "text-muted-foreground" : s >= 90 ? "text-emerald-400" : s >= TARGET ? "text-amber-300" : "text-red-400";
const secs = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)}s`);

export function SiteSpeedCard({ clientId }: { clientId: string }) {
  const [rows, setRows] = useState<SpeedRow[]>([]);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).from("website_speed_checks").select("*")
      .eq("client_id", clientId).order("checked_at", { ascending: false }).limit(20);
    setRows((data as SpeedRow[]) || []);
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  const run = async () => {
    setRunning(true);
    const { data, error } = await supabase.functions.invoke("site-speed-check", { body: { client_id: clientId } });
    setRunning(false);
    if (error || (data as any)?.error) {
      toast({ title: "Speed check failed", description: (data as any)?.error || error?.message, variant: "destructive" });
      return;
    }
    const skipped = ((data as any)?.results || []).find((r: any) => r.skipped);
    if (skipped) toast({ title: "No published URL", description: "Publish the site or add its URL first." });
    load();
  };

  const latest = (strategy: "mobile" | "desktop") => rows.find((r) => r.strategy === strategy);
  const mobile = latest("mobile");
  const desktop = latest("desktop");

  return (
    <DataCard
      title="Website speed"
      action={<Button size="sm" variant="outline" className="h-7 gap-1" onClick={run} disabled={running}>
        {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Run check
      </Button>}
    >
      {!mobile && !desktop ? (
        <div className="py-6 text-center text-sm text-muted-foreground">
          <Gauge className="h-6 w-6 mx-auto mb-2 opacity-60" />
          No speed checks yet. Checks run weekly once the site is published, or tap Run check.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {([["Mobile", mobile], ["Desktop", desktop]] as const).map(([label, r]) => (
              <div key={label} className="rounded-lg border border-border p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                {r?.error ? (
                  <p className="text-xs text-red-400 mt-1">{r.error}</p>
                ) : (
                  <>
                    <p className={`text-2xl font-bold tabular-nums ${scoreColor(r?.performance_score ?? null)}`}>{r?.performance_score ?? "—"}</p>
                    <p className="text-[11px] text-muted-foreground">Largest paint {secs(r?.lcp_ms ?? null)} · First paint {secs(r?.fcp_ms ?? null)}</p>
                  </>
                )}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Target: {TARGET}+ on mobile. Last checked {new Date((mobile || desktop)!.checked_at).toLocaleString()} · {(mobile || desktop)!.url}
          </p>
        </div>
      )}
    </DataCard>
  );
}
