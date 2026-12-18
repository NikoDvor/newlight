// Scheduled scan: fires customer SMS + BDR in-app notification reminders for
// upcoming bdr_calendar_events at 24h, 3h, and 15min before start_time.
// Skips windows whose trigger time has already passed at booking time.
// Idempotent via reminder_{24h,3h,15m}_sent_at columns.
// Extra attendees (bdr_meeting_attendees) get the same email reminders (texts
// only if they opted in). Meetings away from our Zoom (is_external) send the
// client and attendees nothing — only the salesman's in-app reminder fires.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { cronAuthorized, requireStaff, authJson } from "../_shared/auth.ts";
// SECURITY: cron-only (x-cron-secret) or admin/operator; anyone else gets 401/403.
import { attendeeEmail, loadAttendees } from "../_shared/meetingAttendees.ts";
import { processPending, renewCheckinSeries, sendRepAlerts } from "../_shared/meetingSync.ts";
import { clientEmailsAllowed } from "../_shared/manualMeetingLogic.ts";
import { runMessageSchedule } from "../_shared/meetingMessages.ts";
import { sendTodoReminders } from "../_shared/todoReminders.ts";

import { deliverEmail, deliverSms } from "../_shared/sendLog.ts";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const TWILIO_FROM_DEFAULT = "+18555066111";

type Window = { key: "24h" | "3h" | "15m"; column: string; minutes: number; label: string };
const WINDOWS: Window[] = [
  { key: "24h", column: "reminder_24h_sent_at", minutes: 24 * 60, label: "24 hours" },
  { key: "3h",  column: "reminder_3h_sent_at",  minutes: 3 * 60,  label: "3 hours" },
  { key: "15m", column: "reminder_15m_sent_at", minutes: 15,      label: "15 minutes" },
];

async function sendSms(to: string, body: string): Promise<boolean> {
  return (await deliverSms({ to, body, template: "meeting-reminder" })).ok;
}

