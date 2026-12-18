// Zoom + invites for NewLight sales meetings that are added, moved, cancelled or deleted by hand, and the
// salesman's "starting in 15 min" email.
//
// Work arrives through nl_meeting_sync_queue (filled by the database trigger nl_meeting_sync_enqueue). This file
// only ever acts on what that table and bdr_calendar_events say — never on anything a caller sends — so the
// meeting-sync endpoint can be pinged by anyone without risk. Each queue item is claimed once (idempotent).
// The rules (who gets what) are in manualMeetingLogic.ts; the invite format is in meetingIcs.ts.
// deno-lint-ignore-file no-explicit-any
import { createMeetingForHost, deleteMeetingForHost, freshStartUrlForHost, updateMeetingForHost } from "./zoom.ts";
import { escHtml, repContact, sendMail, whenPT } from "./mail.ts";
import { buildIcs, icsAttachment, icsSeq, icsUid, repInvite } from "./meetingIcs.ts";
import { handleOutcome, sendBooked, sendMoved } from "./meetingMessages.ts";
import { repAlertText } from "./meetingMessageRules.ts";
import { deliverSms } from "./sendLog.ts";
import {
  clientEmailsAllowed, isServiceCheckin, MAX_SYNC_ATTEMPTS, type MeetingRow, minutesUntil, planCancel, planCreate, planServiceCancel,
  planServiceCreate, planServiceUpdate, planUpdate, renewPlan, shouldAlertRep,
} from "./manualMeetingLogic.ts";

const APP = "https://newlight-app.com";
const EVENT_COLS = "id, user_id, client_id, lead_id, title, source, starts_at, ends_at, attendance, metadata, zoom_meeting_id, zoom_join_url, zoom_start_url, is_external, recurrence_series_id, rep_alert_15m_sent_at, meeting_kind, recurrence_frequency";
const LEAD_COLS = "id, owner_name, business_name, email, phone, owner_direct_phone, front_desk_phone";

interface People { customer: string; business: string; who: string; phone: string; leadUrl: string | null }
function people(row: any, lead: any): People {
  const meta = (row.metadata || {}) as Record<string, any>;
  const customer = String(meta.customer_name || lead?.owner_name || "").trim();
  const business = String(meta.business_name || lead?.business_name || "").trim();
  const phone = String(meta.phone || lead?.owner_direct_phone || lead?.phone || lead?.front_desk_phone || "").trim();
  const who = [customer, business].filter(Boolean).join(" · ") || String(row.title || "Meeting");
  return { customer, business, who, phone, leadUrl: row.lead_id ? `${APP}/employee/lead-organization?lead=${row.lead_id}` : null };
}
async function loadLead(sb: any, leadId: string | null | undefined) {
  if (!leadId) return null;
  const { data } = await sb.from("nl_bdr_leads").select(LEAD_COLS).eq("id", leadId).maybeSingle();
  return data ?? null;
}
const endOf = (row: any) => row.ends_at || new Date(new Date(row.starts_at).getTime() + 30 * 60000).toISOString();
const minutesLong = (row: any) => Math.max(15, Math.round((new Date(endOf(row)).getTime() - new Date(row.starts_at).getTime()) / 60000));

function button(href: string, label: string) {
  return `<a href="${escHtml(href)}" style="display:inline-block;background:#2563EB;color:#fff;font-size:15px;font-weight:600;padding:12px 28px;border-radius:8px;text-decoration:none;">${escHtml(label)}</a>`;
}

