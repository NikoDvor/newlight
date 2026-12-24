// Replies saved on the record (Dec 23 2026, Niko). Resend posts email.received here (Svix-signed with
// RESEND_WEBHOOK_SECRET). A reply to reply+<meeting id>@<RESEND_INBOUND_DOMAIN> is read back from Resend, saved as an
// "Email reply" note on that lead's timeline, logged for the firm's exam export, and forwarded to the salesperson.
// Anything else is ignored. Rules in _shared/inboundRules.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { deliverEmail } from "../_shared/sendLog.ts";
import { meetingFromAddresses, replyText, svixValid } from "../_shared/inboundRules.ts";

const ok = (b: unknown = { ok: true }, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok({ error: "POST only" }, 405);
  const raw = await req.text();
  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET") || "";
  const valid = await svixValid(secret, req.headers.get("svix-id") || "", req.headers.get("svix-timestamp") || "", raw, req.headers.get("svix-signature") || "");
  if (!valid) return ok({ error: "bad signature" }, 401);
  const ev = JSON.parse(raw || "{}");
  if (ev?.type !== "email.received") return ok({ skipped: ev?.type || "unknown" });

  const meetingId = meetingFromAddresses([...(ev.data?.to || []), ...(ev.data?.cc || [])]);
  if (!meetingId) return ok({ skipped: "not a meeting reply" });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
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
});
