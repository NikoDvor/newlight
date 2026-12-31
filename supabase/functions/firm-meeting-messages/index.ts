// Firm meeting messages (Dec 16 2026): booking confirmations and 24-hour / 2-hour reminders for firm meetings
// (firm_bdr_calendar_events), sent as the firm, only with wording its compliance officer approved, through
// deliverEmail / deliverSms (logged, test data held back, STOP honored). Texts also need the firm's texting
// registration approved, a number not on the firm's do-not-call list, and the recipient's local daytime.
// Runs from the schedule (x-cron-secret) for every firm, or on demand by a firm manager for their firm.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { cronAuthorized, getCaller } from "../_shared/auth.ts";
import { deliverEmail, deliverSms } from "../_shared/sendLog.ts";
import { e164 } from "../_shared/meetingMessageRules.ts";
import { firmFromAddress } from "../_shared/sendingDomain.ts";
import { brandForClient } from "../_shared/firmBrandLookup.ts";
import { brandedHtmlFromText } from "../_shared/emailBrand.ts";
import { firmProspectInvite } from "../_shared/meetingIcs.ts";
import { replyAddress } from "../_shared/inboundRules.ts";
import { dueStep, fill, markFor, meetingLink, pickTemplate, subjectFor, textQuiet, type Step } from "../_shared/firmReminderRules.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";
import { bookerConfirmation, ownerAlert } from "../_shared/firmBookingAlerts.ts";

const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const STATE_TZ: Record<string, string> = { AL: "America/Chicago", AK: "America/Anchorage", AZ: "America/Phoenix", AR: "America/Chicago", CA: "America/Los_Angeles", CO: "America/Denver", CT: "America/New_York", DE: "America/New_York", DC: "America/New_York", FL: "America/New_York", GA: "America/New_York", HI: "Pacific/Honolulu", ID: "America/Boise", IL: "America/Chicago", IN: "America/Indiana/Indianapolis", IA: "America/Chicago", KS: "America/Chicago", KY: "America/New_York", LA: "America/Chicago", ME: "America/New_York", MD: "America/New_York", MA: "America/New_York", MI: "America/Detroit", MN: "America/Chicago", MS: "America/Chicago", MO: "America/Chicago", MT: "America/Denver", NE: "America/Chicago", NV: "America/Los_Angeles", NH: "America/New_York", NJ: "America/New_York", NM: "America/Denver", NY: "America/New_York", NC: "America/New_York", ND: "America/Chicago", OH: "America/New_York", OK: "America/Chicago", OR: "America/Los_Angeles", PA: "America/New_York", RI: "America/New_York", SC: "America/New_York", SD: "America/Chicago", TN: "America/Chicago", TX: "America/Chicago", UT: "America/Denver", VT: "America/New_York", VA: "America/New_York", WA: "America/Los_Angeles", WV: "America/New_York", WI: "America/Chicago", WY: "America/Denver" };
const tzOf = (st?: string | null) => STATE_TZ[String(st || "").toUpperCase()] || "America/Los_Angeles";
const hourIn = (tz: string, d: Date) => { const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(d); return Number(p.find((x) => x.type === "hour")?.value) + Number(p.find((x) => x.type === "minute")?.value) / 60; };
const when = (iso: string, tz: string) => {
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "short", day: "numeric" }).format(d),
    time: new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(d),
  };
};

