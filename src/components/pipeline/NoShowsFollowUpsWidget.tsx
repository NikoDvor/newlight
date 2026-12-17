import { ExampleRows } from "@/components/ui/ExampleRows";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, PhoneCall, UserX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PERIODS, periodBounds, type PeriodKey } from "@/components/pipeline/StageWidgets";
import { TRACKED, overdueEvents } from "@/lib/salesBoard";

/**
 * Admin Dashboard: No-Shows and Follow-Ups (Dec 8 2026, Jordan + Niko). One widget, two tabs.
 *
 * No-Shows = official (tracked) meetings only:
 *  - real no-shows logged by the salesman (outcome attendance "no_show"), and
 *  - Expired: meetings whose day ended with no outcome logged (Option B: flagged at 2h, expired at end of day).
 *  Status: Rescheduled (a later meeting is booked) · Ghosted (72h passed with no new meeting; the existing
 *  sweep already moved the lead back to Cold) · Rebook (still open).
 * Follow-Ups = "call me back" requests only (nl_bdr_leads.callback_at; cleared when the salesman calls back).
 *  A call-back still open after its time = Expired.
 * The existing 72h unattended rule and 24h "Expired — No Onboarding Prep (2)" rule are unchanged.
 */
const db = supabase as any;
const PAGE = 10;
const GHOST_MS = 72 * 3600_000;
const fmt = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

type Tab = "noshow" | "followup";
interface NoShowRow { key: string; company: string; rep: string | null; at: string; kind: "no_show" | "expired"; status: "Rescheduled" | "Ghosted" | "Rebook"; next?: string }
interface FollowRow { id: string; company: string; rep: string | null; at: string; expired: boolean }

function endOfDay(iso: string) { const d = new Date(iso); d.setHours(23, 59, 59, 999); return d.getTime(); }

