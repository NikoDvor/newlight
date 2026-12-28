// Firm home (Dec 28 2026, Niko · Day 4): the four things an owner or manager checks first, on the firm dashboard —
// waiting for your approval, meetings today, new leads this week, and the next check-in with their marketing team.
// Every tile links to the page that acts on it. Read-only counts from the firm's own rows.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useFirmSession } from "@/lib/firmTeam";
import { dayBounds } from "@/lib/teamDay";
import { ClipboardCheck, CalendarDays, UserPlus, MessagesSquare } from "lucide-react";

const db = supabase as any;

export function FirmHomeStrip() {
  const scope = getAccountScope();
  const { canManageTeam } = useFirmSession();
  const [v, setV] = useState<{ approvals: number; today: number; leads: number; checkin: string | null } | null>(null);
  useEffect(() => {
    if (!scope?.clientId || !canManageTeam) return;
    const c = scope.clientId;
    const { start, end } = dayBounds(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles");
    const week = new Date(Date.now() - 7 * 86400000).toISOString();
    Promise.all([
      db.from("firm_marketing_approvals").select("id", { count: "exact", head: true }).eq("client_id", c).eq("status", "in_review").eq("archived", false),
      db.from("firm_bdr_calendar_events").select("id", { count: "exact", head: true }).eq("client_id", c).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()).not("attendance", "in", "(rescheduled,cancelled)"),
      db.from("firm_nl_bdr_leads").select("id", { count: "exact", head: true }).eq("client_id", c).gte("created_at", week),
      db.rpc("firm_team_contact", { p_client_id: c }),
    ]).then(([a, m, l, t]: any[]) => {
      const tc = Array.isArray(t.data) ? t.data[0] : t.data;
      setV({ approvals: a.count || 0, today: m.count || 0, leads: l.count || 0, checkin: tc?.next_checkin || null });
    }).catch(() => setV({ approvals: 0, today: 0, leads: 0, checkin: null }));
  }, [scope?.clientId, canManageTeam]);
  if (!scope?.clientId || !canManageTeam || !v) return null;
  const when = v.checkin ? new Date(v.checkin).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Not booked yet";
  const tiles = [
    { to: "/firm/compliance/approvals", icon: ClipboardCheck, label: "Waiting for your approval", value: String(v.approvals), hot: v.approvals > 0 },
    { to: "/firm/my/calendar", icon: CalendarDays, label: "Meetings today", value: String(v.today), hot: false },
    { to: "/firm/sales-pipeline", icon: UserPlus, label: "New leads this week", value: String(v.leads), hot: false },
    { to: "/firm/growth", icon: MessagesSquare, label: "Next check-in", value: when, hot: false },
  ];
  return (
    <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
      {tiles.map((t) => (
        <Link key={t.label} to={t.to} className={`rounded-xl border p-3 transition-colors hover:bg-white/[0.06] ${t.hot ? "border-amber-400/40 bg-amber-400/[0.06]" : "border-white/10 bg-white/[0.03]"}`}>
          <t.icon className={`h-4 w-4 ${t.hot ? "text-amber-300" : "text-[hsl(197,100%,65%)]"}`} />
          <p className="mt-2 text-lg font-bold leading-tight text-white">{t.value}</p>
          <p className="text-[11px] text-white/50">{t.label}</p>
        </Link>
      ))}
    </div>
  );
}
