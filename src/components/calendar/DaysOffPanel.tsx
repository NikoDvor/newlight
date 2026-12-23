import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { getAccountScope } from "@/lib/accountScope";
import { DAY_NAMES } from "@/lib/recruiterSettings";

/**
 * Calendar days off (Dec 23 2026, Niko): whole days nobody can book, saved with the calendar's availability
 * (availability._days_off — see src/lib/availabilitySlots.ts). Every booking page and slot picker skips them, and the
 * booking servers refuse them. Recruiter accounts also get their dialing-day toggles here (firm_recruiter_settings):
 * signal leads load only on dialing days.
 */
export function DaysOffPanel({ value, onChange }: { value: string[]; onChange: (days: string[]) => void }) {
  const [pick, setPick] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const add = () => { if (!pick || pick < today) return; onChange([...new Set([...value, pick])].sort()); setPick(""); };
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const upcoming = value.filter((d) => d >= today);
  return (
    <section className="space-y-2">
      <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">Days off</div>
      <p className="text-[11px] text-white/45">Turn a whole day off: no one can book it on any of your booking links. Meetings already on that day stay.</p>
      <div className="flex gap-2">
        <Input type="date" min={today} value={pick} onChange={(e) => setPick(e.target.value)} className="bg-white/5 border-white/10 text-white h-9 flex-1" />
        <button type="button" onClick={add} disabled={!pick} className="rounded-md border border-white/15 px-3 text-xs font-semibold text-white/85 hover:bg-white/5 disabled:opacity-40">Turn off</button>
      </div>
      {upcoming.length > 0 && <div className="flex flex-wrap gap-1.5">
        {upcoming.map((d) => (
          <span key={d} className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[11px] text-white/80">
            {fmt(d)}<button type="button" aria-label={`Turn ${fmt(d)} back on`} onClick={() => onChange(value.filter((x) => x !== d))} className="text-white/45 hover:text-white"><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>}
      <DialingDays />
    </section>
  );
}

/** Recruiter accounts only: which weekdays signal leads load (default Mon–Fri). Saves right away. */
function DialingDays() {
  const scope = getAccountScope();
  const [days, setDays] = useState<number[] | null>(null);
  const clientId = scope?.firmType === "recruiter" ? scope.clientId : null;
  useEffect(() => {
    if (!clientId) return;
    (supabase as any).from("firm_recruiter_settings").select("dialing_days").eq("client_id", clientId).maybeSingle()
      .then(({ data }: any) => setDays(data?.dialing_days ?? [1, 2, 3, 4, 5]));
  }, [clientId]);
  if (!clientId || !days) return null;
  const flip = async (i: number) => {
    const next = days.includes(i) ? days.filter((d) => d !== i) : [...days, i].sort();
    setDays(next);
    const { error } = await (supabase as any).from("firm_recruiter_settings").upsert({ client_id: clientId, dialing_days: next, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) { setDays(days); toast({ title: "Couldn't save dialing days", description: error.message, variant: "destructive" }); }
  };
  return (
    <div className="pt-2">
      <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">Dialing days</div>
      <p className="mb-1.5 text-[11px] text-white/45">Signal leads load only on the days that are on (your time zone).</p>
      <div className="flex flex-wrap gap-1.5">
        {DAY_NAMES.map((d, i) => (
          <button key={d} type="button" onClick={() => flip(i)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${days.includes(i) ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/50"}`}>{d}</button>
        ))}
      </div>
    </div>
  );
}
