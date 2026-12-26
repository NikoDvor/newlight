import { useEffect, useMemo, useState } from "react";
import { getAccountScope } from "@/lib/accountScope";
import { Award, CalendarDays, Clock, GraduationCap, Loader2, PhoneCall, Search, Target, Trophy, Video } from "lucide-react";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { PeriodBar, SalesmanProfileDialog } from "@/components/pipeline/SalesmanTrackingTable";
import { Avatar, avatarUrls } from "@/lib/employeeAvatars";
import { supabase } from "@/integrations/supabase/client";
import { fetchRows, isoDay, loadSalesmen, WORKED, type Salesman } from "@/lib/salesBoard";
import { periodAt, type Period } from "@/lib/periods";
import { computeCloseRates, loadCloseRateData, type CRData } from "@/lib/closeRates";
import SystemHealthPanel from "@/components/training/SystemHealthPanel";
import { useLiveRefresh, useLiveVersion } from "@/hooks/useLiveRefresh";

/**
 * Team → Salesmen Performance (Dec 9 2026, Niko). One place for each salesman's numbers, for any day, week,
 * month, quarter, year or all time (‹ › steps back, or jump to a date):
 *  - Dialing: days worked (a day with a dial, or logged), hours dialing (first → last dial each day, summed),
 *    dials, dials per day and per hour, days the daily quota was hit, call outcomes logged.
 *  - Meetings: booked (lead's first booking), held, no-shows, closed (paid + signed), close rate — same
 *    definitions as Statistics → Close Rates — plus all-time booked and closed.
 *  - Training: chapters done of the total, certification, last training day.
 * Replaces Dialer Activity on the menu. Tap a salesman for day by day and calls by hour.
 */
const db = supabase as any;

interface Perf {
  dials: number; daysWorked: number; hours: number; activeHours: number; quotaHit: number; outcomes: number; topOutcomes: [string, number][];
  booked: number; held: number; noShows: number; closed: number; closeRate: number | null; showUp: number | null;
  allBooked: number; allClosed: number; allRate: number | null;
}
interface Training { done: number; total: number; certified: boolean; lastDay: string | null }

const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);
const fmtH = (h: number) => (h >= 10 ? `${Math.round(h)}h` : `${Math.round(h * 10) / 10}h`);

