import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Mail, MessageSquare, CalendarPlus, ChevronDown, ClipboardCheck, ClipboardList, Copy, FileText, ScrollText, Settings2, Users, XCircle } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ensureBdrCalendar } from "@/lib/bdrCalendar";
import { fetchEligible, type Kind, type LeadRow } from "@/components/employee/FormLeadPicker";
import { getAccountScope } from "@/lib/accountScope";
import { runFirmStep } from "@/components/employee/FirmLeadSteps";
import FirmFillForm from "@/components/employee/FirmFillForm";
import LostLeadDialog from "@/components/firm/LostLeadDialog";
import { formKindsFor } from "@/lib/firmForms";
import { firmBookingLink } from "@/lib/bookingLinks";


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
  const form1Url = slug ? (firm ? firmBookingLink(origin, slug) : `${origin}/sales/book/${slug}`) : "";
  const meetUrl = slug ? (firm ? `${origin}/meet/${slug}` : `${origin}/sales/meet/${slug}`) : "";
  const regularUrl = firm ? firmBookingLink(origin, slug, "meeting") : meetUrl;
  const firmStep = (step: "forward" | "won") => async () => {
    if (!lead) return;
    try { await runFirmStep(step, lead as any); } catch (e: any) { toast({ title: "Couldn't save", description: e?.message, variant: "destructive" }); }
  };
  const [picker, setPicker] = useState<{ kind: Kind; rows: LeadRow[] } | null>(null);
  // Dec 30 2026 (Niko): the firm's own forms are filled by the recruiter / salesperson, never sent to the prospect:
  // "Fill a form" opens the same dialog as the lead's Fill a form button (answers carry over from earlier forms).
  const [fillOpen, setFillOpen] = useState(false);
  // Dec 30 2026 (Niko): the menu opens downward with a height that fits the screen below the button, scrolls inside
  // itself (overscroll-contain keeps the wheel there), and the page still scrolls when the mouse is elsewhere.
  const trigRef = useRef<HTMLButtonElement>(null);
  const [maxH, setMaxH] = useState(480);
  const [menuOpen, setMenuOpen] = useState(false);
  const fitMenu = () => { const r = trigRef.current?.getBoundingClientRect(); if (r) setMaxH(Math.max(260, window.innerHeight - r.bottom - 16)); };
  // While open, the menu follows the button as the page scrolls and grows/shrinks to the space below it.
  useEffect(() => {
    if (!menuOpen) return;
    const f = () => fitMenu();
    window.addEventListener("scroll", f, true); window.addEventListener("resize", f);
    return () => { window.removeEventListener("scroll", f, true); window.removeEventListener("resize", f); };
  }, [menuOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fillKind, setFillKind] = useState<string | undefined>(undefined);
  const [lostOpen, setLostOpen] = useState(false);
  const kinds = firm ? formKindsFor(getAccountScope()?.firmType) : [];
  const infoOf = (k: string) => kinds.find((x) => x.k === k);
  // Dec 30 2026 (Niko): on the calendar itself (no lead picked) his forms are listed as links: Open fills it in a new tab
  // (answers land in Forms & Booking → Responses); Copy copies the link. On a meeting or lead, "Fill a form" saves to that lead.
  const [firmForms, setFirmForms] = useState<{ id: string; title: string; slug: string; kind: string }[]>([]);
  useEffect(() => {
    if (!firm) return;
    const ORDER = ["discovery", "candidate_intake", "onboarding", "candidate_onboarding", "soa"];
    (supabase as any).from("firm_forms").select("id, title, slug, kind").eq("active", true).neq("kind", "booking")
      .then(({ data }: any) => setFirmForms(((data || []) as any[]).filter((f) => f.slug).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))), () => {});
  }, [firm]);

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

  if (firm) return (
    <>
      <FirmFormsPanel lead={lead} slug={slug} forms={firmForms} infoOf={infoOf} className={className} align={align}
        onFill={(k) => { setFillKind(k); setFillOpen(true); }} onStep={(st) => firmStep(st)()} onLost={() => setLostOpen(true)} />
      {lead && lostOpen && <LostLeadDialog leadId={lead.id} open={lostOpen} onOpenChange={setLostOpen} />}
      {lead && fillOpen && <FirmFillForm leadId={lead.id} name={lead.owner_name || lead.business_name} email={lead.email} phone={lead.phone} hideTrigger open={fillOpen} onOpenChange={setFillOpen} startKind={fillKind} />}
    </>
  );

  return (
    <>
      <DropdownMenu modal={false} onOpenChange={(o) => { setMenuOpen(o); if (o) fitMenu(); }}>
        <DropdownMenuTrigger asChild>
          <button ref={trigRef} type="button" onClick={(e) => e.stopPropagation()}
            className={`inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2.5 text-[11px] font-semibold text-white/80 transition hover:bg-white/[0.09] hover:text-white ${className}`}>
            <ClipboardList className="h-3.5 w-3.5" /> Forms <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} side="bottom" avoidCollisions={false} style={{ maxHeight: maxH }} className="min-w-[260px] max-w-[400px] overflow-y-auto overscroll-contain" onWheel={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          {lead?.business_name && <DropdownMenuLabel className="truncate text-[11px] text-muted-foreground">{lead.business_name}</DropdownMenuLabel>}
          {firm && <p className="px-2 pb-1 text-[11px] text-muted-foreground">{lead ? "Tap a form to fill it for this person, open it, copy, email or text the link." : "Tap a form to open it, copy, email or text the link."}</p>}
          {!firm && (
            <>
              {/* Dec 17 2026: the forms wizard — one form or several at once, with this lead's progress and skips. */}
              <DropdownMenuItem onClick={() => navigate(lead ? `/employee/forms-wizard/${lead.id}` : "/employee/forms-wizard")} className="font-semibold">
                <ClipboardCheck className="mr-2 h-4 w-4" /> Forms wizard (1–3)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => openForm1(form1Url, lead)} disabled={!form1Url}>
                <Users className="mr-2 h-4 w-4 shrink-0" /> Discovery Meeting (1)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => (lead ? navigate(`/employee/close-prep/${lead.id}`) : pick("close-prep"))}>
                <ClipboardCheck className="mr-2 h-4 w-4" /> Onboarding Prep (2)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={openForm3}>
                <ScrollText className="mr-2 h-4 w-4" /> Pay &amp; Sign (3)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => meetUrl && window.open(meetUrl, "_blank", "noopener")} disabled={!meetUrl}>
                <CalendarPlus className="mr-2 h-4 w-4" /> Meeting link (extra meeting)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => copy(form1Url, "Discovery Meeting (1)")} disabled={!form1Url}><Copy className="mr-2 h-4 w-4" /> Copy Discovery Meeting (1) link</DropdownMenuItem>
              <DropdownMenuItem onClick={() => copy(meetUrl, "Meeting")} disabled={!meetUrl}><Copy className="mr-2 h-4 w-4" /> Copy meeting link</DropdownMenuItem>
            </>
          )}
          {/* Dec 30 2026 (Niko): firm forms — tap a form for its actions (fill for this lead, open, copy, email, text).
              Booking page first, then the two paths (hiring firms / advisors) in order, then the regular meeting link.
              Same order and moves as Forms & Booking (formKindsFor) and recruiterLists formMove. */}
          {firm && (() => {
            const sub = (key: string, icon: React.ReactNode, name: string, moves: string | undefined, url: string, sendTitle: string, fill?: () => void) => (
              <DropdownMenuSub key={key}>
                <DropdownMenuSubTrigger className="items-start py-2">
                  <span className="mr-2 mt-0.5 shrink-0">{icon}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{name}</span>{moves && <span className="block text-[11px] text-muted-foreground">{moves}</span>}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-[190px]">
                  {fill && <DropdownMenuItem onClick={fill} className="font-semibold"><ClipboardCheck className="mr-2 h-4 w-4" /> Fill it for {lead?.business_name || "this person"}</DropdownMenuItem>}
                  <DropdownMenuItem disabled={!url} onClick={() => window.open(url, "_blank", "noopener")}><ExternalLink className="mr-2 h-4 w-4" /> Open it</DropdownMenuItem>
                  <DropdownMenuItem disabled={!url} onClick={() => copy(url, sendTitle)}><Copy className="mr-2 h-4 w-4" /> Copy link</DropdownMenuItem>
                  <DropdownMenuItem disabled={!url} onClick={() => { window.location.href = `mailto:${encodeURIComponent(lead?.email || "")}?subject=${encodeURIComponent(sendTitle)}&body=${encodeURIComponent(`Here's the link for "${sendTitle}":\n${url}`)}`; }}><Mail className="mr-2 h-4 w-4" /> Email it</DropdownMenuItem>
                  <DropdownMenuItem disabled={!url} onClick={() => { const ph = String(lead?.phone || "").replace(/[^\d+]/g, ""); window.location.href = `sms:${ph}?&body=${encodeURIComponent(`Here's the link for "${sendTitle}": ${url}`)}`; }}><MessageSquare className="mr-2 h-4 w-4" /> Text it</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            );
            const groups = [
              { side: "firm", label: "Hiring firm path", dot: "bg-sky-400" },
              { side: "candidate", label: "Advisor path", dot: "bg-violet-400" },
              { side: undefined, label: firmForms.some((f) => infoOf(f.kind)?.side) ? "Other forms" : "Your forms", dot: "bg-white/50" },
            ].map((g) => ({ ...g, forms: firmForms.filter((f) => (infoOf(f.kind)?.side || undefined) === g.side) })).filter((g) => g.forms.length);
            const bookingName = infoOf("booking") ? "1 · Booking page (booking questions)" : "Booking page";
            return <>
              {sub("booking", <Users className="h-4 w-4" />, bookingName, infoOf("booking")?.moves, form1Url, "Book a time", lead ? () => openForm1(form1Url, lead) : undefined)}
              {groups.map((g) => (
                <div key={g.label}>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className={`h-2 w-2 rounded-full ${g.dot}`} />{g.label}{g.side && <span className="font-normal opacity-70">· after the booking page</span>}
                  </DropdownMenuLabel>
                  <div className={g.side ? "ml-3 border-l border-white/10 pl-1" : ""}>
                    {g.forms.map((f) => { const i = infoOf(f.kind); const num = i ? i.l.split(" · ")[0] : "";
                      return sub(f.id, <FileText className="h-4 w-4" />, `${num ? `${num} · ` : ""}${f.title}`, i?.moves, `${origin}/f/${f.slug}`, f.title,
                        lead ? () => { setFillKind(f.kind); setFillOpen(true); } : undefined); })}
                  </div>
                </div>
              ))}
              <DropdownMenuSeparator />
              {sub("meeting", <CalendarPlus className="h-4 w-4" />, "Regular meeting", "Name, phone, email, notes, then a time. Not added to your leads.", regularUrl, "Pick a time to meet")}
              {lead && <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={firmStep("forward")}><ClipboardCheck className="mr-2 h-4 w-4" /> Moved forward</DropdownMenuItem>
                <DropdownMenuItem onClick={firmStep("won")}><ScrollText className="mr-2 h-4 w-4" /> Mark won</DropdownMenuItem>
              </>}
            </>;
          })()}
          {onManage && <DropdownMenuItem onClick={onManage}><Settings2 className="mr-2 h-4 w-4" /> Manage booking links</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>

      {firm && lead && fillOpen && <FirmFillForm leadId={lead.id} name={lead.owner_name || lead.business_name} email={lead.email} phone={lead.phone} hideTrigger open={fillOpen} onOpenChange={setFillOpen} startKind={fillKind} />}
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

/**
 * Dec 30 2026 (Niko): top right of the calendar — the two links people get sent: the booking page (they become a lead,
 * with the booking questions) and the regular meeting link (name, phone, email, notes, then a time; no lead).
 * Email opens the person's own mail app, Text opens Messages, Copy copies — nothing is sent by the app itself.
 */
export function ShareLinks({ ownerName }: { ownerName?: string | null }) {
  const slug = useBookingSlug();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const firm = !!getAccountScope();
  if (!slug) return null;
  if (firm) return <MeetingLinkButton url={firmBookingLink(origin, slug, "meeting")} who={ownerName ? ownerName.replace(/'s calendar$/i, "") : "me"} />;
  const who = ownerName ? ownerName.replace(/'s calendar$/i, "") : "me";
  const recruiter = getAccountScope()?.firmType === "recruiter";
  const meet = { k: "meet", l: "Regular meeting", d: "For anyone else: name, phone, email, notes, then a time.", url: firm ? firmBookingLink(origin, slug, "meeting") : `${origin}/sales/meet/${slug}`, msg: `Here's a link to pick a time to meet with ${who}:` };
  // Dec 31 2026 (Niko): meeting link first; recruiters send a separate booking link to hiring firms and to advisors.
  // Dec 31 2026 (Niko): in firm accounts this card holds only the regular meeting link; booking links live in Forms.
  const links = firm ? [meet] : recruiter ? [
    meet,
    { k: "firm", l: "Booking · hiring firms", d: "Hiring-firm questions, then a time.", url: firmBookingLink(origin, slug, "firm"), msg: `Here's a link to book a time with ${who}:` },
    { k: "cand", l: "Booking · advisors", d: "Advisor questions, then a time.", url: firmBookingLink(origin, slug, "candidate"), msg: `Here's a link to book a confidential time with ${who}:` },
  ] : [
    meet,
    { k: "book", l: "Booking page", d: "For prospects: they answer the booking questions and pick a time.", url: firm ? firmBookingLink(origin, slug) : `${origin}/sales/book/${slug}`, msg: `Here's a link to book a time with ${who}:` },
  ];
  const btn = "inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 hover:bg-white/10 hover:text-white";
  return (
    <div className="w-full rounded-xl border border-white/10 bg-white/[0.04] p-3 sm:w-[340px]">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-white/50">{firm ? "Send your meeting link" : "Send a booking link"}</p>
      <div className="space-y-2.5">
        {links.map((x) => (
          <div key={x.k}>
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[13px] font-semibold text-white">{x.l}</span>
              <a className={btn} href={`mailto:?subject=${encodeURIComponent(x.k === "meet" ? "Pick a time to meet" : "Book a time")}&body=${encodeURIComponent(`${x.msg}\n${x.url}`)}`}><Mail className="h-3 w-3" /> Email</a>
              <a className={btn} href={`sms:?&body=${encodeURIComponent(`${x.msg} ${x.url}`)}`}><MessageSquare className="h-3 w-3" /> Text</a>
              <button type="button" className={btn} onClick={() => copy(x.url, x.l)}><Copy className="h-3 w-3" /> Copy</button>
            </div>
            <p className="mt-0.5 text-[11px] text-white/45">{x.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Dec 30 2026 (Niko): the firm's forms laid out on the calendar page itself, in order — 1 · Booking page, then the two
 * paths side by side (hiring firm / advisor) with what saving each one does. Open fills it in a new tab; Copy copies the
 * link. To fill a form FOR a lead, use Forms on the meeting or the lead (answers carry over and the lead moves).
 */
export function FormsBoard() {
  const slug = useBookingSlug();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const scope = getAccountScope();
  const kinds = scope ? formKindsFor(scope.firmType) : [];
  const [forms, setForms] = useState<{ id: string; title: string; slug: string; kind: string }[]>([]);
  const [hide, setHide] = useState(() => { try { return localStorage.getItem("nl-forms-board-hidden") !== "0"; } catch { return true; } });
  useEffect(() => {
    if (!scope) return;
    (supabase as any).from("firm_forms").select("id, title, slug, kind").eq("active", true)
      .then(({ data }: any) => setForms(((data || []) as any[]).filter((f) => f.slug)), () => {});
  }, [scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!scope || !forms.length) return null;
  const toggle = () => { const v = !hide; setHide(v); try { localStorage.setItem("nl-forms-board-hidden", v ? "1" : "0"); } catch { /* ignore */ } };
  const info = (k: string) => kinds.find((x) => x.k === k);
  const order = (k: string) => { const i = kinds.findIndex((x) => x.k === k); return i < 0 ? 99 : i; };
  const bookingForm = forms.find((f) => f.kind === "booking");
  const bookingUrl = firmBookingLink(origin, slug);
  const sided = (side?: "firm" | "candidate") => forms.filter((f) => f.kind !== "booking" && (info(f.kind)?.side || undefined) === side).sort((a, b) => order(a.kind) - order(b.kind));
  const paths = [
    { side: "firm" as const, label: "Hiring firm path", dot: "bg-sky-400", end: "Won once the signed fee agreement and first payment are attached (Step & records)." },
    { side: "candidate" as const, label: "Advisor path", dot: "bg-violet-400", end: "Then submit to a firm → interviewing → offer → placed (Step & records)." },
    { side: undefined, label: kinds.some((k) => k.side) ? "Other forms" : "Your forms", dot: "bg-white/50", end: "" },
  ].map((p) => ({ ...p, items: sided(p.side) })).filter((p) => p.items.length);
  const btn = "inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10 hover:text-white";
  const Row = ({ f, url }: { f: { title: string; kind: string }; url: string }) => {
    const i = info(f.kind);
    return (
      <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="h-3.5 w-3.5 shrink-0 text-white/50" />
          <span className="min-w-0 flex-1 text-[13px] font-semibold text-white">{i ? `${i.l.split(" · ")[0]} · ` : ""}{f.title}</span>
          <button type="button" className={btn} disabled={!url} onClick={() => window.open(url, "_blank", "noopener")}>Open</button>
          <button type="button" className={btn} disabled={!url} onClick={() => copy(url, f.title)}><Copy className="h-3 w-3" /> Copy</button>
        </div>
        {i?.moves && <p className="mt-0.5 pl-5 text-[11px] text-white/50">{i.moves}</p>}
      </div>
    );
  };
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="mb-2 flex items-center gap-2">
        <ClipboardList className="h-4 w-4 text-white/60" />
        <p className="flex-1 text-[12px] font-bold uppercase tracking-wider text-white/60">Your forms, in order</p>
        <span className="hidden text-[11px] text-white/40 sm:inline">To fill one for a lead, use Forms on the meeting or the lead.</span>
        <button type="button" onClick={toggle} className="text-[11px] text-white/55 hover:text-white">{hide ? "Show" : "Hide"}</button>
      </div>
      {!hide && <>
        {bookingForm && !paths.some((p) => p.side) && <Row f={bookingForm} url={bookingUrl} />}
        <div className={`mt-2 grid gap-3 ${paths.length > 1 ? "md:grid-cols-2" : ""}`}>
          {paths.map((p) => (
            <div key={p.label}>
              <p className="mb-1.5 flex items-center gap-2 text-[11px] font-semibold text-white/65"><span className={`h-2 w-2 rounded-full ${p.dot}`} />{p.label}{p.side && <span className="font-normal text-white/40">· after the booking page</span>}</p>
              <div className={`space-y-1.5 ${p.side ? "border-l border-white/10 pl-2" : ""}`}>
                {bookingForm && p.side && <Row f={{ title: p.side === "firm" ? "Booking page · hiring firms" : "Booking page · advisors", kind: "booking" }} url={firmBookingLink(origin, slug, p.side)} />}
                {p.items.map((f) => <Row key={f.id} f={f} url={`${origin}/f/${f.slug}`} />)}
                {p.end && <p className="pl-1 text-[11px] text-white/40">{p.end}</p>}
              </div>
            </div>
          ))}
        </div>
      </>}
    </div>
  );
}

/** Dec 30 2026 (Niko): the Dialer's "Booking link" button — the booking page (form 1): open it, copy it, email or text it. */
export function BookingLinkButton({ withMeeting = false }: { withMeeting?: boolean } = {}) {
  const slug = useBookingSlug();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const firm = !!getAccountScope();
  const url = slug ? (firm ? firmBookingLink(origin, slug) : `${origin}/sales/book/${slug}`) : "";
  const msg = "Here's a link to book a time with me:";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" disabled={!url} className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 text-[12px] font-semibold text-white/80 hover:bg-white/[0.09] hover:text-white disabled:opacity-50">
          <CalendarPlus className="h-3.5 w-3.5" /> {withMeeting ? "Links" : "Booking link"} <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[220px]">
        <DropdownMenuLabel className="text-[11px] text-muted-foreground">1 · Booking page (booking questions)</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => window.open(url, "_blank", "noopener")}><Users className="mr-2 h-4 w-4" /> Open it</DropdownMenuItem>
        <DropdownMenuItem onClick={() => copy(url, "Booking")}><Copy className="mr-2 h-4 w-4" /> Copy link</DropdownMenuItem>
        <DropdownMenuItem onClick={() => { window.location.href = `mailto:?subject=${encodeURIComponent("Book a time")}&body=${encodeURIComponent(`${msg}\n${url}`)}`; }}><Mail className="mr-2 h-4 w-4" /> Email it</DropdownMenuItem>
        <DropdownMenuItem onClick={() => { window.location.href = `sms:?&body=${encodeURIComponent(`${msg} ${url}`)}`; }}><MessageSquare className="mr-2 h-4 w-4" /> Text it</DropdownMenuItem>
        {withMeeting && firm && url && (() => { const m = firmBookingLink(origin, slug, "meeting"); const t = "Here's a link to pick a time to meet with me:"; return <>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[11px] text-muted-foreground">Regular meeting (name, phone, email, notes, then a time)</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => window.open(m, "_blank", "noopener")}><CalendarPlus className="mr-2 h-4 w-4" /> Open it</DropdownMenuItem>
          <DropdownMenuItem onClick={() => copy(m, "Regular meeting")}><Copy className="mr-2 h-4 w-4" /> Copy link</DropdownMenuItem>
          <DropdownMenuItem onClick={() => { window.location.href = `mailto:?subject=${encodeURIComponent("Pick a time to meet")}&body=${encodeURIComponent(`${t}\n${m}`)}`; }}><Mail className="mr-2 h-4 w-4" /> Email it</DropdownMenuItem>
          <DropdownMenuItem onClick={() => { window.location.href = `sms:?&body=${encodeURIComponent(`${t} ${m}`)}`; }}><MessageSquare className="mr-2 h-4 w-4" /> Text it</DropdownMenuItem>
        </>; })()}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}


/**
 * Dec 31 2026 (Niko): the firm's Forms menu. A plain panel anchored under the button (position: absolute inside its
 * wrapper), so it moves with the page natively — no re-positioning on scroll, no shake. It scrolls inside itself
 * (overscroll-contain) and the page scrolls when the mouse is elsewhere. Order: Regular meeting, then the two paths,
 * each starting with its own booking link (/meet/<slug>?as=firm or ?as=candidate — same booking form, path picked
 * up front) and then that path's forms in order. Tap a form for Fill it (on a lead) / Open / Copy / Email / Text;
 * "?" says what it is and where it moves the lead. Closes on Escape or a click outside.
 */
type PanelForm = { id: string; title: string; slug: string; kind: string };
function FirmFormsPanel({ lead, slug, forms, infoOf, className, align, onFill, onStep, onLost }: {
  lead?: FormsLead | null; slug: string | null; forms: PanelForm[]; className: string; align: "start" | "end";
  infoOf: (k: string) => { l: string; hint: string; moves: string; side?: "firm" | "candidate" } | undefined;
  onFill: (kind: string) => void; onStep: (s: "forward" | "won") => void; onLost: () => void;
}) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const scope = getAccountScope();
  const recruiter = scope?.firmType === "recruiter";
  const [open, setOpen] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [helpRow, setHelpRow] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  // On a lead, show only that lead's path (candidates → advisor path; hiring firms → hiring firm path).
  const [leadSide, setLeadSide] = useState<"firm" | "candidate" | null>(null);
  useEffect(() => {
    setLeadSide(null);
    if (!lead?.id || !recruiter) return;
    (supabase as any).from("nl_bdr_leads").select("signal_lane").eq("id", lead.id).maybeSingle()
      .then(({ data }: any) => setLeadSide(data?.signal_lane === "candidate" ? "candidate" : "firm"), () => {});
  }, [lead?.id, recruiter]);
  // Height is set once when it opens: everything that fits below the button, so the panel itself scrolls (no JS while
  // the page scrolls — that's what made the old menu shake).
  const [panelH, setPanelH] = useState(520);
  const toggle = () => {
    if (!open && wrap.current) { const r = wrap.current.getBoundingClientRect(); setPanelH(Math.max(300, Math.min(640, window.innerHeight - r.bottom - 20))); }
    setOpen(!open);
  };
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  type Row = { key: string; num?: string; name: string; what: string; moves?: string; url: string; send: string; fill?: () => void; icon: "meet" | "book" | "form" | "lost" };
  const bookMoves = infoOf("booking")?.moves;
  const formRow = (f: PanelForm): Row => {
    const i = infoOf(f.kind);
    return { key: f.id, num: i ? i.l.split(" · ")[0] : undefined, name: f.title, what: i?.hint || "", moves: i?.moves, url: `${origin}/f/${f.slug}`, send: f.title, icon: "form", fill: lead ? () => onFill(f.kind) : undefined };
  };
  // Dec 31 2026 (Niko): the last form of every path — close the lead out with where (which meeting), why and what
  // objections. Filled by the salesperson on the lead only (no link to send).
  const lostRow = (n: number, who: string): Row => ({ key: `lost-${who}`, num: String(n), name: "Lost lead", icon: "lost", url: "", send: "",
    what: `Close ${who} out: pick the meeting it was lost at (shows how many meetings they had), the main reason, any objections and notes.`,
    moves: "Marks the lead lost at that stage. Counts in your close rate for that meeting, the overall close rate, Statistics → Losses and your own stats.",
    fill: lead ? onLost : undefined });
  const meeting: Row = { key: "meeting", name: "Regular meeting link", what: "For anyone who isn't a lead: first and last name, phone, email and notes, then a time on your calendar.", moves: "Doesn't add a lead or move anyone.", url: firmBookingLink(origin, slug, "meeting"), send: "Pick a time to meet", icon: "meet" };
  const groups: { label: string; dot: string; rows: Row[] }[] = recruiter ? [
    { label: "Hiring firm path", dot: "bg-sky-400", rows: [
      { key: "book-firm", num: "1", name: "Booking page · hiring firms", what: "The booking page with the hiring-firm questions only (the seat, why it's open, notes), then a time.", moves: bookMoves, url: firmBookingLink(origin, slug, "firm"), send: "Book a time", icon: "book", fill: lead ? () => onFill("booking") : undefined },
      ...forms.filter((f) => infoOf(f.kind)?.side === "firm").map(formRow),
      lostRow(forms.filter((f) => infoOf(f.kind)?.side === "firm").length + 2, "a hiring firm"),
    ] },
    { label: "Advisor path", dot: "bg-violet-400", rows: [
      { key: "book-cand", num: "1", name: "Booking page · advisors", what: "The booking page with the advisor questions only (current firm, role, book, timing), then a time. Booked advisors land on your Candidates list.", moves: bookMoves ? bookMoves.replace("the lead", "the advisor") : undefined, url: firmBookingLink(origin, slug, "candidate"), send: "Book a time", icon: "book", fill: lead ? () => onFill("booking") : undefined },
      ...forms.filter((f) => infoOf(f.kind)?.side === "candidate").map(formRow),
      lostRow(forms.filter((f) => infoOf(f.kind)?.side === "candidate").length + 2, "an advisor"),
    ] },
    ...(forms.some((f) => !infoOf(f.kind)?.side) ? [{ label: "Other forms", dot: "bg-white/50", rows: forms.filter((f) => !infoOf(f.kind)?.side).map(formRow) }] : []),
  ] : [
    { label: "Your forms", dot: "bg-sky-400", rows: [
      { key: "book", num: "1", name: "Booking page", what: "Your booking page: their questions, then a time.", moves: bookMoves, url: firmBookingLink(origin, slug), send: "Book a time", icon: "book", fill: lead ? () => onFill("booking") : undefined },
      ...forms.map(formRow),
      lostRow(forms.length + 2, "a lead"),
    ] },
  ];

  const shown = leadSide ? groups.filter((g) => g.label === "Other forms" || (leadSide === "firm" ? g.label === "Hiring firm path" : g.label === "Advisor path")) : groups;
  const act = "inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/85 hover:bg-white/10 hover:text-white disabled:opacity-40";
  const mail = (r: Row) => { window.location.href = `mailto:${encodeURIComponent(lead?.email || "")}?subject=${encodeURIComponent(r.send)}&body=${encodeURIComponent(`Here's the link for "${r.send}":\n${r.url}`)}`; };
  const sms = (r: Row) => { const ph = String(lead?.phone || "").replace(/[^\d+]/g, ""); window.location.href = `sms:${ph}?&body=${encodeURIComponent(`Here's the link for "${r.send}": ${r.url}`)}`; };
  const RowView = ({ r }: { r: Row }) => {
    const Icon = r.icon === "meet" ? CalendarPlus : r.icon === "book" ? Users : r.icon === "lost" ? XCircle : FileText;
    const isOpen = openRow === r.key;
    return (
      <div className={`rounded-lg ${isOpen ? "bg-white/[0.06]" : "hover:bg-white/[0.04]"}`}>
        <div className="flex items-start gap-2 px-2 py-2">
          <button type="button" onClick={() => setOpenRow(isOpen ? null : r.key)} className="flex min-w-0 flex-1 items-start gap-2 text-left">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-white/60" />
            <span className="min-w-0 text-[13px] font-medium text-white">{r.num ? `${r.num} · ` : ""}{r.name}</span>
          </button>
          <button type="button" title="What is this form?" onClick={() => setHelpRow(helpRow === r.key ? null : r.key)}
            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] font-bold ${helpRow === r.key ? "border-sky-400 bg-sky-400/20 text-white" : "border-white/25 text-white/60 hover:text-white"}`}>?</button>
          <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-white/40 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </div>
        {helpRow === r.key && (
          <div className="mx-2 mb-2 rounded-md border border-sky-400/25 bg-sky-400/10 px-2.5 py-2 text-[11.5px] text-white/85">
            {r.what && <p>{r.what}</p>}
            {r.moves && <p className="mt-1 font-semibold text-sky-100">Where it takes the lead: <span className="font-normal">{r.moves}</span></p>}
          </div>
        )}
        {isOpen && r.icon === "lost" && (
          <div className="flex flex-wrap gap-1.5 px-2 pb-2 pl-8">
            {r.fill ? <button type="button" className={`${act} border-red-400/50 bg-red-400/15 font-semibold`} onClick={() => { setOpen(false); r.fill!(); }}><XCircle className="h-3 w-3" /> Mark {lead?.business_name || "this lead"} lost</button>
              : <p className="text-[11.5px] text-white/55">Open it from a lead: a meeting on your calendar, the Dialer or the lead's profile.</p>}
          </div>
        )}
        {isOpen && r.icon !== "lost" && (
          <div className="flex flex-wrap gap-1.5 px-2 pb-2 pl-8">
            {r.fill && <button type="button" className={`${act} border-sky-400/50 bg-sky-400/15 font-semibold`} onClick={() => { setOpen(false); r.fill!(); }}><ClipboardCheck className="h-3 w-3" /> Fill it for {lead?.business_name || "this person"}</button>}
            <button type="button" className={act} disabled={!r.url} onClick={() => window.open(r.url, "_blank", "noopener")}><ExternalLink className="h-3 w-3" /> Open</button>
            <button type="button" className={act} disabled={!r.url} onClick={() => copy(r.url, r.send)}><Copy className="h-3 w-3" /> Copy</button>
            <button type="button" className={act} disabled={!r.url} onClick={() => mail(r)}><Mail className="h-3 w-3" /> Email</button>
            <button type="button" className={act} disabled={!r.url} onClick={() => sms(r)}><MessageSquare className="h-3 w-3" /> Text</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={wrap} className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={toggle} aria-expanded={open}
        className={`inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2.5 text-[11px] font-semibold text-white/80 transition hover:bg-white/[0.09] hover:text-white ${className}`}>
        <ClipboardList className="h-3.5 w-3.5" /> Forms <ChevronDown className={`h-3 w-3 opacity-70 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className={`absolute top-full z-50 mt-1.5 w-[360px] max-w-[calc(100vw-24px)] rounded-xl border border-white/12 bg-[hsl(218,40%,10%)] p-1.5 shadow-2xl shadow-black/60 ${align === "end" ? "right-0" : "left-0"}`}>
          <div style={{ maxHeight: panelH }} className="overflow-y-auto overscroll-contain pr-0.5">
            {lead?.business_name && <p className="truncate px-2 pt-1 text-[11px] font-semibold text-white/60">{lead.business_name}</p>}
            <p className="px-2 pb-1.5 pt-1 text-[11px] text-white/45">Tap a form for {lead ? "fill it, " : ""}open, copy, email or text. <span className="font-bold">?</span> says what it does.</p>
            <RowView r={meeting} />
            {shown.map((g) => (
              <div key={g.label} className="mt-1 border-t border-white/10 pt-1.5">
                <p className="flex items-center gap-2 px-2 pb-1 text-[11px] font-semibold text-white/55"><span className={`h-2 w-2 rounded-full ${g.dot}`} />{g.label}</p>
                <div className="ml-2 border-l border-white/10 pl-1">{g.rows.map((r) => <RowView key={r.key} r={r} />)}</div>
              </div>
            ))}
            {lead && (
              <div className="mt-1 flex gap-1.5 border-t border-white/10 px-2 pb-1 pt-2">
                <button type="button" className={act} onClick={() => { setOpen(false); onStep("forward"); }}><ClipboardCheck className="h-3 w-3" /> Moved forward</button>
                <button type="button" className={act} onClick={() => { setOpen(false); onStep("won"); }}><ScrollText className="h-3 w-3" /> Mark won</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


/**
 * Dec 31 2026 (Niko): firm accounts get one "Regular meeting link" button at the top right of the calendar; clicking it
 * shows Open / Copy / Email / Text under it (anchored, no floating re-positioning). Closes on a click outside or Esc.
 */
function MeetingLinkButton({ url, who }: { url: string; who: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  const msg = `Here's a link to pick a time to meet with ${who}:`;
  const act = "inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1.5 text-[12px] text-white/85 hover:bg-white/10 hover:text-white";
  return (
    <div ref={wrap} className="relative self-start">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="inline-flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-4 text-[13px] font-semibold text-white hover:bg-white/[0.1]">
        <CalendarPlus className="h-4 w-4" /> Regular meeting link <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-[360px] max-w-[calc(100vw-24px)] rounded-xl border border-white/12 bg-[hsl(218,40%,10%)] p-3 shadow-2xl shadow-black/60">
          <p className="mb-2 text-[11px] text-white/55">For anyone who isn't a lead: name, phone, email, notes, then a time.</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={act} onClick={() => window.open(url, "_blank", "noopener")}><ExternalLink className="h-3.5 w-3.5" /> Open</button>
            <button type="button" className={act} onClick={() => copy(url, "Regular meeting")}><Copy className="h-3.5 w-3.5" /> Copy</button>
            <button type="button" className={act} onClick={() => { window.location.href = `mailto:?subject=${encodeURIComponent("Pick a time to meet")}&body=${encodeURIComponent(`${msg}\n${url}`)}`; }}><Mail className="h-3.5 w-3.5" /> Email</button>
            <button type="button" className={act} onClick={() => { window.location.href = `sms:?&body=${encodeURIComponent(`${msg} ${url}`)}`; }}><MessageSquare className="h-3.5 w-3.5" /> Text</button>
          </div>
        </div>
      )}
    </div>
  );
}
