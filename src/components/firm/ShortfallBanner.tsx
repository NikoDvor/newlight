import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { localDay } from "@/lib/dialingWeeks";

/**
 * Sub-account notice when this morning's signal list came in under the daily floor (Dec 23 2026, Niko).
 * Shows "NewLight is currently handling this" until later pulls bring today's list up to the floor.
 * Jordan is notified in the admin app at the same time (firm_signal_shortfall_check).
 */
export function ShortfallBanner({ clientId: given }: { clientId?: string }) {
  const clientId = given || getAccountScope()?.clientId || null;
  const [s, setS] = useState<{ loaded: number; floor: number; now: number } | null>(null);
  useEffect(() => {
    if (!clientId) return;
    const db = supabase as any;
    (async () => {
      const [{ data: st }, { data: c }] = await Promise.all([
        db.from("firm_recruiter_settings").select("shortfall_on, shortfall_loaded, shortfall_resolved_at, daily_min").eq("client_id", clientId).maybeSingle(),
        db.from("clients").select("timezone, firm_type").eq("id", clientId).maybeSingle(),
      ]);
      if (!st || c?.firm_type !== "recruiter" || st.shortfall_resolved_at || st.shortfall_on !== localDay(new Date(), c?.timezone || "America/Los_Angeles")) return;
      const { data: sum } = await db.rpc("firm_signal_summary", { p_client_id: clientId });
      const now = Number(sum?.in_dialer_today ?? st.shortfall_loaded ?? 0);
      if (now < st.daily_min) setS({ loaded: Number(st.shortfall_loaded ?? 0), floor: st.daily_min, now });
    })();
  }, [clientId]);
  if (!s) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-sky-400/30 bg-sky-400/[0.07] px-3 py-2.5 text-sm text-sky-100">
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <p>Today's lead list came in short ({s.now} of {s.floor}). <b>NewLight is currently handling this</b> and will top it up. You can keep dialing what's here.</p>
    </div>
  );
}
