import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DAY_NAMES } from "@/lib/recruiterSettings";
import { daysForWeek, daysLabel, localDay, nextWeekStart, weekStartOf, type DialingWeek } from "@/lib/dialingWeeks";

/**
 * Set one week's dialing days (Dec 23 2026, Niko). Used in the weekly review (next week), the admin Recruiter accounts
 * table and Mike's Get Leads page. Saves through firm_set_dialing_week; untouched weeks follow the default pattern.
 */
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export function useDialingWeeks(clientId: string) {
  const [state, setState] = useState<{ weeks: DialingWeek[]; defaults: number[]; tz: string; isRecruiter: boolean } | null>(null);
  const load = useCallback(async () => {
    const db = supabase as any;
    const [c, s, w] = await Promise.all([
      db.from("clients").select("timezone, firm_type").eq("id", clientId).maybeSingle(),
      db.from("firm_recruiter_settings").select("dialing_days").eq("client_id", clientId).maybeSingle(),
      db.from("firm_dialing_weeks").select("week_start, days").eq("client_id", clientId).gte("week_start", new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10)),
    ]);
    setState({ weeks: w.data || [], defaults: s.data?.dialing_days || [1, 2, 3, 4, 5], tz: c.data?.timezone || "America/Los_Angeles", isRecruiter: c.data?.firm_type === "recruiter" });
  }, [clientId]);
  useEffect(() => { load(); }, [load]);
  return { state, reload: load };
}

export function DialingWeekToggles({ clientId, which = "next", compact = false, canEdit = true }: { clientId: string; which?: "this" | "next"; compact?: boolean; canEdit?: boolean }) {
  const { state, reload } = useDialingWeeks(clientId);
  const [busy, setBusy] = useState(false);
  if (!state || !state.isRecruiter) return null;
  const today = localDay(new Date(), state.tz);
  const weekStart = which === "next" ? nextWeekStart(today) : weekStartOf(today);
  const { days, custom } = daysForWeek(state.weeks, state.defaults, weekStart);
  const label = new Date(`${weekStart}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const save = async (next: number[]) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc("firm_set_dialing_week", { p_client_id: clientId, p_week_start: weekStart, p_days: next });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    reload();
  };
  return (
    <div className={compact ? "" : "rounded-lg border border-white/10 bg-white/[0.02] p-2.5"}>
      {!compact && <p className="mb-1.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-white"><CalendarDays className="h-3.5 w-3.5" />Dialing days, week of {label}{custom ? "" : " (default)"}</p>}
      <div className="flex flex-wrap items-center gap-1">
        {ORDER.map((d) => {
          const on = days.includes(d);
          return <button key={d} type="button" disabled={!canEdit || busy} onClick={() => save(on ? days.filter((x) => x !== d) : [...days, d])}
            className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/45"} disabled:cursor-default`}>{DAY_NAMES[d]}</button>;
        })}
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-white/50" />}
      </div>
      {!compact && <p className="mt-1 text-[11px] text-white/45">{daysLabel(days)}. Signal leads load only on these days. Weeks nobody sets use the default ({daysLabel(state.defaults)}).</p>}
    </div>
  );
}
