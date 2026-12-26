// Firm Dialer extras inside the pre-call briefing (Dec 23 2026, Niko · plan features #1, #2, #4, #7).
// Rules: src/lib/firmDialerExtras.ts (tested). Follow-ups are drafted, scanned and opened in the rep's OWN mail app —
// nothing is sent from here, so the email goes through the firm's supervised mailbox and archive.
import { allowed, nicheOf } from "@/lib/firmNiche";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { matchClients, leadJourney, pickVisitor, bookingUrl, followUpDrafts, fillTemplate, mailtoHref, type MHousehold, type MMember, type WebEvent, type Draft } from "@/lib/firmDialerExtras";
import { scanContent, type Verdict } from "@/lib/compliance/scan";
import { regimeFor } from "@/lib/compliance/rules";
import { runComplianceCheck } from "@/components/compliance/ComplianceChecker";
import { addLeadNote } from "@/lib/leadNotes";
import { Users, Route, CalendarPlus, Mail, Copy, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

const db = supabase as any;
type AnyLead = Record<string, any> & { id: string };
const VERDICT: Record<Verdict, { l: string; c: string }> = {
  clear: { l: "No issues found by the check", c: "hsl(142,72%,60%)" }, review: { l: "Needs a compliance look", c: "hsl(38,95%,62%)" },
  needs_fixes: { l: "Fix before sending", c: "hsl(38,95%,62%)" }, blocked: { l: "Blocked — rewrite before sending", c: "hsl(0,85%,68%)" },
};

/** Loaded once per Dialer: the firm's households (for matching), my booking calendar, approved email wording. */
export function useFirmExtrasData() {
  const scope = getAccountScope();
  const [d, setD] = useState<{ households: MHousehold[]; members: MMember[]; link: string | null; rep: string | null; firm: string | null; approved: { id: string; title: string; content: string }[] }>({ households: [], members: [], link: null, rep: null, firm: null, approved: [] });
  useEffect(() => {
    if (!scope?.clientId) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const [hh, mm, cal, me, cl, ap] = await Promise.all([
        db.from("firm_households").select("id, name, kind, status, primary_email, city, state, notes, tags, advisor_user_id").eq("client_id", scope.clientId).limit(5000),
        db.from("firm_household_members").select("household_id, full_name, email").eq("client_id", scope.clientId).limit(10000),
        user ? db.from("bdr_calendars").select("id, booking_slug, booking_active").eq("user_id", user.id).order("created_at").limit(1).maybeSingle() : Promise.resolve({ data: null }),
        user ? db.from("firm_team_members").select("full_name").eq("client_id", scope.clientId).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
        db.from("clients").select("business_name").eq("id", scope.clientId).maybeSingle(),
        db.from("firm_marketing_approvals").select("id, title, content, channel, status").eq("client_id", scope.clientId).eq("channel", "email").in("status", ["approved", "published"]).eq("archived", false).limit(50),
      ]);
      setD({
        households: hh.data || [], members: mm.data || [],
        link: bookingUrl(window.location.origin, cal.data), rep: me.data?.full_name || user?.user_metadata?.full_name || null,
        firm: String(cl.data?.business_name || "").replace(/\s*·.*$/, "") || null,
        approved: (ap.data || []).filter((r: any) => r.content).map((r: any) => ({ id: r.id, title: r.title || "Approved email", content: r.content })),
      });
    })().catch(() => {});
  }, [scope?.clientId]);
  return d;
}

