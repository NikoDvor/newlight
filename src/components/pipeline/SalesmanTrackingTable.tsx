import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertTriangle, Camera, ChevronLeft, ChevronRight, EyeOff, PhoneCall, Users } from "lucide-react";
import { CalendarJump } from "@/components/ui/CalendarJump";
import { GRAINS, isCurrent, periodAt, stepPeriod, type Period } from "@/lib/periods";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useBdrPipelineRevenue } from "@/hooks/useBdrPipelineRevenue";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";
import { Avatar, avatarUrls, uploadAvatar } from "@/lib/employeeAvatars";
import { loadSalesmen, loadPeriodRows, loadProfile, setWorked, hourIn, timeBoth, tzAbbr, viewerTz, type PeriodRow, type Salesman, type ProfileStats } from "@/lib/salesBoard";

/**
 * Admin Dashboard: Salesman tracking table (Dec 8 2026). One row per salesman: calls today against their
 * daily call quota (Option C: a real quota with attendance tracking), meetings today, outcomes overdue (no outcome 2h after the meeting), today's follow-ups, and a
 * "Working today" switch (salesmen log their own worked days; a day with calls counts too). Click a name for the profile popup.
 */
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "numeric", day: "numeric", year: "2-digit" });
const KIND: Record<string, string> = { discovery: "Discovery", closing: "Closing", onboarding: "Onboarding", check_in: "Check-in" };


