import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarPlus, ChevronDown, ClipboardCheck, ClipboardList, Copy, ExternalLink, Mail, ScrollText, Settings2, Users } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ensureBdrCalendar } from "@/lib/bdrCalendar";
import { fetchEligible, type Kind, type LeadRow } from "@/components/employee/FormLeadPicker";
import { getAccountScope } from "@/lib/accountScope";
import { runFirmStep } from "@/components/employee/FirmLeadSteps";

export interface FormsLead { id: string; business_name?: string | null; owner_name?: string | null; phone?: string | null; email?: string | null; crm_deal_id?: string | null }

/* The rep's booking slug, looked up once per page (the Dialer shows this menu on every row). */
let slugP: Promise<string | null> | null = null;
let slugFor = "";
function useBookingSlug() {
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => {
    const key = getAccountScope()?.clientId || "nl"; // firm and NewLight calendars differ
    if (slugFor !== key) { slugP = null; slugFor = key; }
    slugP ||= ensureBdrCalendar().then((c) => c?.booking_slug || (getAccountScope() ? (c as any)?.id : null) || null).catch(() => { slugP = null; return null; });
    let on = true;
    slugP.then((s) => { if (on) setSlug(s); });
    return () => { on = false; };
  }, []);
  return slug;
}

/** Opens Discovery Meeting (1) (the rep's booking page) in a new tab, filled in with the lead's details when a lead is given. */
export function openForm1(bookingUrl: string, lead?: FormsLead | null) {
  if (!bookingUrl) { toast({ title: "No booking link yet", description: "Set one up under My Calendar → Settings." }); return; }
  let url = bookingUrl;
  if (lead && (lead.owner_name || lead.business_name || lead.phone || lead.email)) {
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

const copy = async (url: string, what: string) => {
  if (!url) return;
  try { await navigator.clipboard.writeText(url); toast({ title: `${what} link copied` }); }
  catch { toast({ title: "Couldn't copy", variant: "destructive" }); }
};

/**
 * Small "Forms" button with a dropdown of the four forms:
 *   Discovery Meeting (1) (booking link) · Onboarding Prep (2) · Pay & Sign (3) · Meeting link (any extra meeting).
 * With a lead, each opens for that lead; without one (calendar header), Onboarding Prep (2) and 3 ask which lead.
 */
export default function FormsMenu({ lead, onManage, align = "end", className = "" }: {
  lead?: FormsLead | null; onManage?: () => void; align?: "start" | "end"; className?: string; bookingUrl?: string;
}) {
  const navigate = useNavigate();
  const slug = useBookingSlug();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const firm = !!getAccountScope();
  // Firm accounts have one booking page (/meet/<slug>) and no Onboarding Prep / Pay & Sign.
  const form1Url = slug ? (firm ? `${origin}/meet/${slug}` : `${origin}/sales/book/${slug}`) : "";
  const meetUrl = slug ? (firm ? `${origin}/meet/${slug}` : `${origin}/sales/meet/${slug}`) : "";
  const firmStep = (step: "forward" | "won") => async () => {
    if (!lead) return;
    try { await runFirmStep(step, lead as any); } catch (e: any) { toast({ title: "Couldn't save", description: e?.message, variant: "destructive" }); }
  };
  const [picker, setPicker] = useState<{ kind: Kind; rows: LeadRow[] } | null>(null);
  // Dec 30 2026 (Niko): the firm's own forms (Job intake, New client setup…) to open, copy or send from the calendar.
  const [firmForms, setFirmForms] = useState<{ id: string; title: string; slug: string }[]>([]);
  useEffect(() => {
    if (!firm) return;
    (supabase as any).from("firm_forms").select("id, title, slug, kind").eq("active", true).neq("kind", "booking")
      .then(({ data }: any) => setFirmForms((data || []).map((f: any) => ({ id: f.id, title: f.title, slug: f.slug }))), () => {});
  }, [firm]);
  const formUrl = (f: { slug: string }) => `${origin}/f/${f.slug}`;
  const sendForm = (f: { title: string; slug: string }) => {
    const to = lead?.email || "";
    const hi = lead?.owner_name ? `Hi ${String(lead.owner_name).split(" ")[0]},` : "Hi,";
    const body = `${hi}\n\nHere's the ${f.title} form. It takes a few minutes:\n${formUrl(f)}\n\nThanks!`;
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(f.title)}&body=${encodeURIComponent(body)}`;
  };

  const pick = async (kind: Kind) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    try {
      const rows = await fetchEligible(user.id, kind);
      if (!rows.length) toast({ title: kind === "close-prep" ? "No leads yet" : "No deals ready yet — complete Onboarding Prep (2) first." });
      else setPicker({ kind, rows });
    } catch (e: any) { toast({ title: "Couldn't load leads", description: e?.message, variant: "destructive" }); }
  };
  const openForm3 = async () => {
    if (!lead) return pick("pay-sign");
    let deal = lead.crm_deal_id ?? null;
    if (!deal) { // not loaded on this screen (or really none yet) — check
      const { data } = await (supabase as any).from("nl_bdr_leads").select("crm_deal_id").eq("id", lead.id).maybeSingle();
      deal = data?.crm_deal_id ?? null;
    }
    if (!deal) { toast({ title: "Pay & Sign opens after Onboarding Prep (2)", description: "Fill in Onboarding Prep for this lead first." }); return; }
    navigate(`/employee/pay-sign/${deal}`);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" onClick={(e) => e.stopPropagation()}
            className={`inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2.5 text-[11px] font-semibold text-white/80 transition hover:bg-white/[0.09] hover:text-white ${className}`}>
            <ClipboardList className="h-3.5 w-3.5" /> Forms <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} className="min-w-[240px]" onClick={(e) => e.stopPropagation()}>
          {lead?.business_name && <DropdownMenuLabel className="truncate text-[11px] text-muted-foreground">{lead.business_name}</DropdownMenuLabel>}
          {!firm && (
            <>
              {/* Dec 17 2026: the forms wizard — one form or several at once, with this lead's progress and skips. */}
              <DropdownMenuItem onClick={() => navigate(lead ? `/employee/forms-wizard/${lead.id}` : "/employee/forms-wizard")} className="font-semibold">
                <ClipboardCheck className="mr-2 h-4 w-4" /> Forms wizard (1–3)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onClick={() => openForm1(form1Url, lead)} disabled={!form1Url}>
            <Users className="mr-2 h-4 w-4" /> {firm ? "Booking page" : "Discovery Meeting (1)"}
          </DropdownMenuItem>
          {firm ? (lead && <>
            <DropdownMenuItem onClick={firmStep("forward")}><ClipboardCheck className="mr-2 h-4 w-4" /> Moved forward</DropdownMenuItem>
            <DropdownMenuItem onClick={firmStep("won")}><ScrollText className="mr-2 h-4 w-4" /> Mark won</DropdownMenuItem>
          </>) : <>
          <DropdownMenuItem onClick={() => (lead ? navigate(`/employee/close-prep/${lead.id}`) : pick("close-prep"))}>
            <ClipboardCheck className="mr-2 h-4 w-4" /> Onboarding Prep (2)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={openForm3}>
            <ScrollText className="mr-2 h-4 w-4" /> Pay &amp; Sign (3)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => meetUrl && window.open(meetUrl, "_blank", "noopener")} disabled={!meetUrl}>
            <CalendarPlus className="mr-2 h-4 w-4" /> Meeting link (extra meeting)
          </DropdownMenuItem>
          </>}
          {firm && firmForms.length > 0 && <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[11px] text-muted-foreground">Your forms</DropdownMenuLabel>
            {firmForms.map((f) => (
              <div key={f.id} className="px-2 py-1">
                <p className="text-xs font-semibold">{f.title}</p>
                <div className="mt-1 flex gap-1">
                  <DropdownMenuItem className="h-7 flex-1 justify-center rounded border px-1 text-[11px]" onClick={() => sendForm(f)}><Mail className="mr-1 h-3 w-3" /> Email it</DropdownMenuItem>
                  <DropdownMenuItem className="h-7 flex-1 justify-center rounded border px-1 text-[11px]" onClick={() => copy(formUrl(f), f.title)}><Copy className="mr-1 h-3 w-3" /> Copy</DropdownMenuItem>
                  <DropdownMenuItem className="h-7 flex-1 justify-center rounded border px-1 text-[11px]" onClick={() => window.open(formUrl(f), "_blank", "noopener")}><ExternalLink className="mr-1 h-3 w-3" /> Open</DropdownMenuItem>
                </div>
              </div>
            ))}
          </>}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => copy(form1Url, firm ? "Booking" : "Discovery Meeting (1)")} disabled={!form1Url}><Copy className="mr-2 h-4 w-4" /> {firm ? "Copy booking link" : "Copy Discovery Meeting (1) link"}</DropdownMenuItem>
          {!firm && <DropdownMenuItem onClick={() => copy(meetUrl, "Meeting")} disabled={!meetUrl}><Copy className="mr-2 h-4 w-4" /> Copy meeting link</DropdownMenuItem>}
          {onManage && <DropdownMenuItem onClick={onManage}><Settings2 className="mr-2 h-4 w-4" /> Manage booking links</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={!!picker} onOpenChange={(v) => !v && setPicker(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{picker?.kind === "close-prep" ? "Pick a lead for Onboarding Prep (2)" : "Pick a deal for Pay & Sign (3)"}</DialogTitle></DialogHeader>
          <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
            {(picker?.rows || []).map((l) => (
              <button key={l.id} onClick={() => {
                const k = picker!.kind; setPicker(null);
                navigate(k === "close-prep" ? `/employee/close-prep/${l.id}` : `/employee/pay-sign/${l.crm_deal_id}`);
              }} className="rounded-lg border border-border/60 bg-card/70 p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/10">
                <p className="truncate text-sm font-semibold text-foreground">{l.business_name || "(no business name)"}</p>
                {l.owner_name && <p className="truncate text-xs text-muted-foreground">{l.owner_name}</p>}
                <p className="mt-1 text-[10px] uppercase tracking-wide text-primary">{l.pipeline_stage || l.status || "—"}</p>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
