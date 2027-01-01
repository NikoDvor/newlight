import LeadDossier from "@/components/leadorg/LeadDossier";
import StartRoleButton from "@/components/firm/StartRoleButton";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, ExternalLink, Facebook, Phone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { addLeadNote } from "@/lib/leadNotes";
import { DEFAULT_FACEBOOK_DM } from "@/lib/recruiterSettings";
import { careerTimeline, facebookSearchUrl, fillDm, laneLine, signalDetail, type SignalDetail } from "@/lib/signalDetail";
import { estFee, feeMissing, urgency, type FeeTerms } from "@/lib/recruiterDialer";
import { RecruiterFeesDialog, UrgencyExplain, FeeExplain } from "@/components/firm/RecruiterFees";
import { openLinkedIn } from "@/lib/linkedinPopup";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { getAccountScope } from "@/lib/accountScope";
import { NotesTimeline } from "./NotesTimeline";

/**
 * One click on a lead in the Dialer (Dec 23 2026, Niko): why they're here, how to reach them, every AI and manual
 * note, and "Open full history" to the full profile in Lead Organization.
 */
export interface QuickLead { id: string; business_name: string | null; owner_name?: string | null; phone?: string | null; owner_direct_phone?: string | null; city?: string | null; state?: string | null; why_now?: string | null; signal_tier?: string | null; signal_closed_reason?: string | null;
  signal_lane?: string | null; signal_pool_id?: string | null; search_id?: string | null }