export default function AdminSalesPerformance() {
  const [period, setPeriod] = useState<Period>(() => periodAt("week"));
  const [men, setMen] = useState<Salesman[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [cr, setCr] = useState<CRData | null>(null);
  const [perf, setPerf] = useState<Record<string, Perf> | null>(null);
  const [training, setTraining] = useState<Record<string, Training>>({});
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Salesman | null>(null);
  const live = useLiveVersion(["nl_bdr_dial_log", "bdr_calendar_events", "bdr_meeting_outcomes", "sales_rep_days_off", "crm_deals"], { debounceMs: 10_000, fallbackMs: 300_000 });

  // Salesmen, photos, close-rate data and training load once.
  useEffect(() => {
    (async () => {
      const list = await loadSalesmen();
      setMen(list);
      const ids = list.map((m) => m.user_id);
      const [u, d] = await Promise.all([avatarUrls(list.map((m) => m.avatar_url)), loadCloseRateData().catch(() => null)]);
      setUrls(u); setCr(d);
      const { count: total } = await db.from("nl_training_chapters").select("id", { count: "exact", head: true });
      const out: Record<string, Training> = {};
      await Promise.all(ids.map(async (id) => {
        const [{ count: done }, { data: certs }, { data: certs2 }, { data: last }] = await Promise.all([
          db.from("nl_training_progress").select("id", { count: "exact", head: true }).eq("user_id", id).eq("status", "completed"),
          db.from("nl_certifications").select("passed").eq("user_id", id).eq("passed", true).limit(1),
          db.from("nl_training_certifications").select("passed").eq("user_id", id).eq("passed", true).limit(1),
          db.from("nl_training_activity_days").select("day").eq("user_id", id).order("day", { ascending: false }).limit(1),
        ]);
        out[id] = { done: done ?? 0, total: total ?? 0, certified: !!(certs?.length || certs2?.length), lastDay: last?.[0]?.day || null };
      }));
      setTraining(out);
    })();
  }, []);

  // Period numbers.
  useEffect(() => {
    if (!men) return;
    let cancelled = false;
    setPerf(null);
    (async () => {
      const S = period.start.toISOString(), E = period.end.toISOString();
      const out: Record<string, Perf> = {};
      await Promise.all(men.map(async (m) => {
        const [dials, { data: logged }, outs] = await Promise.all([
          fetchRows(() => db.from("nl_bdr_dial_log").select("dialed_at").eq("bdr_user_id", m.user_id).gte("dialed_at", S).lt("dialed_at", E).order("dialed_at"), 300000).catch(() => []),
          db.from("sales_rep_days_off").select("day").eq("user_id", m.user_id).eq("reason", WORKED).gte("day", isoDay(period.start)).lt("day", isoDay(period.end)),
          fetchRows(() => db.from("bdr_call_outcomes").select("outcome, logged_at").eq("bdr_user_id", m.user_id).gte("logged_at", S).lt("logged_at", E).order("logged_at"), 100000).catch(() => []),
        ]);
        const byDay = new Map<string, number[]>();
        dials.forEach((x: any) => { const t = new Date(x.dialed_at).getTime(); const k = isoDay(new Date(t)); byDay.set(k, [...(byDay.get(k) || []), t]); });
        const today = isoDay(new Date());
        const days = new Set<string>([...(logged || []).map((x: any) => x.day), ...byDay.keys()].filter((d) => d <= today));
        let hours = 0, activeHours = 0, quotaHit = 0;
        byDay.forEach((ts) => {
          hours += (Math.max(...ts) - Math.min(...ts)) / 3600_000;
          activeHours += new Set(ts.map((t) => Math.floor(t / 3600_000))).size;
          if (ts.length >= (m.daily_call_target || 250)) quotaHit++;
        });
        const oc = new Map<string, number>();
        outs.forEach((o: any) => oc.set(o.outcome || "—", (oc.get(o.outcome || "—") || 0) + 1));
        const r = cr ? computeCloseRates(cr, period, m.user_id) : null;
        const all = cr ? computeCloseRates(cr, periodAt("all"), m.user_id) : null;
        out[m.user_id] = {
          dials: dials.length, daysWorked: days.size, hours, activeHours, quotaHit, outcomes: outs.length,
          topOutcomes: Array.from(oc.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4),
          booked: r?.booked ?? 0, held: r?.held ?? 0, noShows: r ? r.showUp.den - r.showUp.num : 0, closed: r?.wins ?? 0,
          closeRate: r?.wonOfBooked.pct ?? null, showUp: r?.showUp.pct ?? null,
          allBooked: all?.booked ?? 0, allClosed: all?.wins ?? 0, allRate: all?.wonOfBooked.pct ?? null,
        };
      }));
      if (!cancelled) setPerf(out);
    })();
    return () => { cancelled = true; };
  }, [men, cr, period.start.getTime(), period.end.getTime(), live]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => (men || []).filter((m) => !q.trim() || m.full_name.toLowerCase().includes(q.trim().toLowerCase())), [men, q]);
  const team = useMemo(() => {
    const vals = Object.values(perf || {});
    const sum = (k: keyof Perf) => vals.reduce((a, v) => a + (v[k] as number), 0);
    return { dials: sum("dials"), days: sum("daysWorked"), hours: sum("hours"), hit: sum("quotaHit"), booked: sum("booked"), held: sum("held"), closed: sum("closed"), allBooked: sum("allBooked"), allClosed: sum("allClosed") };
  }, [perf]);
  const label = period.grain === "all" ? "All time" : period.label;

  const tile = (icon: any, name: string, value: string, sub?: string, tone?: "good" | "bad") => {
    const I = icon;
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-white/45 font-semibold"><I className="h-3.5 w-3.5" />{name}</p>
        <p className={`mt-1 text-xl font-bold tabular-nums ${tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-red-300" : "text-white"}`}>{value}</p>
        {sub && <p className="text-[10px] text-white/45 mt-0.5">{sub}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <NewLightHero title="Salesmen Performance" subtitle="Dials, hours, quota, meetings, closes and training — for any day, week, month, quarter, year or all time" />

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <PeriodBar value={period} onChange={setPeriod} />
        <label className="flex items-center gap-1.5 text-[11px] text-white/50">
          <CalendarDays className="h-3.5 w-3.5" /> Jump to
          <input type="date" onChange={(e) => { if (e.target.value && period.grain !== "all") setPeriod(periodAt(period.grain, new Date(`${e.target.value}T12:00:00`))); }}
            className="bg-white/5 border border-white/10 rounded-md px-2 py-1 text-xs text-white" />
        </label>
        <div className="relative ml-auto min-w-[200px]">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search salesman"
            className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-white/30" />
        </div>
      </div>

      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Team · {label}</p>
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
          {tile(PhoneCall, "Dials", perf ? team.dials.toLocaleString() : "…")}
          {tile(CalendarDays, "Days worked", perf ? String(team.days) : "…")}
          {tile(Clock, "Hours dialing", perf ? fmtH(team.hours) : "…")}
          {!getAccountScope() && tile(Target, "Quota days hit", perf ? String(team.hit) : "…")}
          {tile(Video, "Booked", perf ? String(team.booked) : "…")}
          {tile(Video, "Held", perf ? String(team.held) : "…")}
          {tile(Trophy, "Closed", perf ? String(team.closed) : "…")}
          {tile(Trophy, "All time", perf ? `${team.allBooked} booked · ${team.allClosed} closed` : "…")}
        </div>
      </section>

      {!men ? <div className="py-16 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>
        : shown.length === 0 ? <p className="text-sm text-white/45 text-center py-10">No salesmen match.</p>
        : shown.map((m) => {
          const p = perf?.[m.user_id];
          const t = training[m.user_id];
          const goal = m.daily_call_target || 250;
          return (
            <div key={m.user_id} className="rounded-2xl border border-white/10 bg-white/[0.03]">
              <div className="p-4 flex flex-wrap items-center gap-3 border-b border-white/10">
                <Avatar name={m.full_name} url={m.avatar_url ? urls[m.avatar_url] : null} size={36} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{m.full_name}</p>
                  <p className="text-[11px] text-white/45">{m.job_title || "Salesman"}{getAccountScope() ? "" : ` · quota ${goal} dials a day`}</p>
                </div>
                <button type="button" onClick={() => setOpen(m)} className="ml-auto px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white">
                  Day by day & calls by hour
                </button>
              </div>
              {!p ? <div className="py-8 grid place-items-center"><Loader2 className="h-4 w-4 animate-spin text-white/40" /></div> : (
                <div className="p-4 space-y-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1.5">Dialing · {label}</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
                      {tile(PhoneCall, "Dials", p.dials.toLocaleString(), p.daysWorked ? `${Math.round(p.dials / p.daysWorked)} a day worked` : undefined)}
                      {tile(CalendarDays, "Days worked", String(p.daysWorked), "a day with a dial")}
                      {tile(Clock, "Hours dialing", fmtH(p.hours), "first → last dial, each day")}
                      {tile(Clock, "Dials per hour", p.activeHours ? String(Math.round(p.dials / p.activeHours)) : "—", `${p.activeHours} hour${p.activeHours === 1 ? "" : "s"} with dials`)}
                      {!getAccountScope() && tile(Target, "Quota days hit", `${p.quotaHit} / ${p.daysWorked}`, `${goal}+ dials in a day`, p.daysWorked ? (p.quotaHit === p.daysWorked ? "good" : p.quotaHit === 0 ? "bad" : undefined) : undefined)}
                      {tile(Award, "Call outcomes", String(p.outcomes), p.topOutcomes.length ? p.topOutcomes.map(([o, n]) => `${o} ${n}`).join(" · ") : "none logged")}
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1.5">Meetings & closes · {label}</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
                      {tile(Video, "Booked", String(p.booked), "first meeting booked")}
                      {tile(Video, "Held", String(p.held), `show-up ${pct(p.showUp)}`)}
                      {tile(Video, "No-shows", String(p.noShows), undefined, p.noShows ? "bad" : undefined)}
                      {tile(Trophy, "Closed", String(p.closed), "paid + signed", p.closed ? "good" : undefined)}
                      {tile(Trophy, "Close rate", pct(p.closeRate), "of leads booked in this period")}
                      {tile(Trophy, "All time", `${p.allBooked} booked · ${p.allClosed} closed`, `close rate ${pct(p.allRate)}`)}
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1.5">Training guide</p>
                    {!t ? <p className="text-xs text-white/40">Loading…</p> : (
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex-1 min-w-[220px]">
                          <div className="flex justify-between text-[11px] text-white/60 mb-1">
                            <span className="flex items-center gap-1"><GraduationCap className="h-3.5 w-3.5" /> {t.done} of {t.total} chapters</span>
                            <span>{t.total ? Math.round((t.done / t.total) * 100) : 0}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full rounded-full bg-[hsl(197,100%,55%)]" style={{ width: `${t.total ? Math.min(100, (t.done / t.total) * 100) : 0}%` }} />
                          </div>
                        </div>
                        <span className={`text-[11px] px-2 py-1 rounded-md font-semibold ${t.certified ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/55"}`}>
                          {t.certified ? "✓ Certified" : "Not certified yet"}
                        </span>
                        <span className="text-[11px] text-white/45">Last trained: {t.lastDay ? new Date(`${t.lastDay}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "never"}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

      {/* Moved here with Dialer Activity (Dec 10 2026): training + dialer data checks, run on demand. */}
      {!getAccountScope() && <SystemHealthPanel />}

      {open && (
        <SalesmanProfileDialog man={open} initial={period} photo={open.avatar_url ? urls[open.avatar_url] : null}
          onClose={() => setOpen(null)} onChanged={() => {}} />
      )}
    </div>
  );
}
