// Firm accounts (Dec 16 2026): the firm's next payment to NewLight. One query (nl-billing client_plan) feeds the red
// "Payment Due" band under the header on every page and the countdown in Settings. Rules: src/lib/firmBilling.ts.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { bandText, countdown, nextPayment, showBand, type NextPayment } from "@/lib/firmBilling";

export function useFirmPlan() {
  const scope = getAccountScope();
  return useQuery({
    queryKey: ["firm-plan", scope?.clientId],
    enabled: !!scope,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("nl-billing", { body: { action: "client_plan" } });
      if (error) return null;
      return data as { plan: any; schedule: any[] } | null;
    },
  });
}

/** Re-renders every second while mounted, for live countdowns. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export function useNextPayment(): NextPayment | null {
  const { data } = useFirmPlan();
  const now = useNow();
  return nextPayment(data?.schedule, now);
}

/** Full-width red band, shown under the header on every page while a payment is due, overdue or failed. */
export function PaymentDueBand() {
  const n = useNextPayment();
  const navigate = useNavigate();
  if (!n || !showBand(n)) return null;
  const late = n.state !== "due";
  return (
    <div role="alert" className="relative z-10 flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-red-400/40 bg-red-600 px-4 py-2 text-white shadow-[0_6px_24px_-8px_rgba(220,38,38,.7)]">
      <span className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.18em]"><AlertTriangle className="h-4 w-4" />Payment Due</span>
      <span className="text-sm">{bandText(n)}</span>
      <span className="rounded-md bg-black/25 px-2 py-0.5 font-mono text-xs tabular-nums">{late ? countdown(n.msLeft) : `${countdown(n.msLeft)} left`}</span>
      <button onClick={() => navigate("/firm/settings#billing")} className="rounded-md bg-white px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-50">View billing</button>
    </div>
  );
}
