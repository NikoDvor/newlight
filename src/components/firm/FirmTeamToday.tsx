// Team daily board (Dec 28 2026, Niko · Day 3): managers see what each person did today — signed in, calls,
// conversations, meetings booked / held / no-shows, callbacks overdue, new leads not called — and who needs a nudge.
// Maths: teamDay in src/lib/teamDay.ts (tested). Firm dashboard, managers only.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useFirmSession } from "@/lib/firmTeam";
import { teamDay, teamTotals, dayBounds, type TdRow } from "@/lib/teamDay";
import { Users } from "lucide-react";

const db = supabase as any;
const t = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—");

export function FirmTeamToday() {
  const scope = getAccountScope();
  const { canManageTeam } = useFirmSession();
  const [rows, setRows] = useState<TdRow[] | null>(null);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";
  const { start, end } = useMemo(() => dayBounds(tz), [tz]);
  useEffect(() => {
    if (!scope?.clientId || !canManageTeam) return;
    const c = scope.clientId, s = start.toISOString(), e = end.toISOString();
    const load = () => Promise.all([
      db.from("firm_team_members").select("user_id, full_name, email, status, title, sells, position").eq("client_id", c),
      db.from("firm_bdr_call_outcomes").select("bdr_user_id, outcome, logged_at").eq("client_id", c).gte("logged_at", s).lt("logged_at", e).limit(20000),
      db.from("firm_bdr_calendar_events").select("user_id, starts_at, created_at, attendance, reschedule_count").eq("client_id", c).or(`and(starts_at.gte.${s},starts_at.lt.${e}),and(created_at.gte.${s},created_at.lt.${e})`).limit(5000),
      db.from("firm_nl_bdr_leads").select("user_id, callback_at, created_at, called, released_at, pipeline_stage").eq("client_id", c).is("released_at", null).or(`callback_at.lt.${e},created_at.gte.${s}`).limit(20000),
      db.from("firm_login_log").select("user_id, signed_in_at").eq("client_id", c).gte("signed_in_at", s).limit(2000),
    ]).then(([m, o, ev, l, lg]: any[]) => setRows(teamDay({ members: m.data || [], outcomes: o.data || [], meetings: ev.data || [], leads: l.data || [], logins: lg.data || [], start, end })))
      .catch(() => setRows([]));
    load();
    const id = setInterval(load, 120000);
    return () => clearInterval(id);
  }, [scope?.clientId, canManageTeam, start, end]);
  if (!scope?.clientId || !canManageTeam) return null;
  const tot = rows ? teamTotals(rows) : null;
  return (
    <section className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/60"><Users className="h-3.5 w-3.5 text-[hsl(197,100%,65%)]" /> Team today</p>
        {tot && <p className="ml-auto text-[11px] text-white/50">{tot.dials} calls · {tot.contacts} conversations · {tot.booked} booked · {tot.held} held{tot.noShows ? ` · ${tot.noShows} no-show` : ""}</p>}
      </div>
      {!rows ? <p className="py-3 text-center text-xs text-white/45">Loading…</p> : rows.length === 0 ? <p className="py-3 text-center text-xs text-white/45">No active team members yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40">
              <th className="py-1 pr-2">Person</th><th className="px-2">In</th><th className="px-2 text-right">Calls</th><th className="px-2 text-right">Talked</th><th className="px-2 text-right">Booked</th><th className="px-2 text-right">Held</th><th className="px-2 text-right">Callbacks</th><th className="pl-2">Needs a nudge</th>
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.userId} className="border-t border-white/5 text-white/80">
                <td className="py-1.5 pr-2"><span className="font-medium text-white">{r.name}</span>{r.title && <span className="ml-1 text-white/40">{r.title}</span>}</td>
                <td className="px-2 text-white/60">{t(r.signedIn)}</td>
                <td className="px-2 text-right">{r.dials}</td><td className="px-2 text-right">{r.contacts}</td>
                <td className="px-2 text-right">{r.booked}</td><td className="px-2 text-right">{r.held}{r.noShows ? <span className="text-rose-300"> · {r.noShows} no-show</span> : null}</td>
                <td className="px-2 text-right">{r.callbacksDue}{r.callbacksMissed ? <span className="text-amber-300"> ({r.callbacksMissed} late)</span> : null}</td>
                <td className="pl-2 text-[11px] text-amber-200/90">{r.flags.join(" · ") || <span className="text-emerald-300/70">On track</span>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
