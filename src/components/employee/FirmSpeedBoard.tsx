// Team speed board (Dec 23 2026, Niko · plan feature #10): per salesperson — time to first call on inbound leads,
// share called within 5 minutes, dials, contact rate, first meetings and untouched leads. Managers only.
// Maths: speedBoard in src/lib/firmDialerExtras.ts (tested).
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { speedBoard, fmtMinutes, type SbLead, type SbOutcome, type SbMeeting } from "@/lib/firmDialerExtras";
import { Gauge } from "lucide-react";

const db = supabase as any;
const RANGES = [{ k: 1, l: "Today" }, { k: 7, l: "7 days" }, { k: 30, l: "30 days" }];
const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);

export function FirmSpeedBoard({ clientId, goalMinutes = 5 }: { clientId: string; goalMinutes?: number }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<{ leads: SbLead[]; outcomes: SbOutcome[]; meetings: SbMeeting[]; names: Record<string, string> } | null>(null);
  const from = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (days - 1)); return d; }, [days]);
  useEffect(() => {
    setData(null);
    const f = from.toISOString();
    Promise.all([
      db.from("firm_nl_bdr_leads").select("id, user_id, created_at, received_at, lead_source, source_type, contact_basis, released_at").eq("client_id", clientId).gte("created_at", f).limit(20000),
      db.from("firm_bdr_call_outcomes").select("lead_id, bdr_user_id, outcome, logged_at").eq("client_id", clientId).gte("logged_at", f).limit(50000),
      db.from("firm_bdr_calendar_events").select("user_id, created_at, lead_id, reschedule_count, meeting_kind").eq("client_id", clientId).gte("created_at", f).limit(20000),
      db.from("firm_team_members").select("user_id, full_name").eq("client_id", clientId),
    ]).then(([l, o, m, t]: any[]) => setData({
      leads: l.data || [], outcomes: o.data || [], meetings: (m.data || []).filter((x: any) => !x.meeting_kind || x.meeting_kind === "discovery"),
      names: Object.fromEntries((t.data || []).filter((x: any) => x.user_id).map((x: any) => [x.user_id, x.full_name])),
    })).catch(() => setData({ leads: [], outcomes: [], meetings: [], names: {} }));
  }, [clientId, from]);
  const rows = useMemo(() => (data ? speedBoard(data.leads, data.outcomes, data.meetings, from, new Date(Date.now() + 60_000), goalMinutes) : []), [data, from, goalMinutes]);

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/60"><Gauge className="h-3.5 w-3.5 text-[hsl(197,100%,65%)]" /> Team speed</p>
        <div className="ml-auto flex gap-1">{RANGES.map((r) => <button key={r.k} onClick={() => setDays(r.k)} className={`rounded-md px-2 py-0.5 text-[11px] ${days === r.k ? "bg-white/15 text-white" : "text-white/55"}`}>{r.l}</button>)}</div>
      </div>
      {!data ? <p className="py-3 text-center text-xs text-white/45">Loading…</p> : rows.length === 0 ? <p className="py-3 text-center text-xs text-white/45">No leads or calls in this period yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-white/45">
              <th className="py-1 pr-2 font-medium">Salesperson</th><th className="px-2 font-medium">Leads</th><th className="px-2 font-medium">First call (median)</th><th className="px-2 font-medium">≤{goalMinutes} min</th>
              <th className="px-2 font-medium">Dials</th><th className="px-2 font-medium">Contact rate</th><th className="px-2 font-medium">Meetings</th><th className="px-2 font-medium">Untouched</th>
            </tr></thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rows.map((r) => (
                <tr key={r.userId} className="text-white/85">
                  <td className="py-1.5 pr-2">{data.names[r.userId] || "Teammate"}</td>
                  <td className="px-2 tabular-nums">{r.leads}<span className="text-white/40"> ({r.inbound} in)</span></td>
                  <td className={`px-2 tabular-nums ${r.medianFirstMin != null && r.medianFirstMin > goalMinutes ? "text-[hsl(38,95%,62%)]" : ""}`}>{fmtMinutes(r.medianFirstMin)}</td>
                  <td className="px-2 tabular-nums">{pct(r.within5)}</td>
                  <td className="px-2 tabular-nums">{r.dials}</td>
                  <td className="px-2 tabular-nums">{pct(r.contactRate)}</td>
                  <td className="px-2 tabular-nums">{r.meetings}</td>
                  <td className={`px-2 tabular-nums ${r.untouched ? "text-[hsl(0,85%,70%)]" : ""}`}>{r.untouched}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[10.5px] text-white/40">First call and ≤{goalMinutes} min count leads that asked to be contacted (forms, ads, vendors). Contact = any outcome other than no answer, voicemail or wrong number.</p>
        </div>
      )}
    </section>
  );
}
