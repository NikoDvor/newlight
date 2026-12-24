import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { localDay } from "@/lib/dialingWeeks";

/**
 * Today's email drip plan (Dec 23 2026, Mike meeting). Shows what would go out today under the cap. It sends nothing
 * until a sending route (Loxo sequences or sending inboxes) is chosen and connected.
 */
export function EmailPlanCard({ clientId }: { clientId: string }) {
  const [p, setP] = useState<any>(null);
  useEffect(() => {
    (async () => {
      const { data, error } = await (supabase as any).rpc("firm_email_plan", { p_client_id: clientId, p_day: localDay(new Date(), "America/Los_Angeles") });
      setP(error ? { error: true } : data);
    })();
  }, [clientId]);
  if (!p || p.error) return null;
  const route = p.route === "loxo" ? "Loxo sequences" : p.route === "inboxes" ? "sending inboxes" : null;
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-white"><Mail className="h-4 w-4" />Email drip today</p>
      <p className="mt-1 text-[12px] text-white/60">{p.follow_ups} follow-ups + {p.new_starts} new ({p.cfp_first} CFP Board firms first) of {p.cap} a day{p.waiting_over_cap ? ` · ${p.waiting_over_cap} wait for tomorrow` : ""}.</p>
      <p className="mt-1 text-[11px] text-amber-200/90">{route ? `Sending through ${route} isn't connected yet, so nothing has been sent.` : "Not sending: choose how drip emails send in setup (Loxo sequences or separate sending inboxes)."}</p>
    </div>
  );
}
