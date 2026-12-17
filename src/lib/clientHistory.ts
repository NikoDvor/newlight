import { supabase } from "@/integrations/supabase/client";
import type { ClientFile } from "@/lib/clientFile";

/**
 * Complete client history (Dec 10 2026, Niko): every form answer, every interaction and every meeting —
 * from the first cold touch through closing, onboarding and every service meeting since.
 *
 * Sources: nl_bdr_leads (+ outcome_history, notes), crm_deals (Onboarding Prep / Pay & Sign fields), form_submissions
 * (Discovery Meeting (1) answers, matched by the client's email/phone), bdr_calendar_events (+ metadata, attendees, outcomes,
 * recordings), bdr_call_outcomes, nl_text_sends (message text), nl_email_leads (cold email), notification_send_log
 * (emails/texts the app sent), crm_activities (notes, confirm texts), nl_bdr_objections, proposals,
 * document_envelopes, onboarding_progress, nl_billing_schedule (payments).
 */
const db = supabase as any;

export type InteractionKind = "call" | "text" | "linkedin" | "email" | "meeting" | "outcome" | "note" | "form" | "document" | "payment" | "objection" | "system";
export interface Interaction { at: string; kind: InteractionKind; title: string; detail?: string | null; who?: string | null }

export interface HistMeeting {
  id: string; starts_at: string; created_at: string; title: string | null; kind: string; phase: "sales" | "onboarding" | "service";
  attendance: string | null; result: string | null; next_step: string | null; outcome_notes: string | null; lost: string | null;
  notes: string | null; owner: string | null; attendees: string[]; recording: boolean; transcript: boolean; external: boolean; reschedules: number;
  /** Manual logging (Dec 10 2026): who logged it (= who attended for service staff), recurring series, raw fields for editing. */
  ends_at: string | null; user_id: string | null; series: string | null; loggedBy: string | null; manual: boolean; rawKind: string | null; metadata: any;
}
export interface FormAnswers { label: string; at: string | null; rows: { q: string; a: string }[]; note?: string }

export interface ClientHistory {
  forms: FormAnswers[];
  meetings: HistMeeting[];
  interactions: Interaction[];
  journey: {
    firstTouch: string | null; firstBooked: string | null; discoveryHeld: string | null; closePrep: string | null;
    paySignSent: string | null; paidSigned: string | null; live: string | null;
    touchesBeforeBooking: { calls: number; texts: number; linkedin: number; emails: number };
    salesMeetings: { total: number; held: number; noShows: number; rescheduled: number; cancelled: number };
    onboardingMeetings: { total: number; held: number };
    serviceMeetings: { total: number; held: number; next: string | null; last: string | null };
    daysToClose: number | null;
  };
  objections: { category: string; at: string; kind: string | null }[];
  vault: { files: number; notes: number; openIssues: number; openHomework: number };
}

