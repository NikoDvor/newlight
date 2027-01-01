import { useState } from "react";
import { MEETING_OBJECTIONS, shortObjection } from "@/lib/objections";
import { getAccountScope } from "@/lib/accountScope";
import { objectionsFor, sideOfLane } from "@/lib/lostReasons";
import { CalendarClock, Copy, ExternalLink, Globe, Linkedin, Loader2, Mail, MessageSquare, Phone, Skull, StickyNote, Video, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SiteScanner } from "@/components/compliance/SiteScanner";
import FormsMenu from "@/components/employee/FormsMenu";
import LeadFormProgress from "@/components/employee/LeadFormProgress";
import { CHANNEL_LABEL, ago, type Touch, type TouchSummary } from "./touches";
import { NotesTimeline } from "./NotesTimeline";
import LeadDossier from "./LeadDossier";
import StartRoleButton from "@/components/firm/StartRoleButton";

export interface ProfileLead {
  id: string; client_id: string | null; business_name: string | null; owner_name: string | null; email: string | null;
  phone: string | null; owner_direct_phone: string | null; front_desk_phone: string | null; website: string | null;
  city: string | null; state: string | null; list_name: string | null; niche: string | null; crm_deal_id: string | null;
  notes: string | null; objection_category: string | null; callback_at: string | null;
}
export interface ProfileMeeting { id: string; starts_at: string; meeting_kind: string | null; zoom_join_url: string | null; zoom_start_url: string | null; is_external: boolean | null }

const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;
const smsHref = (p: string) => `sms:${p.replace(/[^\d+]/g, "")}`;
const KIND: Record<string, string> = { discovery: "Discovery", closing: "Closing", onboarding: "Onboarding", check_in: "Check-in" };
const CH_COLOR: Record<string, string> = { call: "hsl(197,100%,65%)", text: "hsl(160,70%,55%)", linkedin: "hsl(210,90%,65%)", email: "hsl(270,70%,72%)", meeting: "hsl(45,100%,60%)", reply: "hsl(142,72%,55%)", note: "hsl(215,15%,65%)", form: "hsl(0,85%,65%)" };

/**
 * A lead's profile: every way to reach them (one tap to call, text, email, LinkedIn), their timers,
 * touch counts and the whole timeline. Texts/emails/LinkedIn sent by hand are logged here in one tap.
 */
