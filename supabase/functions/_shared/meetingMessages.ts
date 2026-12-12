// The ONE place a prospect is texted or emailed about a NewLight sales meeting:
//   booked / moved confirmation, the 48h · 24h · 5h · 2h · 15m reminders, and the no-show / lost / thank-you messages.
// When, to whom and with which words is decided in meetingMessageRules.ts (pure, tested). Every send goes through
// sendLog (logged with the meeting, lead and step), and each (meeting, step, channel) is claimed once in
// nl_meeting_message_marks, so calling any of this twice never sends twice.
// deno-lint-ignore-file no-explicit-any
import { deliverEmail, deliverSms } from "./sendLog.ts";
import { buildIcs, icsAttachment, icsSeq, icsUid, type MailAttachment } from "./meetingIcs.ts";
import { clientEmailsAllowed, isProspectMeeting, validEmail } from "./manualMeetingLogic.ts";
import { loadAttendees } from "./meetingAttendees.ts";
import { escHtml, repContact } from "./mail.ts";
import {
  dueSteps, e164, type EmailCopy, firstName, HELP_EMAIL, HELP_PHONE, isQuiet, LINK_STEPS, type OutcomeKind, outcomeEmail, outcomeKind,
  outcomeText, planSchedule, type StepKey, stepEmail, stepText, tzFor, type Vars, withStop,
} from "./meetingMessageRules.ts";

const APP = "https://newlight-app.com";
export const MSG_EVENT_COLS = "id, user_id, client_id, lead_id, calendar_id, title, source, starts_at, ends_at, created_at, attendance, metadata, zoom_join_url, is_external, recurrence_series_id, reschedule_count";
const SKIP_SOURCES = ["dialer", "sdr_mirror", "admin_weekly_recurring"];

/** A NewLight sales meeting with a prospect that we are allowed to message about. */
export function messagesApply(evt: any): boolean {
  if (!evt || evt.client_id || evt.is_external || evt.recurrence_series_id) return false;
  if (SKIP_SOURCES.includes(String(evt.source || ""))) return false;
  if (evt.attendance === "cancelled" || evt.attendance === "rescheduled") return false;
  return isProspectMeeting(evt) && clientEmailsAllowed(evt.metadata);
}
const baseMs = (evt: any) => new Date((evt.metadata?.msg_base_at as string) || evt.created_at || Date.now()).getTime();
const isMoved = (evt: any) => evt.metadata?.msg_moved === true || Number(evt.reschedule_count || 0) > 0;

interface Ctx {
  first: string; name: string; business: string; email: string | null; phone: string | null; tz: string;
  rep: string; rebook: string | null; context: string;
}
async function loadCtx(sb: any, evt: any): Promise<Ctx> {
  const meta = (evt.metadata || {}) as Record<string, any>;
  const [{ data: lead }, { data: cal }, rep] = await Promise.all([
    evt.lead_id ? sb.from("nl_bdr_leads").select("owner_name, business_name, email, phone, owner_direct_phone, state").eq("id", evt.lead_id).maybeSingle() : Promise.resolve({ data: null }),
    evt.calendar_id ? sb.from("bdr_calendars").select("booking_slug, timezone").eq("id", evt.calendar_id).maybeSingle() : Promise.resolve({ data: null }),
    repContact(sb, evt.user_id),
  ]);
  const name = String(meta.customer_name || lead?.owner_name || "").trim();
  const business = String(meta.business_name || lead?.business_name || "").trim();
  return {
    name, business, first: firstName(name),
    email: validEmail(meta.email) ?? validEmail(lead?.email),
    phone: e164(meta.phone) ?? e164(lead?.owner_direct_phone) ?? e164(lead?.phone),
    tz: tzFor(lead?.state, cal?.timezone),
    rep: String(rep.name || "").trim(),
    rebook: cal?.booking_slug ? `${APP}/sales/meet/${cal.booking_slug}` : null,
    context: `${name} ${business} ${evt.title || ""}`,
  };
}

/** Claims one (meeting, step, channel). False = already handled. */
async function claim(sb: any, key: string, step: string, channel: string): Promise<boolean> {
  const { error } = await sb.from("nl_meeting_message_marks").insert({ key, step, channel });
  return !error;
}

