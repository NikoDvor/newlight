import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { CalendarClock, CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { computeAvailableSlots, weeklyMapToRows, daysOffOf } from "@/lib/availabilitySlots";
import newlightLogo from "@/assets/newlight-logo.jpg";

/**
 * Client check-in: pick a new time (Dec 18 2026). Public page behind the link in every check-in email and calendar
 * invite (/checkin/<token>). Open times come from the host's calendar hours minus their other meetings; moving it
 * updates Zoom and sends the client a new calendar invite (supabase/functions/checkin-reschedule).
 */
interface Loaded { firm: string | null; starts_at: string; minutes: number; timezone: string; availability: any; min_notice_minutes: number; busy: { start: string; end: string }[] }
const fmt = (d: Date | string) => new Date(d).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

export default function CheckinReschedule() {
  const { token } = useParams<{ token: string }>();
  const [m, setM] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const call = (body: Record<string, unknown>) => supabase.functions.invoke("checkin-reschedule", { body: { token, ...body } });
  useEffect(() => {
    call({ action: "load" }).then(({ data, error: e }) => {
      if ((data as any)?.ok) setM(data as Loaded);
      else setError((data as any)?.error || (e as any)?.context?.error || "This link isn't valid or has expired.");
    });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const slots = useMemo(() => {
    if (!m) return [];
    const rows = weeklyMapToRows(m.availability || {});
    return computeAvailableSlots(rows.length ? rows : weeklyMapToRows({ monday: {}, tuesday: {}, wednesday: {}, thursday: {}, friday: {} } as any), {
      durationMinutes: m.minutes, slotIntervalMinutes: 30, minNoticeMinutes: m.min_notice_minutes, daysAhead: 21, timeZone: m.timezone, skipUsHolidays: true,
      booked: m.busy.map((b) => ({ start: new Date(b.start), end: new Date(b.end) })), daysOff: daysOffOf(m.availability),
    }).filter((d) => d.toISOString() !== new Date(m.starts_at).toISOString());
  }, [m]);
  const days = useMemo(() => {
    const g = new Map<string, Date[]>();
    for (const s of slots) { const k = s.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }); g.set(k, [...(g.get(k) || []), s]); }
    return [...g.entries()];
  }, [slots]);
  useEffect(() => { if (!day && days.length) setDay(days[0][0]); }, [days, day]);

  const move = async () => {
    if (!pick) return;
    setBusy(true);
    const { data } = await call({ action: "move", starts_at: pick });
    setBusy(false);
    if ((data as any)?.ok) setDone((data as any).starts_at);
    else { setError(null); alertMsg((data as any)?.error || "Couldn't move it. Please pick another time."); }
  };
  const [msg, alertMsg] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-xl rounded-2xl bg-white p-6 shadow-sm sm:p-8">
        <img src={newlightLogo} alt="NewLight" className="mb-6 h-10 w-auto rounded" />
        {error ? <p className="text-base text-slate-700">{error} If you need help, write to <a className="text-blue-600" href="mailto:team@newlightgen.com">team@newlightgen.com</a>.</p>
          : !m ? <p className="flex items-center gap-2 text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
          : done ? (
            <div>
              <CheckCircle2 className="mb-3 h-8 w-8 text-emerald-600" />
              <h1 className="text-xl font-semibold">Your check-in has moved</h1>
              <p className="mt-2 text-slate-700">New time: <strong>{fmt(done)}</strong>.</p>
              <p className="mt-2 text-sm text-slate-500">We've emailed you an updated calendar invite with the Zoom link.</p>
            </div>
          ) : (
            <div>
              <h1 className="flex items-center gap-2 text-xl font-semibold"><CalendarClock className="h-5 w-5 text-blue-600" />Move your check-in</h1>
              <p className="mt-2 text-slate-700">{m.firm ? `${m.firm} · ` : ""}currently <strong>{fmt(m.starts_at)}</strong> ({m.minutes} min).</p>
              {days.length === 0 ? <p className="mt-6 text-slate-600">No open times in the next three weeks. Write to <a className="text-blue-600" href="mailto:team@newlightgen.com">team@newlightgen.com</a> and we'll find one.</p> : <>
                <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
                  {days.map(([k]) => <button key={k} type="button" onClick={() => { setDay(k); setPick(null); }} className={`shrink-0 rounded-lg border px-3 py-2 text-sm ${day === k ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-700"}`}>{k}</button>)}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {(days.find(([k]) => k === day)?.[1] || []).map((s) => {
                    const iso = s.toISOString();
                    return <button key={iso} type="button" onClick={() => setPick(iso)} className={`rounded-lg border px-2 py-2 text-sm ${pick === iso ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-800 hover:border-blue-400"}`}>{s.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</button>;
                  })}
                </div>
                {msg && <p className="mt-4 text-sm text-red-600">{msg}</p>}
                <button type="button" disabled={!pick || busy} onClick={move} className="mt-6 w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white disabled:opacity-50">
                  {busy ? "Moving…" : pick ? `Move it to ${fmt(pick)}` : "Pick a time"}
                </button>
                <p className="mt-3 text-center text-xs text-slate-400">Times shown in your time zone.</p>
              </>}
            </div>
          )}
      </div>
    </div>
  );
}
