import { scopedText } from "@/lib/firmAdminNav";
import { ExampleRows } from "@/components/ui/ExampleRows";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Search, Snowflake, Flame, CalendarCheck, Trophy, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { STAGE_COLOR, fmtMoney } from "@/lib/pipelineRevenue";

/**
 * Admin Dashboard stage widgets (Dec 8 2026, Jordan + Niko).
 * Cold · Warm · Hot · Won, one widget each. Clicking a widget opens ONE shared table below;
 * clicking another widget swaps the data in that same table (no second table).
 *  - Cold: count + search.
 *  - Warm / Hot: period + search; who is attending, date, time, number of meetings, number of reschedules.
 *  - Won: period + search; company, close date, payment schedule, next payment countdown.
 * 10 rows per page with ‹ ›. Periods: today, week, month, quarter, year, all time.
 */

type Stage = "cold" | "warm" | "hot" | "won";
export type PeriodKey = "today" | "week" | "month" | "quarter" | "year" | "all";
export const PERIODS: { k: PeriodKey; l: string }[] = [
  { k: "today", l: "Today" }, { k: "week", l: "Week" }, { k: "month", l: "Month" },
  { k: "quarter", l: "Quarter" }, { k: "year", l: "Year" }, { k: "all", l: "All time" },
];
const TRACKED = ["discovery", "closing", "onboarding", "check_in"];
const PAGE = 10;
const db = supabase as any;

/** [start, end) of the current calendar period; null = all time. Weeks start Monday. */
export function periodBounds(p: PeriodKey, now = new Date()): [Date, Date] | null {
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  if (p === "today") return [d, new Date(d.getTime() + 86400_000)];
  if (p === "week") { const s = new Date(d); s.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const e = new Date(s); e.setDate(s.getDate() + 7); return [s, e]; }
  if (p === "month") return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 1)];
  if (p === "quarter") { const q = Math.floor(d.getMonth() / 3) * 3; return [new Date(d.getFullYear(), q, 1), new Date(d.getFullYear(), q + 3, 1)]; }
  if (p === "year") return [new Date(d.getFullYear(), 0, 1), new Date(d.getFullYear() + 1, 0, 1)];
  return null;
}

const META: Record<Stage, { label: string; icon: any; hint: string }> = {
  cold: { label: "Cold", icon: Snowflake, hint: "Not booked yet" },
  warm: { label: "Warm", icon: CalendarCheck, hint: "First meeting booked" },
  hot: { label: "Hot", icon: Flame, get hint() { return scopedText("Onboarding Prep (2) done, closing"); } },
  won: { label: "Won", icon: Trophy, hint: "Paid and signed" },
};

interface Lead { id: string; user_id: string | null; business_name: string | null; owner_name: string | null; city: string | null; state: string | null; crm_deal_id: string | null; updated_at: string }
interface MeetingRow { lead: Lead; attending: string; when: string | null; meetings: number; reschedules: number }
interface WonRow { lead: Lead; closedAt: string | null; schedule: string; nextCharge: string | null }

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

