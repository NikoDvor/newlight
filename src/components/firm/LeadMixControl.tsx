import { useCallback, useEffect, useState } from "react";
import { Loader2, Scale } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { laneSplit, revenueMaShare } from "@/lib/leadPlan";
import { localDay, nextWeekStart } from "@/lib/dialingWeeks";

/**
 * Next week's lead mix (Dec 23 2026, Mike meeting): set in the weekly check-in. Jordan enters the month's M&A and
 * salary-role revenue, sees the revenue split, and sets the M&A share of the daily business leads
 * (firm_set_lead_mix). Recruiter accounts only.
 */
export function LeadMixControl({ clientId, canEdit = true }: { clientId: string; canEdit?: boolean }) {
  const [st, setSt] = useState<{ tz: string; firmShare: number; maPct: number; recruiter: boolean } | null>(null);
  const [pct, setPct] = useState(40);
  const [maRev, setMaRev] = useState("");
  const [salRev, setSalRev] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const db = supabase as any;
    const [c, s] = await Promise.all([
      db.from("clients").select("timezone, firm_type").eq("id", clientId).maybeSingle(),
      db.from("firm_recruiter_settings").select("firm_share, ma_pct").eq("client_id", clientId).maybeSingle(),
    ]);
    const maPct = s.data?.ma_pct ?? 40;
    setSt({ tz: c.data?.timezone || "America/Los_Angeles", firmShare: s.data?.firm_share ?? 40, maPct, recruiter: c.data?.firm_type === "recruiter" });
    setPct(maPct);
  }, [clientId]);
  useEffect(() => { load(); }, [load]);
  if (!st || !st.recruiter) return null;
  const split = laneSplit(st.firmShare, pct);
  const share = revenueMaShare(Number(maRev) || 0, Number(salRev) || 0);
  const week = nextWeekStart(localDay(new Date(), st.tz));
  const save = async () => {
    setBusy(true);
    const { error } = await (supabase as any).rpc("firm_set_lead_mix", { p_client_id: clientId, p_week_start: week, p_ma_pct: pct,
      p_ma_revenue: maRev === "" ? null : Number(maRev), p_salary_revenue: salRev === "" ? null : Number(salRev) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Lead mix set: ${split.salary} salary roles + ${split.ma} M&A a day`);
    load();
  };
  const inp = "w-28 rounded-md border border-white/10 bg-black/20 px-2 py-1 text-xs text-white";
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-white"><Scale className="h-3.5 w-3.5" />Next week's lead mix</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-white/60">
        <label>M&A revenue this month $<input className={inp} inputMode="decimal" value={maRev} onChange={(e) => setMaRev(e.target.value.replace(/[^\d.]/g, ""))} disabled={!canEdit} /></label>
        <label>Salary-role revenue $<input className={inp} inputMode="decimal" value={salRev} onChange={(e) => setSalRev(e.target.value.replace(/[^\d.]/g, ""))} disabled={!canEdit} /></label>
        {share !== null && <span>M&A is {share}% of revenue</span>}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-white/70">
        <label>M&A share of leads <input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} disabled={!canEdit} /> {pct}%</label>
        <span className="font-semibold text-white">{split.salary} salary roles + {split.ma} M&A a day</span>
        {canEdit && <button disabled={busy} onClick={save} className="inline-flex items-center gap-1 rounded-md bg-[hsl(211,96%,56%)] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40">{busy && <Loader2 className="h-3 w-3 animate-spin" />}Save for next week</button>}
      </div>
    </div>
  );
}
