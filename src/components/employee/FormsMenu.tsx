import { useNavigate } from "react-router-dom";
import { ChevronDown, ClipboardList, Copy, ExternalLink, FileSignature, Settings2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";

export interface FormsLead { id: string; business_name?: string | null; owner_name?: string | null; phone?: string | null; email?: string | null }

/** Opens Form 1 (the rep's booking page) in a new tab, filled in with the lead's details when a lead is given. */
export function openForm1(bookingUrl: string, lead?: FormsLead | null) {
  if (!bookingUrl) { toast({ title: "No booking link yet", description: "Set one up under My Calendar → Settings." }); return; }
  let url = bookingUrl;
  if (lead) {
    // Handed over through this browser's storage (same site), so no client details end up in the link.
    const key = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    try {
      localStorage.setItem(`nl_form1_prefill_${key}`, JSON.stringify({
        at: Date.now(), name: lead.owner_name || "", business: lead.business_name || "", phone: lead.phone || "", email: lead.email || "",
      }));
      url += (url.includes("?") ? "&" : "?") + `pf=${key}`;
    } catch { /* storage blocked: open the empty form */ }
  }
  window.open(url, "_blank", "noopener");
}

/**
 * Small "Forms" button with a dropdown: Form 1 (booking) and Form 2 (Close Prep).
 * With a lead: Form 1 opens filled in for that lead and Form 2 opens that lead's Close Prep.
 * Without a lead (calendar header): Form 1 open / copy, and the booking-link settings.
 */
export default function FormsMenu({ bookingUrl, lead, onManage, align = "end", className = "" }: {
  bookingUrl: string; lead?: FormsLead | null; onManage?: () => void; align?: "start" | "end"; className?: string;
}) {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" onClick={(e) => e.stopPropagation()}
          className={`inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2.5 text-[11px] font-semibold text-white/80 transition hover:bg-white/[0.09] hover:text-white ${className}`}>
          <ClipboardList className="h-3.5 w-3.5" /> Forms <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="min-w-[210px]" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuLabel className="text-[11px] text-muted-foreground">{lead?.business_name || "Forms"}</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => openForm1(bookingUrl, lead)} disabled={!bookingUrl}>
          <ExternalLink className="mr-2 h-4 w-4" /> Form 1 · Book discovery
        </DropdownMenuItem>
        {!lead && (
          <DropdownMenuItem disabled={!bookingUrl} onClick={async () => {
            try { await navigator.clipboard.writeText(bookingUrl); toast({ title: "Form 1 link copied" }); }
            catch { toast({ title: "Couldn't copy", variant: "destructive" }); }
          }}>
            <Copy className="mr-2 h-4 w-4" /> Copy Form 1 link
          </DropdownMenuItem>
        )}
        {lead && (
          <DropdownMenuItem onClick={() => navigate(`/employee/close-prep/${lead.id}`)}>
            <FileSignature className="mr-2 h-4 w-4" /> Form 2 · Close Prep
          </DropdownMenuItem>
        )}
        {onManage && (<>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onManage}><Settings2 className="mr-2 h-4 w-4" /> Manage booking links</DropdownMenuItem>
        </>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