Deno.serve(withErrorLog("firm-meeting-messages", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json().catch(() => ({}));
    let firmIds: string[] = [];
    if (await cronAuthorized(req, sb)) {
      const { data } = await sb.from("clients").select("id").not("firm_type", "is", null);
      firmIds = (data || []).map((x: any) => x.id);
    } else {
      const c = await getCaller(req, sb);
      if (!c.ok) return json({ error: c.error }, c.status);
      const clientId = String(body.client_id || "");
      if (!clientId) return json({ error: "client_id required" }, 400);
      const { data: me } = await sb.from("firm_team_members").select("position").eq("client_id", clientId).eq("user_id", c.userId).neq("status", "removed").maybeSingle();
      const manager = /owner|lead \/ senior|operations|compliance/i.test(String(me?.position || ""));
      if (!(c.isAdmin || c.isOperator || manager)) return json({ error: "Managers only" }, 403);
      firmIds = [clientId];
    }

    const now = new Date();
    const report: any[] = [];
    for (const firmId of firmIds) {
      const [{ data: firm }, { data: settings }, { data: lib }, { data: events }] = await Promise.all([
        sb.from("clients").select("business_name, is_demo").eq("id", firmId).maybeSingle(),
        sb.from("firm_compliance_settings").select("a2p_status, archive_email, reply_to_email, sender_name, sending_domain, sending_domain_status, sending_local").eq("client_id", firmId).maybeSingle(),
        sb.from("firm_marketing_approvals").select("title, kind, content, status, in_library, expires_at").eq("client_id", firmId).eq("status", "approved").eq("in_library", true),
        sb.from("firm_bdr_calendar_events").select("id, user_id, lead_id, starts_at, ends_at, created_at, attendance, reminder_24h_sent_at, reminder_3h_sent_at, reschedule_count, zoom_join_url, metadata")
          .eq("client_id", firmId).not("lead_id", "is", null).gte("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + 21 * 86400000).toISOString()).limit(2000),
      ]);
      // Dec 30 2026 (Niko): new bookings (booking page or regular meeting link) — text + email the calendar owner,
      // confirm to the booker (email; text once texting is approved). Once per meeting (metadata.booked_alert_at).
      if (!firm?.is_demo) {
        const { data: fresh } = await sb.from("firm_bdr_calendar_events").select("id, user_id, lead_id, calendar_id, starts_at, ends_at, notes, metadata, zoom_join_url")
          .eq("client_id", firmId).eq("source", "booking_form").gte("created_at", new Date(now.getTime() - 2 * 86400000).toISOString()).limit(200);
        const todo = (fresh || []).filter((e: any) => !e.metadata?.booked_alert_at && new Date(e.starts_at) > now);
        if (todo.length) {
          const brandB = await brandForClient(sb, firmId);
          const ids = todo.map((e: any) => e.id);
          const [{ data: att }, { data: owners }, { data: cals }, { data: dncB }] = await Promise.all([
            sb.from("firm_bdr_meeting_attendees").select("event_id, name, email, phone").in("event_id", ids),
            sb.from("firm_team_members").select("user_id, full_name, email, phone, meeting_room_url").eq("client_id", firmId).in("user_id", [...new Set(todo.map((e: any) => e.user_id))]),
            sb.from("firm_bdr_calendars").select("id, timezone").in("id", [...new Set(todo.map((e: any) => e.calendar_id))]),
            sb.from("firm_dnc").select("phone_normalized").eq("client_id", firmId),
          ]);
          const A = new Map((att || []).map((a: any) => [a.event_id, a]));
          const O = new Map((owners || []).map((o: any) => [o.user_id, o]));
          const TZ = new Map((cals || []).map((c: any) => [c.id, c.timezone]));
          const no = new Set((dncB || []).map((d: any) => d.phone_normalized));
          const hasConfirm = !!pickTemplate(lib || [], "confirm" as Step, "email", now);
          for (const e of todo as any[]) {
            const a: any = A.get(e.id) || {};
            const o: any = O.get(e.user_id) || {};
            const w = when(e.starts_at, TZ.get(e.calendar_id) || "America/Los_Angeles");
            const info = { firm: firm?.business_name || "", owner: o.full_name || "your contact", when: `${w.date} · ${w.time}`, kind: (e.lead_id ? "booking page" : "regular meeting") as any,
              name: a.name || "Someone", phone: a.phone ? `(${String(a.phone).slice(-10, -7)}) ${String(a.phone).slice(-7, -4)}-${String(a.phone).slice(-4)}` : null, email: a.email || null,
              notes: e.lead_id ? null : String(e.notes || "").split("\n").filter((x: string) => !/^(Phone|Email):/.test(x)).join(" ").trim() || null, link: meetingLink(e, o.meeting_room_url) };
            const own = ownerAlert(info);
            if (o.email) await deliverEmail({ to: o.email, subject: own.subject, text: own.text, html: brandB ? brandedHtmlFromText(own.text, brandB) : undefined, template: "firm-booking-owner", meta: { client_id: firmId, event_id: e.id }, fromName: info.firm, fromAddress: firmFromAddress(settings) });
            const oPhone = e164(o.phone);
            if (oPhone) await deliverSms({ to: oPhone, body: own.sms, template: "firm-booking-owner", meta: { client_id: firmId, event_id: e.id } });
            // The booker: a lead booking with approved confirmation wording is confirmed by the step below instead.
            if (a.email && !(e.lead_id && hasConfirm)) {
              const c = bookerConfirmation(info);
              const invite = firmProspectInvite({ eventId: e.id, step: "confirm", startsAt: e.starts_at, endsAt: e.ends_at, firm: info.firm, repName: o.full_name, repEmail: settings?.reply_to_email || o.email,
                prospectEmail: a.email, prospectName: a.name, joinUrl: info.link || null, sequence: 0 });
              await deliverEmail({ to: a.email, subject: c.subject, text: c.text, html: brandB ? brandedHtmlFromText(c.text, brandB) : undefined, attachments: invite ? [invite] : undefined, template: "firm-meeting-booked", meta: { client_id: firmId, event_id: e.id },
                fromName: settings?.sender_name || info.firm, replyTo: replyAddress(e.id, Deno.env.get("RESEND_INBOUND_DOMAIN")) || settings?.reply_to_email || o.email, archiveBcc: settings?.archive_email, fromAddress: firmFromAddress(settings) });
              const bp = e164(a.phone);
              if (bp && settings?.a2p_status === "approved" && !no.has(bp.slice(-10))) await deliverSms({ to: bp, body: c.sms, template: "firm-meeting-booked", meta: { client_id: firmId, event_id: e.id } });
            }
            await sb.from("firm_bdr_calendar_events").update({ metadata: { ...(e.metadata || {}), booked_alert_at: now.toISOString(), ...(a.email && !(e.lead_id && hasConfirm) ? { confirm_sent_at: now.toISOString() } : {}) } }).eq("id", e.id);
          }
          report.push({ firm: firmId, booking_alerts: todo.length });
        }
      }
      const due = (events || []).map((e: any) => ({ e, step: dueStep(e, now) })).filter((x: any) => x.step);
      if (!due.length) { report.push({ firm: firmId, due: 0 }); continue; }
      // Demo firms never message anyone.
      if (firm?.is_demo) { report.push({ firm: firmId, due: due.length, skipped: "demo firm" }); continue; }
      // Dec 26 2026 (white label): emails in the firm's logo and color, with a calendar invite from the salesperson.
      const brand = await brandForClient(sb, firmId);
      const leadIds = [...new Set(due.map((x: any) => x.e.lead_id))];
      const repIds = [...new Set(due.map((x: any) => x.e.user_id))];
      const [{ data: leads }, { data: reps }, { data: dnc }] = await Promise.all([
        sb.from("firm_nl_bdr_leads").select("id, owner_name, business_name, email, phone, phone_normalized, owner_direct_phone, state").in("id", leadIds),
        sb.from("firm_team_members").select("user_id, full_name, email, meeting_room_url").eq("client_id", firmId).in("user_id", repIds),
        sb.from("firm_dnc").select("phone_normalized").eq("client_id", firmId),
      ]);
      const RM = new Map((reps || []).map((r: any) => [r.user_id, r]));
      const L = new Map((leads || []).map((l: any) => [l.id, l]));
      const R = new Map((reps || []).map((r: any) => [r.user_id, r.full_name]));
      const blocked = new Set((dnc || []).map((d: any) => d.phone_normalized));
      let sent = 0, held = 0;
      for (const { e, step } of due as { e: any; step: Step }[]) {
        const l: any = L.get(e.lead_id);
        if (!l) continue;
        const tz = tzOf(l.state);
        const w = when(e.starts_at, tz);
        const rep: any = RM.get(e.user_id) || {};
        const vars = { first_name: String(l.owner_name || "").split(/\s+/)[0] || "there", name: l.owner_name || l.business_name || "", firm: firm?.business_name || "", date: w.date, time: w.time, salesman: R.get(e.user_id) || "",
          meeting_link: meetingLink(e, rep.meeting_room_url) };
        let any = false;
        const emailTpl = pickTemplate(lib || [], step, "email", now);
        if (emailTpl && l.email) {
          const text = fill(emailTpl.content!, vars);
          const invite = firmProspectInvite({ eventId: e.id, step, startsAt: e.starts_at, endsAt: e.ends_at, firm: vars.firm, repName: rep.full_name, repEmail: settings?.reply_to_email || rep.email,
            prospectEmail: l.email, prospectName: l.owner_name, joinUrl: vars.meeting_link || null, sequence: e.reschedule_count });
          const r = await deliverEmail({ to: l.email, subject: subjectFor(step, vars.firm), text, html: brand ? brandedHtmlFromText(text, brand) : undefined, attachments: invite ? [invite] : undefined, template: `firm-meeting-${step}`, meta: { client_id: firmId, event_id: e.id }, testContext: `${l.business_name} ${vars.firm}`,
            fromName: settings?.sender_name || vars.firm, replyTo: replyAddress(e.id, Deno.env.get("RESEND_INBOUND_DOMAIN")) || settings?.reply_to_email || rep.email, archiveBcc: settings?.archive_email, fromAddress: firmFromAddress(settings) });
          any = any || r.ok;
        }
        const textTpl = pickTemplate(lib || [], step, "text", now);
        const to = e164(l.owner_direct_phone || l.phone);
        const p10 = to ? to.slice(-10) : "";
        if (textTpl && to && settings?.a2p_status === "approved" && !blocked.has(p10)) {
          if (textQuiet(hourIn(tz, now), l.state)) { held++; continue; } // try again next run, inside their daytime
          const r = await deliverSms({ to, body: fill(textTpl.content!, vars), template: `firm-meeting-${step}`, meta: { client_id: firmId, event_id: e.id }, testContext: `${l.business_name} ${vars.firm}` });
          any = any || r.ok;
        }
        // Mark the step either way, so a firm with no approved wording isn't retried every run.
        await sb.from("firm_bdr_calendar_events").update(markFor(step, now.toISOString(), e.metadata)).eq("id", e.id);
        if (any) sent++;
      }
      report.push({ firm: firmId, due: due.length, sent, held_for_daytime: held });
    }
    return json({ ok: true, report });
  } catch (err: any) {
    return json({ error: err?.message || "Failed" }, 500);
  }
}));