export default function NoShowsFollowUpsWidget({ repUserId, repNames, range, control, tick = 0 }: { repUserId?: string; repNames: Record<string, string>; range?: { start: Date; end: Date; label: string; grain?: string }; control?: ReactNode; tick?: number }) {
  const rangeKey = range ? `${range.start.getTime()}-${range.end.getTime()}` : "";
  const [tab, setTab] = useState<Tab>("noshow");
  const [period, setPeriod] = useState<PeriodKey>("week");
  const [page, setPage] = useState(0);
  const [noShows, setNoShows] = useState<NoShowRow[] | null>(null);
  const [follows, setFollows] = useState<FollowRow[] | null>(null);

  useEffect(() => { setPage(0); }, [tab, period, repUserId, rangeKey]);

  useEffect(() => {
    let cancelled = false;
    // The Dashboard's period control wins over this widget's own chips.
    const b: [Date, Date] | null = range ? (range.grain === "all" ? null : [range.start, range.end]) : periodBounds(period);
    const since = b ? b[0].toISOString() : new Date(Date.now() - 365 * 86400_000).toISOString();
    const until = b ? b[1].toISOString() : new Date(Date.now() + 365 * 86400_000).toISOString();

    (async () => {
      if (tab === "followup") {
        setFollows(null);
        let q = db.from("nl_bdr_leads").select("id, business_name, user_id, callback_at").is("released_at", null).not("callback_at", "is", null)
          .neq("pipeline_stage", "won").gte("callback_at", since).lt("callback_at", until).order("callback_at").limit(1000);
        if (repUserId) q = q.eq("user_id", repUserId);
        const { data } = await q;
        const now = Date.now();
        const rows: FollowRow[] = (data || []).map((l: any) => ({
          id: l.id, company: l.business_name || "—", rep: l.user_id, at: l.callback_at, expired: new Date(l.callback_at).getTime() < now,
        }));
        rows.sort((a, z) => Number(z.expired) - Number(a.expired) || a.at.localeCompare(z.at));
        if (!cancelled) setFollows(rows);
        return;
      }

      setNoShows(null);
      const now = Date.now();
      // 1) Logged no-shows.
      let oq = db.from("bdr_meeting_outcomes").select("event_id, lead_id, rep_user_id, logged_at, meeting_kind")
        .eq("attendance", "no_show").in("meeting_kind", TRACKED).gte("logged_at", since).lt("logged_at", until).limit(1000);
      if (repUserId) oq = oq.eq("rep_user_id", repUserId);
      // 2) Meetings in the period, to find expired ones (day over, no outcome).
      let eq = db.from("bdr_calendar_events").select("id, lead_id, user_id, starts_at, ends_at").in("meeting_kind", TRACKED)
        .not("lead_id", "is", null).gte("starts_at", since).lt("starts_at", new Date(Math.min(Date.parse(until), now)).toISOString())
        .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled,no_show)").limit(2000);
      if (repUserId) eq = eq.eq("user_id", repUserId);
      const [{ data: outs }, { data: evs }] = await Promise.all([oq, eq]);
      const overdue = await overdueEvents(evs || []);
      const expired = overdue.filter((e: any) => endOfDay(e.starts_at) < now);

      const noShowEventIds = (outs || []).map((o: any) => o.event_id);
      const { data: nsEvents } = noShowEventIds.length
        ? await db.from("bdr_calendar_events").select("id, starts_at").in("id", noShowEventIds) : { data: [] };
      const nsStart = new Map((nsEvents || []).map((e: any) => [e.id, e.starts_at]));

      const leadIds = Array.from(new Set([...(outs || []).map((o: any) => o.lead_id), ...expired.map((e: any) => e.lead_id)].filter(Boolean)));
      const [{ data: leads }, { data: later }] = leadIds.length ? await Promise.all([
        db.from("nl_bdr_leads").select("id, business_name, user_id, unattended_since, pipeline_stage").in("id", leadIds),
        db.from("bdr_calendar_events").select("lead_id, starts_at").in("lead_id", leadIds).in("meeting_kind", TRACKED)
          .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").limit(5000),
      ]) : [{ data: [] }, { data: [] }];
      const lm = new Map((leads || []).map((l: any) => [l.id, l]));
      const nextAfter = (leadId: string, at: string) =>
        (later || []).filter((e: any) => e.lead_id === leadId && e.starts_at > at).sort((a: any, z: any) => a.starts_at.localeCompare(z.starts_at))[0]?.starts_at;

      const rows: NoShowRow[] = [];
      for (const o of outs || []) {
        const at = (nsStart.get(o.event_id) as string) || o.logged_at;
        const l: any = lm.get(o.lead_id);
        const nx = nextAfter(o.lead_id, at);
        const ghost = !nx && !l?.unattended_since && now - new Date(o.logged_at).getTime() >= GHOST_MS;
        rows.push({ key: `ns-${o.event_id}`, company: l?.business_name || "—", rep: o.rep_user_id, at, kind: "no_show", status: nx ? "Rescheduled" : ghost ? "Ghosted" : "Rebook", next: nx });
      }
      for (const e of expired) {
        const l: any = lm.get(e.lead_id);
        const nx = nextAfter(e.lead_id, e.starts_at);
        rows.push({ key: `ex-${e.id}`, company: l?.business_name || "—", rep: e.user_id, at: e.starts_at, kind: "expired", status: nx ? "Rescheduled" : "Rebook", next: nx });
      }
      rows.sort((a, z) => z.at.localeCompare(a.at));
      if (!cancelled) setNoShows(rows);
    })();
    return () => { cancelled = true; };
  }, [tab, period, repUserId, rangeKey, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const list: any[] | null = tab === "noshow" ? noShows : follows;
  const pages = Math.max(1, Math.ceil((list?.length || 0) / PAGE));
  const slice = useMemo(() => (list || []).slice(page * PAGE, page * PAGE + PAGE), [list, page]);
  const name = (id: string | null) => (id && repNames[id]) || "—";
  const badge = (s: string) => s === "Rescheduled" ? "bg-emerald-500/15 text-emerald-300" : s === "Ghosted" ? "bg-white/10 text-white/55" : "bg-amber-500/15 text-amber-300";

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03]">
      <div className="p-4 pb-3 flex flex-wrap items-center gap-2 border-b border-white/10">
        <div className="inline-flex rounded-lg p-0.5 bg-white/[0.04] border border-white/10">
          <button type="button" onClick={() => setTab("noshow")} className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 ${tab === "noshow" ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`}><UserX className="h-3.5 w-3.5" /> No-Shows</button>
          <button type="button" onClick={() => setTab("followup")} className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 ${tab === "followup" ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`}><PhoneCall className="h-3.5 w-3.5" /> Follow-Ups</button>
        </div>
        {control && <div className="ml-auto">{control}</div>}
        {range && !control && <span className="ml-auto text-[11px] text-white/45">{range.grain === "all" ? "All time" : range.label}</span>}
        {!range && <div className="inline-flex rounded-lg p-0.5 bg-white/[0.04] border border-white/10 ml-auto">
          {PERIODS.map((p) => (
            <button key={p.k} type="button" onClick={() => setPeriod(p.k)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${period === p.k ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`}>{p.l}</button>
          ))}
        </div>}
      </div>
      <p className="px-4 pt-2 text-[10px] text-white/40">
        {tab === "noshow"
          ? "Official meetings only: no-shows the salesman logged, plus meetings with no outcome by the end of their day (Expired)."
          : "\"Call me back\" requests only. Still open after their time = Expired."}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-white/40">
              <th className="px-4 py-2 font-semibold">Company</th>
              <th className="px-4 py-2 font-semibold">Salesman</th>
              <th className="px-4 py-2 font-semibold">{tab === "noshow" ? "Meeting" : "Call back at"}</th>
              <th className="px-4 py-2 font-semibold">{tab === "noshow" ? "What happened" : "Status"}</th>
              {tab === "noshow" && <th className="px-4 py-2 font-semibold">Now</th>}
            </tr>
          </thead>
          <tbody>
            {list === null ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-white/40">Loading…</td></tr>
            ) : slice.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-white/40">{tab === "noshow" ? <ExampleRows note="No no-shows or expired meetings in this period. They show like this:" rows={[{ primary: "Harbor Financial · Discovery", secondary: "Niko Dvortcsak · no-show logged", meta: "Rebook" }, { primary: "Summit Wealth · Closing", secondary: "No outcome by end of day", meta: "Expired" }]} /> : <ExampleRows note="No follow-ups in this period. They show like this:" rows={[{ primary: "Summit Wealth Partners · Callback", secondary: "Niko Dvortcsak · set after a discovery", meta: "Tomorrow 9:00 AM" }]} />}</td></tr>
            ) : tab === "noshow" ? (slice as NoShowRow[]).map((r) => (
              <tr key={r.key} className="border-t border-white/[0.06]">
                <td className="px-4 py-2 text-white">{r.company}</td>
                <td className="px-4 py-2 text-white/70">{name(r.rep)}</td>
                <td className="px-4 py-2 text-white/70 tabular-nums">{fmt(r.at)}</td>
                <td className="px-4 py-2">{r.kind === "no_show"
                  ? <span className="text-white/80">Didn't show up</span>
                  : <span className="text-red-300">Expired — no outcome logged</span>}</td>
                <td className="px-4 py-2">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${badge(r.status)}`}>
                    {r.status === "Rescheduled" && r.next ? `Rescheduled · ${fmt(r.next)}` : r.status === "Ghosted" ? "Ghosted (back to Cold)" : "Rebook"}
                  </span>
                </td>
              </tr>
            )) : (slice as FollowRow[]).map((r) => (
              <tr key={r.id} className="border-t border-white/[0.06]">
                <td className="px-4 py-2 text-white">{r.company}</td>
                <td className="px-4 py-2 text-white/70">{name(r.rep)}</td>
                <td className="px-4 py-2 text-white/70 tabular-nums">{fmt(r.at)}</td>
                <td className="px-4 py-2"><span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${r.expired ? "bg-red-500/15 text-red-300" : "bg-white/10 text-white/60"}`}>{r.expired ? "Expired" : "Upcoming"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/10 text-[11px] text-white/45">
        <span>{(list?.length || 0).toLocaleString()} {tab === "noshow" ? "meetings" : "follow-ups"}</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="p-1 rounded-md border border-white/10 disabled:opacity-30 hover:bg-white/10" aria-label="Previous 10"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <span className="tabular-nums">{page + 1} / {pages}</span>
          <button type="button" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} className="p-1 rounded-md border border-white/10 disabled:opacity-30 hover:bg-white/10" aria-label="Next 10"><ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>
    </div>
  );
}