async function sendEmail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  return (await deliverEmail({ to, subject, html, text, template: "meeting-reminder" })).ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  if (!(await cronAuthorized(req, supabase))) {
    const auth = await requireStaff(req, supabase);
    if (!auth.ok) return authJson(auth, corsHeaders);
  }

  // Hand-added meetings: finish any Zoom/invite work the instant wake-up missed, then the salesman's
  // "starting in 15 min" email + text. Neither can stop the reminders below.
  let syncResults: unknown[] = [];
  let repAlerts: unknown[] = [];
  try { syncResults = await processPending(supabase); } catch (e) { console.error("meeting sync sweep failed", e); }
  // Dec 18 2026: client check-in series add their next 12 meetings before they run out.
  try { const renewed = await renewCheckinSeries(supabase); if (renewed.length) console.log("[check-in series renewed]", JSON.stringify(renewed)); } catch (e) { console.error("check-in series renew failed", e); }
  // Dec 18 2026: to-do reminders (email to the list owner at the time they picked).
  try { const sent = await sendTodoReminders(supabase); if (sent.length) console.log("[todo reminders]", JSON.stringify(sent)); } catch (e) { console.error("todo reminders failed", e); }
  try { repAlerts = await sendRepAlerts(supabase); } catch (e) { console.error("rep alerts failed", e); }
  // NewLight sales meetings: the prospect's texts + emails (booked, 48h, 24h, 5h, 2h, 15m) come from ONE schedule.
  let prospectMessages: unknown[] = [];
  try { prospectMessages = await runMessageSchedule(supabase); } catch (e) { console.error("prospect message schedule failed", e); }

  const now = Date.now();
  const horizon = new Date(now + 25 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date(now).toISOString();

  // Any upcoming event where at least one reminder is still unsent.
  const { data: events, error } = await supabase
    .from("bdr_calendar_events")
    .select("id, user_id, client_id, starts_at, created_at, lead_id, metadata, zoom_join_url, is_external, reminder_24h_sent_at, reminder_3h_sent_at, reminder_15m_sent_at")
    .gt("starts_at", nowIso)
    .lt("starts_at", horizon)
    .or("reminder_24h_sent_at.is.null,reminder_3h_sent_at.is.null,reminder_15m_sent_at.is.null")
    // Rescheduled rows are superseded by a new event row — never remind off them.
    // Null-safe so events with no attendance recorded still get reminders.
    .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)")
    .limit(500);

  if (error) {
    console.error("scan query failed", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const results: Array<Record<string, unknown>> = [];
  const consentCache: Record<string, boolean> = {};

  for (const evt of events || []) {
    const startMs = new Date(evt.starts_at as string).getTime();
    const createdMs = evt.created_at ? new Date(evt.created_at as string).getTime() : now;
    const minutesUntil = (startMs - now) / 60000;

    // Resolve customer contact + name from metadata → lead fallback.
    const meta = (evt.metadata || {}) as Record<string, any>;
    let customerName: string = meta.customer_name || "";
    let customerPhone: string = meta.phone || "";
    let customerEmail: string = meta.email || "";
    let businessName: string = meta.business_name || "";
    if (evt.lead_id && (!customerPhone || !customerName || !customerEmail)) {
      const { data: lead } = await supabase
        .from("nl_bdr_leads")
        .select("owner_name, business_name, phone, email")
        .eq("id", evt.lead_id as string)
        .maybeSingle();
      if (lead) {
        if (!customerName) customerName = (lead.owner_name || lead.business_name || "") as string;
        if (!customerPhone) customerPhone = (lead.phone || "") as string;
        if (!customerEmail) customerEmail = ((lead as any).email || "") as string;
        if (!businessName) businessName = (lead.business_name || "") as string;
      }
    }

    const zoomUrl = (evt.zoom_join_url as string) || "";
    // "away": nothing goes to the client or attendees. True for meetings away from our Zoom, and for a hand-added
    // meeting whose salesman unticked "Email the client a Zoom invite" (the client was never told about it).
    // Sales meetings (no client workspace) are messaged by runMessageSchedule above; here they only get the salesman's in-app reminder.
    const away = (evt as any).is_external === true || !clientEmailsAllowed(meta) || !evt.client_id;
    const reallyAway = (evt as any).is_external === true;
    const who = businessName ? `${customerName} (${businessName})` : customerName || "your client";

    for (const w of WINDOWS) {
      const alreadySent = (evt as any)[w.column] != null;
      if (alreadySent) continue;

      // Fire window is: we're within [triggerTime, triggerTime + slack).
      // Slack tolerates the 5-min cron cadence + small skew.
      const triggerMs = startMs - w.minutes * 60_000;
      const slackMs = 6 * 60_000;

      // Skip if trigger time was already in the past when the booking was made.
      if (triggerMs < createdMs) {
        // Mark as sent so we don't keep evaluating this window forever.
        await supabase.from("bdr_calendar_events")
          .update({ [w.column]: new Date().toISOString() })
          .eq("id", evt.id as string);
        results.push({ event_id: evt.id, window: w.key, action: "skipped_past_at_booking" });
        continue;
      }

      // Not yet time.
      if (now < triggerMs) continue;
      // Missed window entirely (function was down > slack) — mark sent, do not fire late.
      if (now > triggerMs + Math.max(slackMs, w.minutes * 60_000 * 0.5)) {
        await supabase.from("bdr_calendar_events")
          .update({ [w.column]: new Date().toISOString() })
          .eq("id", evt.id as string);
        results.push({ event_id: evt.id, window: w.key, action: "skipped_missed" });
        continue;
      }

      // ---- Send customer SMS ----
      let smsOk = false;
      if (!away && customerPhone && consentCache[evt.id as string] === undefined) {
        let ok = meta.sms_consent === true;
        if (!ok && evt.lead_id) {
          const { data: others } = await supabase.from("bdr_calendar_events")
            .select("id").eq("lead_id", evt.lead_id as string)
            .eq("metadata->>sms_consent", "true").limit(1);
          ok = (others || []).length > 0;
        }
        consentCache[evt.id as string] = ok;
      }
      const smsConsent = consentCache[evt.id as string] === true;
      if (!away && customerPhone && !smsConsent) {
        results.push({ event_id: evt.id, window: w.key, action: "sms_skipped_no_consent" });
      }
      if (!away && customerPhone && smsConsent) {
        const smsBody = zoomUrl
          ? `Reminder: your NewLight meeting is in ${w.label}. Join: ${zoomUrl}`
          : `Reminder: your NewLight meeting is in ${w.label}. Reply to this message if you need the meeting link.`;
        smsOk = await sendSms(customerPhone, smsBody);
      }

      // ---- Send customer email ----
      let emailOk = false;
      if (!away && customerEmail) {
        const whenText = `${new Date(evt.starts_at as string).toLocaleString("en-US", {
          weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Los_Angeles",
        })} PT`;
        const subject = `Reminder: your NewLight meeting is in ${w.label}`;
        const joinLineText = zoomUrl ? `\nJoin: ${zoomUrl}` : "\nReply to this email if you need the meeting link.";
        const text = `Reminder: your NewLight meeting is in ${w.label}.\nWhen: ${whenText}${joinLineText}`;
        const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#111">
  <p>Reminder: your NewLight meeting is in <strong>${w.label}</strong>.</p>
  <p><strong>When:</strong> ${whenText}</p>
  ${zoomUrl ? `<p><a href="${zoomUrl}">Join the meeting</a><br/><span style="font-size:12px;color:#555">${zoomUrl}</span></p>` : `<p>Reply to this email if you need the meeting link.</p>`}
  <p style="font-size:12px;color:#555">— NewLight</p>
</div>`;
        emailOk = await sendEmail(customerEmail, subject, html, text);
      }

      // ---- Extra attendees (same reminder; text only if they opted in) ----
      let attendeesSent = 0;
      if (!away) {
        const whenText = `${new Date(evt.starts_at as string).toLocaleString("en-US", {
          weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Los_Angeles",
        })} PT`;
        const line = `Reminder: your NewLight meeting${businessName ? ` with ${businessName}` : ""} is in ${w.label} (${whenText}).`;
        for (const a of await loadAttendees(supabase, evt.id as string)) {
          if (a.email) {
            const { html, text } = attendeeEmail({ attendee: a, line, zoom: zoomUrl || null });
            if (await sendEmail(a.email, `Reminder: your NewLight meeting is in ${w.label}`, html, text)) attendeesSent++;
          }
          if (a.phone && a.sms_consent) {
            await sendSms(a.phone, `${line}${zoomUrl ? ` Join: ${zoomUrl}` : ""}`);
          }
        }
      }


      // ---- Insert BDR in-app notification ----
      let notifOk = false;
      // Sales meetings are admin-owned (client_id null) — the salesman still gets the in-app reminder.
      if (evt.user_id) {
        const title = `Meeting in ${w.label}`;
        const zoomLine = reallyAway ? "\nAway from our Zoom — the client gets no reminders for this one." : zoomUrl ? `\nZoom: ${zoomUrl}` : "";
        const message = `Upcoming meeting with ${who} at ${new Date(evt.starts_at as string).toLocaleString("en-US", {
          weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Los_Angeles",
        })} PT.${zoomLine}`;
        const { error: notifErr } = await supabase.from("notifications").insert({
          client_id: (evt.client_id as string) || null,
          recipient_user_id: evt.user_id as string,
          type: "meeting_reminder",
          title,
          message,
          linked_type: "bdr_calendar_event",
          linked_id: (evt.id as string),
        });
        if (notifErr) console.error("notification insert failed", notifErr);
        else notifOk = true;
      }

      // Mark sent regardless of individual channel success to prevent runaway retries.
      await supabase.from("bdr_calendar_events")
        .update({ [w.column]: new Date().toISOString() })
        .eq("id", evt.id as string);

      results.push({
        event_id: evt.id, window: w.key,
        minutes_until: Math.round(minutesUntil),
        sms: smsOk, email: emailOk, notification: notifOk, attendees: attendeesSent, away,
      });
    }
  }

  return new Response(JSON.stringify({ ok: true, scanned: events?.length || 0, actions: results, meeting_sync: syncResults, rep_alerts: repAlerts, prospect_messages: prospectMessages }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