export function LeadQuickSheet({ lead, onClose }: { lead: QuickLead | null; onClose: () => void }) {
  const navigate = useNavigate();
  const full = () => { if (!lead) return; onClose(); navigate(`${getAccountScope() ? "/firm/my/lead-organization" : "/employee/lead-organization"}?lead=${lead.id}`); };
  const phone = lead?.owner_direct_phone || lead?.phone || null;
  // Recruiter signal leads: firm facts, every decision maker, and (candidates) the Facebook message helper.
  const [sd, setSd] = useState<SignalDetail | null>(null);
  const [dm, setDm] = useState<{ template: string; sender: string; role: string | null } | null>(null);
  // Dec 29 2026: why the urgency score is what it is, and how the fee estimate is worked out (and editable).
  const [rec, setRec] = useState<{ clientId: string; last: string | null; fees: FeeTerms | null } | null>(null);
  const [feesOpen, setFeesOpen] = useState(false);
  useEffect(() => {
    setSd(null); setDm(null); setRec(null);
    if (!lead?.signal_pool_id) return;
    const db = supabase as any;
    (async () => {
      const { data } = await db.from("firm_lead_pool").select("data, client_id, last_signal_at").eq("id", lead.signal_pool_id).maybeSingle();
      setSd(signalDetail(data?.data));
      if (data?.client_id) {
        const { data: rs } = await db.from("firm_recruiter_settings").select("addons").eq("client_id", data.client_id).maybeSingle();
        setRec({ clientId: data.client_id, last: data.last_signal_at || null, fees: (rs?.addons?.fees as FeeTerms) || null });
      }
      if (lead.signal_lane === "candidate" && data?.client_id) {
        const [s, me, q] = await Promise.all([
          db.from("firm_recruiter_settings").select("addons").eq("client_id", data.client_id).maybeSingle(),
          supabase.auth.getUser(),
          lead.search_id ? db.from("firm_searches").select("title").eq("id", lead.search_id).maybeSingle() : Promise.resolve({ data: null }),
        ]);
        const meta = me.data.user?.user_metadata || {};
        setDm({ template: s.data?.addons?.facebook_dm || DEFAULT_FACEBOOK_DM, sender: String(meta.full_name || meta.name || "").split(" ")[0], role: q.data?.title || null });
      }
    })();
  }, [lead?.id, lead?.signal_pool_id, lead?.signal_lane, lead?.search_id]);
  const area = [lead?.city, lead?.state].filter(Boolean).join(", ");
  const dmText = lead && dm ? fillDm(dm.template, { first_name: (lead.business_name || "").split(" ")[0], sender: dm.sender, role: dm.role, area, current_firm: sd?.currentFirm }) : "";
  return (
    <>
    {rec && <RecruiterFeesDialog open={feesOpen} onClose={() => setFeesOpen(false)} initial={rec.fees} clientId={rec.clientId} onSaved={(f) => setRec({ ...rec, fees: f })} />}
    <Sheet open={!!lead} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto border-white/10 bg-[hsl(215,45%,9%)] text-white sm:max-w-md">
        {lead && <div className="space-y-4">
          <div>
            <SheetTitle className="text-white">{lead.business_name || "Lead"}</SheetTitle>
            <p className="text-[12px] text-white/55">{[lead.owner_name, [lead.city, lead.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
            {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/85"><Phone className="h-3.5 w-3.5" />{phone}</a>}
          </div>
          <StartRoleButton leadId={lead.id} firmName={lead.business_name} />
          {lead.why_now && <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Why now{lead.signal_tier ? ` · tier ${lead.signal_tier}` : ""}</h3>
            {lead.why_now.split("\n").map((l, i) => <p key={i} className={`text-[12.5px] ${i ? "text-white/55" : "text-white/85"}`}>{l}</p>)}
            {lead.signal_closed_reason && <p className="mt-1 text-[12px] text-amber-200">Signal closed: {lead.signal_closed_reason}. You decide whether to keep working it.</p>}
          </section>}
          {rec && (() => {
            const u = urgency(lead, sd, rec.last), fee = estFee(lead, sd, rec.fees);
            return <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Urgency {u.score}/100 · how it's worked out</h3>
              <UrgencyExplain score={u.score} parts={u.parts} />
              <h3 className="mb-1 mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Estimated fee · how it's worked out</h3>
              <FeeExplain fee={fee} missing={feeMissing(lead, sd, rec.fees)} />
              <button type="button" onClick={() => setFeesOpen(true)} className="mt-2 text-[11px] font-semibold text-[hsl(211,96%,72%)] hover:underline">Your fees (change what you charge)</button>
            </section>;
          })()}
          {sd && (sd.firm || sd.contacts.length > 0) && <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">{lead.signal_lane === "candidate" ? "Advisor" : "Firm & decision makers"}</h3>
            {laneLine(lead.signal_lane, sd) && <p className="text-[12.5px] text-[hsl(211,96%,74%)]">{laneLine(lead.signal_lane, sd)}</p>}
            {sd.firm && <p className="mt-1 text-[12px] text-white/65">{[sd.firm.aum ? `AUM $${(sd.firm.aum / 1e6).toFixed(0)}M` : null, sd.firm.aum_growth_1y_pct != null ? `${sd.firm.aum_growth_1y_pct}% 1 yr` : null,
              sd.firm.aum_growth_3y_pct != null ? `${sd.firm.aum_growth_3y_pct}% 3 yr` : null, sd.firm.employees != null ? `${sd.firm.employees} employees` : null, sd.firm.total_reps != null ? `${sd.firm.total_reps} advisors` : null,
              sd.firm.advisory_clients != null ? `${sd.firm.advisory_clients} clients` : null, sd.firm.custodians?.length ? `Custodian: ${sd.firm.custodians.join(", ")}` : null, sd.firm.ownership || null].filter(Boolean).join(" · ")}</p>}
            <div className="mt-2 space-y-2">{sd.contacts.map((c) => (
              <div key={c.full_name} className="text-[12px]">
                <p className="font-semibold text-white">{c.full_name}{c.is_owner ? " · Owner" : ""}{c.title ? <span className="font-normal text-white/55"> · {c.title}</span> : null}</p>
                <p className="text-white/55">{[c.mobile_phone ? `Mobile ${c.mobile_phone}` : null, c.office_phone ? `Office ${c.office_phone}` : null, c.email].filter(Boolean).join(" · ")}</p>
                <p className="text-white/45">{[c.years_experience ? `${c.years_experience} yrs` : null, c.designations?.join(", "), c.licenses?.join(", "), c.prior_firm ? `prior: ${c.prior_firm}` : null].filter(Boolean).join(" · ")}</p>
                <button type="button" onClick={() => openLinkedIn(c.linkedin_url, c.full_name, lead.signal_lane === "candidate" ? sd.currentFirm : lead.business_name)} className="text-[11px] font-semibold text-[hsl(211,96%,68%)] hover:underline">{c.linkedin_url ? "Open LinkedIn" : "Find on LinkedIn"} ↗</button>
              </div>
            ))}</div>
          </section>}
          {lead.signal_lane === "candidate" && sd && careerTimeline(sd).length > 0 && <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Career</h3>
            <ol className="relative ml-1.5 space-y-2.5 border-l border-white/15 pl-4">{careerTimeline(sd).map((c, i) => (
              <li key={c.firm + i} className="relative text-[12px]">
                <span className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ${c.current ? "bg-[hsl(211,96%,60%)]" : "bg-white/30"}`} />
                <p className="font-semibold text-white">{c.firm}{c.current ? <span className="ml-1.5 text-[10px] font-bold text-[hsl(211,96%,70%)]">NOW</span> : null}</p>
                {(c.title || c.when) && <p className="text-white/55">{[c.title, c.when].filter(Boolean).join(" · ")}</p>}
              </li>
            ))}</ol>
          </section>}
          {lead.signal_lane === "candidate" && dm && <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Facebook message</h3>
            <p className="text-[11px] text-white/45">Facebook doesn't allow automated messages, so you send it: find them, paste, send, then tap "DM sent".</p>
            <p className="mt-2 rounded-lg border border-white/10 bg-black/20 p-2 text-[12.5px] text-white/85">{dmText}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a href={facebookSearchUrl(lead.business_name || "", area)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/85"><Facebook className="h-3.5 w-3.5" />Find on Facebook</a>
              <button onClick={() => { navigator.clipboard?.writeText(dmText); toast.success("Message copied"); }} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/85"><Copy className="h-3.5 w-3.5" />Copy message</button>
              <button onClick={async () => { const { error } = await addLeadNote({ leadId: lead.id, body: `Facebook DM sent: ${dmText}` }); if (error) toast.error(error.message); else toast.success("Logged on the notes timeline"); }}
                className="rounded-lg bg-[hsl(211,96%,56%)] px-2.5 py-1 text-xs font-semibold text-white">DM sent</button>
            </div>
          </section>}
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Notes</h3>
            <NotesTimeline leadId={lead.id} compact />
          </section>
          <LeadDossier leadId={lead.id} sections="forms" />
          <button onClick={full} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[hsl(211,96%,56%)] px-3 py-2 text-sm font-semibold text-white"><ExternalLink className="h-4 w-4" />Open full history</button>
        </div>}
      </SheetContent>
    </Sheet>
    </>
  );
}