function countdown(iso: string | null, now: number) {
  if (!iso) return "—";
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "Due now";
  const d = Math.floor(ms / 86400_000), h = Math.floor((ms % 86400_000) / 3600_000), m = Math.floor((ms % 3600_000) / 60_000);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function scheduleText(d: any): string {
  if (!d) return "—";
  const money = (v: any) => (v == null ? null : fmtMoney(Number(v)));
  const parts: string[] = [];
  if (d.initial_fee != null) parts.push(`${money(d.initial_fee)} setup`);
  if (d.pricing_model === "commission" && d.commission_rate != null) parts.push(`${Number(d.commission_rate)}% commission`);
  else if (d.recurring_fee != null) parts.push(`${money(d.recurring_fee)}/${d.billing_cadence === "annual" ? "yr" : "mo"}`);
  if (d.payment_plan) parts.push(`payment plan${d.payment_plan_total != null ? ` (${money(d.payment_plan_total)})` : ""}`);
  return parts.join(" + ") || "—";
}

export default function StageWidgets({ repUserId, repNames, range, control, tick = 0 }: { repUserId?: string; repNames: Record<string, string>; range?: { start: Date; end: Date; label: string; grain?: string }; control?: ReactNode; tick?: number }) {
  const rangeKey = range ? `${range.start.getTime()}-${range.end.getTime()}` : "";
  const [counts, setCounts] = useState<Record<Stage, number | null>>({ cold: null, warm: null, hot: null, won: null });
  const [open, setOpen] = useState<Stage | null>(null);
  const [period, setPeriod] = useState<PeriodKey>("week");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [coldRows, setColdRows] = useState<Lead[]>([]);
  const [coldTotal, setColdTotal] = useState(0);
  const [meetRows, setMeetRows] = useState<MeetingRow[]>([]);
  const [wonRows, setWonRows] = useState<WonRow[]>([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);

  const leadsQ = useCallback((sel: string, opts?: any) => {
    let x = db.from("nl_bdr_leads").select(sel, opts).is("released_at", null);
    if (repUserId) x = x.eq("user_id", repUserId);
    return x;
  }, [repUserId]);

  // Widget counts: everyone currently in each stage.
  useEffect(() => {
    (async () => {
      const [c, w, h, wn] = await Promise.all((["cold", "warm", "hot", "won"] as Stage[]).map((st) => {
        const x = leadsQ("id", { count: "exact", head: true });
        return st === "cold" ? x.or("pipeline_stage.is.null,pipeline_stage.eq.cold") : x.eq("pipeline_stage", st);
      }));
      setCounts({ cold: c.count ?? 0, warm: w.count ?? 0, hot: h.count ?? 0, won: wn.count ?? 0 });
    })();
  }, [leadsQ, tick]);

  useEffect(() => { setPage(0); }, [open, period, q, repUserId, rangeKey]);

  // Table data for the open widget.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const term = q.trim().replace(/[%,()]/g, " ");
    const searchOr = term ? `business_name.ilike.%${term}%,owner_name.ilike.%${term}%,city.ilike.%${term}%` : null;
    const LEAD = "id, user_id, business_name, owner_name, city, state, crm_deal_id, updated_at";

    (async () => {
      if (open === "cold") {
        let x = leadsQ(LEAD, { count: "exact" }).or("pipeline_stage.is.null,pipeline_stage.eq.cold");
        if (searchOr) x = x.or(searchOr);
        const { data, count } = await x.order("updated_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
        if (!cancelled) { setColdRows(data || []); setColdTotal(count ?? 0); setLoading(false); }
        return;
      }

      let x = leadsQ(LEAD).eq("pipeline_stage", open);
      if (searchOr) x = x.or(searchOr);
      const { data: leads } = await x.order("updated_at", { ascending: false }).limit(1000);
      const ls: Lead[] = leads || [];
      const ids = ls.map((l) => l.id);
      // The Dashboard's period control wins over this widget's own period chips.
      const b: [Date, Date] | null = range ? (range.grain === "all" ? null : [range.start, range.end]) : periodBounds(period);

      if (open === "won") {
        const dealIds = ls.map((l) => l.crm_deal_id).filter(Boolean) as string[];
        const { data: deals } = dealIds.length
          ? await db.from("crm_deals").select("id, paid_signed_at, close_date, initial_fee, recurring_fee, billing_cadence, pricing_model, commission_rate, payment_plan, payment_plan_total, next_charge_at").in("id", dealIds)
          : { data: [] };
        const dm = new Map((deals || []).map((d: any) => [d.id, d]));
        const rows: WonRow[] = ls.map((l) => {
          const d: any = l.crm_deal_id ? dm.get(l.crm_deal_id) : null;
          return { lead: l, closedAt: d?.paid_signed_at || d?.close_date || null, schedule: scheduleText(d), nextCharge: d?.next_charge_at || null };
        }).filter((r) => !b || (r.closedAt && new Date(r.closedAt) >= b[0] && new Date(r.closedAt) < b[1]))
          .sort((a, z) => (z.closedAt || "").localeCompare(a.closedAt || ""));
        if (!cancelled) { setWonRows(rows); setLoading(false); }
        return;
      }

      // Warm / Hot: meetings per lead, attendees, reschedules.
      const [{ data: evts }, { data: att }] = ids.length ? await Promise.all([
        db.from("bdr_calendar_events").select("id, lead_id, starts_at, attendance, meeting_kind").in("lead_id", ids).in("meeting_kind", TRACKED).limit(5000),
        db.from("bdr_meeting_attendees").select("lead_id, event_id, name").in("lead_id", ids).limit(5000),
      ]) : [{ data: [] }, { data: [] }];
      const nowIso = new Date().toISOString();
      const rows: MeetingRow[] = [];
      for (const l of ls) {
        const ev = (evts || []).filter((e: any) => e.lead_id === l.id);
        const live = ev.filter((e: any) => !["rescheduled", "cancelled"].includes(e.attendance || ""));
        const inPeriod = b ? live.filter((e: any) => new Date(e.starts_at) >= b[0] && new Date(e.starts_at) < b[1]) : live;
        if (b && inPeriod.length === 0) continue;
        // Show the next upcoming meeting in the period, else the most recent one.
        const upcoming = inPeriod.filter((e: any) => e.starts_at >= nowIso).sort((a: any, z: any) => a.starts_at.localeCompare(z.starts_at));
        const past = inPeriod.filter((e: any) => e.starts_at < nowIso).sort((a: any, z: any) => z.starts_at.localeCompare(a.starts_at));
        const pick = upcoming[0] || past[0] || null;
        const names = new Set<string>();
        if (l.owner_name) names.add(l.owner_name);
        (att || []).filter((a: any) => a.lead_id === l.id && (!pick || a.event_id === pick.id)).forEach((a: any) => a.name && names.add(a.name));
        rows.push({
          lead: l,
          attending: Array.from(names).join(", ") || "—",
          when: pick?.starts_at || null,
          meetings: live.length,
          reschedules: ev.filter((e: any) => e.attendance === "rescheduled").length,
        });
      }
      rows.sort((a, z) => (a.when || "9").localeCompare(z.when || "9"));
      if (!cancelled) { setMeetRows(rows); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [open, period, q, page, leadsQ, rangeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = open === "cold" ? coldTotal : open === "won" ? wonRows.length : meetRows.length;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const slice = useMemo(() => {
    if (open === "won") return wonRows.slice(page * PAGE, page * PAGE + PAGE);
    if (open === "warm" || open === "hot") return meetRows.slice(page * PAGE, page * PAGE + PAGE);
    return coldRows;
  }, [open, page, wonRows, meetRows, coldRows]);

  const rep = (id: string | null) => (id && repNames[id]) || "—";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(["cold", "warm", "hot", "won"] as Stage[]).map((st) => {
          const M = META[st];
          const active = open === st;
          return (
            <button key={st} type="button" onClick={() => setOpen(active ? null : st)}
              className={`group relative text-left rounded-2xl p-4 border transition-all overflow-hidden ${active ? "bg-white/[0.07]" : "bg-white/[0.03] hover:bg-white/[0.05]"}`}
              style={{ borderColor: active ? STAGE_COLOR[st] : "hsla(0,0%,100%,.1)" }}>
              <div className="absolute inset-x-0 top-0 h-0.5" style={{ background: STAGE_COLOR[st], opacity: active ? 1 : 0.5 }} />
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold" style={{ color: STAGE_COLOR[st] }}>
                  <M.icon className="h-3.5 w-3.5" /> {M.label}
                </span>
                <span className="text-[10px] text-white/35">{active ? "Hide" : "Open"}</span>
              </div>
              <div className="text-3xl font-bold tabular-nums mt-2 text-white">{counts[st] == null ? "—" : counts[st]!.toLocaleString()}</div>
              <div className="text-[11px] text-white/45">{M.hint}</div>
            </button>
          );
        })}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="stage-table" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            className="rounded-2xl border bg-white/[0.03] overflow-hidden" style={{ borderColor: STAGE_COLOR[open] }}>
            <div className="p-3 sm:p-4 flex flex-wrap items-center gap-2 border-b border-white/10">
              <span className="text-sm font-semibold text-white mr-1" style={{ color: STAGE_COLOR[open] }}>{META[open].label} leads</span>
              {open !== "cold" && control}
              {open !== "cold" && range && !control && <span className="text-[11px] text-white/45">{range.grain === "all" ? "All time" : range.label}</span>}
              {open !== "cold" && !range && (
                <div className="inline-flex rounded-lg p-0.5 bg-white/[0.04] border border-white/10">
                  {PERIODS.map((p) => (
                    <button key={p.k} type="button" onClick={() => setPeriod(p.k)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${period === p.k ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`}>
                      {p.l}
                    </button>
                  ))}
                </div>
              )}
              <div className="relative flex-1 min-w-[180px]">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, owner or city"
                  className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-white/30" />
              </div>
              <button type="button" onClick={() => setOpen(null)} className="p-1.5 rounded-md text-white/45 hover:text-white" aria-label="Close table"><X className="h-4 w-4" /></button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-white/40">
                    <th className="px-4 py-2 font-semibold">Company</th>
                    {open === "cold" && <><th className="px-4 py-2 font-semibold">Owner</th><th className="px-4 py-2 font-semibold">City</th><th className="px-4 py-2 font-semibold">Salesman</th></>}
                    {(open === "warm" || open === "hot") && <><th className="px-4 py-2 font-semibold">Who is attending</th><th className="px-4 py-2 font-semibold">Date</th><th className="px-4 py-2 font-semibold">Time</th><th className="px-4 py-2 font-semibold text-right">Meetings</th><th className="px-4 py-2 font-semibold text-right">Reschedules</th></>}
                    {open === "won" && <><th className="px-4 py-2 font-semibold">Close date</th><th className="px-4 py-2 font-semibold">Payment schedule</th><th className="px-4 py-2 font-semibold text-right">Next payment</th></>}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-white/40">Loading…</td></tr>
                  ) : slice.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-4 text-center text-white/40">
                      {open === "cold" ? "No cold leads match." : <ExampleRows className="text-left" note={`No ${META[open].label.toLowerCase()} leads ${period === "all" ? "yet" : "in this period"}. They list like this:`} rows={[{ primary: "Summit Wealth Partners", secondary: "Dana Lee · Niko Dvortcsak", meta: open === "won" ? "Paid + signed Dec 5" : scopedText(open === "hot" ? "Onboarding Prep (2) done Dec 3" : "Discovery Meeting (1) booked Nov 26") }]} />}
                    </td></tr>
                  ) : open === "cold" ? (slice as Lead[]).map((l) => (
                    <tr key={l.id} className="border-t border-white/[0.06] hover:bg-white/[0.03]">
                      <td className="px-4 py-2 text-white">{l.business_name || "—"}</td>
                      <td className="px-4 py-2 text-white/70">{l.owner_name || "—"}</td>
                      <td className="px-4 py-2 text-white/70">{[l.city, l.state].filter(Boolean).join(", ") || "—"}</td>
                      <td className="px-4 py-2 text-white/70">{rep(l.user_id)}</td>
                    </tr>
                  )) : open === "won" ? (slice as WonRow[]).map((r) => (
                    <tr key={r.lead.id} className="border-t border-white/[0.06] hover:bg-white/[0.03]">
                      <td className="px-4 py-2 text-white">{r.lead.business_name || "—"}</td>
                      <td className="px-4 py-2 text-white/70">{r.closedAt ? fmtDate(r.closedAt) : "—"}</td>
                      <td className="px-4 py-2 text-white/70">{r.schedule}</td>
                      <td className="px-4 py-2 text-right tabular-nums font-semibold" style={{ color: STAGE_COLOR.won }}>
                        {countdown(r.nextCharge, now)}{r.nextCharge && <span className="block text-[10px] font-normal text-white/40">{fmtDate(r.nextCharge)}</span>}
                      </td>
                    </tr>
                  )) : (slice as MeetingRow[]).map((r) => (
                    <tr key={r.lead.id} className="border-t border-white/[0.06] hover:bg-white/[0.03]">
                      <td className="px-4 py-2 text-white">{r.lead.business_name || "—"}<span className="block text-[10px] text-white/40">{rep(r.lead.user_id)}</span></td>
                      <td className="px-4 py-2 text-white/70">{r.attending}</td>
                      <td className="px-4 py-2 text-white/70">{r.when ? fmtDate(r.when) : "—"}</td>
                      <td className="px-4 py-2 text-white/70">{r.when ? fmtTime(r.when) : "—"}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-white/80">{r.meetings}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-white/80">{r.reschedules}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/10 text-[11px] text-white/45">
              <span>{total.toLocaleString()} {total === 1 ? "lead" : "leads"}</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)}
                  className="p-1 rounded-md border border-white/10 disabled:opacity-30 hover:bg-white/10" aria-label="Previous 10"><ChevronLeft className="h-3.5 w-3.5" /></button>
                <span className="tabular-nums">{page + 1} / {pages}</span>
                <button type="button" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}
                  className="p-1 rounded-md border border-white/10 disabled:opacity-30 hover:bg-white/10" aria-label="Next 10"><ChevronRight className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