/** The period of the same grain that contains a picked calendar day (noon Pacific is always inside that day). */
const periodOn = (grain: Period["grain"], day: string) => periodAt(grain, new Date(`${day}T20:00:00Z`));
const dayOf = (p: Period) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(p.start);
const todayPT = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Day · Week · Month · Quarter · Year · All time, with ‹ › to step to any past period (Pacific time, like Statistics). */
export function PeriodBar({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const pill = (on: boolean) => `px-2.5 py-1 rounded-md text-[11px] font-semibold ${on ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex flex-wrap rounded-lg p-0.5 bg-white/[0.04] border border-white/10">
        {GRAINS.map((g) => <button key={g.key} type="button" className={pill(value.grain === g.key)} onClick={() => onChange(periodAt(g.key))}>{g.key === "day" ? "Day" : g.label}</button>)}
      </div>
      {value.grain !== "all" && (
        <div className="inline-flex items-center gap-1">
          <button type="button" aria-label="Previous" onClick={() => onChange(stepPeriod(value, -1))} className="h-7 w-7 grid place-items-center rounded-md bg-white/5 hover:bg-white/10 text-white/70"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <span className="min-w-[8rem] text-center text-[12px] font-semibold text-white">{value.label}</span>
          <button type="button" aria-label="Next" disabled={isCurrent(value)} onClick={() => onChange(stepPeriod(value, 1))} className="h-7 w-7 grid place-items-center rounded-md bg-white/5 hover:bg-white/10 text-white/70 disabled:opacity-30"><ChevronRight className="h-3.5 w-3.5" /></button>
          <CalendarJump small value={dayOf(value)} max={todayPT()} onPick={(d) => onChange(periodOn(value.grain, d))} />
          {!isCurrent(value) && <button type="button" onClick={() => onChange(periodAt(value.grain))} className="text-[11px] text-[hsl(var(--nl-sky))] hover:underline">Back to now</button>}
        </div>
      )}
    </div>
  );
}

/** Compact version for small boxes (Tasks, Meetings): a period dropdown and ‹ label ›. */
export function PeriodSelect({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <div className="inline-flex items-center gap-1">
      <select value={value.grain} onChange={(e) => onChange(periodAt(e.target.value as Period["grain"]))} aria-label="Period"
        className="bg-white/5 border border-white/10 rounded-md px-1.5 py-1 text-[11px] font-semibold text-white">
        {GRAINS.map((g) => <option key={g.key} value={g.key} className="bg-[hsl(215,35%,12%)]">{g.key === "day" ? "Day" : g.label}</option>)}
      </select>
      {value.grain !== "all" && <>
        <button type="button" aria-label="Previous" onClick={() => onChange(stepPeriod(value, -1))} className="h-6 w-6 grid place-items-center rounded-md bg-white/5 hover:bg-white/10 text-white/70"><ChevronLeft className="h-3.5 w-3.5" /></button>
        <span className="text-[11px] font-semibold text-white whitespace-nowrap">{value.label}</span>
        <button type="button" aria-label="Next" disabled={isCurrent(value)} onClick={() => onChange(stepPeriod(value, 1))} className="h-6 w-6 grid place-items-center rounded-md bg-white/5 hover:bg-white/10 text-white/70 disabled:opacity-30"><ChevronRight className="h-3.5 w-3.5" /></button>
        <CalendarJump small value={dayOf(value)} max={todayPT()} onPick={(d) => onChange(periodOn(value.grain, d))} />
      </>}
    </div>
  );
}

/** range: the Dashboard's period control drives the table (its own picker is hidden). */
export default function SalesmanTrackingTable({ range, control, repUserId, tick = 0 }: { range?: Period; control?: ReactNode; repUserId?: string; tick?: number } = {}) {
  const [men, setMen] = useState<Salesman[]>([]);
  const [rows, setRows] = useState<Record<string, PeriodRow>>({});
  const [ownPeriod, setPeriod] = useState<Period>(() => periodAt("day"));
  const period = range || ownPeriod;
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Salesman | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    // The Dashboard's salesman filter narrows the table too.
    const list = (await loadSalesmen()).filter((m) => !repUserId || m.user_id === repUserId);
    const [t, u] = await Promise.all([loadPeriodRows(list.map((m) => m.user_id), period.start, period.end), avatarUrls(list.map((m) => m.avatar_url))]);
    setMen(list); setRows(t); setUrls(u); setLoading(false);
  }, [period.start.getTime(), period.end.getTime(), repUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tick) load(); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); const i = setInterval(() => { if (!document.hidden) load(); }, 120_000); return () => clearInterval(i); }, [load]);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03]">
      <div className="p-4 pb-3 flex items-center gap-2 border-b border-white/10">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(268,82%,72%)]">
          <Users className="h-3.5 w-3.5" /> Salesmen
        </span>
        {control ? <div className="ml-auto">{control}</div> : !range ? <div className="ml-auto"><PeriodBar value={period} onChange={(p) => { setLoading(true); setPeriod(p); }} /></div>
          : <span className="ml-auto text-[11px] text-white/45">{period.grain === "all" ? "All time" : period.label}</span>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-white/40">
              <th className="px-4 py-2 font-semibold">Salesman</th>
              <th className="px-4 py-2 font-semibold min-w-[180px]">Calls / quota</th>
              <th className="px-4 py-2 font-semibold text-right">Days worked</th>
              <th className="px-4 py-2 font-semibold text-right">Meetings</th>
              <th className="px-4 py-2 font-semibold text-right">Follow-ups</th>
              <th className="px-4 py-2 font-semibold text-right" title="Right now, whatever period is picked">Outcomes overdue now</th>
              <th className="px-4 py-2 font-semibold text-right">Working today</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-white/40">Loading…</td></tr>
            ) : men.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-white/40">No salesmen yet.</td></tr>
            ) : men.map((m) => {
              const t = rows[m.user_id] || { calls: 0, daysWorked: 0, meetings: 0, overdue: 0, followUps: 0, loggedToday: false, callsToday: 0 };
              // Quota for the period = daily quota × days worked (logged or with calls).
              const quota = (m.daily_call_target || 250) * t.daysWorked;
              const pct = quota ? Math.min(100, Math.round((t.calls / quota) * 100)) : 0;
              const hit = quota > 0 && t.calls >= quota;
              const workingToday = t.loggedToday || t.callsToday > 0;
              return (
                <tr key={m.user_id} className={`border-t border-white/[0.06] ${!quota && !t.calls ? "opacity-70" : ""}`}>
                  <td className="px-4 py-2.5">
                    <button type="button" onClick={() => setOpen(m)} className="flex items-center gap-2.5 text-left group">
                      <Avatar name={m.full_name} url={m.avatar_url ? urls[m.avatar_url] : null} size={30} />
                      <span>
                        <span className="block text-white font-medium group-hover:underline">{m.full_name}</span>
                        {m.job_title && <span className="block text-[10px] text-white/40">{m.job_title}</span>}
                      </span>
                    </button>
                  </td>
                  <td className="px-4 py-2.5">
                    {!quota && !t.calls ? <span className="text-white/45">No dials</span> : (
                      <div>
                        <div className="flex items-baseline gap-1 tabular-nums">
                          <span className={`font-semibold ${hit ? "text-emerald-300" : "text-white"}`}>{t.calls.toLocaleString()}</span>
                          <span className="text-white/40">/ {quota.toLocaleString()}</span>
                        </div>
                        <div className="mt-1 h-1 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: hit ? "hsl(142,72%,45%)" : "hsl(45,95%,55%)" }} />
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-white/80">{t.daysWorked}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-white/80">{t.meetings}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-white/80">{t.followUps}</td>
                  <td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${t.overdue ? "text-red-300" : "text-white/60"}`}>{t.overdue}</td>
                  <td className="px-4 py-2.5 text-right">
                    {/* Dec 9 2026: no switch — his first dial logs the day (time + time zone) automatically. */}
                    {workingToday
                      ? <span className="text-[11px] text-emerald-300 whitespace-nowrap">{t.startedAt ? `Started ${timeBoth(t.startedAt, t.tz)}` : t.firstCallToday ? `First call ${timeBoth(t.firstCallToday, t.tz)}` : "Working"}</span>
                      : <span className="text-[11px] text-white/35 whitespace-nowrap">Not dialing yet</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {open && (
        <SalesmanProfileDialog man={open} initial={period} photo={open.avatar_url ? urls[open.avatar_url] : null}
          onClose={() => setOpen(null)} onChanged={load} />
      )}
    </div>
  );
}