export function FirmLeadExtras({ lead, lastOutcome, data }: { lead: AnyLead; lastOutcome?: string | null; data: ReturnType<typeof useFirmExtrasData> }) {
  const scope = getAccountScope();
  const firmType = scope?.firmType || "ria";
  // Dec 26 2026: "your client works there" is off for Medicare and final-expense leads (niche matrix, src/lib/firmNiche.ts).
  const matches = useMemo(() => (allowed("clientMatch", nicheOf(firmType, lead as any)) ? matchClients(lead as any, data.households, data.members) : []), [lead, data.households, data.members, firmType]);
  const [visit, setVisit] = useState<WebEvent[]>([]);
  useEffect(() => {
    setVisit([]);
    const at = lead.received_at || lead.created_at;
    if (!scope?.clientId || !at) return;
    const t = Date.parse(at);
    (async () => {
      const { data: forms } = await db.from("website_events").select("event_type, visitor_id, created_at").eq("client_id", scope.clientId)
        .gte("created_at", new Date(t - 180_000).toISOString()).lte("created_at", new Date(t + 180_000).toISOString()).ilike("event_type", "%form%").limit(20);
      const v = pickVisitor(forms || [], at);
      if (!v) return;
      const { data: ev } = await db.from("website_events").select("event_type, path, referrer_host, utm_source, utm_medium, utm_campaign, channel, visitor_id, form_name, created_at")
        .eq("client_id", scope.clientId).eq("visitor_id", v).lte("created_at", new Date(t + 180_000).toISOString()).order("created_at").limit(200);
      setVisit(ev || []);
    })().catch(() => {});
  }, [lead.id, scope?.clientId]);
  const journey = useMemo(() => leadJourney(lead as any, visit), [lead, visit]);

  const vars = { name: lead.owner_name || lead.business_name, rep: data.rep, firm: data.firm, link: data.link };
  const drafts: Draft[] = useMemo(() => [
    ...data.approved.map((a) => ({ key: `ap-${a.id}`, label: `Approved: ${a.title}`, subject: a.title, body: fillTemplate(a.content, vars), starter: false })),
    ...followUpDrafts(firmType, lastOutcome || null, vars),
  ], [data.approved, firmType, lastOutcome, vars.name, vars.rep, vars.firm, vars.link]);
  const [pick, setPick] = useState(0);
  const cur = drafts[Math.min(pick, drafts.length - 1)];
  const [subject, setSubject] = useState(cur?.subject || "");
  const [body, setBody] = useState(cur?.body || "");
  useEffect(() => { setSubject(cur?.subject || ""); setBody(cur?.body || ""); }, [cur?.key, lead.id]);
  const scan = useMemo(() => scanContent(`${subject}\n\n${body}`, { channel: "email", regime: regimeFor(firmType), firmName: data.firm || undefined }), [subject, body, firmType, data.firm]);
  const v = VERDICT[scan.verdict];

  const openMail = async () => {
    if (!lead.email) return toast.error("This lead has no email address.");
    if (scan.verdict === "blocked") return toast.error("The check blocked this wording. Change it first.");
    // Log the check and a note; the rep sends from their own mailbox so the firm's archive keeps it.
    runComplianceCheck({ text: `${subject}\n\n${body}`, channel: "email", regime: regimeFor(firmType), clientId: scope?.clientId, module: "dialer_follow_up", title: subject, firmName: data.firm || undefined, ai: false }).catch(() => {});
    addLeadNote({ leadId: lead.id, body: `Follow-up email drafted (${cur?.starter ? "starter wording" : "approved wording"}): "${subject}". Opened in my email to send.`, category: "follow_up", authorName: data.rep }).catch(() => {});
    window.location.href = mailtoHref(lead.email, subject, body);
  };
  const copyLink = () => data.link && navigator.clipboard.writeText(data.link).then(() => toast.success("Booking link copied"));

  const h = "text-[10px] font-bold uppercase tracking-wider";
  return (
    <div className="mt-4 space-y-4">
      {matches.length > 0 && (
        <div className="rounded-lg border border-[hsla(142,72%,50%,.35)] bg-[hsla(142,72%,50%,.06)] p-2.5">
          <p className={`${h} flex items-center gap-1 text-[hsl(142,72%,62%)]`}><Users className="h-3.5 w-3.5" /> Your client works there</p>
          <ul className="mt-1 space-y-1 text-[13px] text-white/85">{matches.map((m) => <li key={m.householdId}><b>{m.name}</b>{m.status ? <span className="text-white/45"> · {m.status}</span> : null} <span className="text-white/55">— {m.why}</span></li>)}</ul>
          <p className="mt-1 text-[11px] text-white/45">Ask the client before using their name.</p>
        </div>
      )}

      <div>
        <p className={`${h} flex items-center gap-1 text-white/55`}><Route className="h-3.5 w-3.5" /> How they got here</p>
        <ol className="mt-1 space-y-1 border-l border-white/10 pl-3 text-[13px]">
          {journey.map((s, i) => <li key={i}><span className="text-white/85">{s.label}</span>{s.detail ? <span className="block text-[12px] text-white/50">{s.detail}</span> : null}{s.at ? <span className="block text-[10.5px] text-white/35">{new Date(s.at).toLocaleString()}</span> : null}</li>)}
        </ol>
      </div>

      <div className="rounded-lg border border-white/10 p-2.5">
        <p className={`${h} flex items-center gap-1 text-white/55`}><CalendarPlus className="h-3.5 w-3.5" /> Book while you're on the call</p>
        {data.link ? (
          <div className="mt-1 flex gap-2"><input readOnly value={data.link} className="flex-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[12px] text-white/80" /><button onClick={copyLink} className="rounded-md border border-white/15 px-2 text-[11px] text-white/80"><Copy className="h-3.5 w-3.5" /></button></div>
        ) : <p className="mt-1 text-[12px] text-white/50">Set up your booking calendar in Calendar settings to get a link.</p>}
        <p className="mt-1 text-[11px] text-white/40">Send it by email below. Text it only if they've said texts are OK.</p>
      </div>

      <div className="rounded-lg border border-white/10 p-2.5">
        <p className={`${h} flex items-center gap-1 text-white/55`}><Mail className="h-3.5 w-3.5" /> Follow-up email</p>
        <select value={pick} onChange={(e) => setPick(Number(e.target.value))} className="mt-1 w-full rounded-md border border-white/10 bg-[hsl(220,35%,12%)] px-2 py-1 text-[12px] text-white">
          {drafts.map((d, i) => <option key={d.key} value={i}>{d.label}</option>)}
        </select>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1.5 w-full rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[12px] text-white" />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} className="mt-1.5 w-full rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[12px] text-white" />
        <p className="mt-1 flex items-center gap-1 text-[11px]" style={{ color: v.c }}><ShieldAlert className="h-3.5 w-3.5" /> {v.l}{scan.hits.length ? ` · ${scan.hits.slice(0, 2).map((x) => x.label).join(", ")}` : ""}</p>
        {cur?.starter && <p className="mt-0.5 text-[11px] text-white/40">Starter wording. Your firm's approved emails show first once added to the library.</p>}
        <button disabled={!lead.email || scan.verdict === "blocked"} onClick={openMail} className="mt-2 w-full rounded-md bg-[hsl(211,96%,56%)] py-1.5 text-[12px] font-semibold text-white disabled:opacity-50">{lead.email ? "Open in my email to send" : "No email on this lead"}</button>
      </div>
    </div>
  );
}
