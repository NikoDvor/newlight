// Hiring firms / Candidates / Both on a recruiter's Statistics and AI Insights (Dec 30 2026, Niko).
// Rules in src/lib/recruiterSide.ts; the firm-scoped client applies them while this is mounted.
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { setLeadSide, setLeadSideActive, setLeadSideIds, useLeadSide, type LeadSide } from "@/lib/recruiterSide";

const db = supabase as any;
const LABEL: Record<LeadSide, string> = { both: "Both", firm: "Hiring firms", candidate: "Candidates" };

// Dec 31 2026 (Niko): also on the lead pages (Lead Organization, My Leads, Team Lead Organization, Dialer) with the
// label "Show"; one choice, remembered across every page in this tab.
export function RecruiterSideScope({ children, label = "Numbers for" }: { children: ReactNode; label?: string }) {
  const side = useLeadSide();
  const [ready, setReady] = useState(side === "both");
  useEffect(() => { setLeadSideActive(true); return () => setLeadSideActive(false); }, []);
  // Lead pages filter only the lead rows themselves (each lead's calls and notes belong to it anyway), so leads
  // claimed mid-session keep their history and nothing is preloaded.
  const leadsOnly = label !== "Numbers for";
  useEffect(() => {
    if (side === "both" || leadsOnly) { setLeadSideIds(null); setReady(true); return; }
    setReady(false);
    let stop = false;
    (async () => {
      const leads = new Set<string>(), deals = new Set<string>();
      for (let f = 0; f < 50000; f += 1000) {
        const { data } = await db.from("nl_bdr_leads").select("id, crm_deal_id").order("id").range(f, f + 999);
        for (const r of data || []) { leads.add(r.id); if (r.crm_deal_id) deals.add(r.crm_deal_id); }
        if (!data || data.length < 1000) break;
      }
      if (!stop) { setLeadSideIds({ leads, deals }); setReady(true); }
    })().catch(() => { if (!stop) { setLeadSideIds({ leads: new Set(), deals: new Set() }); setReady(true); } });
    return () => { stop = true; };
  }, [side, leadsOnly]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/45">{label}</span>
        <div className="flex rounded-lg border border-white/15 p-0.5 text-xs">
          {(["firm", "candidate", "both"] as LeadSide[]).map((k) => (
            <button key={k} onClick={() => setLeadSide(k)} className={`rounded-md px-2.5 py-1 ${side === k ? "bg-white/15 text-white" : "text-white/55 hover:text-white"}`}>{LABEL[k]}</button>
          ))}
        </div>
        {side !== "both" && <span className="text-[11px] text-white/40">{label === "Numbers for" ? `Leads, meetings, calls and wins of ${LABEL[side].toLowerCase()} only.` : `Only ${LABEL[side].toLowerCase()} on this page.`}</span>}
      </div>
      {ready ? <div key={side}>{children}</div> : <p className="text-sm text-white/50">Loading…</p>}
    </>
  );
}
