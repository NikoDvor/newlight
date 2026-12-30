// Public edge function that resolves a Pay & Sign envelope by share_token
// and (on demand) creates an invoice + Stripe checkout session for the linked deal.
// No JWT required — the share_token itself is the capability.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";
import { notifyPaidSignedIfTransition } from "../_shared/paid-signed-notify.ts";
import { createMeetingForHost } from "../_shared/zoom.ts";
import { icsSeq, icsUid } from "../_shared/meetingIcs.ts";
import { sendPaymentConfirmation, sendWelcomeDocument, sendOnboardingRescheduleNotice } from "../_shared/pay-sign-notify.ts";
import { getStripe, ensureStripeCustomer } from "../_shared/stripe-billing.ts";
import { markRowPaid, materializeSigning, planForDeal, wireInstructions } from "../_shared/nlBilling.ts";
import { pacificDate } from "../_shared/packages.ts";

import { deliverEmail } from "../_shared/sendLog.ts";
import { wireChosen } from "../_shared/wireNotice.ts";
import { wireReady } from "../_shared/wireRules.ts";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const url = new URL(req.url);
  const method = req.method;

  let body: any = {};
  if (method === "POST") {
    try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  }
  const share_token = body.share_token || url.searchParams.get("token");
  const action = body.action || "context";

  if (!share_token || typeof share_token !== "string") {
    return json({ error: "share_token is required" }, 400);
  }

  // Look up the envelope
  const { data: envelope, error: envErr } = await supabase
    .from("document_envelopes")
    .select("id, client_id, envelope_type, title, status, related_type, related_id, viewed_at, recipient_name, recipient_email")
    .eq("share_token", share_token)
    .maybeSingle();
  if (envErr) return json({ error: envErr.message }, 500);
  if (!envelope) return json({ error: "Envelope not found" }, 404);

  // Resolve linked deal + client + invoice
  let deal: any = null;
  let invoice: any = null;
  let client: any = null;

  if (envelope.related_type === "crm_deal" && envelope.related_id) {
    const { data: d } = await supabase
      .from("crm_deals")
      .select("id, client_id, provisioned_client_id, deal_name, initial_fee, pricing_model, recurring_fee, commission_rate, commission_rate_ongoing, payment_invoice_id, pay_sign_status, contact_id, proposal_id_current, assigned_user, onboarding_meeting_id, pay_sign_sent_at, package, billing_cadence, payment_plan, payment_plan_total, avg_client_value, has_guarantee, annual_amount_first, annual_amount_renewal, price_approval_status, recurring_method_saved_at, made_back_at, service_agreement_envelope_id, work_paused_at, terms")
      .eq("id", envelope.related_id)
      .maybeSingle();
    deal = d;
    if (deal?.payment_invoice_id) {
      const { data: inv } = await supabase
        .from("invoices")
        .select("id, invoice_number, total_amount, invoice_status, payment_link_url, paid_at, stripe_checkout_session_id")
        .eq("id", deal.payment_invoice_id)
        .maybeSingle();
      invoice = inv;
    }
  }

  // The firm's own record (Discovery Meeting (1) made it) names the client; NewLight deals carry no client_id of their own.
  // clients has no "name" column: read business_name as name (Dec 16 2026 fix; the old lookup always failed).
  const clientRecordId = envelope.client_id || deal?.provisioned_client_id || null;
  if (clientRecordId) {
    const { data: c } = await supabase
      .from("clients")
      .select("id, name:business_name")
      .eq("id", clientRecordId)
      .maybeSingle();
    client = c;
  }

  // Resolve the assigned rep (the same rep who ran Onboarding Prep (2)) + their calendar availability.
  async function resolveRepAndCalendar() {
    const uid = deal?.assigned_user as string | null;
    if (!uid) return { rep: null, calendar: null };
    let rep: any = null;
    const { data: ep } = await supabase
      .from("employee_profiles").select("user_id, full_name, email").eq("user_id", uid).maybeSingle();
    if (ep) rep = { id: ep.user_id, name: ep.full_name, email: ep.email };
    if (!rep) {
      const { data: wu } = await supabase
        .from("workspace_users").select("user_id, full_name, email").eq("user_id", uid).maybeSingle();
      if (wu) rep = { id: wu.user_id, name: wu.full_name, email: wu.email };
    }
    const { data: cal } = await supabase
      .from("bdr_calendars")
      .select("id, user_id, availability, timezone")
      .eq("user_id", uid)
      .eq("calendar_type", "sales")
      .eq("is_template", false)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    return { rep, calendar: cal || null };
  }

  // The originating sales lead (if any) — used for text-message permission.
  async function resolveLead() {
    if (!deal?.id) return null;
    const { data } = await supabase.from("nl_bdr_leads")
      .select("id, owner_direct_phone, front_desk_phone, phone")
      .eq("crm_deal_id", deal.id).limit(1).maybeSingle();
    return data || null;
  }
  async function leadSmsConsent(leadId: string): Promise<boolean> {
    const { data } = await supabase.from("bdr_calendar_events")
      .select("id").eq("lead_id", leadId).eq("metadata->>sms_consent", "true").limit(1);
    return (data || []).length > 0;
  }

  if (action === "set_sms_consent") {
    const lead = await resolveLead();
    if (!lead) return json({ error: "No meetings found for this agreement" }, 404);
    const consent = body.consent === true;
    const { data: evs } = await supabase.from("bdr_calendar_events")
      .select("id, metadata").eq("lead_id", lead.id).limit(200);
    const at = new Date().toISOString();
    for (const ev of evs || []) {
      const meta = { ...((ev as any).metadata || {}), sms_consent: consent, sms_consent_at: at, sms_consent_source: "pay_sign" };
      await supabase.from("bdr_calendar_events").update({ metadata: meta }).eq("id", (ev as any).id);
    }
    return json({ ok: true, sms_consent: consent });
  }

  // Dec 29 2026 (Niko): the client turns Payment on/off on Pay & Sign (3) — only when Onboarding Prep (2) allowed it
  // ("Client can turn payment off"), and only before anything is paid or signed. Off = sign only, Won · no charge.
  if (action === "set_payment") {
    if (!deal) return json({ error: "No agreement found" }, 404);
    const t = (deal.terms || {}) as Record<string, unknown>;
    if (t.client_payment_choice !== true) return json({ error: "Payment can't be changed on this agreement." }, 403);
    if (["paid", "paid_signed", "no_charge", "signed"].includes(String(deal.pay_sign_status || "")) || ["signed", "completed"].includes(String(envelope.status || "")))
      return json({ error: "This agreement is already paid or signed." }, 409);
    const { count } = await supabase.from("nl_billing_schedule").select("id", { count: "exact", head: true })
      .eq("deal_id", deal.id).in("status", ["paid", "clearing", "processing"]);
    if ((count ?? 0) > 0) return json({ error: "A payment has already been made." }, 409);
    const on = body.payment === true;
    const { error: upErr } = await supabase.from("crm_deals").update({ terms: { ...t, payment: on } }).eq("id", deal.id);
    if (upErr) return json({ error: upErr.message }, 500);
    await supabase.from("audit_logs").insert({ action: on ? "pay_sign_payment_on" : "pay_sign_payment_off", client_id: deal.provisioned_client_id || null, module: "billing", metadata: { by: "client", deal_id: deal.id, envelope_id: envelope.id } }).then(() => null, () => null);
    return json({ ok: true, payment: on });
  }

  if (action === "context") {
    // Also fetch items for the sign panel
    const { data: items } = await supabase
      .from("document_envelope_items")
      .select("id, document_name, document_url, display_order")
      .eq("envelope_id", envelope.id)
      .order("display_order");

    // Proposal locked in on Onboarding Prep (2) — surfaced so Pay & Sign (3) shows the same numbers.
    let proposal: any = null;
    if (deal?.proposal_id_current) {
      const { data: p } = await supabase
        .from("proposals")
        .select("id, offer_summary, setup_fee, monthly_fee")
        .eq("id", deal.proposal_id_current)
        .maybeSingle();
      proposal = p;
    }

    const { rep, calendar } = await resolveRepAndCalendar();

    // Existing onboarding meeting, if already scheduled
    let onboarding_meeting: any = null;
    if (deal?.onboarding_meeting_id) {
      const { data: ev } = await supabase
        .from("bdr_calendar_events")
        .select("id, title, starts_at, ends_at")
        .eq("id", deal.onboarding_meeting_id)
        .maybeSingle();
      onboarding_meeting = ev;
    }

    // Mark as viewed (first hit only)
    if (!envelope.viewed_at) {
      await supabase.from("document_envelopes")
        .update({ viewed_at: new Date().toISOString(), status: envelope.status === "sent" ? "viewed" : envelope.status })
        .eq("id", envelope.id);
    }
    let sms: { consent: boolean; phone_last4: string | null } | null = null;
    try {
      const lead = await resolveLead();
      if (lead) {
        const ph = String(lead.owner_direct_phone || lead.front_desk_phone || lead.phone || "").replace(/\D/g, "");
        sms = { consent: await leadSmsConsent(lead.id), phone_last4: ph ? ph.slice(-4) : null };
      }
    } catch (e) { console.error("[pay-sign-context] sms status failed:", (e as Error).message); }
    // Package deals (Nov 2026): plan preview, scheduled charges and wire instructions.
    let package_plan: any = null;
    if (deal?.package) {
      try {
        const { data: rows } = await supabase.from("nl_billing_schedule")
          .select("id, kind, method, amount, label, covers, due_date, status, wire_reference")
          .eq("deal_id", deal.id).neq("status", "cancelled").order("due_date");
        const needsWire = (rows || []).some((r: any) => r.method === "wire" && r.status === "scheduled")
          || deal.package !== "growth" || deal.billing_cadence === "annual";
        const wireRaw = needsWire ? await wireInstructions(supabase) : null;
        const wire = wireReady(wireRaw) ? wireRaw : null;
        // The client already chose wire: send the instructions once (covers bank details saved after they chose).
        const wireFirst = (rows || []).find((r: any) => ["setup", "setup_installment_1", "annual"].includes(r.kind));
        if (wireFirst && wireFirst.method === "wire" && wireFirst.status === "scheduled") {
          await wireChosen(supabase, {
            dealId: deal.id, clientName: client?.name || envelope.recipient_name || deal.deal_name || "Client",
            clientEmail: envelope.recipient_email || null, amount: Number(wireFirst.amount), reference: `NL-${String(deal.id).slice(0, 8).toUpperCase()}`, wire,
          });
        }
        package_plan = {
          preview: await planForDeal(supabase, deal, pacificDate()),
          schedule: rows || [],
          wire,
          wire_reference: `NL-${String(deal.id).slice(0, 8).toUpperCase()}`,
          method_saved: !!deal.recurring_method_saved_at,
        };
      } catch (e) { console.error("[pay-sign-context] plan failed:", (e as Error).message); }
    }
    return json({
      envelope, deal, invoice, client, items: items || [],
      proposal, rep, rep_availability: calendar?.availability || null,
      rep_timezone: calendar?.timezone || null, onboarding_meeting, sms, package_plan,
    });
  }

  // Staff with an assigned Service calendar (Admin → Staff Calendars → templates) host onboarding
  // and ongoing service meetings.
  async function listServiceCalendarHosts() {
      const { data: cals, error } = await supabase
        .from("bdr_calendars").select("user_id")
        .eq("calendar_type", "service").eq("is_template", false).not("user_id", "is", null);
      if (error) throw new Error(error.message);
      const ids = Array.from(new Set((cals || []).map((c: any) => c.user_id)));
      if (!ids.length) return [];
      const { data: profiles } = await supabase
        .from("employee_profiles").select("user_id, full_name, email").in("user_id", ids).order("full_name");
      return (profiles || []).map((p: any) => ({ user_id: p.user_id, full_name: p.full_name || "NewLight team", email: p.email || null }));
  }

  if (action === "list_onboarding_pocs") {
    try {
      return json({ pocs: await listServiceCalendarHosts() });
    } catch (e: any) {
      return json({ error: e?.message || "Failed to list onboarding POCs" }, 500);
    }
  }

  // Onboarding meetings live in bdr_calendar_events (calendar_id FK → bdr_calendars). The host's
  // onboarding calendar is the Service calendar assigned to them. Never auto-created, so only
  // assigned Service-calendar staff can host.
  async function ensureOnboardingCalendar(userId: string) {
    const { data: existing, error } = await supabase
      .from("bdr_calendars")
      .select("id, user_id, availability, timezone, min_notice_minutes")
      .eq("user_id", userId)
      .eq("calendar_type", "service")
      .eq("is_template", false)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!existing) throw new Error("This person has no Service calendar assigned.");
    return existing;
  }

  if (action === "onboarding_poc_availability") {
    const pocId = body.poc_user_id;
    if (!pocId || typeof pocId !== "string") return json({ error: "poc_user_id is required" }, 400);
    try {
      const cal = await ensureOnboardingCalendar(pocId);
      // Dec 18 2026: the host's other meetings (any of their calendars) so the picker never offers a taken time.
      const { data: taken } = await supabase.from("bdr_calendar_events").select("starts_at, ends_at")
        .eq("user_id", pocId).not("attendance", "in", "(cancelled,rescheduled)")
        .gte("ends_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + 21 * 86400_000).toISOString()).limit(1000);
      return json({
        busy: (taken || []).map((r: any) => ({ start: r.starts_at, end: r.ends_at || r.starts_at })),
        calendar_id: cal.id,
        timezone: cal.timezone || "America/Los_Angeles",
        availability: cal.availability || null,
        min_notice_minutes: cal.min_notice_minutes ?? 0,
        default_duration_minutes: 60,
      });
    } catch (e: any) {
      return json({ error: e?.message || "Failed to load availability" }, 500);
    }
  }

  // Shared by schedule_onboarding + reschedule_onboarding: figures out which
  // calendar/user the onboarding event should live on.
  async function resolveOnboardingTarget(pocUserId: string | null) {
    const { rep, calendar } = await resolveRepAndCalendar();
    let targetCalendarId: string | null = calendar?.id || null;
    let targetUserId: string | null = rep?.id || calendar?.user_id || null;
    if (pocUserId) {
      const pocCal = await ensureOnboardingCalendar(pocUserId);
      targetCalendarId = pocCal.id;
      targetUserId = pocUserId;
    }
    return { rep, targetCalendarId, targetUserId };
  }

  // Zoom for onboarding events — failure never blocks the booking.
  async function attachZoom(eventId: string, startIso: string, topic: string, hostUserId: string | null): Promise<{ join: string | null; start: string | null }> {
    try {
      const zoom = await createMeetingForHost(hostUserId, { topic, startTime: startIso, durationMinutes: 60 });
      const { error } = await supabase.from("bdr_calendar_events")
        .update({ zoom_meeting_id: String(zoom.id), zoom_join_url: zoom.join_url, zoom_start_url: zoom.start_url })
        .eq("id", eventId);
      if (error) console.error("[pay-sign-context zoom] save failed:", error.message);
      return { join: zoom.join_url, start: zoom.start_url };
    } catch (e) {
      console.error("[pay-sign-context zoom] create failed:", (e as Error).message);
      return { join: null, start: null };
    }
  }

  if (action === "schedule_onboarding") {
    if (!deal) return json({ error: "No deal linked to envelope" }, 400);
    const starts_at = body.starts_at;
    const pocUserId = typeof body.poc_user_id === "string" && body.poc_user_id ? body.poc_user_id : null;
    if (!starts_at || typeof starts_at !== "string" || isNaN(Date.parse(starts_at))) {
      return json({ error: "Valid starts_at is required" }, 400);
    }
    if (deal.onboarding_meeting_id) {
      return json({ ok: true, already_scheduled: true, event_id: deal.onboarding_meeting_id });
    }

    let rep: any = null, targetCalendarId: string | null = null, targetUserId: string | null = null;
    try {
      ({ rep, targetCalendarId, targetUserId } = await resolveOnboardingTarget(pocUserId));
    } catch (e: any) {
      return json({ error: e?.message || "Failed to resolve POC calendar" }, 500);
    }
    if (!targetCalendarId) return json({ error: "Assigned rep has no calendar configured" }, 409);


    const { data: originatingLead } = await supabase
      .from("nl_bdr_leads")
      .select("id")
      .eq("crm_deal_id", deal.id)
      .maybeSingle();

    const start = new Date(starts_at);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const { data: ev, error: evErr } = await supabase
      .from("bdr_calendar_events")
      .insert({
        calendar_id: targetCalendarId,
        user_id: targetUserId,
        client_id: deal.client_id,
        contact_id: deal.contact_id,
        lead_id: originatingLead?.id || null,
        title: `Onboarding: ${client?.name || deal.deal_name || "Client"}`,
        source: "onboarding_meeting",
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        metadata: { deal_id: deal.id, envelope_id: envelope.id },
      } as any)
      .select("id, starts_at, ends_at")
      .single();
    if (evErr) return json({ error: evErr.message }, 500);

    await supabase.from("crm_deals").update({ onboarding_meeting_id: ev.id }).eq("id", deal.id);
    const { join: zoomJoinUrl, start: zoomStartUrl } = await attachZoom(ev.id, ev.starts_at, `NewLight Onboarding — ${client?.name || deal.deal_name || "Client"}`, targetUserId);

    const origin = req.headers.get("origin") || req.headers.get("referer") || "";
    let originBase = ""; try { originBase = origin ? new URL(origin).origin : ""; } catch { originBase = ""; }
    const paySignUrl = originBase ? `${originBase}/pay-sign/${share_token}` : undefined;

    const welcome = await sendWelcomeDocument(supabase, deal.id, {
      clientEmail: envelope.recipient_email,
      clientName: client?.name || null,
      repName: rep?.name || null,
      repEmail: rep?.email || null,
      onboardingMeetingStartsAt: ev.starts_at,
      paySignUrl,
      zoomJoinUrl,
      repInvite: {
        eventId: ev.id, meta: null, title: `Onboarding: ${client?.name || deal.deal_name || "Client"}`,
        startsAt: ev.starts_at, endsAt: ev.ends_at, joinUrl: zoomJoinUrl, startUrl: zoomStartUrl, sequence: 0,
        details: [`Client: ${client?.name || deal.deal_name || "Client"}`],
      },
    });

    return json({ ok: true, event_id: ev.id, starts_at: ev.starts_at, welcome });
  }

  // Move an already-booked onboarding meeting to a new time. Creates a NEW event row
  // (so reschedule-tier close-rate tracking sees a real reschedule signal) and marks
  // the old row attendance = 'rescheduled' rather than deleting it.
  if (action === "reschedule_onboarding") {
    if (!deal) return json({ error: "No deal linked to envelope" }, 400);
    const starts_at = body.starts_at;
    if (!starts_at || typeof starts_at !== "string" || isNaN(Date.parse(starts_at))) {
      return json({ error: "Valid starts_at is required" }, 400);
    }
    if (!deal.onboarding_meeting_id) {
      return json({ error: "No onboarding meeting exists yet — use schedule_onboarding to book the first one." }, 409);
    }

    const { data: oldEvent } = await supabase
      .from("bdr_calendar_events")
      .select("id, calendar_id, user_id, lead_id, contact_id, client_id, title, source, starts_at, reschedule_count, metadata")
      .eq("id", deal.onboarding_meeting_id)
      .maybeSingle();
    if (!oldEvent) return json({ error: "Existing onboarding meeting could not be found" }, 404);

    // Default to whoever is already hosting the existing event.
    const pocUserId = typeof body.poc_user_id === "string" && body.poc_user_id ? body.poc_user_id : null;
    let rep: any = null;
    let targetCalendarId: string | null = oldEvent.calendar_id;
    let targetUserId: string | null = oldEvent.user_id;
    if (pocUserId) {
      try {
        const resolved = await resolveOnboardingTarget(pocUserId);
        rep = resolved.rep;
        targetCalendarId = resolved.targetCalendarId;
        targetUserId = resolved.targetUserId;
      } catch (e: any) {
        return json({ error: e?.message || "Failed to resolve POC calendar" }, 500);
      }
    } else {
      ({ rep } = await resolveRepAndCalendar());
    }
    if (!targetCalendarId) return json({ error: "No calendar available for the onboarding meeting" }, 409);

    const start = new Date(starts_at);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const { data: newEvent, error: newErr } = await supabase
      .from("bdr_calendar_events")
      .insert({
        calendar_id: targetCalendarId,
        user_id: targetUserId,
        client_id: oldEvent.client_id ?? deal.client_id,
        contact_id: oldEvent.contact_id ?? deal.contact_id,
        lead_id: oldEvent.lead_id,
        title: oldEvent.title || `Onboarding: ${client?.name || deal.deal_name || "Client"}`,
        source: oldEvent.source || "onboarding_meeting",
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        attendance: "pending",
        reschedule_count: (oldEvent.reschedule_count ?? 0) + 1,
        metadata: {
          deal_id: deal.id,
          envelope_id: envelope.id,
          rescheduled_from_event_id: oldEvent.id,
          rescheduled_from_starts_at: oldEvent.starts_at,
          // Same calendar entry as before (same UID), one step newer.
          ics_uid: icsUid(oldEvent.id, oldEvent.metadata),
          ics_seq: icsSeq(oldEvent.metadata) + 1,
        },
      } as any)
      .select("id, starts_at, ends_at, user_id, calendar_id")
      .single();
    if (newErr) return json({ error: newErr.message }, 500);

    await supabase
      .from("bdr_calendar_events")
      .update({ attendance: "rescheduled", outcome: "rescheduled" })
      .eq("id", oldEvent.id);

    await supabase.from("crm_deals").update({ onboarding_meeting_id: newEvent.id }).eq("id", deal.id);
    const { join: zoomJoinUrl, start: zoomStartUrl } = await attachZoom(newEvent.id, newEvent.starts_at, `NewLight Onboarding — ${client?.name || deal.deal_name || "Client"}`, newEvent.user_id ?? null);

    const origin = req.headers.get("origin") || req.headers.get("referer") || "";
    let originBase = ""; try { originBase = origin ? new URL(origin).origin : ""; } catch { originBase = ""; }
    const paySignUrl = originBase ? `${originBase}/pay-sign/${share_token}` : undefined;

    let notify: any = null;
    try {
      notify = await sendOnboardingRescheduleNotice({
        clientEmail: envelope.recipient_email,
        clientName: client?.name || null,
        repName: rep?.name || null,
        repEmail: rep?.email || null,
        previousStartsAt: oldEvent.starts_at,
        newStartsAt: newEvent.starts_at,
        paySignUrl,
        zoomJoinUrl,
        repInvite: {
          eventId: newEvent.id, meta: { ics_uid: icsUid(oldEvent.id, oldEvent.metadata) },
          title: oldEvent.title || `Onboarding: ${client?.name || deal.deal_name || "Client"}`,
          startsAt: newEvent.starts_at, endsAt: newEvent.ends_at, joinUrl: zoomJoinUrl, startUrl: zoomStartUrl,
          sequence: icsSeq(oldEvent.metadata) + 1,
          details: [`Client: ${client?.name || deal.deal_name || "Client"}`],
        },
      });
    } catch (e: any) {
      notify = { sent: false, error: e?.message || String(e) };
    }

    return json({
      ok: true,
      event_id: newEvent.id,
      starts_at: newEvent.starts_at,
      ends_at: newEvent.ends_at,
      previous_event_id: oldEvent.id,
      previous_starts_at: oldEvent.starts_at,
      notify,
    });
  }




  // ---------------------------------------------------------------------------
  // Ongoing Service Meetings (independent of the onboarding/bdr_calendar flow)
  // ---------------------------------------------------------------------------
  if (action === "list_service_pocs") {
    try {
      return json({ pocs: await listServiceCalendarHosts() });
    } catch (e: any) {
      return json({ error: e?.message || "Failed to list Service POCs" }, 500);
    }
  }

  if (action === "service_poc_availability") {
    const pocId = body.service_poc_user_id;
    if (!pocId || typeof pocId !== "string") return json({ error: "service_poc_user_id is required" }, 400);
    try {
      // Same Service calendar as onboarding; weekly hours converted to the day rows this page expects.
      const cal: any = await ensureOnboardingCalendar(pocId);
      const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
      const tz = cal.timezone || "America/Los_Angeles";
      const availability = DAY_KEYS.map((k, i) => ({ k, i, d: (cal.availability || {})[k] }))
        .filter(({ d }) => d?.enabled && d.start && d.end)
        .map(({ i, d }) => ({ day_of_week: i, start_time: `${d.start}:00`, end_time: `${d.end}:00`, slot_interval_minutes: 30, is_active: true, timezone: tz }));
      return json({ calendar_id: cal.id, timezone: tz, availability, default_duration_minutes: 30 });
    } catch (e: any) {
      return json({ error: e?.message || "Failed to load availability" }, 500);
    }
  }

  if (action === "schedule_recurring_service_meeting") {
    if (!deal) return json({ error: "No deal linked to envelope" }, 400);
    const pocId = body.service_poc_user_id;
    const frequency = body.frequency;
    const dayOfWeek = Number(body.day_of_week);
    const time = String(body.time || "");
    const notes = typeof body.notes === "string" ? body.notes : null;

    if (!pocId || typeof pocId !== "string") return json({ error: "service_poc_user_id is required" }, 400);
    if (frequency !== "weekly" && frequency !== "biweekly") return json({ error: "frequency must be weekly or biweekly" }, 400);
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) return json({ error: "day_of_week must be 0-6" }, 400);
    if (!/^\d{1,2}:\d{2}$/.test(time)) return json({ error: "time must be HH:MM" }, 400);

    try {
      const cal: any = await ensureOnboardingCalendar(pocId);
      const tz = cal.timezone || "America/Los_Angeles";
      const durationMinutes = 30;

      // Contact details already captured earlier in the Pay & Sign flow
      let contactPhone: string | null = null;
      if (deal.contact_id) {
        const { data: contact } = await supabase
          .from("crm_contacts").select("phone").eq("id", deal.contact_id).maybeSingle();
        contactPhone = contact?.phone ?? null;
      }

      // Resolve the first occurrence in the calendar's timezone.
      const zonedOffsetMs = (d: Date) => {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tz, hour12: false,
          year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", second: "2-digit",
        }).formatToParts(d).reduce((acc: any, p) => { acc[p.type] = p.value; return acc; }, {});
        const asUtc = Date.UTC(
          Number(parts.year), Number(parts.month) - 1, Number(parts.day),
          Number(parts.hour) % 24, Number(parts.minute), Number(parts.second),
        );
        return asUtc - d.getTime();
      };
      const localToUtc = (y: number, m: number, d: number, h: number, mi: number) => {
        const naive = Date.UTC(y, m, d, h, mi, 0);
        let guess = new Date(naive - zonedOffsetMs(new Date(naive)));
        guess = new Date(naive - zonedOffsetMs(guess));
        return guess;
      };

      const [hh, mm] = time.split(":").map(Number);
      const now = new Date();
      const nowParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(now).reduce((acc: any, p) => { acc[p.type] = p.value; return acc; }, {});
      const todayLocal = new Date(Date.UTC(Number(nowParts.year), Number(nowParts.month) - 1, Number(nowParts.day)));
      let deltaDays = (dayOfWeek - todayLocal.getUTCDay() + 7) % 7;
      let first = localToUtc(
        todayLocal.getUTCFullYear(), todayLocal.getUTCMonth(), todayLocal.getUTCDate() + deltaDays, hh, mm,
      );
      if (first.getTime() <= now.getTime()) {
        deltaDays += 7;
        first = localToUtc(
          todayLocal.getUTCFullYear(), todayLocal.getUTCMonth(), todayLocal.getUTCDate() + deltaDays, hh, mm,
        );
      }

      const stepDays = frequency === "weekly" ? 7 : 14;
      const seriesId = crypto.randomUUID();
      const occurrences: Date[] = [];
      for (let i = 0; i < 12; i++) {
        occurrences.push(localToUtc(
          todayLocal.getUTCFullYear(), todayLocal.getUTCMonth(), todayLocal.getUTCDate() + deltaDays + i * stepDays, hh, mm,
        ));
      }
      const lastOccurrence = occurrences[occurrences.length - 1];

      // Lands on the host's Service calendar (bdr_calendar_events), so it shows in their calendar —
      // employee view and Admin → Staff Calendars.
      const ownerClient = deal.provisioned_client_id || (deal.client_id && deal.client_id !== "00000000-0000-0000-0000-0000000000ff" ? deal.client_id : null);
      const company = client?.name || deal.deal_name || "Client";
      const rows = occurrences.map((start) => ({
        calendar_id: cal.id,
        user_id: pocId,
        client_id: ownerClient,
        contact_id: deal.contact_id || null,
        title: `Service Check-in: ${company}`,
        description: notes,
        notes,
        starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + durationMinutes * 60 * 1000).toISOString(),
        source: "service_meeting",
        meeting_kind: "service",
        attendance: "pending",
        recurrence_frequency: frequency,
        recurrence_series_id: seriesId,
        recurrence_end_date: lastOccurrence.toISOString(),
        metadata: {
          booked_via: "pay_sign_recurring", deal_id: deal.id, company_name: company,
          customer_name: envelope.recipient_name || null, email: envelope.recipient_email || null, phone: contactPhone,
        },
      }));

      const { error: insErr } = await supabase.from("bdr_calendar_events").insert(rows as any);
      if (insErr) return json({ error: insErr.message }, 500);

      return json({
        ok: true,
        series_id: seriesId,
        first_occurrence: occurrences[0].toISOString(),
        count: 12,
      });
    } catch (e: any) {
      return json({ error: e?.message || "Failed to schedule recurring meetings" }, 500);
    }
  }

  // ─── Package deals: first payment / wire / save a payment method ─────────
  if (action === "plan_pay" || action === "save_method") {
    if (!deal?.package) return json({ error: "Not a package deal" }, 400);
    if (deal.price_approval_status === "pending" || deal.price_approval_status === "rejected") {
      return json({ error: "This price is waiting for NewLight approval. Your rep will be in touch." }, 409);
    }
    // Payment is only allowed on a live agreement: not declined, expired or cancelled.
    if (["declined", "expired", "cancelled", "voided"].includes(String(envelope.status))) {
      return json({ error: "This agreement is no longer active. Ask your rep for a new link." }, 409);
    }
    const stripe = await getStripe();
    const origin = req.headers.get("origin") || req.headers.get("referer") || "";
    let originBase = ""; try { originBase = origin ? new URL(origin).origin : ""; } catch { originBase = ""; }
    if (!originBase) originBase = (Deno.env.get("SITE_URL") || "https://newlight-app.com").replace(/\/$/, "");
    const back = `${originBase}/pay-sign/${share_token}`;
    const realClientId = deal.provisioned_client_id || (deal.client_id && deal.client_id !== "00000000-0000-0000-0000-0000000000ff" ? deal.client_id : null);
    const ensureCustomer = async () => stripe ? await ensureStripeCustomer(stripe, supabase, {
      clientId: realClientId, email: envelope.recipient_email, name: client?.name || deal.deal_name,
    }) : null;

    // Bank debit (ACH) may not be switched on for the Stripe account yet: if Stripe refuses it, fall back to card only
    // instead of failing the whole checkout. Any other Stripe error comes back as a readable message, not a bare 500.
    const makeSession = async (params: Record<string, unknown>) => {
      try {
        return await stripe.checkout.sessions.create({ ...params, payment_method_types: ["us_bank_account", "card"] });
      } catch (e: any) {
        const msg = String(e?.message || "");
        if (/us_bank_account|payment method type|payment_method_types/i.test(msg)) {
          console.warn("[pay-sign-context] bank debit unavailable, falling back to card:", msg);
          return await stripe.checkout.sessions.create({ ...params, payment_method_types: ["card"] });
        }
        throw e;
      }
    };

    try {
    if (action === "save_method") {
      if (!stripe) return json({ error: "Stripe not configured" }, 503);
      const customerId = await ensureCustomer();
      const session = await makeSession({
        mode: "setup",
        ...(customerId ? { customer: customerId } : {}),
        success_url: `${back}?method=saved&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${back}?method=cancelled`,
        metadata: { nl_setup: "true", deal_id: deal.id, client_id: realClientId || "" },
      });
      return json({ url: session.url });
    }

    // plan_pay: create the signing-time charges, then pay the first one (Stripe) or show the wire.
    await materializeSigning(supabase, deal, pacificDate());
    const { data: first } = await supabase.from("nl_billing_schedule").select("*")
      .eq("deal_id", deal.id).in("kind", ["setup", "setup_installment_1", "annual"]).neq("status", "cancelled")
      .order("due_date").limit(1).maybeSingle();
    if (!first) return json({ error: "No first charge found" }, 500);
    if (first.status === "paid") return json({ already_paid: true });
    if (first.method === "wire") {
      const wireRaw = await wireInstructions(supabase);
      const wire = wireReady(wireRaw) ? wireRaw : null;
      const reference = `NL-${String(deal.id).slice(0, 8).toUpperCase()}`;
      // Once per deal: email the client the instructions, or tell admins the bank details are missing.
      await wireChosen(supabase, {
        dealId: deal.id, clientName: client?.name || envelope.recipient_name || deal.deal_name || "Client",
        clientEmail: envelope.recipient_email || null, amount: Number(first.amount), reference, wire,
      });
      return json({ wire, wire_pending: !wire, amount: first.amount, reference, schedule_id: first.id });
    }
    if (!stripe) return json({ error: "Stripe not configured" }, 503);
    const customerId = await ensureCustomer();
    const session = await makeSession({
      mode: "payment",
      line_items: [{ price_data: { currency: "usd", product_data: { name: `${client?.name || deal.deal_name || "NewLight"} — ${first.label}` }, unit_amount: Math.round(Number(first.amount) * 100) }, quantity: 1 }],
      ...(customerId ? { customer: customerId } : { customer_email: envelope.recipient_email || undefined }),
      payment_intent_data: { setup_future_usage: "off_session", metadata: { nl_schedule_id: first.id, deal_id: deal.id } },
      success_url: `${back}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${back}?payment=cancelled`,
      metadata: { nl_schedule_id: first.id, deal_id: deal.id, envelope_id: envelope.id },
    });
    await supabase.from("nl_billing_schedule").update({ stripe_checkout_session_id: session.id }).eq("id", first.id);
    return json({ url: session.url, amount: first.amount });
    } catch (e: any) {
      console.error("[pay-sign-context] plan_pay/save_method failed:", e?.message || e);
      return json({ error: `Payment couldn't start: ${e?.message || "unknown error"}` }, 502);
    }
  }

  // Package deals: browser return from Stripe (the webhook does the same; markRowPaid is idempotent).
  if ((action === "mark_paid" || action === "confirm_method") && deal?.package) {
    const stripe = await getStripe();
    if (!stripe || !body.session_id) return json({ ok: false });
    const sess: any = await stripe.checkout.sessions.retrieve(body.session_id, { expand: ["setup_intent"] });
    if (sess.metadata?.deal_id !== deal.id) return json({ error: "Session does not belong to this agreement" }, 403);
    const cust = typeof sess.customer === "string" ? sess.customer : sess.customer?.id;
    const realClientId = deal.provisioned_client_id || (deal.client_id && deal.client_id !== "00000000-0000-0000-0000-0000000000ff" ? deal.client_id : null);
    if (action === "confirm_method") {
      const pm = typeof sess.setup_intent?.payment_method === "string" ? sess.setup_intent.payment_method : sess.setup_intent?.payment_method?.id;
      if (sess.status !== "complete" || !pm || !cust) return json({ ok: false, status: sess.status });
      await stripe.customers.update(cust, { invoice_settings: { default_payment_method: pm } });
      if (realClientId) await supabase.from("clients").update({ stripe_customer_id: cust, stripe_payment_method_id: pm }).eq("id", realClientId);
      await supabase.from("crm_deals").update({ recurring_method_saved_at: new Date().toISOString() }).eq("id", deal.id);
      return json({ ok: true });
    }
    const sid = sess.metadata?.nl_schedule_id;
    if (!sid) return json({ ok: false });
    if (sess.payment_status === "paid") {
      const { data: row } = await supabase.from("nl_billing_schedule").select("*").eq("id", sid).maybeSingle();
      const { data: fullDeal } = await supabase.from("crm_deals").select("*").eq("id", deal.id).maybeSingle();
      if (row && fullDeal && row.status !== "paid") await markRowPaid(supabase, row, fullDeal, { via: "stripe" });
      return json({ ok: true, paid: true });
    }
    return json({ ok: true, paid: false, processing: true }); // bank debit clearing — webhook finishes it
  }

  if (action === "send_pay_sign_email") {
    if (!deal) return json({ error: "No deal linked to this envelope" }, 404);
    if (deal.price_approval_status === "pending") return json({ error: "This custom price needs admin approval before the Pay & Sign link can be sent." }, 409);
    if (deal.price_approval_status === "rejected") return json({ error: "This custom price was rejected. Redo Onboarding Prep (2) with a new price." }, 409);

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const jwt = authHeader.replace("Bearer ", "");
    const anon = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: authData, error: authErr } = await anon.auth.getUser(jwt);
    const callerId = authData?.user?.id;
    if (authErr || !callerId) return json({ error: "Unauthorized" }, 401);

    let allowed = deal.assigned_user === callerId;
    if (!allowed) {
      const { data: roles } = await supabase
        .from("user_roles").select("role").eq("user_id", callerId);
      allowed = (roles || []).some((r: any) => r.role === "admin");
    }
    if (!allowed) return json({ error: "Forbidden" }, 403);

    // Full pricing detail for the terms line
    const { data: dealFull } = await supabase
      .from("crm_deals")
      .select("initial_fee, recurring_fee, pricing_model, commission_rate, commission_rate_ongoing, retainer_kpi")
      .eq("id", deal.id)
      .maybeSingle();
    const d: any = dealFull || deal;

    // Recipient: envelope recipient, else originating lead, else CRM contact
    let to: string | null = envelope.recipient_email || null;
    let ownerName: string | null = envelope.recipient_name || null;
    const { data: lead } = await supabase
      .from("nl_bdr_leads")
      .select("email, owner_name, business_name")
      .eq("crm_deal_id", deal.id)
      .maybeSingle();
    if (!to && lead?.email) to = lead.email;
    if (!ownerName && lead?.owner_name) ownerName = lead.owner_name;
    if (!to && deal.contact_id) {
      const { data: ct } = await supabase
        .from("crm_contacts").select("email, full_name").eq("id", deal.contact_id).maybeSingle();
      if (ct?.email) to = ct.email;
      if (!ownerName && ct?.full_name) ownerName = ct.full_name;
    }
    if (!to) return json({ error: "No client email on file for this deal" }, 400);

    const businessName = lead?.business_name || client?.name || deal.deal_name || "your business";

    const money = (n: any) =>
      `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
    const priceLine = d.pricing_model === "commission"
      ? `${money(d.initial_fee)} initial + ${Number(d.commission_rate ?? 0)}% commission (year 1), ${Number(d.commission_rate_ongoing ?? 0)}% ongoing`
      : `${money(d.initial_fee)} initial + ${money(d.recurring_fee)}/month`;

    const originHdr = req.headers.get("origin") || req.headers.get("referer") || "";
    let base = ""; try { base = originHdr ? new URL(originHdr).origin : ""; } catch { base = ""; }
    if (!base) base = (Deno.env.get("SITE_URL") || "https://newlight-app.com").replace(/\/$/, "");
    const paySignUrl = `${base}/pay-sign/${share_token}`;

    const subject = `Next step to get started — ${businessName}`;
    const text = [
      `Hi ${ownerName || "there"},`,
      ``,
      `Here's everything you need to get started with NewLight.`,
      ``,
      `Your terms: ${priceLine}`,
      d.retainer_kpi ? `KPI target: ${d.retainer_kpi}` : ``,
      ``,
      `Open your secure link: ${paySignUrl}`,
      ``,
      `From that link you'll:`,
      `1. Review and sign your service agreement`,
      `2. Make your initial payment`,
      `3. Pick your onboarding date`,
      ``,
      `Reply to this email with any questions.`,
      ``,
      `— The NewLight Team`,
    ].filter(Boolean).join("\n");

    const html = clientNextStepHtml({ ownerName, priceLine, retainerKpi: d.retainer_kpi || null, paySignUrl });

    const sent = await sendPlainEmail(to, subject, html, text);
    // Record when the Pay & Sign link actually went out (first send + latest send).
    if (sent) {
      const nowIso = new Date().toISOString();
      const patch: Record<string, unknown> = { pay_sign_last_sent_at: nowIso };
      if (!(deal as any).pay_sign_sent_at) patch.pay_sign_sent_at = nowIso;
      const { error: sErr } = await supabase.from("crm_deals").update(patch as any).eq("id", (deal as any).id);
      if (sErr) console.error("[pay-sign-context] sent timestamp save failed:", sErr.message);
    }
    return json({ ok: true, sent, to, pay_sign_url: paySignUrl, terms: priceLine });
  }

  return json({ error: "Unknown action" }, 400);
});

