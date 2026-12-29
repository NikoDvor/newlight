// "Get set up" checklist for a firm team member (Dec 28 2026, Niko · Day 3). Steps and what counts as done:
// onboardingSteps in src/lib/memberOnboarding.ts (tested). Hidden once everything is done, and never for NewLight staff.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { onboardingSteps, onboardingProgress, type MoStep } from "@/lib/memberOnboarding";
import { CheckCircle2, Circle } from "lucide-react";

const db = supabase as any;

export function FirmMyOnboarding() {
  const scope = getAccountScope();
  const { user, isAdmin } = useWorkspace() as any;
  const [steps, setSteps] = useState<MoStep[] | null>(null);
  useEffect(() => {
    if (!scope?.clientId || !user?.id || isAdmin) return;
    const c = scope.clientId, u = user.id;
    Promise.all([
      db.from("firm_team_members").select("phone, meeting_room_url, sells, position").eq("client_id", c).eq("user_id", u).maybeSingle(),
      db.rpc("my_calendar_link"),
      db.from("firm_bdr_calendars").select("availability").eq("client_id", c).eq("user_id", u).limit(1).maybeSingle(),
      db.from("firm_compliance_settings").select("dialer_settings").eq("client_id", c).maybeSingle(),
      db.from("firm_practice_sessions").select("id", { count: "exact", head: true }).eq("client_id", c).eq("user_id", u),
      db.from("firm_bdr_call_outcomes").select("id", { count: "exact", head: true }).eq("client_id", c).eq("bdr_user_id", u),
    ]).then(([m, link, cal, cfg, pr, oc]: any[]) => {
      const me = m.data; if (!me) return;
      const l = Array.isArray(link.data) ? link.data[0] : link.data;
      const av = cal.data?.availability || {};
      const sells = me.sells === true || /sales|rep|agent|producer|broker|advisor|recruiter/i.test(me.position || "");
      setSteps(onboardingSteps({
        phone: me.phone, meetingRoom: me.meeting_room_url, sells,
        calendarLinked: !!(l?.has_feed || l?.busy_url), hoursSet: Object.keys(av).some((k) => !k.startsWith("_")),
        practiceOn: cfg.data?.dialer_settings?.practice_bot === true, practiced: (pr.count || 0) > 0, calls: oc.count || 0,
      }));
    }).catch(() => {});
  }, [scope?.clientId, user?.id, isAdmin]);
  if (!steps) return null;
  const p = onboardingProgress(steps);
  if (p.complete) return null;
  return (
    <section className="mb-4 rounded-xl border border-[hsl(197,100%,50%)]/25 bg-[hsl(197,100%,50%)]/[0.05] p-3">
      <div className="mb-2 flex items-center gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Get set up</p>
        <span className="text-[11px] text-white/50">{p.done} of {p.total} done</span>
        <div className="ml-auto h-1.5 w-28 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-[hsl(197,100%,55%)]" style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
      </div>
      <ul className="space-y-1.5">{steps.map((s) => (
        <li key={s.k} className="flex items-start gap-2 text-[12px]">
          {s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-white/30" />}
          <div className={s.done ? "text-white/45 line-through" : "text-white/85"}>
            {s.to && !s.done ? <Link to={s.to} className="font-medium underline-offset-2 hover:underline">{s.label}</Link> : <span className="font-medium">{s.label}</span>}
            {!s.done && <p className="text-[11px] text-white/45">{s.how}</p>}
          </div>
        </li>))}</ul>
    </section>
  );
}