function brandedHtml(first: string, c: EmailCopy): string {
  const p = (s: string) => `<p style="font-size:15px;line-height:1.6;margin:0 0 12px;color:#1f2937;">${escHtml(s)}</p>`;
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#111;">
<div style="max-width:560px;margin:0 auto;padding:28px 20px;">
  <div style="background:#001A3D;border-radius:12px 12px 0 0;padding:18px 24px;"><span style="font-size:13px;letter-spacing:.24em;color:#00B4FF;font-weight:700;">NEWLIGHT</span></div>
  <div style="background:#ffffff;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:26px 24px;">
    <h1 style="font-size:21px;margin:0 0 14px;color:#001A3D;">${escHtml(c.heading)}</h1>
    ${p(`Hi ${first},`)}${c.lines.map(p).join("")}
    ${c.button ? `<p style="margin:20px 0 6px;"><a href="${escHtml(c.button.url)}" style="display:inline-block;background:#00B4FF;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:700;font-size:15px;">${escHtml(c.button.label)}</a></p>
    <p style="font-size:12px;color:#6b7280;word-break:break-all;margin:0 0 12px;">${escHtml(c.button.url)}</p>` : ""}
    <p style="font-size:13px;color:#6b7280;line-height:1.6;margin:18px 0 0;">Questions? ${HELP_PHONE} or <a href="mailto:${HELP_EMAIL}" style="color:#0077cc;">${HELP_EMAIL}</a></p>
  </div>
  <p style="font-size:11px;color:#9ca3af;text-align:center;margin:14px 0 0;">NewLight · ${HELP_PHONE}</p>
</div></body></html>`;
}
const brandedText = (first: string, c: EmailCopy) =>
  [`Hi ${first},`, "", ...c.lines, c.button ? `\n${c.button.label}: ${c.button.url}` : "", "", `Questions? ${HELP_PHONE} or ${HELP_EMAIL}`, "– NewLight"].filter((l) => l !== "").join("\n");

function clientIcs(evt: any, withLink: boolean): MailAttachment[] {
  const meta = evt.metadata || {};
  const end = evt.ends_at || new Date(new Date(evt.starts_at).getTime() + 30 * 60000).toISOString();
  const zoom = withLink ? evt.zoom_join_url : null;
  const ics = buildIcs({
    uid: icsUid(evt.id, meta), sequence: icsSeq(meta) + (withLink ? 1 : 0), method: "PUBLISH", title: "Meeting with NewLight",
    startsAt: evt.starts_at, endsAt: end,
    description: zoom ? `Join the Zoom meeting: ${zoom}` : "Your Zoom link arrives by text and email 2 hours before the meeting.",
    location: zoom || undefined,
  });
  return [icsAttachment(ics, "PUBLISH", "meeting.ics")];
}

/** One text to a prospect: skips do-not-call, landlines, invalid numbers and opt-outs (logged as held back), adds STOP on the first text. */
async function textProspect(sb: any, a: { phone: string; leadId: string | null; eventId: string; step: string; body: string; ctx: string; block?: string | null }) {
  let block = a.block || null, first = false;
  if (!block) {
    const { data, error } = await sb.rpc("nl_meeting_text_check", { _phone: a.phone, _lead: a.leadId });
    if (error) block = `could not check the number: ${error.message}`;
    else { block = data?.block || null; first = data?.first === true; }
  }
  return await deliverSms({
    to: a.phone, body: withStop(a.body, first), template: `meeting-${a.step}`, block, allowTestSms: true, testContext: a.ctx,
    meta: { event_id: a.eventId, lead_id: a.leadId, step: a.step },
  });
}

/** They met within the last few hours: the thank-you text announces the next meeting, so its own "booked" text is skipped. */
async function justMet(sb: any, evt: any, nowMs: number): Promise<boolean> {
  if (!evt.lead_id) return false;
  const { data } = await sb.from("bdr_calendar_events").select("id").eq("lead_id", evt.lead_id).neq("id", evt.id).is("client_id", null)
    .gt("starts_at", new Date(nowMs - 6 * 3600_000).toISOString()).lt("starts_at", new Date(nowMs).toISOString())
    .or("attendance.is.null,attendance.not.in.(cancelled,rescheduled,no_show)").not("source", "in", `(${SKIP_SOURCES.join(",")})`).limit(1);
  return (data || []).length > 0;
}

/** Sends one step of a meeting's schedule (email and/or text). Safe to call again: each part goes out once. */
export async function sendStep(sb: any, evt: any, step: StepKey, want: { email: boolean; sms: boolean }, nowMs = Date.now()): Promise<Record<string, unknown>> {
  if (!messagesApply(evt)) return { step, skipped: "not_a_prospect_meeting" };
  const c = await loadCtx(sb, evt);
  const zoom = LINK_STEPS.includes(step) ? (evt.zoom_join_url as string | null) : null;
  const v: Vars = { first: c.first, rep: c.rep, startMs: new Date(evt.starts_at).getTime(), nowMs, tz: c.tz, zoom, rebook: c.rebook, moved: isMoved(evt) };
  const meta = { event_id: evt.id, lead_id: evt.lead_id ?? null, step };
  const out: Record<string, unknown> = { step };
  const copy = stepEmail(step, v);
  const attachments = step === "booked" ? clientIcs(evt, false) : step === "h2" && zoom ? clientIcs(evt, true) : undefined;

  if (want.email) {
    if (!c.email) out.email = "no_email";
    else if (await claim(sb, evt.id, step, "email")) {
      out.email = (await deliverEmail({ to: c.email, subject: copy.subject, html: brandedHtml(c.first, copy), text: brandedText(c.first, copy), attachments, template: `meeting-${step}`, meta, testContext: c.context })).status;
    } else out.email = "already";
  }
  if (want.sms) {
    if (!c.phone) out.sms = "no_phone";
    else if (isQuiet(nowMs, c.tz)) out.sms = "quiet_hours_later"; // the 5-minute scan sends it at 4 AM
    else if (await claim(sb, evt.id, step, "sms")) {
      const replaced = step === "booked" && !v.moved && await justMet(sb, evt, nowMs);
      out.sms = (await textProspect(sb, { phone: c.phone, leadId: evt.lead_id ?? null, eventId: evt.id, step, body: stepText(step, v), ctx: c.context,
        block: replaced ? "covered by the thank-you text after today's meeting" : null })).status;
    } else out.sms = "already";
  }

  // Extra attendees: the same message by email; by text only if they opted in from their email.
  let attendees = 0;
  for (const a of await loadAttendees(sb, evt.id)) {
    const first = firstName(a.name);
    if (want.email && a.email && await claim(sb, evt.id, step, `email:${a.id}`)) {
      await deliverEmail({ to: a.email, subject: copy.subject, html: brandedHtml(first, copy), text: brandedText(first, copy), attachments, template: `meeting-${step}`, meta: { ...meta, attendee_id: a.id }, testContext: c.context });
      attendees++;
    }
    const phone = a.sms_consent ? e164(a.phone) : null;
    if (want.sms && phone && !isQuiet(nowMs, c.tz) && await claim(sb, evt.id, step, `sms:${a.id}`)) {
      await textProspect(sb, { phone, leadId: null, eventId: evt.id, step, body: stepText(step, { ...v, first }), ctx: c.context });
    }
  }
  if (attendees) out.attendees = attendees;
  if (step === "booked" && out.email === "sent" && !evt.metadata?.client_invited_at) {
    const { data: cur } = await sb.from("bdr_calendar_events").select("metadata").eq("id", evt.id).maybeSingle();
    await sb.from("bdr_calendar_events").update({ metadata: { ...(cur?.metadata || evt.metadata || {}), client_invited_at: new Date().toISOString() } }).eq("id", evt.id);
  }
  return out;
}

/** The confirmation right after a meeting is booked, added or given a new row. Never throws. */
export async function sendBooked(sb: any, eventId: string, moved = false): Promise<Record<string, unknown>> {
  try {
    const { data: evt } = await sb.from("bdr_calendar_events").select(MSG_EVENT_COLS).eq("id", eventId).maybeSingle();
    if (!evt) return { skipped: "gone" };
    if (moved) evt.metadata = { ...(evt.metadata || {}), msg_moved: true };
    if (!(new Date(evt.starts_at).getTime() > Date.now())) return { skipped: "in_the_past" };
    return await sendStep(sb, evt, "booked", { email: true, sms: true });
  } catch (e) { console.error("[meeting messages] booked failed", (e as Error).message); return { error: (e as Error).message }; }
}

/** A meeting's time changed in place: the schedule starts over from now and the prospect is told the new time. Never throws. */
export async function sendMoved(sb: any, eventId: string): Promise<Record<string, unknown>> {
  try {
    const { data: evt } = await sb.from("bdr_calendar_events").select(MSG_EVENT_COLS).eq("id", eventId).maybeSingle();
    if (!evt) return { skipped: "gone" };
    await sb.from("nl_meeting_message_marks").delete().eq("key", evt.id);
    const metadata = { ...(evt.metadata || {}), msg_base_at: new Date().toISOString(), msg_moved: true };
    await sb.from("bdr_calendar_events").update({ metadata }).eq("id", evt.id);
    return await sendStep(sb, { ...evt, metadata }, "booked", { email: true, sms: true });
  } catch (e) { console.error("[meeting messages] moved failed", (e as Error).message); return { error: (e as Error).message }; }
}

/** Run every 5 minutes: sends whatever is due now for every upcoming sales meeting. */
export async function runMessageSchedule(sb: any, nowMs = Date.now()): Promise<Array<Record<string, unknown>>> {
  const now = new Date(nowMs).toISOString();
  const live = "attendance.is.null,attendance.not.in.(cancelled,rescheduled)";
  const [soon, fresh] = await Promise.all([
    sb.from("bdr_calendar_events").select(MSG_EVENT_COLS).is("client_id", null).gt("starts_at", now)
      .lt("starts_at", new Date(nowMs + 49 * 3600_000).toISOString()).or(live).limit(500),
    // Just booked or moved further out: a confirmation text held back by quiet hours still has to go at 4 AM.
    sb.from("bdr_calendar_events").select(MSG_EVENT_COLS).is("client_id", null).gt("starts_at", now)
      .gt("updated_at", new Date(nowMs - 6 * 3600_000).toISOString()).or(live).limit(500),
  ]);
  const events = new Map<string, any>();
  for (const e of [...(soon.data || []), ...(fresh.data || [])]) events.set(e.id, e);
  const out: Array<Record<string, unknown>> = [];
  for (const evt of events.values()) {
    try {
      if (!messagesApply(evt)) continue;
      const startMs = new Date(evt.starts_at).getTime();
      // Cheap first pass in the calendar's zone; the lead's own zone is only loaded when something may be due.
      const rough = planSchedule(startMs, baseMs(evt), "America/Los_Angeles");
      if (!rough.some((p) => (p.emailAt != null && nowMs >= p.emailAt - 8 * 3600_000 && nowMs < p.emailAt + 8 * 3600_000))) continue;
      const c = await loadCtx(sb, evt);
      for (const d of dueSteps(planSchedule(startMs, baseMs(evt), c.tz), nowMs)) {
        // The confirmation is sent by the booking flow itself; the scan only catches what it left (after 3 minutes).
        const email = d.email && (d.step !== "booked" || nowMs - baseMs(evt) > 3 * 60_000);
        if (!email && !d.sms) continue;
        const r = await sendStep(sb, evt, d.step, { email, sms: d.sms }, nowMs);
        if (r.email === "sent" || r.sms === "sent" || r.sms === "suppressed" || r.email === "suppressed" || r.email === "failed" || r.sms === "failed") out.push({ event_id: evt.id, ...r });
      }
    } catch (e) { console.error(`[meeting messages] ${evt.id}`, (e as Error).message); out.push({ event_id: evt.id, error: (e as Error).message }); }
  }
  return out;
}

/** No-show / lost / thank-you message for a meeting. Once per meeting (lost: once per lead, ever). Never throws. */
export async function sendOutcomeMessage(sb: any, evt: any, kind: OutcomeKind, nextStartsAt?: string | null): Promise<Record<string, unknown>> {
  try {
    if (!evt || evt.client_id || evt.is_external || !clientEmailsAllowed(evt.metadata)) return { kind, skipped: "not_messaged" };
    const nowMs = Date.now();
    const startMs = new Date(evt.starts_at).getTime();
    // "today" messages only make sense on the day: an outcome logged days later sends nothing.
    if (kind !== "lost" && nowMs - startMs > 24 * 3600_000) return { kind, skipped: "logged_too_late" };
    const c = await loadCtx(sb, evt);
    const key = kind === "lost" ? `lead:${evt.lead_id || evt.id}` : evt.id;
    const v: Vars = { first: c.first, rep: c.rep, startMs, nowMs, tz: c.tz, rebook: c.rebook, nextStartMs: nextStartsAt ? new Date(nextStartsAt).getTime() : null };
    const meta = { event_id: evt.id, lead_id: evt.lead_id ?? null, step: kind };
    const out: Record<string, unknown> = { kind };
    if (kind === "no_show" && !c.rebook) return { kind, skipped: "no_meeting_link" };
    if (!c.email) out.email = "no_email";
    else if (await claim(sb, key, kind, "email")) {
      const copy = outcomeEmail(kind, v);
      out.email = (await deliverEmail({ to: c.email, subject: copy.subject, html: brandedHtml(c.first, copy), text: brandedText(c.first, copy), template: `meeting-${kind}`, meta, testContext: c.context })).status;
    } else out.email = "already";
    if (!c.phone) out.sms = "no_phone";
    else if (await claim(sb, key, kind, "sms")) {
      out.sms = (await textProspect(sb, { phone: c.phone, leadId: evt.lead_id ?? null, eventId: evt.id, step: kind, body: outcomeText(kind, v), ctx: c.context,
        block: isQuiet(nowMs, c.tz) ? "quiet hours (11 PM to 4 AM their time)" : null })).status;
    } else out.sms = "already";
    return out;
  } catch (e) { console.error("[meeting messages] outcome failed", (e as Error).message); return { kind, error: (e as Error).message }; }
}

/** Queue item written when a salesman logs a meeting outcome. */
export async function handleOutcome(sb: any, snap: any): Promise<Record<string, unknown>> {
  const { data: evt } = await sb.from("bdr_calendar_events").select(MSG_EVENT_COLS).eq("id", snap.event_id).maybeSingle();
  if (!evt) return { skipped: "meeting_gone" };
  let next: any = null;
  if (snap.attendance === "attended" && snap.result !== "lost") {
    const q = sb.from("bdr_calendar_events").select("id, starts_at").is("client_id", null).gt("starts_at", new Date().toISOString())
      .or("attendance.is.null,attendance.not.in.(cancelled,rescheduled)");
    const { data } = snap.next_event_id ? await q.eq("id", snap.next_event_id).limit(1)
      : await q.eq("lead_id", snap.lead_id).neq("id", evt.id).not("source", "in", `(${SKIP_SOURCES.join(",")})`).order("starts_at", { ascending: true }).limit(1);
    next = data?.[0] ?? null;
  }
  const kind = outcomeKind(snap, !!next);
  if (!kind) return { skipped: "no_message_for_this_outcome" };
  return await sendOutcomeMessage(sb, evt, kind, next?.starts_at ?? null);
}

/** A one-off text to the prospect of a meeting from another sales flow (same do-not-call / landline / STOP / quiet-hours rules). */
export async function textProspectOfMeeting(sb: any, evt: any, step: string, body: string): Promise<string> {
  try {
    const c = await loadCtx(sb, evt);
    if (!c.phone) return "no_phone";
    return (await textProspect(sb, { phone: c.phone, leadId: evt.lead_id ?? null, eventId: evt.id, step, body, ctx: c.context,
      block: isQuiet(Date.now(), c.tz) ? "quiet hours (11 PM to 4 AM their time)" : null })).status;
  } catch (e) { console.error("[meeting messages] text failed", (e as Error).message); return "failed"; }
}
