// SECURITY: public endpoint; only the booking id in the body is trusted. Recipients come from the DB record
// (see the guard in the handler). Once per booking, capped sends, HTML-escaped emails.
//
// Triggered on new row insert into public.bdr_calendar_events (BDR confirmed bookings).
// Wire this up as a Database Webhook: Table = bdr_calendar_events, Event = INSERT,
// Type = Supabase Edge Function → booking-confirmation-sms.
//
// Sends two SMS via the Twilio connector gateway (same pattern as
// supabase/functions/process-meeting-reminders/index.ts):
//   1. To the client who booked — appointment confirmation.
//   2. To the BDR who owns the calendar — new booking notification.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { createMeetingForHost } from "../_shared/zoom.ts";
import { repInvite } from "../_shared/meetingIcs.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function formatDateTime(d: string) {
  return new Date(d).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Los_Angeles",
  }) + " PT";
}

async function rawSendSms(to: string, body: string): Promise<boolean> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const TWILIO_API_KEY = Deno.env.get("TWILIO_API_KEY");

  if (!LOVABLE_API_KEY || !TWILIO_API_KEY) {
    console.log(`[SMS QUEUED] To: ${to} | Body: ${body.substring(0, 120)}...`);
    return false;
  }

  try {
    const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";
    const response = await fetch(`${GATEWAY_URL}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": TWILIO_API_KEY,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: to,
        From: "+18555066111",
        Body: body,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      console.error("Twilio error:", response.status, err);
      return false;
    }
    return true;
  } catch (e) {
    console.error("SMS send error:", e);
    return false;
  }
}

// SECURITY: this is a PUBLIC endpoint (DB webhook / bdr-book). Anything in the request body other than the
// booking id is untrusted. We re-load the booking from the database and send ONLY to contact details stored
// on that record / its lead / the calendar owner. Each booking is processed once (claim flag in metadata).
function esc(v: unknown): string {
  return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Hard cap on outbound messages (SMS + email) for one booking, even if the dedupe flag is bypassed.
const MAX_SENDS_PER_BOOKING = 6;

// Minimal RFC 5545 calendar invite so recipients can add the meeting to
// Google / Outlook / Apple Calendar.
function icsEscape(v: string) {
  return v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
function icsStamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function buildIcs(args: {
  uid: string;
  title: string;
  startsAt: string;
  endsAt: string;
  description?: string;
  location?: string;
}): string {
  const start = new Date(args.startsAt);
  const end = new Date(args.endsAt);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NewLight//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${args.uid}`,
    `DTSTAMP:${icsStamp(new Date())}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsEscape(args.title)}`,
  ];
  if (args.description) lines.push(`DESCRIPTION:${icsEscape(args.description)}`);
  if (args.location) lines.push(`LOCATION:${icsEscape(args.location)}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

async function rawSendEmail(
  to: string,
  subject: string,
  html: string,
  text: string,
  attachments?: Array<{ filename: string; content: string; content_type?: string }>,
): Promise<boolean> {
  const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
  if (!RESEND_API_KEY) {
    console.log(`[EMAIL QUEUED - no RESEND_API_KEY] To: ${to} | Subject: ${subject}`);
    return false;
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "NewLight <team@newlightgen.com>",
        to: [to],
        subject,
        text,
        html,
        ...(attachments && attachments.length ? { attachments } : {}),
      }),
    });
    if (!response.ok) {
      const err = await response.text();
      console.error("Resend error:", response.status, err);
      return false;
    }
    return true;
  } catch (e) {
    console.error("Email send error:", e);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const payload = await req.json().catch(() => ({} as any));
    // Supabase database webhooks send { type, table, record, old_record, schema }
    // Allow direct manual invocation too: { record: {...} } or a raw record.
    const bodyRecord = payload.record ?? payload;

    if (!bodyRecord || typeof bodyRecord !== "object") {
      return new Response(JSON.stringify({ error: "No record in payload" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Only act on INSERTs into bdr_calendar_events (defensive).
    if (payload.type && payload.type !== "INSERT") {
      return new Response(JSON.stringify({ skipped: "non-insert event" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (payload.table && payload.table !== "bdr_calendar_events") {
      return new Response(JSON.stringify({ skipped: "unexpected table" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Accept the same contract (record.id) but ignore every other body field.
    const bookingId = String((bodyRecord as any).id ?? "");
    if (!UUID_RE.test(bookingId)) {
      return new Response(JSON.stringify({ error: "Valid booking id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: record, error: recErr } = await supabase
      .from("bdr_calendar_events")
      .select("*")
      .eq("id", bookingId)
      .maybeSingle();
    if (recErr || !record) {
      return new Response(JSON.stringify({ error: "Booking not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Once-per-booking guard: atomically claim the booking. A second call finds the flag set and exits.
    const priorMeta = (record.metadata || {}) as Record<string, any>;
    if (priorMeta.confirmation_claimed_at) {
      return new Response(JSON.stringify({ skipped: "already processed", booking_id: bookingId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: claimed, error: claimErr } = await supabase
      .from("bdr_calendar_events")
      .update({ metadata: { ...priorMeta, confirmation_claimed_at: new Date().toISOString() } })
      .eq("id", bookingId)
      .is("metadata->confirmation_claimed_at", null)
      .select("id");
    if (claimErr || !claimed || claimed.length === 0) {
      return new Response(JSON.stringify({ skipped: "already processed", booking_id: bookingId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const startsAt: string | undefined = record.starts_at;
    const meta = (record.metadata || {}) as Record<string, any>;
    const bdrUserId: string | undefined = record.user_id;
    const leadId: string | undefined = record.lead_id;

    if (!startsAt) throw new Error("Missing starts_at on booking record");

    // --- Resolve client (booker) name + phone + email ------------------------
    let clientName: string = meta.customer_name || "";
    let clientPhone: string = meta.phone || "";
    let clientEmail: string = meta.email || meta.owner_email || "";
    let clientBusinessName: string = meta.business_name || meta.company_name || "";
    let clientLogoUrl: string = meta.logo_url || "";

    if (leadId) {
      const { data: lead } = await supabase
        .from("nl_bdr_leads")
        .select("owner_name, business_name, phone, email, logo_url")
        .eq("id", leadId)
        .maybeSingle();
      if (lead) {
        if (!clientName) clientName = lead.owner_name || lead.business_name || "";
        if (!clientPhone) clientPhone = lead.phone || "";
        if (!clientEmail) clientEmail = lead.email || "";
        if (!clientBusinessName) clientBusinessName = lead.business_name || "";
        if (!clientLogoUrl) clientLogoUrl = lead.logo_url || "";
      }
    }

    // --- Resolve BDR phone + email (owner of the calendar) -------------------
    let bdrPhone = "";
    let bdrEmail = "";
    let bdrName = "";
    if (bdrUserId) {
      const { data: userResp, error: userErr } = await supabase.auth.admin.getUserById(bdrUserId);
      if (userErr) console.error("[BDR lookup] auth.admin.getUserById error:", userErr);
      const u = userResp?.user;
      if (u) {
        bdrPhone = u.phone || (u.user_metadata as any)?.phone || "";
        bdrEmail = u.email || "";
        bdrName =
          (u.user_metadata as any)?.full_name ||
          (u.user_metadata as any)?.name ||
          u.email ||
          "";
      }
      if (!bdrName) {
        const { data: emp } = await supabase
          .from("employee_profiles")
          .select("full_name")
          .eq("user_id", bdrUserId)
          .maybeSingle();
        if (emp?.full_name) bdrName = emp.full_name;
      }
    }
    console.log(`[BDR contact] user_id=${bdrUserId} name="${bdrName}" phone="${bdrPhone}" email="${bdrEmail}"`);

    // ---- Kick off notification + provisioning chain in the background ------
    // pg_net (the webhook caller) waits at most 5s for a response. Everything
    // below — provision-from-booking, SMS to client, SMS to BDR, Resend email,
    // temp password issuance, follow-up SMS — is decoupled via
    // EdgeRuntime.waitUntil so the isolate stays alive after we return 202.
    const contacts = {
      clientName, clientPhone, clientEmail,
      clientBusinessName, clientLogoUrl,
      bdrUserId, bdrPhone, bdrEmail, bdrName,
      startsAt, meta, recordId: record.id as string,
      leadId: leadId ?? null,
    };

    // deno-lint-ignore no-explicit-any
    const waitUntil = (globalThis as any)?.EdgeRuntime?.waitUntil?.bind((globalThis as any).EdgeRuntime);
    const bgTask = runNotifications(supabase, record, contacts).catch((e) => {
      console.error("[booking-confirmation-sms] runNotifications uncaught:", e);
    });
    if (typeof waitUntil === "function") {
      waitUntil(bgTask);
    } else {
      // Fallback: no waitUntil available (e.g. local dev) — do not await, but
      // also do not lose the promise. Best-effort.
      console.warn("[booking-confirmation-sms] EdgeRuntime.waitUntil unavailable; running detached");
      void bgTask;
    }

    return new Response(
      JSON.stringify({ accepted: true, booking_id: record.id }),
      { status: 202, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("booking-confirmation-sms error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// ---------------------------------------------------------------------------
// Background: full notification + provisioning chain. Wrapped in try/catch so
// no failure inside can crash the isolate — the HTTP response has already been
// sent by the time this runs.
// ---------------------------------------------------------------------------
async function runNotifications(
  supabase: ReturnType<typeof createClient>,
  record: any,
  contacts: {
    clientName: string;
    clientPhone: string;
    clientEmail: string;
    clientBusinessName: string;
    clientLogoUrl: string;
    bdrUserId: string | undefined;
    bdrPhone: string;
    bdrEmail: string;
    bdrName: string;
    startsAt: string;
    meta: Record<string, any>;
    recordId: string;
    leadId: string | null;
  },
): Promise<void> {
  // Per-booking send budget (per invocation; local so concurrent bookings in one isolate don't share it).
  let sent = 0;
  const sendSms = (to: string, body: string) => {
    if (++sent > MAX_SENDS_PER_BOOKING) { console.warn("[SMS] per-booking send limit reached"); return Promise.resolve(false); }
    return rawSendSms(to, body);
  };
  const sendEmail = (to: string, subject: string, html: string, text: string, attachments?: Array<{ filename: string; content: string; content_type?: string }>) => {
    if (++sent > MAX_SENDS_PER_BOOKING) { console.warn("[EMAIL] per-booking send limit reached"); return Promise.resolve(false); }
    return rawSendEmail(to, subject, html, text, attachments);
  };
  try {
    const { clientName, clientPhone, clientEmail, clientBusinessName, clientLogoUrl, bdrUserId, bdrPhone, bdrEmail, bdrName, startsAt, meta, recordId, leadId } = contacts;
    const when = formatDateTime(startsAt);
    // Explicit false = booker declined texts. true/missing = legacy behavior.
    const clientSmsBlocked = meta.sms_consent === false;

    // --- 0. Create Zoom meeting for this booking -----------------------------
    let zoomJoinUrl: string | null = null;
    let zoomStartUrl: string | null = null;
    let zoomMeetingId: string | null = null;
    try {
      const startsAtDate = new Date(startsAt);
      const endsAtStr = (record as any)?.ends_at as string | undefined;
      const durationMinutes = endsAtStr
        ? Math.max(15, Math.round((new Date(endsAtStr).getTime() - startsAtDate.getTime()) / 60000))
        : 30;
      const topicLabel = clientBusinessName || clientName || "NewLight Strategy Session";
      // Hosted on the salesman's own Zoom when connected, else the company Zoom.
      const zoom = await createMeetingForHost(bdrUserId, {
        topic: `NewLight × ${topicLabel}`,
        startTime: startsAtDate.toISOString(),
        durationMinutes,
        timezone: "UTC",
        agenda: [meta.improvement_area ? `Interest: ${meta.improvement_area}` : "", meta.notes ? `Notes: ${meta.notes}` : ""].filter(Boolean).join("\n"),
      });
      zoomJoinUrl = zoom.join_url;
      zoomStartUrl = zoom.start_url;
      zoomMeetingId = String(zoom.id);
      console.log(`[zoom] meeting created id=${zoomMeetingId} join=${zoomJoinUrl}`);

      const { error: zoomUpdErr } = await supabase
        .from("bdr_calendar_events")
        .update({
          zoom_meeting_id: zoomMeetingId,
          zoom_join_url: zoomJoinUrl,
          zoom_start_url: zoomStartUrl,
        })
        .eq("id", recordId);
      if (zoomUpdErr) console.error("[zoom] persist error:", zoomUpdErr);
    } catch (e) {
      console.error("[zoom] create meeting failed (continuing without Zoom link):", e);
    }

    const joinLine = zoomJoinUrl ? `\n\nJoin the Zoom meeting: ${zoomJoinUrl}` : "";

    // --- 1. SMS to client ----------------------------------------------------
    const isMeetingLink = meta.via === "meeting_link";
    const clientMsg = isMeetingLink
      ? `Your meeting with NewLight is confirmed for ${when}. Questions? Call (805) 836-3557${joinLine} Reply STOP to opt out.`
      : `Your appointment with NewLight is confirmed for ${when}. We'll see you then! Questions? Call (805) 836-3557${joinLine}\n\nDownload the NewLight app and get your system ready before we meet: https://newlight-app.com Reply STOP to opt out.`;
    let clientSent = false;
    if (clientSmsBlocked) {
      console.log("[SMS→client] skipped — no SMS consent");
    } else if (clientPhone) {
      clientSent = await sendSms(clientPhone, clientMsg);
      console.log(`[SMS→client] to=${clientPhone} success=${clientSent}`);
    } else {
      console.warn("No client phone available for booking", recordId);
    }

    // --- 2. SMS to BDR -------------------------------------------------------
    const bdrMsg = `New booking confirmed: ${clientName || "New lead"} at ${when}. Check your calendar.${zoomJoinUrl ? ` Zoom: ${zoomJoinUrl}` : ""}`;
    let bdrSent = false;
    if (bdrPhone) {
      bdrSent = await sendSms(bdrPhone, bdrMsg);
      console.log(`[SMS→BDR] to=${bdrPhone} success=${bdrSent}`);
    } else {
      console.warn("No BDR phone available for user", bdrUserId);
    }

    // --- 2b. Email to BDR ----------------------------------------------------
    let bdrEmailSent = false;
    if (bdrEmail) {
      const label = clientName || "New lead";
      const subj = `New Booking: ${label} at ${when}`;
      const text = `Hi ${bdrName || "there"},\n\nYou have a new booking.\n\nClient: ${label}\nWhen: ${when}\nPhone: ${clientPhone || "n/a"}\nEmail: ${clientEmail || "n/a"}\n${meta.notes ? `Notes: ${meta.notes}\n` : ""}${meta.improvement_area ? `Interest: ${meta.improvement_area}\n` : ""}${zoomJoinUrl ? `\nZoom join: ${zoomJoinUrl}\n${zoomStartUrl ? `Zoom start (host): ${zoomStartUrl}\n` : ""}` : ""}\nCheck your calendar in the NewLight app.`;
      const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">New booking confirmed</h1>
    <p style="font-size:15px;line-height:1.6;margin:0 0 12px;">Hi ${esc(bdrName || "there")},</p>
    <p style="font-size:15px;line-height:1.6;margin:0 0 20px;">You have a new appointment on your NewLight calendar.</p>
    <table style="width:100%;font-size:14px;line-height:1.6;border-collapse:collapse;margin:0 0 20px;">
      <tr><td style="padding:6px 0;color:#6b7280;width:110px;">Client</td><td style="padding:6px 0;"><strong>${esc(label)}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#6b7280;">When</td><td style="padding:6px 0;"><strong>${esc(when)}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#6b7280;">Phone</td><td style="padding:6px 0;">${esc(clientPhone) || "—"}</td></tr>
      <tr><td style="padding:6px 0;color:#6b7280;">Email</td><td style="padding:6px 0;">${esc(clientEmail) || "—"}</td></tr>
      ${meta.improvement_area ? `<tr><td style="padding:6px 0;color:#6b7280;">Interest</td><td style="padding:6px 0;">${esc(meta.improvement_area)}</td></tr>` : ""}
      ${meta.notes ? `<tr><td style="padding:6px 0;color:#6b7280;vertical-align:top;">Notes</td><td style="padding:6px 0;">${esc(meta.notes)}</td></tr>` : ""}
      ${zoomJoinUrl ? `<tr><td style="padding:6px 0;color:#6b7280;">Zoom join</td><td style="padding:6px 0;"><a href="${esc(zoomJoinUrl)}">${esc(zoomJoinUrl)}</a></td></tr>` : ""}
      ${zoomStartUrl ? `<tr><td style="padding:6px 0;color:#6b7280;">Zoom start (host)</td><td style="padding:6px 0;"><a href="${esc(zoomStartUrl)}">${esc(zoomStartUrl)}</a></td></tr>` : ""}
    </table>
    <p style="font-size:13px;color:#6b7280;line-height:1.6;margin:24px 0 0;">Check your calendar in the NewLight app.</p>
  </div>
</body></html>`;
      // Calendar invite so the booking lands in the salesman's own Google/Outlook calendar.
      let invite: Array<{ filename: string; content: string; content_type?: string }> | undefined;
      try {
        const endsAtIso = ((record as any)?.ends_at as string | undefined) || new Date(new Date(startsAt).getTime() + 30 * 60000).toISOString();
        invite = [repInvite({
          eventId: recordId, meta, title: (record as any)?.title || `Meeting: ${label}`, startsAt, endsAt: endsAtIso,
          repEmail: bdrEmail, repName: bdrName, joinUrl: zoomJoinUrl, startUrl: zoomStartUrl, sequence: 0,
          details: [`With: ${[label, clientBusinessName].filter(Boolean).join(" · ")}`, clientPhone && `Phone: ${clientPhone}`,
            leadId && `Lead: https://newlight-app.com/employee/lead-organization?lead=${leadId}`],
        }).attachment];
      } catch (e) { console.error("[ics] rep invite build failed (sending without it):", e); }
      bdrEmailSent = await sendEmail(bdrEmail, subj, html, text, invite);
      console.log(`[EMAIL→BDR] to=${bdrEmail} subject="${subj}" success=${bdrEmailSent}`);
    } else {
      console.warn("No BDR email available for user", bdrUserId);
    }

    // --- 3. Provision client workspace ---------------------------------------
    // SECURITY: a temp password may ONLY ever be issued for an auth account that
    // was created by this very provisioning call (is_new_user === true). A public
    // booking form must never reset or disclose credentials for a pre-existing
    // account — the booker is unauthenticated and the phone/email they typed is
    // attacker-controlled.
    let tempPassword: string | null = null;
    let provisionOk = false;
    let workspaceUrl: string | null = null;
    let isNewUser = false;
    let magicLink: string | null = null;
    // Manually-created internal events (source: "manual") must NEVER provision a
    // client workspace/login — they're internal follow-up calls & reminders.
    const isManualEvent = (record as any)?.source === "manual";
    if (isManualEvent) {
      console.log(`[provision-from-booking] skipped — manual event ${recordId}`);
    }
    if (!isManualEvent && clientEmail) {
      try {
        const industry = meta.improvement_area || meta.industry || null;
        const businessName = clientBusinessName || meta.business_name || meta.company_name || clientName || clientEmail.split("@")[0];
        const logoUrl = clientLogoUrl || meta.logo_url || null;

        const cronSecret = Deno.env.get("CRON_SECRET") || "";
        const provisionResp = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/provision-from-booking`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-cron-secret": cronSecret,
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            business_name: businessName,
            company_name: businessName,
            // Links the originating BDR lead to the provisioned workspace so
            // downstream payment logic can update the real business client.
            bdr_lead_id: leadId || null,
            logo_url: logoUrl,
            contact_name: clientName || clientEmail.split("@")[0],
            contact_email: clientEmail,
            contact_phone: clientPhone || null,
            industry,
            appointment_id: recordId,
            main_goal: meta.improvement_area || null,
            interested_service: meta.improvement_area || null,
            preferred_contact_method: clientPhone && !clientSmsBlocked ? "sms" : "email",
            sms_consent: Boolean(clientPhone) && !clientSmsBlocked,
            booking_source: "bdr_booking",
            // Dec 2026: the login is created but NOT sent to the prospect; the admin gets it instead.
            hold_login: true,
          }),
        });
        const provResp = await provisionResp.json().catch(() => ({}));
        const provErr = provisionResp.ok ? null : { message: provResp?.error || `HTTP ${provisionResp.status}` };
        if (provErr) throw provErr;
        provisionOk = Boolean(provResp?.success);
        workspaceUrl = provResp?.workspace_url || null;
        const linkedUserId: string | null = provResp?.linked_user_id || null;
        // Explicit, positive check — never infer "new" from absence of an error.
        isNewUser = provResp?.is_new_user === true && provResp?.existing_user !== true;
        console.log(`[provision-from-booking] success=${provisionOk} user_id=${linkedUserId} workspace=${workspaceUrl} is_new_user=${isNewUser}`);

        // Login is held (no temp password, no sign-in link to the prospect). Tell the admin instead;
        // they send a set-your-own-password link from Admin → Clients → Prospects.
        if (provisionOk && provResp?.client_id) {
          const appUrl = workspaceUrl ? `https://newlight-app.com${workspaceUrl}` : "https://newlight-app.com";
          const title = `New prospect app: ${businessName}`;
          const message = `Login email: ${clientEmail} · App: ${appUrl}. Login not sent yet — send their password setup from Admin → Clients → Prospects.`;
          await supabase.from("notifications").insert({
            client_id: null, recipient_user_id: null, type: "info", title, message,
            linked_type: "client", linked_id: provResp.client_id, is_read: false,
          });
          const adminEmail = Deno.env.get("ADMIN_NOTIFY_EMAIL") || "team@newlightgen.com";
          await sendEmail(adminEmail, title,
            `<p><strong>${esc(businessName)}</strong> booked Form 1, so their app (sub-account) was created.</p>
             <p><strong>Login email:</strong> ${esc(clientEmail)}<br/><strong>App:</strong> ${esc(appUrl)}</p>
             <p>Their login has <strong>not</strong> been sent. When you're ready, open Admin → Clients → Prospects and send them the link to set their own password.</p>`,
            `${businessName} booked Form 1, so their app was created.\nLogin email: ${clientEmail}\nApp: ${appUrl}\nTheir login has NOT been sent. Send their password setup from Admin → Clients → Prospects.`);
        }
        const LOGIN_HELD = true;
        if (!LOGIN_HELD && linkedUserId && isNewUser) {
          const rand = crypto.getRandomValues(new Uint8Array(9));
          const candidate = "NL-" + btoa(String.fromCharCode(...rand)).replace(/[^A-Za-z0-9]/g, "").slice(0, 9);
          const { error: updErr } = await supabase.auth.admin.updateUserById(linkedUserId, {
            password: candidate,
            email_confirm: true,
            user_metadata: { must_change_password: true },
          });
          if (updErr) {
            console.error("[provision-from-booking] set temp password failed:", updErr);
          } else {
            tempPassword = candidate;
          }
        } else if (!LOGIN_HELD && linkedUserId) {
          // Pre-existing account: issue a magic-link sign-in to the account's own
          // email only. No password change, no SMS, no fallback on failure.
          try {
            const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
              type: "magiclink",
              email: clientEmail,
              options: { redirectTo: "https://newlight-app.com/auth" },
            });
            if (linkErr) {
              console.error("[magiclink] generate failed (sending nothing):", linkErr);
            } else {
              magicLink = (linkData as any)?.properties?.action_link || null;
              if (!magicLink) console.error("[magiclink] no action_link returned (sending nothing)");
            }
          } catch (e) {
            console.error("[magiclink] generate threw (sending nothing):", e);
          }
          console.log(`[provision-from-booking] existing account — no password issued, magic_link=${Boolean(magicLink)}`);
        }
      } catch (e) {
        console.error("[provision-from-booking] error:", e);
        tempPassword = null;
      }
    }

    // --- 4. Email to client (with credentials if available) ------------------
    let clientEmailSent = false;
    if (clientEmail) {
      const greeting = clientName ? `Hi ${clientName},` : "Hi there,";
      const appUrl = "https://newlight-app.com";
      const loginUrl = "https://newlight-app.com/auth";
      const showCreds = Boolean(tempPassword) && isNewUser;
      const credsBlockText = showCreds
        ? `\n\nYour NewLight workspace is ready.\nLogin: ${loginUrl}\nEmail: ${clientEmail}\nTemporary password: ${tempPassword}\n(You'll be asked to change it on first login.)\n`
        : "";
      const credsBlockHtml = showCreds
        ? `<div style="margin:24px 0;padding:20px;background:#F1F5F9;border-radius:12px;border:1px solid #E2E8F0;">
             <p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#0F172A;">Your NewLight workspace is ready</p>
             <p style="margin:0 0 4px;font-size:14px;color:#334155;"><strong>Email:</strong> ${esc(clientEmail)}</p>
             <p style="margin:0 0 14px;font-size:14px;color:#334155;"><strong>Temporary password:</strong> <code style="background:#fff;padding:3px 8px;border-radius:6px;border:1px solid #CBD5E1;font-size:13px;">${esc(tempPassword)}</code></p>
             <div style="text-align:center;margin-top:8px;">
               <a href="${esc(loginUrl)}" style="display:inline-block;background:#0EA5E9;color:#fff;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;text-decoration:none;">Login to NewLight</a>
             </div>
             <p style="margin:12px 0 0;font-size:12px;color:#64748B;">You'll be asked to change your password on first login.</p>
           </div>`
        : "";
      // Existing account: sign-in link only, never a password.
      const magicBlockText = !showCreds && magicLink
        ? `\n\nYour existing NewLight account now has access to this workspace.\nSign in here (link expires shortly): ${magicLink}\nYour password is unchanged.\n`
        : "";
      const magicBlockHtml = !showCreds && magicLink
        ? `<div style="margin:24px 0;padding:20px;background:#F1F5F9;border-radius:12px;border:1px solid #E2E8F0;">
             <p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#0F172A;">Your workspace access is ready</p>
             <p style="margin:0 0 14px;font-size:14px;color:#334155;">We've added this workspace to your existing NewLight account. Your password is unchanged.</p>
             <div style="text-align:center;">
               <a href="${esc(magicLink)}" style="display:inline-block;background:#0EA5E9;color:#fff;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;text-decoration:none;">Sign in to NewLight</a>
             </div>
             <p style="margin:12px 0 0;font-size:12px;color:#64748B;">This sign-in link expires shortly and can only be used from this email.</p>
           </div>`
        : "";
      const zoomBlockText = zoomJoinUrl ? `\n\nJoin the Zoom meeting: ${zoomJoinUrl}` : "";
      const zoomBlockHtml = zoomJoinUrl
        ? `<div style="margin:24px 0;padding:20px;background:#EFF6FF;border-radius:12px;border:1px solid #BFDBFE;text-align:center;">
             <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1E3A8A;">Your Zoom meeting</p>
             <a href="${esc(zoomJoinUrl)}" style="display:inline-block;background:#2563EB;color:#fff;font-size:15px;font-weight:600;padding:12px 28px;border-radius:8px;text-decoration:none;">Join Zoom Meeting</a>
             <p style="margin:12px 0 0;font-size:12px;color:#1E40AF;word-break:break-all;">${esc(zoomJoinUrl)}</p>
           </div>`
        : "";
      const emailText = `${greeting}\n\nYour ${isMeetingLink ? "meeting" : "appointment"} with NewLight is confirmed for ${when}.${zoomBlockText}${credsBlockText}${magicBlockText}\n\nQuestions? Call (805) 836-3557.\n\nSee you soon,\nThe NewLight Team`;
      const emailHtml = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">${isMeetingLink ? "Your meeting is confirmed" : "Your appointment is confirmed"}</h1>
    <p style="font-size:15px;line-height:1.6;margin:0 0 12px;">${esc(greeting)}</p>
    <p style="font-size:15px;line-height:1.6;margin:0 0 20px;">Your ${isMeetingLink ? "meeting" : "strategy session"} with NewLight is confirmed for <strong>${esc(when)}</strong>.</p>
    ${zoomBlockHtml}
    ${credsBlockHtml}
    ${magicBlockHtml}
    <p style="font-size:13px;color:#6b7280;line-height:1.6;margin:24px 0 0;">Questions? Call (805) 836-3557.</p>
    <p style="font-size:12px;color:#9ca3af;margin:32px 0 0;">— The NewLight Team</p>
  </div>
</body></html>`;
      let icsAttachments: Array<{ filename: string; content: string }> | undefined;
      try {
        const endsAtStr = ((record as any)?.ends_at as string | undefined) ||
          new Date(new Date(startsAt).getTime() + 30 * 60000).toISOString();
        const ics = buildIcs({
          uid: `${recordId || crypto.randomUUID()}@newlight-app.com`,
          title: (record as any)?.title || "Meeting with NewLight",
          startsAt,
          endsAt: endsAtStr,
          description: meta.notes || undefined,
          location: zoomJoinUrl || undefined,
        });
        icsAttachments = [{
          filename: "meeting.ics",
          content: btoa(unescape(encodeURIComponent(ics))),
        }];
      } catch (e) {
        console.error("[ics] build failed (sending without attachment):", e);
      }
      clientEmailSent = await sendEmail(
        clientEmail,
        "Your NewLight appointment is confirmed",
        emailHtml,
        emailText,
        icsAttachments,
      );
      console.log(`[EMAIL→client] to=${clientEmail} success=${clientEmailSent}`);
    } else {
      console.warn("No client email available for booking", recordId);
    }

    // --- 5. Follow-up SMS with credentials — brand-new accounts ONLY.
    // Never for a pre-existing account: the phone number comes from a public,
    // unauthenticated form and is attacker-controlled.
    if (clientSmsBlocked) {
      console.log("[SMS→client creds] skipped — no SMS consent");
    } else if (clientPhone && tempPassword && isNewUser) {
      const credsSms = `Your NewLight workspace is ready. Login at https://newlight-app.com/auth — Email: ${clientEmail} Temporary password: ${tempPassword} — Change your password on first login.`;
      const credsSent = await sendSms(clientPhone, credsSms);
      console.log(`[SMS→client creds] to=${clientPhone} success=${credsSent}`);
    }



    console.log(`[booking-confirmation-sms] background chain complete for booking=${recordId} client_sms=${clientSent} bdr_sms=${bdrSent} bdr_email=${bdrEmailSent} provisioned=${provisionOk} client_email=${clientEmailSent} temp_password=${Boolean(tempPassword)}`);
  } catch (err) {
    console.error("[booking-confirmation-sms] runNotifications fatal:", err);
  }
}