export function SalesmanProfileDialog({ man, photo, onClose, onChanged, initial }: { man: Salesman; photo: string | null; onClose: () => void; onChanged: () => void; initial?: Period }) {
  const [period, setPeriod] = useState<Period>(() => initial || periodAt("week"));
  const span = { start: period.start, end: period.end };
  const label = period.grain === "all" ? "all time" : period.label;
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [hisClock, setHisClock] = useState(false);
  const [target, setTarget] = useState(String(man.daily_call_target));
  const [img, setImg] = useState<string | null>(photo);
  const fileRef = useRef<HTMLInputElement>(null);
  const { model, loading: modelLoading } = useBdrPipelineRevenue(NEWLIGHT_INTERNAL_CLIENT_ID);
  const rep = model?.reps.find((r) => r.userId === man.user_id);

  useEffect(() => { setStats(null); loadProfile(man.user_id, man.daily_call_target, span).then(setStats); }, [man, period]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveTarget = async () => {
    const n = Math.round(Number(target));
    if (!n || n < 1 || n > 2000) { toast({ title: "Enter a number from 1 to 2000" }); return; }
    const { error } = await (supabase as any).from("employee_profiles").update({ daily_call_target: n }).eq("user_id", man.user_id);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    man.daily_call_target = n; toast({ title: "Daily call quota saved" }); onChanged();
    loadProfile(man.user_id, n, span).then(setStats);
  };
  const hide = async () => {
    const { error } = await (supabase as any).from("employee_profiles").update({ show_on_sales_board: false }).eq("user_id", man.user_id);
    if (error) { toast({ title: "Couldn't hide", description: error.message, variant: "destructive" }); return; }
    toast({ title: `${man.full_name} hidden from the board` }); onChanged(); onClose();
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const path = await uploadAvatar(man.user_id, f, user?.id === man.user_id);
      const u = await avatarUrls([path]); setImg(u[path] || null); onChanged();
    } catch (e: any) { toast({ title: "Photo not saved", description: e.message, variant: "destructive" }); }
  };

  const tile = (label: string, value: string, tone?: "bad" | "good") => (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      <p className="text-[9px] uppercase tracking-wider text-white/40 font-semibold">{label}</p>
      <p className={`text-lg font-bold tabular-nums ${tone === "bad" ? "text-red-300" : tone === "good" ? "text-emerald-300" : "text-white"}`}>{value}</p>
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[hsl(215,35%,10%)] border-white/10 text-white">
        <DialogHeader>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => fileRef.current?.click()} className="relative group shrink-0" title="Change photo">
              <Avatar name={man.full_name} url={img} size={64} />
              <span className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center"><Camera className="h-4 w-4" /></span>
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <div className="min-w-0">
              <DialogTitle className="text-xl">{man.full_name}</DialogTitle>
              <DialogDescription className="text-white/50">{man.job_title || "Salesman"}</DialogDescription>
              <div className="flex gap-2 mt-2">
                <span className="text-[11px] px-2 py-0.5 rounded-full border border-white/15">Total wins <b className="tabular-nums">{modelLoading ? "…" : rep?.wonCount ?? 0}</b></span>
                <span className="text-[11px] px-2 py-0.5 rounded-full border border-white/15" title="First booked meeting → won client, decided leads only">
                  Close rate <b className="tabular-nums">{modelLoading ? "…" : rep && rep.closeSample ? `${Math.round(rep.closeRate * 100)}%` : "—"}</b>
                  {rep?.lowConfidence && rep.closeSample > 0 && <span className="text-white/40"> (n={rep.closeSample})</span>}
                </span>
              </div>
            </div>
          </div>
        </DialogHeader>

        <PeriodBar value={period} onChange={setPeriod} />

        {!stats ? <p className="text-sm text-white/40 py-6 text-center">Loading…</p> : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {tile("Calls / quota", stats.callGoal ? `${stats.calls} / ${stats.callGoal}` : `${stats.calls}`, stats.callGoal && stats.calls >= stats.callGoal ? "good" : undefined)}
              {tile("Meetings booked", String(stats.meetingsBooked))}
              {tile("Objections logged", String(stats.objections))}
              {tile("Outcomes overdue", String(stats.overdue.length), stats.overdue.length ? "bad" : undefined)}
            </div>
            <p className="text-[11px] text-white/45">{stats.daysWorked} day{stats.daysWorked === 1 ? "" : "s"} worked (a day with a dial) — the call quota counts only those.</p>

            {stats.workedDays.length > 0 && (
              <section>
                <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1.5">Days worked · {label}</p>
                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/10 max-h-56 overflow-y-auto">
                  {stats.workedDays.map((d) => {
                    const isOpen = openDay === d.day;
                    // Hours shown: from his start (switch or first call) to his last call, at least 8 AM–5 PM.
                    const otherZone = !!d.tz && d.tz !== viewerTz();
                    const series = otherZone && hisClock ? d.byHourHis : d.byHour;
                    const used = series.map((n, h) => (n ? h : -1)).filter((h) => h >= 0);
                    const startH = d.startedAt ? (otherZone && hisClock ? hourIn(d.startedAt, d.tz) : new Date(d.startedAt).getHours()) : 8;
                    const from = Math.min(8, startH, ...used), to = Math.max(17, ...used);
                    const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
                    const max = Math.max(1, ...series);
                    const hl = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;
                    return (
                      <div key={d.day}>
                        <button type="button" onClick={() => setOpenDay(isOpen ? null : d.day)}
                          className="w-full grid grid-cols-[1fr_auto_auto_auto] gap-3 px-3 py-2 text-xs text-left hover:bg-white/[0.04]">
                          <span className="text-white/85">{new Date(`${d.day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                          <span className="text-white/60 tabular-nums">{d.startedAt ? `Started ${timeBoth(d.startedAt, d.tz)}` : "Not switched on"}</span>
                          <span className="text-white/50 tabular-nums">{d.calls ? `${d.calls} call${d.calls === 1 ? "" : "s"} · ${fmtTime(d.firstCall!)}–${fmtTime(d.lastCall!)}` : "No calls"}</span>
                          <ChevronRight className={`h-3.5 w-3.5 text-white/40 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                        </button>
                        {isOpen && (
                          <div className="px-3 pb-3">
                            <div className="flex items-center justify-between mb-1.5">
                              <p className="text-[10px] text-white/45">Calls by hour · {otherZone && hisClock ? `his time (${tzAbbr(d.tz!)})` : `your time (${tzAbbr(viewerTz())})`}</p>
                              {otherZone && (
                                <div className="inline-flex rounded-md p-0.5 bg-white/[0.04] border border-white/10">
                                  <button type="button" onClick={() => setHisClock(false)} className={`px-2 py-0.5 rounded text-[10px] font-semibold ${!hisClock ? "bg-white/15 text-white" : "text-white/50"}`}>Your time</button>
                                  <button type="button" onClick={() => setHisClock(true)} className={`px-2 py-0.5 rounded text-[10px] font-semibold ${hisClock ? "bg-white/15 text-white" : "text-white/50"}`}>His time</button>
                                </div>
                              )}
                            </div>
                            <div className="flex items-end gap-1 h-24">
                              {hours.map((h) => {
                                const n = series[h];
                                return (
                                  <div key={h} className="flex-1 flex flex-col items-center justify-end h-full" title={`${hl(h)}–${hl(h + 1)}: ${n} call${n === 1 ? "" : "s"}`}>
                                    <span className="text-[9px] tabular-nums text-white/70 mb-0.5">{n || ""}</span>
                                    <div className="w-full rounded-t bg-[hsl(197,100%,55%)]" style={{ height: `${(n / max) * 70}%`, minHeight: n ? 3 : 1, opacity: n ? 1 : 0.15 }} />
                                    <span className="text-[9px] text-white/40 mt-1">{hl(h)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section>
              <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1.5">Meetings · {label}</p>
              {stats.meetings.length === 0 ? <p className="text-xs text-white/40">None.</p> : (
                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/10">
                  {stats.meetings.map((m) => (
                    <div key={m.id} className="grid grid-cols-[1fr_auto_auto] gap-3 px-3 py-2 text-xs">
                      <span className="truncate">{m.company} <span className="text-white/40">· {KIND[m.kind] || m.kind}</span></span>
                      <span className="text-white/60 tabular-nums">{fmtDay(m.starts_at)}</span>
                      <span className="text-white/80 tabular-nums">{fmtTime(m.starts_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="grid sm:grid-cols-2 gap-4">
              <section>
                <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1.5">Lost · {label}, by form</p>
                <div className="grid grid-cols-3 gap-2">
                  {tile("After Discovery Meeting (1)", String(stats.lostByForm.form1))}
                  {tile("After Onboarding Prep (2)", String(stats.lostByForm.form2))}
                  {tile("At Pay & Sign (3)", String(stats.lostByForm.form3))}
                </div>
              </section>
              <section>
                <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1.5">Follow-ups · {label}</p>
                {stats.followUps.length === 0 ? <p className="text-xs text-white/40">None.</p> : (
                  <div className="space-y-1">
                    {stats.followUps.map((f) => (
                      <div key={f.id} className="flex items-center gap-2 text-xs"><PhoneCall className="h-3 w-3 text-white/40" /><span className="tabular-nums text-white/80 w-16">{fmtTime(f.at)}</span><span className="truncate">{f.company}</span></div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {stats.overdue.length > 0 && (
              <section>
                <p className="text-[10px] uppercase tracking-wider text-red-300 font-semibold mb-1.5 flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Outcomes overdue (no outcome 2h after the meeting)</p>
                <div className="space-y-1">
                  {stats.overdue.map((o) => (
                    <div key={o.id} className="flex gap-3 text-xs"><span className="text-white/60 tabular-nums">{fmtDay(o.starts_at)} {fmtTime(o.starts_at)}</span><span className="truncate">{o.company}</span></div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-white/10">
          <label className="text-xs text-white/60">
            Daily call quota
            <input value={target} onChange={(e) => setTarget(e.target.value)} inputMode="numeric"
              className="block mt-1 w-24 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-sm text-white tabular-nums" />
          </label>
          <button type="button" onClick={saveTarget} className="text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15">Save quota</button>
          <button type="button" onClick={hide} className="ml-auto text-xs px-3 py-1.5 rounded-lg text-white/50 hover:text-white flex items-center gap-1"><EyeOff className="h-3.5 w-3.5" /> Hide from board</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
