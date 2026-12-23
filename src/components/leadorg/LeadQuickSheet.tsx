import { useNavigate } from "react-router-dom";
import { ExternalLink, Phone } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { getAccountScope } from "@/lib/accountScope";
import { NotesTimeline } from "./NotesTimeline";

/**
 * One click on a lead in the Dialer (Dec 23 2026, Niko): why they're here, how to reach them, every AI and manual
 * note, and "Open full history" to the full profile in Lead Organization.
 */
export interface QuickLead { id: string; business_name: string | null; owner_name?: string | null; phone?: string | null; owner_direct_phone?: string | null; city?: string | null; state?: string | null; why_now?: string | null; signal_tier?: string | null; signal_closed_reason?: string | null }

export function LeadQuickSheet({ lead, onClose }: { lead: QuickLead | null; onClose: () => void }) {
  const navigate = useNavigate();
  const full = () => { if (!lead) return; onClose(); navigate(`${getAccountScope() ? "/firm/my/lead-organization" : "/employee/lead-organization"}?lead=${lead.id}`); };
  const phone = lead?.owner_direct_phone || lead?.phone || null;
  return (
    <Sheet open={!!lead} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto border-white/10 bg-[hsl(215,45%,9%)] text-white sm:max-w-md">
        {lead && <div className="space-y-4">
          <div>
            <SheetTitle className="text-white">{lead.business_name || "Lead"}</SheetTitle>
            <p className="text-[12px] text-white/55">{[lead.owner_name, [lead.city, lead.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
            {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/85"><Phone className="h-3.5 w-3.5" />{phone}</a>}
          </div>
          {lead.why_now && <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Why now{lead.signal_tier ? ` · tier ${lead.signal_tier}` : ""}</h3>
            {lead.why_now.split("\n").map((l, i) => <p key={i} className={`text-[12.5px] ${i ? "text-white/55" : "text-white/85"}`}>{l}</p>)}
            {lead.signal_closed_reason && <p className="mt-1 text-[12px] text-amber-200">Signal closed: {lead.signal_closed_reason}. You decide whether to keep working it.</p>}
          </section>}
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Notes</h3>
            <NotesTimeline leadId={lead.id} compact />
          </section>
          <button onClick={full} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[hsl(211,96%,56%)] px-3 py-2 text-sm font-semibold text-white"><ExternalLink className="h-4 w-4" />Open full history</button>
        </div>}
      </SheetContent>
    </Sheet>
  );
}