function escHtml(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function sendPlainEmail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  return (await deliverEmail({ to, subject, html, text, template: "pay-sign-context" })).ok;
}

// "Review, sign & pay" email body — terms + secure link + the 3 steps.
function clientNextStepHtml(args: {
  ownerName: string | null;
  priceLine: string;
  retainerKpi: string | null;
  paySignUrl: string;
}): string {
  const { ownerName, priceLine, retainerKpi, paySignUrl } = args;
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">Next step to get started</h1>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Hi ${escHtml(ownerName || "there")},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Here's everything you need to get started with NewLight.</p>
    <table style="width:100%;border-collapse:collapse;background:#f9fafb;border-radius:8px;margin:0 0 20px;">
      <tr><td style="padding:12px 16px;color:#6b7280;font-size:13px;width:120px;">Your terms</td><td style="padding:12px 16px;font-size:14px;"><strong>${escHtml(priceLine)}</strong></td></tr>
      ${retainerKpi ? `<tr><td style="padding:12px 16px;color:#6b7280;font-size:13px;">KPI target</td><td style="padding:12px 16px;font-size:14px;">${escHtml(retainerKpi)}</td></tr>` : ""}
    </table>
    <div style="margin:0 0 24px;"><a href="${escHtml(paySignUrl)}" style="display:inline-block;background:#0f172a;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-size:14px;">Review, sign &amp; pay</a></div>
    <p style="font-size:14px;line-height:1.6;margin:0 0 8px;">From that link you'll:</p>
    <ol style="font-size:14px;line-height:1.7;margin:0 0 20px;padding-left:20px;color:#374151;">
      <li>Review and sign your service agreement</li>
      <li>Make your initial payment</li>
      <li>Pick your onboarding date</li>
    </ol>
    <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0;">Reply to this email with any questions.<br>— The NewLight Team</p>
  </div>
</body></html>`;
}

