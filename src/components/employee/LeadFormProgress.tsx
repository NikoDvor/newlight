// A lead's forms at a glance (Dec 17 2026), on its lead pages: Discovery Meeting (1) → Onboarding Prep (2) →
// Pay & Sign (3), plus Activation Meeting (4) for admins. Done, skipped (with the reason on hover), open or locked,
// and a button into the forms wizard for this lead. Rules: src/lib/formProgress.ts.
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Lock, SkipForward } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { formProgress, nextForm, type FormStep } from "@/lib/formProgress";

const db = supabase as any;

export async function loadLeadProgress(leadId: string): Promise<FormStep[] | null> {
  const { data: l } = await db.from("nl_bdr_leads").select("id, crm_deal_id, skipped_discovery").eq("id", leadId).maybeSingle();
  if (!l) return null;
  const [{ data: ev }, { data: mk }, { data: d }] = await Promise.all([
    db.from("bdr_calendar_events").select("starts_at, attendance").eq("lead_id", leadId).eq("meeting_kind", "discovery").order("starts_at", { ascending: true }).limit(20),
    db.from("nl_lead_form_marks").select("form, status, reason, created_at").eq("lead_id", leadId),
    l.crm_deal_id ? db.from("crm_deals").select("close_prep_completed_at, paid_signed_at, pay_sign_status, fully_activated_at").eq("id", l.crm_deal_id).maybeSingle() : { data: null },
  ]);
  return formProgress({
    discoveryAt: ((ev || []) as any[]).find((e) => !["cancelled", "canceled", "rescheduled"].includes(e.attendance || ""))?.starts_at || null,
    skippedDiscovery: l.skipped_discovery, prepAt: d?.close_prep_completed_at || null,
    paidSignedAt: d?.paid_signed_at || (d?.pay_sign_status === "paid_signed" ? d?.close_prep_completed_at : null) || null,
    activatedAt: d?.fully_activated_at || null, marks: mk || [],
  });
}

export default function LeadFormProgress({ leadId, className = "" }: { leadId: string; className?: string }) {
  const navigate = useNavigate();
  const admin = useLocation().pathname.startsWith("/admin");
  const [steps, setSteps] = useState<FormStep[] | null>(null);
  useEffect(() => { let on = true; loadLeadProgress(leadId).then((s) => on && setSteps(s)).catch(() => on && setSteps(null)); return () => { on = false; }; }, [leadId]);
  if (getAccountScope() || !steps) return null; // firm accounts don't use NewLight's forms
  const shown = steps.slice(0, admin ? 4 : 3);
  const nx = nextForm(shown);
  return (
    <div className={`rounded-xl border border-white/10 bg-white/[0.03] p-2.5 ${className}`}>
      <div className="flex items-center gap-1">
        {shown.map((s, i) => (
          <div key={s.n} className="flex min-w-0 flex-1 items-center gap-1" title={`${s.name}: ${s.state === "skipped" ? `skipped${s.reason ? ` — ${s.reason}` : ""}` : s.how}${s.at ? ` · ${new Date(s.at).toLocaleDateString()}` : ""}`}>
            <span className={`flex min-w-0 flex-1 items-center gap-1 rounded-lg px-1.5 py-1 text-[10.5px] font-semibold ${s.state === "done" ? "bg-emerald-400/15 text-emerald-200" : s.state === "skipped" ? "bg-amber-400/15 text-amber-200" : s.state === "open" ? "bg-sky-400/15 text-sky-100" : "text-white/35"}`}>
              {s.state === "done" ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : s.state === "skipped" ? <SkipForward className="h-3 w-3 shrink-0" /> : s.state === "locked" ? <Lock className="h-3 w-3 shrink-0" /> : <span className="shrink-0">{s.n}</span>}
              <span className="truncate">{s.name.replace(/ \(\d\)$/, "")}</span>
            </span>
            {i < shown.length - 1 && <span className="h-px w-1.5 shrink-0 bg-white/15" />}
          </div>
        ))}
      </div>
      <button onClick={() => navigate(`${admin ? "/admin" : "/employee"}/forms-wizard/${leadId}`)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:underline">
        {nx ? `Open forms · next: ${shown[nx - 1].name}` : "Open forms"}<ArrowRight className="h-3 w-3" />
      </button>
    </div>
  );
}
