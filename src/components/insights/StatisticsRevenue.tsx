import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RevenueByPeriod } from "@/components/pipeline/RevenueByPeriod";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";
import { getAccountScope } from "@/lib/accountScope";
import { ClientSuccessPanel } from "@/components/admin/ClientSuccessPanel";

const db = supabase as any;
type R = Record<string, number>;
const usd = (n: number) => `$${Math.round(n || 0).toLocaleString()}`;

/**
 * Statistics → Revenue (moved from the retired Revenue & Cash page, Dec 2026). Pipeline value, won this
 * month and rep payments were dropped here — they live on the Dashboard, Statistics Overview and
 * Sales Team → Commissions & Payouts.
 */
export function StatisticsRevenue() {
  // Dec 31 2026 (Niko): inside a firm account this tab shows the firm's own money (NewLight's revenue is never readable there).
  const scope = getAccountScope();
  if (scope) return scope.firmType === "recruiter"
    ? <ClientSuccessPanel clientId={scope.clientId} firmType={scope.firmType} inFirm />
    : <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/60">Wins and their value for the period you pick are in the trend above. Set what a new client is worth on AI Insights so the values fill in.</p>;
  return <NewLightRevenue />;
}

function NewLightRevenue() {
  const [r, setR] = useState<R | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    db.rpc("nl_revenue_overview").then(({ data, error }: any) => { if (error) setErr(error.message); else setR(data as R); });
  }, []);

  const groups = r ? [
    { title: "Recurring", tiles: [{ k: "MRR", v: usd(r.mrr), sub: "Paid and signed deals only" }] },
    { title: "Cash this month", tiles: [
      { k: "Collected", v: usd(r.collected_month) },
      { k: "Of which setup", v: usd(r.setup_month) },
      { k: "Net after rep payments", v: usd((r.collected_month || 0) - (r.payouts_month || 0)) },
    ] },
    { title: "Coming and late", tiles: [
      { k: "Due next 30 days", v: usd(r.due_30d) },
      { k: "Overdue", v: usd(r.overdue), sub: r.overdue_count ? `${r.overdue_count} charge${r.overdue_count === 1 ? "" : "s"}` : undefined, warn: r.overdue > 0 },
    ] },
    { title: "All time", tiles: [{ k: "Collected", v: usd(r.collected_all) }] },
  ] as { title: string; tiles: { k: string; v: string; sub?: string; warn?: boolean }[] }[] : [];

  return (
    <div className="space-y-5">
      <p className="text-xs text-white/50">Real deals only (the practice workspace is excluded). Collected = charges marked paid. Rep payouts are in Sales Team → Commissions & Payouts.</p>
      {err ? <p className="text-sm text-red-300">{err}</p> : !r ? <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-white/60" /> : groups.map((g) => (
        <div key={g.title}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/45">{g.title}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {g.tiles.map((t) => (
              <div key={t.k} className="rounded-xl px-4 py-3" style={{ background: "hsla(215,35%,10%,.8)", border: `1px solid ${t.warn ? "hsla(0,80%,60%,.5)" : "hsla(211,96%,60%,.12)"}` }}>
                <p className="text-[11px] text-white/55">{t.k}</p>
                <p className={`text-xl font-semibold tabular-nums ${t.warn ? "text-red-300" : "text-white"}`}>{t.v}</p>
                {t.sub && <p className="text-[11px] text-white/45">{t.sub}</p>}
              </div>
            ))}
          </div>
        </div>
      ))}
      <RevenueByPeriod clientId={NEWLIGHT_INTERNAL_CLIENT_ID} />
    </div>
  );
}

/** Dashboard alert: overdue charges, linking to Statistics → Revenue. Renders nothing when nothing is late. */
export function OverdueAlert() {
  const [r, setR] = useState<R | null>(null);
  useEffect(() => { db.rpc("nl_revenue_overview").then(({ data }: any) => setR((data as R) || null)); }, []);
  if (!r || !(r.overdue > 0)) return null;
  return (
    <a href="/admin/statistics/revenue"
      className="flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-sm"
      style={{ background: "hsla(0,80%,45%,.12)", border: "1px solid hsla(0,80%,60%,.4)" }}>
      <span className="text-red-200"><strong>{usd(r.overdue)} overdue</strong> across {r.overdue_count || 0} charge{r.overdue_count === 1 ? "" : "s"}</span>
      <span className="text-xs text-red-200/80">See Revenue →</span>
    </a>
  );
}