const pretty = (k: string) => k.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const show = (v: any): string => {
  if (v == null || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.map(show).join(", ");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => `${pretty(k)}: ${show(x)}`).join(" · ");
  return String(v);
};
const phoneFmt = (v: any) => { const d = String(v || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(v || ""); };
/** "won" on a discovery means they moved on to Onboarding Prep (2); on a closing it means they signed. */
const resultLabel = (kind: string, r: string | null) => !r ? "" : r === "won" ? (kind === "discovery" ? "Moved on to Onboarding Prep (2)" : kind === "closing" ? "Won — going to Pay & Sign" : "Done") : r === "another_meeting" ? "Needs another meeting" : pretty(r);
export { resultLabel };
const usd = (n: any) => (n == null || n === "" ? null : `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
const KIND: Record<string, string> = { discovery: "Discovery Meeting (1)", closing: "Closing · Onboarding Prep (2)", pay_sign: "Pay & Sign (3)", onboarding: "Activation Meeting (4)", check_in: "Check-in", service: "Service meeting", phone_call: "Phone call" };
export const meetingKindLabel = (k: string) => KIND[k] || pretty(k || "meeting");

async function batchIn(table: string, cols: string, key: string, ids: string[], extra?: (q: any) => any) {
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    let q = db.from(table).select(cols).in(key, ids.slice(i, i + 200));
    if (extra) q = extra(q);
    const { data } = await q;
    out.push(...(data || []));
  }
  return out;
}

export async function loadClientHistory(f: ClientFile, clientId: string): Promise<ClientHistory> {
  const lead = f.lead, deal = f.deal;
  const leadId: string | null = lead?.id || null;
  const dealId: string | null = deal?.id || null;
  const paidAt = deal?.paid_signed_at ? Date.parse(deal.paid_signed_at) : null;

  // Meetings: the lead's meetings + any meeting booked against this client's account (service, weekly, check-ins).
  const evCols = "id, user_id, title, starts_at, ends_at, recurrence_series_id, created_at, meeting_kind, attendance, notes, metadata, source, is_external, reschedule_count, zoom_transcript, description";
  const [{ data: leadEv }, { data: clientEv }] = await Promise.all([
    leadId ? db.from("bdr_calendar_events").select(evCols).eq("lead_id", leadId) : Promise.resolve({ data: [] }),
    db.from("bdr_calendar_events").select(evCols).eq("client_id", clientId),
  ]);
  const events: any[] = [...(leadEv || []), ...(clientEv || [])].filter((e, i, a) => a.findIndex((x) => x.id === e.id) === i);
  const evIds = events.map((e) => e.id);

  const emailsOf = (f.people || []).map((p) => p.email).filter(Boolean) as string[];
  const [outcomes, attendees, recs, { data: calls }, { data: textLeads }, { data: emailLeads }, { data: acts }, { data: objs },
    { data: proposals }, { data: onboarding }, { data: sends }] = await Promise.all([
    leadId ? db.from("bdr_meeting_outcomes").select("event_id, meeting_kind, attendance, result, next_step, primary_lost_reason, lost_reasons, notes, logged_at, rep_user_id").eq("lead_id", leadId).then((r: any) => r.data || []) : Promise.resolve([]),
    evIds.length ? batchIn("bdr_meeting_attendees", "event_id, name, email", "event_id", evIds) : Promise.resolve([]),
    leadId ? db.from("nl_meeting_recordings").select("event_id, id, transcript, video_path, audio_path, zoom_share_url").eq("lead_id", leadId).then((r: any) => r.data || []) : Promise.resolve([]),
    leadId ? db.from("bdr_call_outcomes").select("logged_at, outcome, objection_type, bdr_user_id").eq("lead_id", leadId).order("logged_at") : Promise.resolve({ data: [] }),
    leadId ? db.from("nl_text_leads").select("id, li_sent_at, li_accepted_at, outcome, outcome_channel, outcome_at, result").eq("lead_id", leadId) : Promise.resolve({ data: [] }),
    leadId ? db.from("nl_email_leads").select("status, sent_at, outcome_at, followup_count, last_followup_at, media_title, sent_from, owner_email").eq("lead_id", leadId) : Promise.resolve({ data: [] }),
    db.from("crm_activities").select("activity_type, activity_note, created_at, created_by").in("related_id", [leadId, dealId, clientId].filter(Boolean)).order("created_at"),
    leadId ? db.from("nl_bdr_objections").select("objection_category, created_at, meeting_kind").eq("lead_id", leadId).order("created_at") : Promise.resolve({ data: [] }),
    dealId ? db.from("proposals").select("proposal_title, proposal_status, setup_fee, monthly_fee, contract_term, offer_summary, sent_at, viewed_at, accepted_at, declined_at, created_at").eq("deal_id", dealId).order("created_at") : Promise.resolve({ data: [] }),
    db.from("onboarding_progress").select("*").eq("client_id", clientId).limit(1),
    db.from("notification_send_log").select("created_at, channel, recipient_email, recipient_phone, subject, body_preview, action_type, send_status")
      .or([`client_id.eq.${clientId}`, ...emailsOf.map((e) => `recipient_email.eq."${e}"`)].join(",")).order("created_at").limit(500),
  ]);
  // Vault (meeting files, notes, issues, homework) — table may not exist yet on older databases.
  const { data: vaultRows } = await db.from("client_vault_items").select("kind, title, body, status, assigned_to, created_at, done_at, file_name").eq("client_id", clientId).then((r: any) => r, () => ({ data: [] }));
  const vault = (vaultRows || []) as any[];
  const tIds = ((textLeads || []) as any[]).map((t) => t.id);
  const texts: any[] = tIds.length ? await batchIn("nl_text_sends", "channel, body, sent_at, created_at", "text_lead_id", tIds) : [];

  // People names for owners / reps.
  const userIds = Array.from(new Set([...events.map((e) => e.user_id), ...((calls || []) as any[]).map((c) => c.bdr_user_id), ...((acts || []) as any[]).map((a) => a.created_by)].filter(Boolean)));
  const { data: emps } = userIds.length ? await db.from("employee_profiles").select("user_id, full_name").in("user_id", userIds) : { data: [] };
  const nm = new Map(((emps || []) as any[]).map((e) => [e.user_id, e.full_name]));

  // ---- Meetings ----
  const outByEvent = new Map<string, any>();
  (outcomes as any[]).forEach((o) => { if (o.event_id) outByEvent.set(o.event_id, o); });
  const meetings: HistMeeting[] = events.map((e) => {
    const o = outByEvent.get(e.id);
    const md = e.metadata && typeof e.metadata === "object" ? e.metadata : {};
    const kind = md.channel === "phone" ? "phone_call" : e.meeting_kind || (e.source === "service_meeting" || e.source === "admin_weekly_recurring" ? "service" : "meeting");
    const t = Date.parse(e.starts_at);
    const phase: HistMeeting["phase"] = md.phase === "service" || md.phase === "onboarding" || md.phase === "sales" ? md.phase
      : kind === "onboarding" ? "onboarding"
      : ["service", "check_in"].includes(kind) || e.source === "service_meeting" || e.source === "admin_weekly_recurring" || (paidAt != null && t > paidAt && !["discovery", "closing", "pay_sign"].includes(kind)) ? "service" : "sales";
    const rec = (recs as any[]).find((r) => r.event_id === e.id);
    return {
      id: e.id, starts_at: e.starts_at, created_at: e.created_at, title: e.title, kind, phase,
      attendance: o?.attendance || e.attendance || null, result: o?.result || null, next_step: o?.next_step || null,
      outcome_notes: o?.notes || null, lost: o?.primary_lost_reason || (Array.isArray(o?.lost_reasons) && o.lost_reasons.length ? o.lost_reasons.join(", ") : null),
      notes: e.notes || e.description || null, owner: md.logged_by_name || nm.get(e.user_id) || null,
      attendees: (attendees as any[]).filter((a) => a.event_id === e.id).map((a) => a.name || a.email).filter(Boolean),
      recording: !!(rec && (rec.video_path || rec.audio_path || rec.zoom_share_url)), transcript: !!(e.zoom_transcript || rec?.transcript),
      external: !!e.is_external, reschedules: Number(e.reschedule_count || 0),
      ends_at: e.ends_at || null, user_id: e.user_id || null, series: e.recurrence_series_id || null,
      loggedBy: md.logged_by_name || null, manual: !!md.manual_log, rawKind: e.meeting_kind || null, metadata: md,
    };
  }).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  // ---- Forms ----
  const forms: FormAnswers[] = [];
  // Discovery Meeting (1) — the booking: who booked, contact details, and the booking form's answers.
  const disc = events.filter((e) => e.meeting_kind === "discovery").sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  const f1rows: { q: string; a: string }[] = [];
  if (disc?.metadata) {
    const m = disc.metadata;
    if (m.customer_name) f1rows.push({ q: "Name", a: m.customer_name });
    if (m.business_name) f1rows.push({ q: "Business", a: m.business_name });
    if (m.email) f1rows.push({ q: "Email", a: m.email });
    if (m.phone) f1rows.push({ q: "Phone", a: phoneFmt(m.phone) });
    if (m.sms_consent != null) f1rows.push({ q: "Agreed to texts", a: m.sms_consent ? `Yes${m.sms_consent_at ? ` (${new Date(m.sms_consent_at).toLocaleString()})` : ""}` : "No" });
    f1rows.push({ q: "Booked by", a: m.via === "meeting_link" ? "Client, from a meeting link" : disc.source === "booking_form" || disc.source === "round_robin" ? "Client, on the booking page" : `${nm.get(disc.user_id) || "Salesman"} (from the dialer)` });
  }
  if (disc?.notes) f1rows.push({ q: "Notes at booking", a: disc.notes });
  // Booking-form answers: submissions to any NewLight booking form whose answers carry this client's email or phone.
  const contactKeys = [lead?.email, lead?.phone, lead?.owner_direct_phone, f.client?.owner_email, f.client?.owner_phone, disc?.metadata?.email, disc?.metadata?.phone]
    .filter(Boolean).map((x: string) => String(x).toLowerCase().replace(/[^a-z0-9@.]/g, ""));
  // Linked answers first (Dec 10 2026: bookings save the form_submission_id on the meeting); older bookings fall back to matching.
  const linkedIds = events.map((e) => e.metadata?.form_submission_id).filter(Boolean) as string[];
  const seenSubs = new Set<string>();
  if (linkedIds.length) {
    const subs = await batchIn("form_submissions", "id, form_id, submission_data, submitted_at, created_at", "id", linkedIds);
    const fields = subs.length ? await batchIn("form_fields", "form_id, field_key, field_label", "form_id", Array.from(new Set(subs.map((x) => x.form_id)))) : [];
    subs.forEach((sub) => {
      seenSubs.add(sub.id);
      const lab = new Map(fields.filter((x) => x.form_id === sub.form_id).map((x) => [x.field_key, x.field_label]));
      f1rows.push(...Object.entries(sub.submission_data || {}).map(([k, v]) => ({ q: lab.get(k) || pretty(k), a: show(v) })));
    });
  }
  if (disc?.metadata?.modules_of_interest) f1rows.push({ q: "Interested in", a: show(disc.metadata.modules_of_interest) });
  if (disc?.metadata?.has_sales_team != null) f1rows.push({ q: "Has a sales team", a: show(disc.metadata.has_sales_team) });
  if (contactKeys.length && !linkedIds.length) {
    const { data: cals } = await db.from("bdr_calendars").select("booking_form_id, closing_booking_form_id, payment_booking_form_id");
    const formIds = Array.from(new Set(((cals || []) as any[]).flatMap((c) => [c.booking_form_id, c.closing_booking_form_id, c.payment_booking_form_id]).filter(Boolean)));
    if (formIds.length) {
      const subs = await batchIn("form_submissions", "id, form_id, submission_data, submitted_at, created_at", "form_id", formIds as string[], (q) => q.order("created_at", { ascending: false }).limit(1000));
      const mine = subs.filter((s) => !seenSubs.has(s.id)).filter((s) => {
        const txt = JSON.stringify(s.submission_data || {}).toLowerCase().replace(/[^a-z0-9@.]/g, "");
        return contactKeys.some((k) => k.length >= 7 && txt.includes(k));
      });
      if (mine.length) {
        const fields = await batchIn("form_fields", "form_id, field_key, field_label, field_order", "form_id", Array.from(new Set(mine.map((s) => s.form_id))));
        const { data: fnames } = await db.from("client_forms").select("id, form_name").in("id", Array.from(new Set(mine.map((s) => s.form_id))));
        mine.forEach((s) => {
          const lab = new Map(fields.filter((x) => x.form_id === s.form_id).map((x) => [x.field_key, x.field_label]));
          const rows = Object.entries(s.submission_data || {}).map(([k, v]) => ({ q: lab.get(k) || pretty(k), a: show(v) }));
          const fname = ((fnames || []) as any[]).find((x) => x.id === s.form_id)?.form_name;
          forms.push({ label: `Booking form answers${fname ? ` · ${fname}` : ""}`, at: s.submitted_at || s.created_at, rows });
        });
      }
    }
  }
  forms.unshift({ label: "Discovery Meeting (1) booking", at: disc?.created_at || null, rows: f1rows, note: disc ? undefined : lead?.skipped_discovery ? "Skipped — went straight to Onboarding Prep (2)." : "No discovery booking on file." });

  // Onboarding Prep (2) — Onboarding Prep (deal + lead fields it writes).
  const pkg: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
  const f2: { q: string; a: string }[] = [];
  const add = (q: string, v: any) => { if (v != null && v !== "" && !(Array.isArray(v) && !v.length)) f2.push({ q, a: show(v) }); };
  if (deal) {
    add("Package", pkg[deal.package] || deal.package);
    add("Pricing model", deal.pricing_model === "commission" ? "Commission" : deal.pricing_model === "retainer" ? "Retainer" : deal.pricing_model);
    add("Billing", deal.billing_cadence === "annual" ? "Annual" : deal.billing_cadence === "monthly" ? "Monthly" : deal.billing_cadence);
    add("Setup fee", usd(deal.initial_fee));
    add(deal.billing_cadence === "annual" ? "Annual amount (first year)" : "Monthly", deal.billing_cadence === "annual" ? usd(deal.annual_amount_first) : usd(deal.recurring_fee));
    add("Annual renewal amount", usd(deal.annual_amount_renewal));
    add("Commission (year 1 / after)", deal.commission_rate != null ? `${deal.commission_rate}%${deal.commission_rate_ongoing != null ? ` / ${deal.commission_rate_ongoing}%` : ""}` : null);
    add("Average client value", usd(deal.avg_client_value));
    add("Payment plan", deal.payment_plan ? `${pretty(String(deal.payment_plan))}${deal.payment_plan_total ? ` · ${usd(deal.payment_plan_total)} total` : ""}` : null);
    add("Guarantee", deal.has_guarantee ? "90-day guarantee" : deal.has_guarantee === false ? "None" : null);
    add("Custom price", deal.custom_pricing ? `Yes · ${pretty(String(deal.price_approval_status || ""))}` : null);
    add("Success measure (KPI)", deal.retainer_kpi);
    add("FINRA member", deal.client_is_finra_member);
    add("Data retention (days)", deal.data_retention_days);
    add("Closing notes", deal.closing_notes);
  }
  if (lead) {
    add("Modules of interest", lead.modules_of_interest);
    add("Has a sales team", lead.has_sales_team);
    add("Sales team size", lead.sales_team_size);
    add("Booking system", lead.booking_system_platform || lead.booking_platform);
  }
  forms.splice(forms.findIndex((x) => x.label.startsWith("Discovery Meeting (1)")) + 1, 0, { label: "Onboarding Prep (2)", at: deal?.close_prep_completed_at || null, rows: f2, note: deal?.close_prep_completed_at ? undefined : "Not filled in yet." });

  // Pay & Sign (3) — Pay & Sign.
  const docs = f.documents || [];
  const agreement = docs.find(({ env }) => env.id === deal?.service_agreement_envelope_id) || docs[0];
  const f3: { q: string; a: string }[] = [];
  const add3 = (q: string, v: any) => { if (v != null && v !== "") f3.push({ q, a: show(v) }); };
  if (deal) {
    add3("Sent", deal.pay_sign_sent_at ? new Date(deal.pay_sign_sent_at).toLocaleString() : null);
    add3("Last re-sent", deal.pay_sign_last_sent_at && deal.pay_sign_last_sent_at !== deal.pay_sign_sent_at ? new Date(deal.pay_sign_last_sent_at).toLocaleString() : null);
    add3("Opened", agreement?.env?.viewed_at ? new Date(agreement.env.viewed_at).toLocaleString() : null);
    add3("Status", pretty(String(deal.pay_sign_status || "")) || null);
    add3("Setup paid by", deal.setup_method === "wire" ? "Wire" : deal.setup_method === "stripe" ? "Card / ACH (Stripe)" : null);
    add3("Card / bank saved for renewals", deal.recurring_method_saved_at ? new Date(deal.recurring_method_saved_at).toLocaleString() : null);
    add3("Signed & paid", deal.paid_signed_at ? new Date(deal.paid_signed_at).toLocaleString() : null);
    (agreement?.signatures || []).forEach((s: any) => add3("Signature", `${s.signer_name} (${s.signer_email}) · ${new Date(s.signed_at).toLocaleString()}${s.ip_address ? ` · IP ${s.ip_address}` : ""}`));
  }
  ((proposals || []) as any[]).forEach((p) => add3(`Proposal · ${p.proposal_title || "Proposal"}`, `${pretty(String(p.proposal_status || ""))}${p.setup_fee ? ` · setup ${usd(p.setup_fee)}` : ""}${p.monthly_fee ? ` · ${usd(p.monthly_fee)}/mo` : ""}${p.offer_summary ? ` · ${p.offer_summary}` : ""}`));
  forms.splice(forms.findIndex((x) => x.label.startsWith("Onboarding Prep (2)")) + 1, 0, { label: "Pay & Sign (3)", at: deal?.paid_signed_at || deal?.pay_sign_sent_at || null, rows: f3, note: deal?.pay_sign_sent_at ? undefined : "Not sent yet." });

  // Activation Meeting (4) — Live.
  const ob = ((onboarding || []) as any[])[0];
  const f4: { q: string; a: string }[] = [];
  if (deal?.fully_activated_at) f4.push({ q: "Live since", a: new Date(deal.fully_activated_at).toLocaleString() });
  if (ob) {
    ["business_info", "website_connected", "google_business_connected", "review_platform_connected", "ad_account_connected", "crm_setup", "team_setup", "launch_ready"]
      .forEach((k) => { if (k in ob) f4.push({ q: pretty(k), a: show(ob[k]) }); });
  }
  const obm = meetings.filter((m) => m.phase === "onboarding");
  if (obm.length) f4.push({ q: "Onboarding meetings", a: obm.map((m) => `${new Date(m.starts_at).toLocaleDateString()} · ${m.attendance || "pending"}`).join(" | ") });
  forms.splice(forms.findIndex((x) => x.label.startsWith("Pay & Sign (3)")) + 1, 0, { label: "Activation Meeting (4) · Live", at: deal?.fully_activated_at || null, rows: f4, note: f4.length ? undefined : "Not live yet." });

  // ---- Every interaction ----
  const I: Interaction[] = [];
  ((calls || []) as any[]).forEach((c) => I.push({ at: c.logged_at, kind: "call", title: `Call · ${pretty(String(c.outcome || "logged"))}`, detail: c.objection_type ? `Objection: ${pretty(c.objection_type)}` : null, who: nm.get(c.bdr_user_id) || null }));
  texts.forEach((t) => I.push({ at: t.sent_at || t.created_at, kind: t.channel === "linkedin" || String(t.channel).startsWith("li") ? "linkedin" : "text", title: t.channel === "linkedin" || String(t.channel).startsWith("li") ? "LinkedIn message" : "Text message", detail: t.body || null }));
  ((textLeads || []) as any[]).forEach((t) => {
    if (t.li_sent_at) I.push({ at: t.li_sent_at, kind: "linkedin", title: "LinkedIn connection request" });
    if (t.li_accepted_at) I.push({ at: t.li_accepted_at, kind: "linkedin", title: "LinkedIn connection accepted" });
    if (t.outcome_at) I.push({ at: t.outcome_at, kind: t.outcome_channel === "linkedin" ? "linkedin" : "text", title: `Reply · ${pretty(String(t.outcome || t.result || "replied"))}` });
  });
  ((emailLeads || []) as any[]).forEach((e) => {
    if (e.sent_at) I.push({ at: e.sent_at, kind: "email", title: "Cold email sent", detail: [e.media_title ? `About: ${e.media_title}` : null, e.sent_from ? `From ${e.sent_from}` : null, e.followup_count ? `${e.followup_count} follow-up(s)` : null].filter(Boolean).join(" · ") || null });
    if (e.outcome_at) I.push({ at: e.outcome_at, kind: "email", title: `Email reply · ${pretty(String(e.status || "replied"))}` });
  });
  ((sends || []) as any[]).forEach((s) => I.push({ at: s.created_at, kind: s.channel === "sms" ? "text" : "email", title: `${s.channel === "sms" ? "Text" : "Email"} from the app · ${s.subject || pretty(String(s.action_type || ""))}`, detail: [s.recipient_email || s.recipient_phone, s.body_preview, s.send_status && s.send_status !== "sent" ? s.send_status : null].filter(Boolean).join(" · ") || null }));
  meetings.forEach((m) => {
    I.push({ at: m.created_at, kind: "meeting", title: `${meetingKindLabel(m.kind)} booked for ${new Date(m.starts_at).toLocaleString()}`, who: m.owner });
    if (Date.parse(m.starts_at) <= Date.now() || m.attendance) I.push({ at: m.starts_at, kind: "meeting", title: `${meetingKindLabel(m.kind)} · ${m.attendance ? pretty(m.attendance) : "no outcome logged"}`, detail: m.attendees.length ? `With ${m.attendees.join(", ")}` : null, who: m.owner });
  });
  (outcomes as any[]).forEach((o) => I.push({ at: o.logged_at, kind: "outcome", title: `Outcome · ${meetingKindLabel(o.meeting_kind)} · ${o.result ? resultLabel(o.meeting_kind, o.result) : pretty(String(o.attendance || ""))}`, detail: [o.next_step ? `Next: ${pretty(o.next_step)}` : null, o.primary_lost_reason ? `Lost: ${pretty(o.primary_lost_reason)}` : null, o.notes].filter(Boolean).join(" · ") || null, who: nm.get(o.rep_user_id) || null }));
  ((acts || []) as any[]).forEach((a) => I.push({ at: a.created_at, kind: "note", title: pretty(String(a.activity_type || "Note")), detail: a.activity_note, who: nm.get(a.created_by) || null }));
  ((objs || []) as any[]).forEach((o) => I.push({ at: o.created_at, kind: "objection", title: `Objection · ${pretty(String(o.objection_category))}`, detail: o.meeting_kind ? `On the ${meetingKindLabel(o.meeting_kind)}` : null }));
  (Array.isArray(lead?.outcome_history) ? lead.outcome_history : []).forEach((h: any) => { if (h?.timestamp) I.push({ at: h.timestamp, kind: "system", title: h.label || pretty(String(h.outcome || "Update")), detail: h.notes || h.note || null }); });
  forms.forEach((x) => { if (x.at && x.label.startsWith("Form")) I.push({ at: x.at, kind: "form", title: `${x.label} ${x.label.startsWith("Pay & Sign (3)") ? "— signed & paid" : "completed"}` }); });
  docs.forEach(({ env }) => {
    if (env.sent_at) I.push({ at: env.sent_at, kind: "document", title: `Sent: ${env.title}` });
    if (env.viewed_at) I.push({ at: env.viewed_at, kind: "document", title: `Opened: ${env.title}` });
    if (env.completed_at) I.push({ at: env.completed_at, kind: "document", title: `Signed: ${env.title}` });
  });
  (f.schedule || []).forEach((s: any) => { if (s.paid_at) I.push({ at: s.paid_at, kind: "payment", title: `Paid ${usd(s.amount)} · ${s.label || s.kind}`, detail: s.method === "wire" ? "Wire" : "Card / ACH" }); });
  if (lead?.customer_notes) I.push({ at: lead.created_at, kind: "note", title: "Customer notes", detail: lead.customer_notes });
  if (lead?.notes) I.push({ at: lead.created_at, kind: "note", title: "Lead notes", detail: lead.notes });
  vault.forEach((v) => {
    const label = v.kind === "file" ? "File shown" : v.kind === "note" ? "Meeting notes" : v.kind === "issue" ? "Issue raised" : "Homework";
    I.push({ at: v.created_at, kind: v.kind === "file" ? "document" : "note", title: `${label} · ${v.title}`, detail: [v.file_name, v.body, v.kind === "homework" && v.assigned_to ? `Owed by ${v.assigned_to === "client" ? "the client" : "NewLight"}` : null].filter(Boolean).join(" · ") || null });
    if (v.done_at) I.push({ at: v.done_at, kind: "note", title: `${label} done · ${v.title}` });
  });
  const interactions = I.filter((x) => x.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));

  // ---- Journey ----
  const firstBookedAt = disc?.created_at || meetings.find((m) => m.phase === "sales")?.created_at || null;
  const before = (at: string) => !firstBookedAt || at < firstBookedAt;
  const touch = (k: InteractionKind) => interactions.filter((x) => x.kind === k && before(x.at) && !x.title.startsWith("Reply") && !x.title.includes("from the app")).length;
  const touchKinds: InteractionKind[] = ["call", "text", "linkedin", "email"];
  const firstTouch = interactions.filter((x) => touchKinds.includes(x.kind)).map((x) => x.at).sort()[0] || firstBookedAt;
  const sales = meetings.filter((m) => m.phase === "sales");
  const held = (arr: HistMeeting[]) => arr.filter((m) => m.attendance === "attended" || m.attendance === "showed" || m.result != null && m.attendance !== "no_show").length;
  const svc = meetings.filter((m) => m.phase === "service");
  const upcomingSvc = svc.filter((m) => Date.parse(m.starts_at) > Date.now());
  const pastSvc = svc.filter((m) => Date.parse(m.starts_at) <= Date.now());
  const discHeld = sales.find((m) => m.kind === "discovery" && (m.attendance === "attended" || m.result));

  return {
    forms, meetings, interactions,
    vault: {
      files: vault.filter((v) => v.kind === "file").length, notes: vault.filter((v) => v.kind === "note").length,
      openIssues: vault.filter((v) => v.kind === "issue" && v.status === "open").length, openHomework: vault.filter((v) => v.kind === "homework" && v.status === "open").length,
    },
    objections: ((objs || []) as any[]).map((o) => ({ category: o.objection_category, at: o.created_at, kind: o.meeting_kind })),
    journey: {
      firstTouch, firstBooked: firstBookedAt, discoveryHeld: discHeld?.starts_at || null,
      closePrep: deal?.close_prep_completed_at || null, paySignSent: deal?.pay_sign_sent_at || null,
      paidSigned: deal?.paid_signed_at || null, live: deal?.fully_activated_at || null,
      touchesBeforeBooking: { calls: touch("call"), texts: touch("text"), linkedin: touch("linkedin"), emails: touch("email") },
      salesMeetings: {
        total: sales.length, held: held(sales),
        noShows: sales.filter((m) => m.attendance === "no_show").length,
        rescheduled: sales.filter((m) => m.attendance === "rescheduled").length + sales.reduce((t, m) => t + (m.attendance === "rescheduled" ? 0 : m.reschedules), 0),
        cancelled: sales.filter((m) => m.attendance === "cancelled").length,
      },
      onboardingMeetings: { total: obm.length, held: held(obm) },
      serviceMeetings: { total: svc.length, held: held(pastSvc), next: upcomingSvc[0]?.starts_at || null, last: pastSvc[pastSvc.length - 1]?.starts_at || null },
      daysToClose: firstTouch && deal?.paid_signed_at ? Math.max(0, Math.round((Date.parse(deal.paid_signed_at) - Date.parse(firstTouch)) / 86_400_000)) : null,
    },
  };
}
