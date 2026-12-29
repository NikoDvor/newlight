// "Who looks after us" (Dec 26 2026): the firm's contact on the marketing team and its next check-in, from
// firm_team_contact (migration 0106). Name only; nothing that names NewLight.
import { useEffect, useState } from "react";
import { CalendarClock, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function TeamContact({ clientId, compact = false }: { clientId: string; compact?: boolean }) {
  const [c, setC] = useState<{ name: string | null; next_checkin: string | null } | null>(null);
  useEffect(() => { (supabase as any).rpc("firm_team_contact", { p_client_id: clientId }).then(({ data }: any) => setC(data || null), () => {}); }, [clientId]);
  if (!c || (!c.name && !c.next_checkin)) return null;
  const when = c.next_checkin ? new Date(c.next_checkin).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/60 ${compact ? "" : "rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2"}`}>
      {c.name && <span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" />Your marketing team contact: <span className="font-semibold text-white/85">{c.name}</span></span>}
      {when && <span className="inline-flex items-center gap-1"><CalendarClock className="h-3 w-3" />Next check-in {when}</span>}
    </div>
  );
}
