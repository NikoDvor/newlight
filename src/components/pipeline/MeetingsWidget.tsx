import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Admin Dashboard meetings widget (Dec 8 2026): Today / Week / Month, ‹ › moves to the
 * previous or next day, week or month. Every tracked meeting (discovery, closing,
 * onboarding, check-in) that wasn't rescheduled or cancelled, with its outcome state.
 */
type Span = "day" | "week" | "month";
const TRACKED = ["discovery", "closing", "onboarding", "check_in"];
const KIND: Record<string, string> = { discovery: "Discovery", closing: "Closing", onboarding: "Onboarding", check_in: "Check-in" };
const db = supabase as any;

function bounds(span: Span, offset: number): [Date, Date] {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (span === "day") { const s = new Date(d); s.setDate(d.getDate() + offset); const e = new Date(s); e.setDate(s.getDate() + 1); return [s, e]; }
  if (span === "week") { const s = new Date(d); s.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7); const e = new Date(s); e.setDate(s.getDate() + 7); return [s, e]; }
  return [new Date(d.getFullYear(), d.getMonth() + offset, 1), new Date(d.getFullYear(), d.getMonth() + offset + 1, 1)];
}

function label(span: Span, offset: number, [s, e]: [Date, Date]) {
  if (span === "day") return offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : offset === -1 ? "Yesterday" : s.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  if (span === "week") {
    if (offset === 0) return "This week";
    const last = new Date(e.getTime() - 86400_000);
    return `${s.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${last.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  }
  return offset === 0 ? "This month" : s.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

interface Row { id: string; starts_at: string; meeting_kind: string; user_id: string | null; lead_id: string; company: string; state: "upcoming" | "logged" | "overdue"; result?: string }

/** range: the Dashboard's period control drives this widget (its own Today/Week/Month is hidden). */
export default function MeetingsWidget({ repUserId, repNames, range, control }: { repUserId?: string; repNames: Record<string, string>; range?: { start: Date; end: Date; label: string; grain?: string }; control?: ReactNode }) {
  const [span, setSpan] = useState<Span>("day");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Row[] | null>(null);
  const b = useMemo<[Date, Date]>(() => (range ? [range.start, range.end] : bounds(span, offset)), [span, offset, range?.start.getTime(), range?.end.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setOffset(0); }, [span]);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    (async () => {
      let x = db.from("bdr_calendar_events").select("id, starts_at, meeting_kind, user_id, lead_id")
        .in("meeting_kind", TRACKED).not("lead_id", "is", null)
        .gte("starts_at", b[0].toISOString()).lt("starts_at", b[1].toISOString())
        .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)")
        .order("starts_at", { ascending: true }).limit(500);
      if (repUserId) x = x.eq("user_id", repUserId);
      const { data: evts } = await x;
      const ev = evts || [];
      const leadIds = Array.from(new Set(ev.map((e: any) => e.lead_id)));
      const evIds = ev.map((e: any) => e.id);
      const [{ data: leads }, { data: outs }] = await Promise.all([
        leadIds.length ? db.from("nl_bdr_leads").select("id, business_name").in("id", leadIds) : { data: [] },
        evIds.length ? db.from("bdr_meeting_outcomes").select("event_id, result").in("event_id", evIds) : { data: [] },
      ]);
      const ln = new Map((leads || []).map((l: any) => [l.id, l.business_name]));
      const om = new Map((outs || []).map((o: any) => [o.event_id, o.result]));
      const nowIso = new Date().toISOString();
      const out: Row[] = ev.map((e: any) => ({
        id: e.id, starts_at: e.starts_at, meeting_kind: e.meeting_kind, user_id: e.user_id, lead_id: e.lead_id,
        company: (ln.get(e.lead_id) as string) || "—",
        state: om.has(e.id) ? "logged" : e.starts_at > nowIso ? "upcoming" : "overdue",
        result: om.get(e.id) as string | undefined,
      }));
      if (!cancelled) setRows(out);
    })();
    return () => { cancelled = true; };
  }, [b, repUserId]);

  const multiDay = range ? range.grain !== "day" : span !== "day";

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col">
      <div className="p-4 pb-3 flex flex-wrap items-center gap-2 border-b border-white/10">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(199,90%,62%)]">
          <Video className="h-3.5 w-3.5" /> Meetings
        </span>
        {control && <div className="ml-auto">{control}</div>}
        {!range && <div className="inline-flex rounded-lg p-0.5 bg-white/[0.04] border border-white/10 ml-auto">
          {(["day", "week", "month"] as Span[]).map((s) => (
            <button key={s} type="button" onClick={() => setSpan(s)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${span === s ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`}>
              {s === "day" ? "Today" : s === "week" ? "Week" : "Month"}
            </button>
          ))}
        </div>}
      </div>
      {range ? (control ? <div className="px-4 py-1.5 text-right text-[11px] text-white/40">{rows ? rows.length : "…"} meetings</div> :
        <div className="px-4 py-2 text-center text-xs font-semibold text-white">{range.grain === "all" ? "All time" : range.label}<span className="text-white/40 font-normal"> · {rows ? rows.length : "…"}</span></div>
      ) : <div className="px-4 py-2 flex items-center justify-between">
        <button type="button" onClick={() => setOffset((o) => o - 1)} className="p-1 rounded-md border border-white/10 hover:bg-white/10" aria-label="Previous"><ChevronLeft className="h-3.5 w-3.5 text-white/70" /></button>
        <span className="text-xs font-semibold text-white">{label(span, offset, b)}<span className="text-white/40 font-normal"> · {rows ? rows.length : "…"}</span></span>
        <button type="button" onClick={() => setOffset((o) => o + 1)} className="p-1 rounded-md border border-white/10 hover:bg-white/10" aria-label="Next"><ChevronRight className="h-3.5 w-3.5 text-white/70" /></button>
      </div>}
      <div className="flex-1 overflow-y-auto max-h-[340px] px-2 pb-2">
        {rows === null ? (
          <p className="text-center text-xs text-white/40 py-8">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-center text-xs text-white/40 py-3">No meetings.</p>
        ) : rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-white/[0.04]">
            <div className="w-16 shrink-0 text-right">
              {multiDay && <div className="text-[10px] text-white/40">{new Date(r.starts_at).toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</div>}
              <div className="text-xs font-semibold tabular-nums text-white">{new Date(r.starts_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-white truncate">{r.company}</div>
              <div className="text-[10px] text-white/45 truncate">{KIND[r.meeting_kind] || r.meeting_kind} · {(r.user_id && repNames[r.user_id]) || "—"}</div>
            </div>
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${
              r.state === "overdue" ? "bg-red-500/15 text-red-300" : r.state === "logged" ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/60"}`}>
              {r.state === "overdue" ? "Outcome due" : r.state === "logged" ? (r.result ? r.result[0].toUpperCase() + r.result.slice(1) : "Logged") : "Upcoming"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
