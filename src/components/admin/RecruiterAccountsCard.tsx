import { useEffect, useState } from "react";
import { AlertTriangle, Radar } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { missedMorning } from "@/components/firm/SignalLeadsPanel";
import { DialingWeekToggles } from "@/components/firm/DialingWeekToggles";

/**
 * Admin view of recruiter accounts (Dec 23 2026, Niko): for each recruiter firm, whether this morning's signal pull
 * arrived, what's in the dialer and waiting, open placements, guarantees ending soon and "signal closed" flags.
 * Reads firm_signal_summary (admin allowed) and firm_holdings.
 */
interface Row { id: string; name: string; tz: string; days: number[]; sum: any; placements: number; guarantees: number; short: number | null }
export function RecruiterAccountsCard() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    (async () => {
      const db = supabase as any;
      const { data: cs } = await db.from("clients").select("id, business_name, timezone, is_demo").eq("firm_type", "recruiter").neq("status", "archived");
      const out: Row[] = [];
      const in30 = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10), today = new Date().toISOString().slice(0, 10);
      for (const c of cs || []) {
        const [s, h, r] = await Promise.all([
          db.rpc("firm_signal_summary", { p_client_id: c.id }),
          db.from("firm_holdings").select("status, renewal_at").eq("client_id", c.id).eq("kind", "placement"),
          db.from("firm_recruiter_settings").select("dialing_days, daily_min, shortfall_on, shortfall_resolved_at").eq("client_id", c.id).maybeSingle(),
        ]);
        const pl = h.data || [];
        out.push({ id: c.id, name: `${c.business_name}${c.is_demo ? " (demo)" : ""}`, tz: c.timezone || "America/Los_Angeles", days: r.data?.dialing_days || [1, 2, 3, 4, 5], sum: s.data || null,
          short: r.data?.shortfall_on === new Date().toLocaleDateString("en-CA", { timeZone: c.timezone || "America/Los_Angeles" }) && !r.data?.shortfall_resolved_at && Number(s.data?.in_dialer_today ?? 0) < Number(r.data?.daily_min ?? 250) ? Number(r.data?.daily_min ?? 250) : null,
          placements: pl.filter((p: any) => p.status !== "complete").length, guarantees: pl.filter((p: any) => p.renewal_at && p.renewal_at >= today && p.renewal_at < in30).length });
      }
      setRows(out);
    })();
  }, []);
  if (!rows || !rows.length) return null;
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-white"><Radar className="h-4 w-4" />Recruiter accounts</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] text-[12.5px]">
          <thead className="text-left text-[10.5px] uppercase tracking-wider text-white/45"><tr><th className="py-1.5 pr-2">Account</th><th className="pr-2">Morning pull</th><th className="pr-2">In dialer today</th><th className="pr-2">Waiting</th><th className="pr-2">Open placements</th><th className="pr-2">Guarantees ending ≤30d</th><th className="pr-2">Signal closed</th><th className="pr-2">Next week's dialing days</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const waiting: number = (Object.values(r.sum?.waiting || {}) as any[]).reduce((a: number, b: any) => a + Number(b || 0), 0);
              const missed = missedMorning(r.sum?.last_pull?.created_at, new Date(), r.tz, r.days);
              return (
                <tr key={r.id} className="border-t border-white/[0.06]">
                  <td className="py-2 pr-2 font-semibold text-white">{r.name}</td>
                  <td className="pr-2">{!r.sum?.key_set_at ? <span className="text-white/45">Not connected</span> : missed ? <span className="inline-flex items-center gap-1 text-amber-200"><AlertTriangle className="h-3.5 w-3.5" />Missed today</span>
                    : r.sum?.last_pull ? <span className="text-white/70">{new Date(r.sum.last_pull.created_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: r.tz })}</span> : <span className="text-white/45">None yet</span>}</td>
                  <td className="pr-2 tabular-nums text-white/80">{r.sum?.in_dialer_today ?? "—"}{r.short && <span className="ml-1.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">short · under {r.short}</span>}</td>
                  <td className="pr-2 tabular-nums text-white/80">{waiting}</td>
                  <td className="pr-2 tabular-nums text-white/80">{r.placements}</td>
                  <td className="pr-2 tabular-nums text-white/80">{r.guarantees}</td>
                  <td className="pr-2 tabular-nums text-white/80">{r.sum?.closed_flags ?? 0}</td>
                  <td className="py-1 pr-2"><DialingWeekToggles clientId={r.id} which="next" compact /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