/** Email to the salesman about one of their meetings. */
function repMail(a: { heading: string; intro: string; p: People; when: string; clientEmail?: string | null; joinUrl?: string | null; startUrl?: string | null; note?: string }) {
  const rows: Array<[string, string]> = [["With", a.p.who], ["When", a.when]];
  if (a.p.phone) rows.push(["Phone", a.p.phone]);
  if (a.clientEmail) rows.push(["Email", a.clientEmail]);
  const text = [
    a.intro, "", ...rows.map(([k, v]) => `${k}: ${v}`),
    a.startUrl ? `\nStart the meeting (host link): ${a.startUrl}` : "",
    a.joinUrl ? `Client join link: ${a.joinUrl}` : "",
    a.p.leadUrl ? `Open the lead: ${a.p.leadUrl}` : "",
    a.note ? `\n${a.note}` : "", "", "— NewLight",
  ].filter((l) => l !== "").join("\n");
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">${escHtml(a.heading)}</h1>
    <p style="font-size:15px;line-height:1.6;margin:0 0 20px;">${escHtml(a.intro)}</p>
    <table style="width:100%;font-size:14px;line-height:1.6;border-collapse:collapse;margin:0 0 20px;">
      ${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#6b7280;width:90px;">${escHtml(k)}</td><td style="padding:6px 0;"><strong>${escHtml(v)}</strong></td></tr>`).join("")}
    </table>
    ${a.startUrl ? `<p style="margin:0 0 16px;">${button(a.startUrl, "Start Zoom meeting (host)")}</p>` : ""}
    ${a.joinUrl ? `<p style="font-size:13px;color:#374151;margin:0 0 12px;">Client join link: <a href="${escHtml(a.joinUrl)}">${escHtml(a.joinUrl)}</a></p>` : ""}
    ${a.p.leadUrl ? `<p style="font-size:13px;margin:0 0 12px;"><a href="${escHtml(a.p.leadUrl)}">Open the lead in NewLight</a></p>` : ""}
    ${a.note ? `<p style="font-size:13px;color:#6b7280;line-height:1.6;margin:16px 0 0;">${escHtml(a.note)}</p>` : ""}
  </div>
</body></html>`;
  return { html, text };
}

/** The client's confirmation (same shape as the booking confirmation: date, Zoom button, calendar file). */
function clientMail(a: { name: string; when: string; joinUrl: string | null; moved?: boolean }) {
  const heading = a.moved ? "Your meeting has moved" : "Your meeting is confirmed";
  const line = a.moved ? `Your meeting with NewLight has moved to` : `Your meeting with NewLight is confirmed for`;
  const greeting = `Hi ${a.name || "there"},`;
  const text = `${greeting}\n\n${line} ${a.when}.${a.joinUrl ? `\n\nJoin the Zoom meeting: ${a.joinUrl}` : ""}\n\nQuestions? Call (805) 836-3557.\n\nSee you soon,\nThe NewLight Team`;
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">${heading}</h1>
    <p style="font-size:15px;line-height:1.6;margin:0 0 12px;">${escHtml(greeting)}</p>
    <p style="font-size:15px;line-height:1.6;margin:0 0 20px;">${line} <strong>${escHtml(a.when)}</strong>.</p>
    ${a.joinUrl ? `<div style="margin:24px 0;padding:20px;background:#EFF6FF;border-radius:12px;border:1px solid #BFDBFE;text-align:center;">
      <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1E3A8A;">Your Zoom meeting</p>
      ${button(a.joinUrl, "Join Zoom Meeting")}
      <p style="margin:12px 0 0;font-size:12px;color:#1E40AF;word-break:break-all;">${escHtml(a.joinUrl)}</p>
    </div>` : ""}
    <p style="font-size:13px;color:#6b7280;line-height:1.6;margin:24px 0 0;">Questions? Call (805) 836-3557.</p>
    <p style="font-size:12px;color:#9ca3af;margin:32px 0 0;">— The NewLight Team</p>
  </div>
</body></html>`;
  return { html, text, subject: a.moved ? "Your NewLight meeting has moved" : "Your NewLight meeting is confirmed" };
}

function clientIcs(row: any, uid: string, sequence: number, joinUrl: string | null) {
  const ics = buildIcs({
    uid, sequence, method: "PUBLISH", title: "Meeting with NewLight", startsAt: row.starts_at, endsAt: endOf(row),
    description: joinUrl ? `Join the Zoom meeting: ${joinUrl}` : undefined, location: joinUrl || undefined,
  });
  return [icsAttachment(ics, "PUBLISH", "meeting.ics")];
}

type Outcome = { done: true; result: Record<string, unknown> } | { done: false; result: Record<string, unknown> };

async function handleCreate(sb: any, q: any): Promise<Outcome> {
  const { data: evt } = await sb.from("bdr_calendar_events").select(EVENT_COLS).eq("id", q.event_id).maybeSingle();
  if (!evt) return { done: true, result: { skipped: "gone" } };
  if (isServiceCheckin(evt as MeetingRow)) return await checkinCreate(sb, q, evt);
  const lead = await loadLead(sb, evt.lead_id);
  const plan = planCreate(evt as MeetingRow, lead?.email, Date.now());
  if (plan.act === false) return { done: true, result: { skipped: plan.reason } };
  const p = people(evt, lead);

  let joinUrl: string | null = null, startUrl: string | null = null, hostedBy: string | null = null;
  try {
    const z = await createMeetingForHost(evt.user_id, {
      topic: `NewLight × ${p.business || p.customer || "Meeting"}`,
      startTime: new Date(evt.starts_at).toISOString(), durationMinutes: minutesLong(evt), timezone: "UTC",
    });
    const { data: saved, error } = await sb.from("bdr_calendar_events")
      .update({ zoom_meeting_id: String(z.id), zoom_join_url: z.join_url, zoom_start_url: z.start_url })
      .eq("id", evt.id).is("zoom_meeting_id", null).select("id");
    if (error || !saved?.length) {
      // Someone else gave this meeting a link in the meantime: drop ours, they send the invites.
      await deleteMeetingForHost(evt.user_id, z.id).catch(() => {});
      return { done: true, result: { skipped: "already_has_zoom" } };
    }
    joinUrl = z.join_url; startUrl = z.start_url; hostedBy = z.hosted_by;
  } catch (e) {
    console.error(`[meeting-sync] zoom create failed for ${evt.id}: ${(e as Error).message}`);
    if (q.attempts < MAX_SYNC_ATTEMPTS) return { done: false, result: { retry: "zoom_failed" } };
    // Zoom is still down after several tries: send the invites without a link rather than nothing.
  }

  const meta = (evt.metadata || {}) as Record<string, any>;
  const when = whenPT(evt.starts_at);
  const rep = await repContact(sb, evt.user_id);
  const uid = icsUid(evt.id, meta);
  const result: Record<string, unknown> = { zoom: joinUrl ? hostedBy : "none" };

  // The prospect's confirmation (text + email, no Zoom link yet: that comes 2 hours before) — one shared schedule.
  if (clientEmailsAllowed(meta)) {
    const sent = await sendBooked(sb, evt.id);
    result.client_messages = sent;
    result.client_email = sent.email === "sent" || sent.email === "already" ? true : plan.clientEmail ? false : "no_email";
  } else result.client_email = "off";

  if (rep.email) {
    const inv = repInvite({
      eventId: evt.id, meta, title: evt.title || `Meeting: ${p.who}`, startsAt: evt.starts_at, endsAt: endOf(evt),
      repEmail: rep.email, repName: rep.name, joinUrl, startUrl, sequence: 0,
      details: [`With: ${p.who}`, p.phone && `Phone: ${p.phone}`, p.leadUrl && `Lead: ${p.leadUrl}`],
    });
    const note = result.client_email === true ? `The client (${plan.clientEmail}) got the confirmation. Their Zoom link is sent automatically 2 hours before.`
      : result.client_email === "off" ? "The client was NOT contacted and gets no reminders — send them the join link yourself."
      : result.client_email === "no_email" ? "No client email on file — texts still go if there is a mobile number on file."
      : "The client email could not be sent — send them the join link yourself.";
    const m = repMail({ heading: "Meeting added", intro: `Hi ${rep.name || "there"}, your meeting is on your calendar${joinUrl ? " with a Zoom link" : ""}.`, p, when, clientEmail: plan.clientEmail, joinUrl, startUrl, note });
    result.rep_email = await sendMail(rep.email, `Meeting added: ${p.who} — ${when}`, m.html, m.text, [inv.attachment]);
  }

  await sb.from("bdr_calendar_events").update({
    metadata: { ...meta, ics_uid: uid, ics_seq: 0, ...(hostedBy ? { zoom_hosted_by: hostedBy } : {}), ...(result.client_email === true ? { client_invited_at: new Date().toISOString() } : {}) },
  }).eq("id", evt.id);
  return { done: true, result };
}

async function handleUpdate(sb: any, q: any): Promise<Outcome> {
  const { data: evt } = await sb.from("bdr_calendar_events").select(EVENT_COLS).eq("id", q.event_id).maybeSingle();
  if (!evt) return { done: true, result: { skipped: "gone" } };
  if (isServiceCheckin(evt as MeetingRow)) return await checkinUpdate(sb, q, evt);
  const lead = await loadLead(sb, evt.lead_id);
  const plan = planUpdate(evt as MeetingRow, lead?.email, Date.now());
  if (plan.act === false) return { done: true, result: { skipped: plan.reason } };
  const p = people(evt, lead);
  const meta = (evt.metadata || {}) as Record<string, any>;
  const result: Record<string, unknown> = {};

  if (plan.updateZoom) {
    try {
      result.zoom = await updateMeetingForHost(evt.user_id, evt.zoom_meeting_id, {
        startTime: new Date(evt.starts_at).toISOString(), durationMinutes: minutesLong(evt), timezone: "UTC",
      });
    } catch (e) {
      console.error(`[meeting-sync] zoom update failed for ${evt.id}: ${(e as Error).message}`);
      if (q.attempts < MAX_SYNC_ATTEMPTS) return { done: false, result: { retry: "zoom_failed" } };
      result.zoom = "failed";
    }
  }

  const when = whenPT(evt.starts_at);
  const seq = icsSeq(meta) + 1;
  const uid = icsUid(evt.id, meta);
  // The reminders belong to the new time.
  await sb.from("bdr_calendar_events").update({
    reminder_24h_sent_at: null, reminder_3h_sent_at: null, reminder_15m_sent_at: null, rep_alert_15m_sent_at: null,
    metadata: { ...meta, ics_uid: uid, ics_seq: seq },
  }).eq("id", evt.id);

  // The prospect hears the new time and their reminder schedule starts over (text + email).
  const movedMsg = await sendMoved(sb, evt.id);
  result.client_messages = movedMsg;
  result.client_email = movedMsg.email === "sent";
  const rep = await repContact(sb, evt.user_id);
  if (rep.email) {
    const inv = repInvite({
      eventId: evt.id, meta, title: evt.title || `Meeting: ${p.who}`, startsAt: evt.starts_at, endsAt: endOf(evt),
      repEmail: rep.email, repName: rep.name, joinUrl: evt.zoom_join_url, startUrl: evt.zoom_start_url, sequence: seq,
      details: [`With: ${p.who}`, p.phone && `Phone: ${p.phone}`, p.leadUrl && `Lead: ${p.leadUrl}`],
    });
    const m = repMail({
      heading: "Meeting moved", intro: `Hi ${rep.name || "there"}, this meeting has a new time. The Zoom link is the same.`, p, when,
      joinUrl: evt.zoom_join_url, startUrl: evt.zoom_start_url,
      note: result.client_email === true ? "The client was told the new time." : "The client was NOT emailed about the new time.",
    });
    result.rep_email = await sendMail(rep.email, `Meeting moved: ${p.who} — ${when}`, m.html, m.text, [inv.attachment]);
  }
  return { done: true, result };
}

async function handleCancel(sb: any, q: any): Promise<Outcome> {
  const snap = (q.snapshot || {}) as any;
  if (!snap.id || !snap.starts_at) return { done: true, result: { skipped: "no_snapshot" } };
  if (isServiceCheckin(snap as MeetingRow)) return await checkinCancel(sb, q, snap);
  let shared = false;
  if (snap.zoom_meeting_id) {
    const { data: others } = await sb.from("bdr_calendar_events").select("id")
      .eq("zoom_meeting_id", snap.zoom_meeting_id).neq("id", snap.id).not("attendance", "in", "(cancelled,rescheduled)").limit(1);
    shared = (others || []).length > 0;
  }
  const plan = planCancel(snap as MeetingRow, shared, Date.now());
  const result: Record<string, unknown> = { zoom: shared ? "kept_shared" : "none" };
  if (plan.deleteZoom) {
    try { result.zoom = `deleted_${await deleteMeetingForHost(snap.user_id, snap.zoom_meeting_id)}`; }
    catch (e) {
      const msg = (e as Error).message;
      // Already gone in Zoom is fine.
      if (/\b404\b/.test(msg)) result.zoom = "already_gone";
      else {
        console.error(`[meeting-sync] zoom delete failed for ${snap.id}: ${msg}`);
        if (q.attempts < MAX_SYNC_ATTEMPTS) return { done: false, result: { retry: "zoom_failed" } };
        result.zoom = "failed";
      }
    }
  }
  if (plan.emailRep) {
    const rep = await repContact(sb, snap.user_id);
    if (rep.email) {
      const lead = await loadLead(sb, snap.lead_id);
      const p = people(snap, lead);
      const meta = (snap.metadata || {}) as Record<string, any>;
      const seq = icsSeq(meta) + 1;
      const inv = repInvite({
        eventId: snap.id, meta, title: snap.title || `Meeting: ${p.who}`, startsAt: snap.starts_at, endsAt: endOf(snap),
        repEmail: rep.email, repName: rep.name, sequence: seq, cancel: true,
      });
      const when = whenPT(snap.starts_at);
      const m = repMail({ heading: "Meeting cancelled", intro: `Hi ${rep.name || "there"}, this meeting was cancelled and comes off your calendar.`, p, when,
        note: q.note || "The client was not emailed about the cancellation." });
      result.rep_email = await sendMail(rep.email, `Meeting cancelled: ${p.who} — ${when}`, m.html, m.text, [inv.attachment]);
      if (!snap.deleted) {
        await sb.from("bdr_calendar_events").update({ metadata: { ...meta, ics_uid: inv.uid, ics_seq: seq } }).eq("id", snap.id);
      }
    }
  }
  return { done: true, result };
}

// ── Client check-ins (Dec 18 2026): Zoom per meeting, client confirmation / moved / cancelled emails with a calendar
// invite (one UID per meeting, sequence raised on each change) and a "request a different time" button. ──
const SERVICE_EMAIL = "team@newlightgen.com";
const reschedUrl = (token: string | null | undefined) => (token ? `${APP}/checkin/${token}` : null);
function checkinMail(a: { kind: "confirmed" | "moved" | "cancelled"; name: string; when: string; joinUrl: string | null; series?: string | null; moveUrl?: string | null }) {
  const heading = a.kind === "confirmed" ? "Your NewLight check-in is booked" : a.kind === "moved" ? "Your NewLight check-in has moved" : "Your NewLight check-in is cancelled";
  const line = a.kind === "confirmed" ? "Your check-in with the NewLight service team is booked for" : a.kind === "moved" ? "Your check-in with the NewLight service team has moved to" : "This check-in with the NewLight service team is cancelled:";
  const greeting = `Hi ${a.name || "there"},`;
  // Dec 18 2026: the client picks a new time themselves (/checkin/<token>); the mailto is only a fallback.
  const resched = a.moveUrl || `mailto:${SERVICE_EMAIL}?subject=${encodeURIComponent("Different time for our check-in")}&body=${encodeURIComponent(`Our check-in on ${a.when} doesn't work. Times that suit us better: `)}`;
  const text = [greeting, "", `${line} ${a.when}.`, a.series ? `\n${a.series}` : "", a.kind !== "cancelled" && a.joinUrl ? `\nJoin on Zoom: ${a.joinUrl}` : "",
    a.kind !== "cancelled" ? (a.moveUrl ? `\nNeed a different time? Pick one here: ${a.moveUrl}` : `\nNeed a different time? Reply to this email or write to ${SERVICE_EMAIL}.`) : `\nQuestions? Write to ${SERVICE_EMAIL}.`, "", "The NewLight service team"].filter((l) => l !== "").join("\n");
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">${heading}</h1>
    <p style="font-size:15px;line-height:1.6;margin:0 0 12px;">${escHtml(greeting)}</p>
    <p style="font-size:15px;line-height:1.6;margin:0 0 12px;">${escHtml(line)} <strong>${escHtml(a.when)}</strong>.</p>
    ${a.series ? `<p style="font-size:14px;line-height:1.6;color:#374151;margin:0 0 12px;">${escHtml(a.series)}</p>` : ""}
    ${a.kind !== "cancelled" && a.joinUrl ? `<div style="margin:24px 0;padding:20px;background:#EFF6FF;border-radius:12px;border:1px solid #BFDBFE;text-align:center;">${button(a.joinUrl, "Join Zoom Meeting")}<p style="margin:12px 0 0;font-size:12px;color:#1E40AF;word-break:break-all;">${escHtml(a.joinUrl)}</p></div>` : ""}
    ${a.kind !== "cancelled" ? `<p style="margin:16px 0 0;"><a href="${escHtml(resched)}" style="font-size:14px;color:#2563EB;">${a.moveUrl ? "Need a different time? Pick a new one" : "Need a different time? Ask for one"}</a></p>` : ""}
    <p style="font-size:12px;color:#9ca3af;margin:32px 0 0;">The NewLight service team · ${SERVICE_EMAIL}</p>
  </div>
</body></html>`;
  const subject = a.kind === "confirmed" ? `Your NewLight check-in: ${a.when}` : a.kind === "moved" ? `Moved: your NewLight check-in is now ${a.when}` : `Cancelled: NewLight check-in on ${a.when}`;
  return { html, text, subject };
}
function checkinIcs(row: any, uid: string, sequence: number, joinUrl: string | null, cancel = false, moveUrl: string | null = null) {
  const method = cancel ? "CANCEL" : "PUBLISH";
  const desc = [!cancel && joinUrl ? `Join the Zoom meeting: ${joinUrl}` : "", !cancel && moveUrl ? `Need to move it? Pick a new time: ${moveUrl}` : ""].filter(Boolean).join("\n\n");
  const ics = buildIcs({ uid, sequence, method, title: "NewLight check-in", startsAt: row.starts_at, endsAt: endOf(row),
    description: desc || undefined, location: !cancel ? joinUrl || undefined : undefined, alarmMinutes: cancel ? undefined : 15 });
  return [icsAttachment(ics, method as any, "check-in.ics")];
}
async function clientName(sb: any, row: any) {
  const meta = (row.metadata || {}) as Record<string, any>;
  if (meta.customer_name) return String(meta.customer_name).split(" ")[0];
  const { data } = await sb.from("clients").select("owner_name").eq("id", row.client_id).maybeSingle();
  return String(data?.owner_name || "").split(" ")[0];
}

async function checkinCreate(sb: any, q: any, evt: any): Promise<Outcome> {
  let first = true;
  if (evt.recurrence_series_id) {
    const { data: next } = await sb.from("bdr_calendar_events").select("id").eq("recurrence_series_id", evt.recurrence_series_id)
      .gt("starts_at", new Date().toISOString()).not("attendance", "in", "(cancelled,rescheduled)").order("starts_at").limit(1);
    first = next?.[0]?.id === evt.id;
  }
  const plan = planServiceCreate(evt as MeetingRow, first, Date.now());
  if (plan.act === false) return { done: true, result: { skipped: plan.reason } };
  const meta = (evt.metadata || {}) as Record<string, any>;
  let joinUrl: string | null = null, hostedBy: string | null = null;
  try {
    const z = await createMeetingForHost(evt.user_id, { topic: `NewLight check-in × ${meta.company_name || "Client"}`, startTime: new Date(evt.starts_at).toISOString(), durationMinutes: minutesLong(evt), timezone: "UTC" });
    const { data: saved, error } = await sb.from("bdr_calendar_events").update({ zoom_meeting_id: String(z.id), zoom_join_url: z.join_url, zoom_start_url: z.start_url })
      .eq("id", evt.id).is("zoom_meeting_id", null).select("id");
    if (error || !saved?.length) { await deleteMeetingForHost(evt.user_id, z.id).catch(() => {}); return { done: true, result: { skipped: "already_has_zoom" } }; }
    joinUrl = z.join_url; hostedBy = z.hosted_by;
  } catch (e) {
    console.error(`[meeting-sync] check-in zoom create failed for ${evt.id}: ${(e as Error).message}`);
    if (q.attempts < MAX_SYNC_ATTEMPTS) return { done: false, result: { retry: "zoom_failed" } };
  }
  const uid = icsUid(evt.id, meta);
  const token = typeof meta.reschedule_token === "string" && meta.reschedule_token ? meta.reschedule_token : crypto.randomUUID().replace(/-/g, "");
  const moveUrl = reschedUrl(token);
  const result: Record<string, unknown> = { zoom: joinUrl ? hostedBy : "none", checkin: true };
  if (plan.emailClient && plan.clientEmail) {
    const series = evt.recurrence_series_id ? `This check-in repeats ${String(evt.recurrence_frequency || "weekly").replace("biweekly", "every two weeks")} at the same time. Each one has its own Zoom link, sent in the reminder before it.` : null;
    const m = checkinMail({ kind: "confirmed", name: await clientName(sb, evt), when: whenPT(evt.starts_at), joinUrl, series, moveUrl });
    result.client_email = await sendMail(plan.clientEmail, m.subject, m.html, m.text, checkinIcs(evt, uid, 0, joinUrl, false, moveUrl), "service-checkin");
  } else result.client_email = plan.clientEmail ? "series_follow_on" : "no_email";
  await sb.from("bdr_calendar_events").update({ metadata: { ...meta, ics_uid: uid, ics_seq: 0, reschedule_token: token, ...(hostedBy ? { zoom_hosted_by: hostedBy } : {}), ...(result.client_email === true ? { client_invited_at: new Date().toISOString() } : {}) } }).eq("id", evt.id);
  return { done: true, result };
}

async function checkinUpdate(sb: any, q: any, evt: any): Promise<Outcome> {
  const plan = planServiceUpdate(evt as MeetingRow, Date.now());
  if (plan.act === false) return { done: true, result: { skipped: plan.reason } };
  const meta = (evt.metadata || {}) as Record<string, any>;
  const result: Record<string, unknown> = { checkin: true };
  if (plan.updateZoom) {
    try { result.zoom = await updateMeetingForHost(evt.user_id, evt.zoom_meeting_id, { startTime: new Date(evt.starts_at).toISOString(), durationMinutes: minutesLong(evt), timezone: "UTC" }); }
    catch (e) { if (q.attempts < MAX_SYNC_ATTEMPTS) return { done: false, result: { retry: "zoom_failed" } }; result.zoom = "failed"; console.error(`[meeting-sync] check-in zoom update ${evt.id}: ${(e as Error).message}`); }
  }
  const seq = icsSeq(meta) + 1, uid = icsUid(evt.id, meta);
  await sb.from("bdr_calendar_events").update({ reminder_24h_sent_at: null, reminder_3h_sent_at: null, reminder_15m_sent_at: null, metadata: { ...meta, ics_uid: uid, ics_seq: seq } }).eq("id", evt.id);
  if (plan.emailClient && plan.clientEmail) {
    const moveUrl = reschedUrl(meta.reschedule_token);
    const m = checkinMail({ kind: "moved", name: await clientName(sb, evt), when: whenPT(evt.starts_at), joinUrl: evt.zoom_join_url, moveUrl });
    result.client_email = await sendMail(plan.clientEmail, m.subject, m.html, m.text, checkinIcs(evt, uid, seq, evt.zoom_join_url, false, moveUrl), "service-checkin");
  }
  return { done: true, result };
}

async function checkinCancel(sb: any, q: any, snap: any): Promise<Outcome> {
  const plan = planServiceCancel(snap as MeetingRow, Date.now());
  const result: Record<string, unknown> = { checkin: true, zoom: "none" };
  if (plan.deleteZoom) {
    try { result.zoom = `deleted_${await deleteMeetingForHost(snap.user_id, snap.zoom_meeting_id)}`; }
    catch (e) { const msg = (e as Error).message; if (/\b404\b/.test(msg)) result.zoom = "already_gone"; else { if (q.attempts < MAX_SYNC_ATTEMPTS) return { done: false, result: { retry: "zoom_failed" } }; result.zoom = "failed"; } }
  }
  if (plan.emailClient && plan.clientEmail) {
    const meta = (snap.metadata || {}) as Record<string, any>;
    const seq = icsSeq(meta) + 1, uid = icsUid(snap.id, meta);
    const m = checkinMail({ kind: "cancelled", name: await clientName(sb, snap), when: whenPT(snap.starts_at), joinUrl: null });
    result.client_email = await sendMail(plan.clientEmail, m.subject, m.html, m.text, checkinIcs(snap, uid, seq, null, true), "service-checkin");
    if (!snap.deleted) await sb.from("bdr_calendar_events").update({ metadata: { ...meta, ics_uid: uid, ics_seq: seq } }).eq("id", snap.id);
  }
  return { done: true, result };
}

/**
 * A meeting that was replaced by a new one (Onboarding Prep (2) sent again): its Zoom meeting is deleted with the owner's own Zoom
 * (company Zoom as the fallback), the salesman gets the cancel invite, and the dead link comes off the old row.
 * Never throws — replacing a meeting must not fail because of Zoom or email.
 */
// deno-lint-ignore no-explicit-any
export async function cancelReplacedMeeting(sb: any, evt: any, note?: string): Promise<Record<string, unknown>> {
  try {
    const out = await handleCancel(sb, { snapshot: { ...evt, deleted: false }, attempts: MAX_SYNC_ATTEMPTS, note });
    const zoom = String(out.result?.zoom || "");
    if (evt.zoom_meeting_id && (zoom.startsWith("deleted_") || zoom === "already_gone")) {
      const { data: cur } = await sb.from("bdr_calendar_events").select("metadata").eq("id", evt.id).maybeSingle();
      await sb.from("bdr_calendar_events").update({
        zoom_meeting_id: null, zoom_join_url: null, zoom_start_url: null,
        metadata: { ...((cur?.metadata || evt.metadata || {}) as Record<string, unknown>), replaced_zoom_meeting_id: String(evt.zoom_meeting_id), replaced_at: new Date().toISOString() },
      }).eq("id", evt.id);
    }
    return out.result;
  } catch (e) {
    console.error(`[cancelReplacedMeeting] ${evt?.id}: ${(e as Error).message}`);
    return { error: (e as Error).message };
  }
}

/** Claims and runs one queue item. Safe to call twice: the second call finds it claimed or finished. */
export async function processQueueItem(sb: any, queueId: string): Promise<Record<string, unknown>> {
  const { data: q } = await sb.from("nl_meeting_sync_queue").select("*").eq("id", queueId).maybeSingle();
  if (!q) return { skipped: "unknown" };
  if (q.processed_at) return { skipped: "already_done" };
  if (q.claimed_at && Date.now() - new Date(q.claimed_at).getTime() < 2 * 60_000) return { skipped: "in_progress" };
  const { data: claimed } = await sb.from("nl_meeting_sync_queue")
    .update({ claimed_at: new Date().toISOString(), attempts: q.attempts + 1 })
    .eq("id", q.id).is("processed_at", null).eq("attempts", q.attempts).select("*");
  const item = claimed?.[0];
  if (!item) return { skipped: "in_progress" };

  let out: Outcome;
  try {
    out = item.action === "create" ? await handleCreate(sb, item)
      : item.action === "update" ? await handleUpdate(sb, item)
      : item.action === "outcome" ? { done: true, result: await handleOutcome(sb, item.snapshot || {}) }
      : await handleCancel(sb, item);
  } catch (e) {
    console.error(`[meeting-sync] ${item.action} ${item.event_id} failed:`, e);
    out = item.attempts < MAX_SYNC_ATTEMPTS
      ? { done: false, result: { retry: (e as Error).message } }
      : { done: true, result: { error: (e as Error).message } };
  }
  await sb.from("nl_meeting_sync_queue")
    .update({ result: out.result, ...(out.done ? { processed_at: new Date().toISOString() } : {}) }).eq("id", item.id);
  return { action: item.action, event_id: item.event_id, ...out.result };
}

/** Safety net (run from the 5-minute reminder job): anything the instant wake-up missed or that needs another try. */
export async function processPending(sb: any, limit = 20): Promise<Array<Record<string, unknown>>> {
  const { data } = await sb.from("nl_meeting_sync_queue").select("id")
    .is("processed_at", null).lt("created_at", new Date(Date.now() - 60_000).toISOString())
    .order("created_at", { ascending: true }).limit(limit);
  const out: Array<Record<string, unknown>> = [];
  for (const r of data || []) out.push(await processQueueItem(sb, r.id));
  return out;
}

/** "Starting in 15 min" email + text to the salesman, once per meeting (marker rep_alert_15m_sent_at). */
export async function sendRepAlerts(sb: any): Promise<Array<Record<string, unknown>>> {
  const now = Date.now();
  const { data: events, error } = await sb.from("bdr_calendar_events").select(EVENT_COLS)
    .is("client_id", null).is("rep_alert_15m_sent_at", null)
    .gt("starts_at", new Date(now).toISOString()).lt("starts_at", new Date(now + 16 * 60_000).toISOString())
    .neq("source", "dialer").limit(200);
  if (error) { console.error("[rep alert] query failed", error.message); return []; }
  const out: Array<Record<string, unknown>> = [];
  for (const evt of events || []) {
    if (!shouldAlertRep(evt as MeetingRow, now)) continue;
    // Claim first so two overlapping runs can't both send.
    const { data: claimed } = await sb.from("bdr_calendar_events")
      .update({ rep_alert_15m_sent_at: new Date().toISOString() })
      .eq("id", evt.id).is("rep_alert_15m_sent_at", null).select("id");
    if (!claimed?.length) continue;
    const rep = await repContact(sb, evt.user_id);
    if (!rep.email && !rep.phone) { out.push({ event_id: evt.id, rep_alert: "no_rep_contact" }); continue; }
    const lead = await loadLead(sb, evt.lead_id);
    const p = people(evt, lead);
    const mins = minutesUntil(evt.starts_at, now);
    const away = evt.is_external === true;
    const startUrl = away || !evt.zoom_meeting_id ? null
      : (await freshStartUrlForHost(evt.user_id, evt.zoom_meeting_id)) || evt.zoom_start_url || null;
    const m = repMail({
      heading: `Starting in ${mins} min`, intro: `Your meeting with ${p.who} starts in ${mins} minutes.`, p, when: whenPT(evt.starts_at),
      joinUrl: away ? null : evt.zoom_join_url, startUrl,
      note: away ? "Away from our Zoom — there is no Zoom link for this meeting." : !evt.zoom_join_url ? "This meeting has no Zoom link." : undefined,
    });
    const sent = rep.email ? await sendMail(rep.email, `Starting in ${mins} min — ${p.who}`, m.html, m.text) : false;
    // The same heads-up by text to the salesman's own phone.
    const text = rep.phone ? (await deliverSms({
      to: rep.phone, body: repAlertText(p.who, mins, startUrl, away ? null : evt.zoom_join_url), template: "meeting-rep_15m", allowTestSms: true,
      meta: { event_id: evt.id, lead_id: evt.lead_id ?? null, step: "rep_15m" },
    })).status : "no_phone";
    out.push({ event_id: evt.id, rep_alert: sent, rep_text: text });
  }
  return out;
}

/**
 * Check-in series renew themselves (Dec 18 2026): when a live client's series has under three weeks of meetings left,
 * the next 12 are added at the same weekday, time, length and spacing. Each new row gets its Zoom meeting through
 * the normal sync (no client email: it isn't the first of the series; each reminder carries its link). Stops for
 * former or paused clients. Runs from the 5-minute reminder job; the newest row's marker keeps it to once per series.
 */
export async function renewCheckinSeries(sb: any): Promise<Array<Record<string, unknown>>> {
  const out: Array<Record<string, unknown>> = [];
  const { data: rows } = await sb.from("bdr_calendar_events")
    .select("id, calendar_id, user_id, client_id, title, notes, starts_at, ends_at, recurrence_series_id, recurrence_frequency, source, metadata, attendance")
    .eq("meeting_kind", "service").not("client_id", "is", null).not("recurrence_series_id", "is", null)
    .gt("starts_at", new Date(Date.now() - 60 * 86400_000).toISOString()).order("starts_at", { ascending: false }).limit(2000);
  const latest = new Map<string, any>();
  for (const r of rows || []) if (!latest.has(r.recurrence_series_id)) latest.set(r.recurrence_series_id, r);
  for (const last of latest.values()) {
    if (last.attendance === "cancelled") continue; // a series someone ended stays ended
    const { plan, next } = renewPlan(last, Date.now());
    if (!plan) continue;
    const { data: cl } = await sb.from("clients").select("former_client_at, billing_paused_at, status").eq("id", last.client_id).maybeSingle();
    if (!cl || cl.former_client_at || cl.billing_paused_at || ["archived", "cancelled"].includes(cl.status)) continue;
    // Claim the series on its newest row so two overlapping runs can't both add meetings.
    const { data: claimed } = await sb.from("bdr_calendar_events").update({ metadata: { ...(last.metadata || {}), series_renewed_at: new Date().toISOString() } })
      .eq("id", last.id).is("metadata->>series_renewed_at", null).select("id");
    if (!claimed?.length) continue;
    const meta = { ...(last.metadata || {}) };
    for (const k of ["ics_uid", "ics_seq", "reschedule_token", "client_invited_at", "zoom_hosted_by", "series_renewed_at", "reschedule_by_client_at"]) delete meta[k];
    const ins = next.map((n) => ({
      calendar_id: last.calendar_id, user_id: last.user_id, client_id: last.client_id, title: last.title, notes: last.notes,
      starts_at: n.starts_at, ends_at: n.ends_at, meeting_kind: "service", attendance: "pending", source: last.source,
      recurrence_frequency: last.recurrence_frequency, recurrence_series_id: last.recurrence_series_id, recurrence_end_date: next[next.length - 1].starts_at,
      metadata: { ...meta, renewed_from: last.id },
    }));
    const { error } = await sb.from("bdr_calendar_events").insert(ins);
    out.push({ series: last.recurrence_series_id, added: error ? 0 : ins.length, error: error?.message });
  }
  return out;
}
