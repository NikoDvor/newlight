// Replies saved on the record (Dec 23 2026, Niko). Resend posts email.received here (Svix-signed with
// RESEND_WEBHOOK_SECRET). A reply to reply+<meeting id>@<RESEND_INBOUND_DOMAIN> is read back from Resend, saved as an
// "Email reply" note on that lead's timeline, logged for the firm's exam export, and forwarded to the salesperson.
// Anything else is ignored. Rules in _shared/inboundRules.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { deliverEmail } from "../_shared/sendLog.ts";
import { meetingFromAddresses, replyText, svixValid, leadTokenFromAddresses, parseLeadEmail } from "../_shared/inboundRules.ts";
import { normalizeIntake } from "../_shared/intakeRules.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const ok = (b: unknown = { ok: true }, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(withErrorLog("firm-email-inbound", async (req) => {
  if (req.method !== "POST") return ok({ error: "POST only" }, 405);
  const raw = await req.text();
  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET") || "";
  const valid = await svixValid(secret, req.headers.get("svix-id") || "", req.headers.get("svix-timestamp") || "", raw, req.headers.get("svix-signature") || "");
  if (!valid) return ok({ error: "bad signature" }, 401);
  const ev = JSON.parse(raw || "{}");
  if (ev?.type !== "email.received") return ok({ skipped: ev?.type || "unknown" });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Dec 26 2026 (Niko): a vendor's lead email forwarded to leads+<source token>@… becomes a Dialer lead.
  const leadToken = leadTokenFromAddresses([...(ev.data?.to || []), ...(ev.data?.cc || [])]);
  if (leadToken) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(leadToken)))).map((b) => b.toString(16).padStart(2, "0")).join("");
    const { data: src } = await sb.from("firm_intake_sources").select("id, client_id, name, vendor, active").eq("token_hash", hash).maybeSingle();
    if (!src?.active) return ok({ skipped: "unknown or paused lead source" });
    const key = Deno.env.get("RESEND_API_KEY") || "";
    const full = await fetch(`https://api.resend.com/emails/receiving/${ev.data?.email_id}`, { headers: { Authorization: `Bearer ${key}` } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const p = parseLeadEmail(String(full?.text || ""), String(full?.subject || ev.data?.subject || ""));
    const n = normalizeIntake({ ...p, lead_id: ev.data?.email_id }, { vendor: src.vendor || src.name });
    if (n.reject) return ok({ skipped: n.reject });
    const { error } = await sb.rpc("firm_intake_add", { p_client_id: src.client_id, p_source_id: src.id, p_pipe: "email", p_lead: n.lead, p_raw: { subject: full?.subject || null, text: String(full?.text || "").slice(0, 20000) }, p_is_test: n.isTest });
    if (error) return ok({ error: error.message }, 500);
    return ok({ ok: true, lead: true });
  }
  const meetingId = meetingFromAddresses([...(ev.data?.to || []), ...(ev.data?.cc || [])]);
  if (!meetingId) return ok({ skipped: "not a meeting reply" });
  const { data: e } = await sb.from("firm_bdr_calendar_events").select("id, client_id, lead_id, user_id").eq("id", meetingId).maybeSingle();
  if (!e?.lead_id || !e.client_id) return ok({ skipped: "meeting not found" });

  // The webhook carries metadata only; the text comes from Resend's receiving API.
  const key = Deno.env.get("RESEND_API_KEY") || "";
  const full = await fetch(`https://api.resend.com/emails/receiving/${ev.data?.email_id}`, { headers: { Authorization: `Bearer ${key}` } })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const from = String(full?.from || ev.data?.from || "");
  const subject = String(full?.subject || ev.data?.subject || "Reply");
  const text = replyText(full?.text || "") || "(Reply with no text: open the original in the salesperson's inbox.)";
  const extId = `email:${ev.data?.email_id || crypto.randomUUID()}`;

  const { error: ne } = await sb.from("lead_notes").insert({
    client_id: e.client_id, lead_id: e.lead_id, source: "email_reply", category: "email",
    body: `${from}: ${subject}\n\n${text}`, author_name: from.slice(0, 200), external_id: extId, occurred_at: ev.created_at || new Date().toISOString(),
  });
  if (ne && !/duplicate/i.test(ne.message)) return ok({ error: ne.message }, 500);
  await sb.from("email_send_log").insert({ template_name: "firm-email-reply-in", recipient_email: from.slice(0, 300), status: "received", client_id: e.client_id, subject: subject.slice(0, 500), body: text, metadata: { direction: "in", meeting_id: e.id, lead_id: e.lead_id, email_id: ev.data?.email_id } });

  // The salesperson still gets the reply in their own inbox.
  const { data: rep } = await sb.from("firm_team_members").select("email").eq("client_id", e.client_id).eq("user_id", e.user_id).maybeSingle();
  if (rep?.email && !ne) await deliverEmail({ to: rep.email, subject: `Reply from ${from}: ${subject}`, text: `${text}\n\n(Saved on the lead's notes in NewLight.)`, template: "firm-email-reply-forward", meta: { client_id: e.client_id, event_id: e.id }, replyTo: from });
  return ok();
}));