export default function LeadProfileSheet({ open, onClose, lead, stageLabel, stageColor, touches, summary, nextMeeting, countdown, linkedin, dead, onLogged, onOpenFull }: {
  open: boolean; onClose: () => void; lead: ProfileLead | null; stageLabel: string; stageColor: string;
  touches: Touch[]; summary: TouchSummary | null; nextMeeting?: ProfileMeeting | null; countdown?: React.ReactNode;
  linkedin?: string | null; dead?: { reason: string; revive: string } | null; onLogged: () => void; onOpenFull: () => void;
}) {
  const [pending, setPending] = useState<{ channel: "call" | "text" | "email" | "linkedin"; to: string } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  // After a call where they talked: optional objections (same list as the Dialer), logged for stats.
  const [askObj, setAskObj] = useState(false);
  const [objDone, setObjDone] = useState<string[]>([]);
  if (!lead) return null;

  const logObjection = async (key: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await (supabase as any).from("nl_bdr_objections").insert({
      user_id: user?.id, lead_id: lead.id, objection_category: key, outcome_logged: "Call — talked to them", business_name: lead.business_name ?? null,
    });
    if (error) { toast({ title: "Couldn't log it", description: error.message, variant: "destructive" }); return; }
    await (supabase as any).from("nl_bdr_leads").update({ objection_category: key }).eq("id", lead.id);
    setObjDone((d) => [...d, key]);
  };
  const logCall = async (how: "talked" | "no_answer" | "message", prefix = "Call") => {
    const text = how === "talked" ? `${prefix} — talked to them` : how === "no_answer" ? `${prefix} — no answer` : `${prefix} — left a message`;
    await log("call", text);
    if (how === "talked") { setObjDone([]); setAskObj(true); }
  };

  const log = async (activity_type: string, activity_note: string) => {
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await (supabase as any).from("crm_activities").insert({
      client_id: lead.client_id, related_type: "bdr_lead", related_id: lead.id, activity_type, activity_note, created_by: user?.id ?? null,
    });
    setBusy(false); setPending(null);
    if (error) { toast({ title: "Couldn't log it", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Logged", description: activity_note });
    onLogged();
  };

  // US numbers stored as bare digits read as (714) 343-2902.
  const prettyPhone = (v: string) => { const d = v.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : v; };
  const phones: [string, string][] = [];
  if (lead.owner_direct_phone) phones.push(["Owner direct", lead.owner_direct_phone]);
  if (lead.phone && lead.phone !== lead.owner_direct_phone) phones.push(["Main", lead.phone]);
  if (lead.front_desk_phone && ![lead.phone, lead.owner_direct_phone].includes(lead.front_desk_phone)) phones.push(["Front desk", lead.front_desk_phone]);
  const website = lead.website ? (lead.website.startsWith("http") ? lead.website : `https://${lead.website}`) : null;
  const join = nextMeeting?.zoom_start_url || nextMeeting?.zoom_join_url;
  const copy = async (v: string) => { try { await navigator.clipboard.writeText(v); toast({ title: "Copied" }); } catch { /* ignore */ } };
  const action = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 text-[12px] font-semibold text-white/85 transition hover:bg-white/[0.1] hover:text-white";

  return (
    <>
    <Sheet open={open} onOpenChange={(v) => { if (!v) { setPending(null); onClose(); } }}>
      <SheetContent side="right" className="w-full overflow-y-auto border-white/10 bg-[hsl(215,45%,8%)] p-0 text-white sm:max-w-[520px]">
        {/* Header */}
        <div className="sticky top-0 z-10 border-b border-white/10 bg-[hsla(215,45%,8%,.96)] p-4 backdrop-blur">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div className="min-w-0">
              <SheetTitle className="truncate text-lg font-bold text-white">{lead.business_name || "Unnamed lead"}</SheetTitle>
              <p className="truncate text-[12px] text-white/55">{[lead.owner_name, [lead.city, lead.state].filter(Boolean).join(", "), lead.niche, lead.list_name].filter(Boolean).join(" · ")}</p>
            </div>
            <span className="shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider" style={{ color: stageColor, borderColor: stageColor }}>{stageLabel}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <FormsMenu lead={{ id: lead.id, business_name: lead.business_name, owner_name: lead.owner_name, phone: lead.owner_direct_phone || lead.phone, email: lead.email, crm_deal_id: lead.crm_deal_id }} className="h-8" />
            <button onClick={onOpenFull} className={action}><ExternalLink className="h-3.5 w-3.5" /> Full record & edit</button>
          </div>
          <LeadFormProgress leadId={lead.id} className="mt-3" />
        </div>

        <div className="space-y-4 p-4">
          <StartRoleButton leadId={lead.id} firmName={lead.business_name} />
          {/* Reach them */}
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Reach them</h3>
            <div className="space-y-2">
              {phones.map(([label, p]) => (
                <div key={label} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><p className="text-[10.5px] text-white/45">{label}</p><p className="text-[14px] font-semibold tabular-nums">{prettyPhone(p)}</p></div>
                  <div className="flex gap-1.5">
                    <a href={telHref(p)} onClick={() => setPending({ channel: "call", to: p })} className={action}><Phone className="h-3.5 w-3.5" /> Call</a>
                    <a href={smsHref(p)} onClick={() => setPending({ channel: "text", to: p })} className={action}><MessageSquare className="h-3.5 w-3.5" /> Text</a>
                    <button onClick={() => copy(p)} aria-label="Copy number" className={action}><Copy className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              ))}
              {lead.email && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><p className="text-[10.5px] text-white/45">Email</p><p className="truncate text-[14px] font-semibold">{lead.email}</p></div>
                  <div className="flex gap-1.5">
                    <a href={`mailto:${lead.email}`} onClick={() => setPending({ channel: "email", to: lead.email! })} className={action}><Mail className="h-3.5 w-3.5" /> Email</a>
                    <button onClick={() => copy(lead.email!)} aria-label="Copy email" className={action}><Copy className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {linkedin && <a href={linkedin} target="_blank" rel="noopener noreferrer" onClick={() => setPending({ channel: "linkedin", to: "LinkedIn" })} className={action}><Linkedin className="h-3.5 w-3.5" /> LinkedIn</a>}
                {website && <a href={website} target="_blank" rel="noopener noreferrer" className={action}><Globe className="h-3.5 w-3.5" /> Website</a>}
                {/* Dec 17 2026: sales hook: scan the prospect's site for SEC/FINRA marketing issues before the call. */}
                {website && <button type="button" onClick={() => setScanOpen(true)} className={action}><Globe className="h-3.5 w-3.5" /> Compliance scan</button>}
              </div>
              {!phones.length && !lead.email && !linkedin && <p className="text-[12px] text-white/45">No contact details on file yet — add them in Full record.</p>}
            </div>
            {pending && (
              <div className="mt-3 rounded-lg border border-[hsla(197,100%,60%,.4)] bg-[hsla(197,100%,55%,.08)] p-2.5">
                <p className="mb-2 text-[12px] text-white/80">{pending.channel === "call" ? "How did the call go?" : `Did you send the ${CHANNEL_LABEL[pending.channel].toLowerCase()}?`}</p>
                <div className="flex flex-wrap gap-1.5">
                  {pending.channel === "call" ? (<>
                    <button disabled={busy} className={action} onClick={() => logCall("talked", "Called from profile")}>Talked to them</button>
                    <button disabled={busy} className={action} onClick={() => logCall("no_answer", "Called from profile")}>No answer</button>
                    <button disabled={busy} className={action} onClick={() => logCall("message", "Called from profile")}>Left a message</button>
                  </>) : (
                    <button disabled={busy} className={action} onClick={() => log(pending.channel, `${CHANNEL_LABEL[pending.channel]} sent`)}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Yes, log it"}</button>
                  )}
                  <button className={action} onClick={() => setPending(null)}><X className="h-3.5 w-3.5" /> Skip</button>
                </div>
              </div>
            )}
          </section>

          {/* Timers */}
          {(nextMeeting || lead.callback_at || dead) && (
            <section className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              {nextMeeting && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[hsl(197,100%,68%)]">{KIND[nextMeeting.meeting_kind || ""] || "Meeting"} · {new Date(nextMeeting.starts_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">{countdown}{join && !nextMeeting.is_external && <a href={join} target="_blank" rel="noopener noreferrer" className={action}><Video className="h-3.5 w-3.5" /> Zoom</a>}</div>
                </div>
              )}
              {lead.callback_at && <p className="flex items-center gap-1.5 text-[12px] text-[hsl(38,95%,65%)]"><CalendarClock className="h-4 w-4" /> Callback {new Date(lead.callback_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>}
              {dead && <p className="flex items-start gap-1.5 text-[12px] text-white/65"><Skull className="mt-0.5 h-4 w-4 shrink-0 text-white/45" /><span><b className="text-white/85">Dead:</b> {dead.reason}. <span className="text-white/50">{dead.revive}</span></span></p>}
            </section>
          )}

          {/* Touch counts */}
          {summary && (
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Follow-ups</h3>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${summary.reached ? "bg-[hsla(142,72%,42%,.18)] text-[hsl(142,72%,62%)]" : "bg-white/[0.06] text-white/55"}`}>{summary.reached ? "Reached" : "Never reached"}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {([["Calls", summary.calls], ["Texts", summary.texts], ["LinkedIn", summary.linkedin], ["Emails", summary.emails], ["Meetings", summary.meetings], ["Replies", summary.replies]] as [string, number][]).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-white/[0.08] bg-black/20 p-2 text-center"><p className="text-lg font-black tabular-nums">{v}</p><p className="text-[10px] text-white/45">{k}</p></div>
                ))}
              </div>
              <p className="mt-2 text-[11.5px] text-white/55">{summary.total} touches · last {ago(summary.lastOutbound?.at)}{summary.lastReply ? ` · last reply ${ago(summary.lastReply.at)}` : ""}{summary.killedEarly ? " · under the 6-call / 8-touch mark" : ""}</p>
            </section>
          )}

          {/* Log something */}
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Log a touch</h3>
            <p className="mb-1.5 text-[11px] text-white/45">A call made outside the Dialer, or one they made to you:</p>
            <div className="mb-2 flex flex-wrap gap-1.5">
              <button disabled={busy} className={action} onClick={() => logCall("talked")}><Phone className="h-3.5 w-3.5" /> Call — talked</button>
              <button disabled={busy} className={action} onClick={() => logCall("no_answer")}><Phone className="h-3.5 w-3.5" /> Call — no answer</button>
              <button disabled={busy} className={action} onClick={() => logCall("message")}><Phone className="h-3.5 w-3.5" /> Call — left a message</button>
            </div>
            {askObj && (
              <div className="mb-2 rounded-lg border border-[hsla(197,100%,60%,.4)] bg-[hsla(197,100%,55%,.08)] p-2.5">
                <p className="mb-2 text-[12px] text-white/80">Any objections on that call? <span className="text-white/50">(optional — tap any)</span></p>
                <div className="flex flex-wrap gap-1.5">
                  {(getAccountScope() ? Object.entries(objectionsFor(getAccountScope()?.firmType, sideOfLane((lead as any)?.signal_lane))).map(([key, label]) => ({ key, label })) : MEETING_OBJECTIONS.map((c) => ({ key: c.key, label: shortObjection(c.label) }))).map((c) => (
                    <button key={c.key} disabled={objDone.includes(c.key)} className={action} onClick={() => logObjection(c.key)}>
                      {objDone.includes(c.key) ? "✓ " : ""}{c.label}
                    </button>
                  ))}
                  <button className={action} onClick={() => setAskObj(false)}>{objDone.length ? "Done" : "None"}</button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              <button disabled={busy} className={action} onClick={() => log("text", "Text sent")}><MessageSquare className="h-3.5 w-3.5" /> Text sent</button>
              <button disabled={busy} className={action} onClick={() => log("email", "Email sent")}><Mail className="h-3.5 w-3.5" /> Email sent</button>
              <button disabled={busy} className={action} onClick={() => log("linkedin", "LinkedIn message sent")}><Linkedin className="h-3.5 w-3.5" /> LinkedIn sent</button>
              <button disabled={busy} className={action} onClick={() => log("reply", "They replied")}>They replied</button>
            </div>
            <div className="mt-2 flex gap-1.5">
              <label className="sr-only" htmlFor="lo-note">Note</label>
              <input id="lo-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…"
                className="h-8 flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[12.5px] text-white outline-none placeholder:text-white/30 focus:border-[hsla(197,100%,60%,.6)]" />
              <button disabled={busy || !note.trim()} className={action} onClick={() => { log("note", note.trim()); setNote(""); }}><StickyNote className="h-3.5 w-3.5" /> Save</button>
            </div>
          </section>

          {/* Dec 30 2026: lead file — research data and every form filled for this lead */}
          <LeadDossier leadId={lead.id} showNotes={false} />

          {/* Dec 23 2026: AI and manual notes, dated, with source badge and category */}
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Notes</h3>
            <NotesTimeline leadId={lead.id} />
          </section>

          {/* Timeline */}
          <section>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Timeline · {touches.length}</h3>
            {touches.length === 0 ? <p className="text-[12px] text-white/40">Nothing yet.</p> : (
              <ol className="relative space-y-2 border-l border-white/10 pl-4">
                {touches.map((t, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full" style={{ background: CH_COLOR[t.channel] }} />
                    <p className="text-[12.5px] text-white/90"><b style={{ color: CH_COLOR[t.channel] }}>{CHANNEL_LABEL[t.channel]}</b> · {t.label}</p>
                    <p className="text-[10.5px] text-white/40">{new Date(t.at).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
          {lead.notes && <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3"><h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Call notes</h3><p className="whitespace-pre-wrap text-[12.5px] text-white/75">{lead.notes}</p></section>}
        </div>
      </SheetContent>
    </Sheet>
      {website && <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
          <DialogTitle className="text-white">Website compliance scan</DialogTitle>
          <SiteScanner defaultUrl={website} />
        </DialogContent>
      </Dialog>}
    </>
  );
}
