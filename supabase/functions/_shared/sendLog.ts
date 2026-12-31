import { twilioBase, twilioAuth, twilioKeys } from "./twilioGateway.ts";
// The ONE place a NewLight sales email or text leaves the app.
// Every send (or refusal) writes a row: emails → email_send_log, texts → message_send_log, with status and error.
// Logging can never break a send, and a send can never throw.
//
// Test data: anything carrying TEST_MARKER (throwaway "ZZE2E…" firms and people) is never texted, and is only
// emailed to NewLight's own addresses. The row is still written, with status "suppressed".
import type { MailAttachment } from "./meetingIcs.ts";
import { suppressReason, isProspectSend } from "./sendRules.ts";
import { unsubLink, unsubFooter } from "./unsubscribe.ts";
export { suppressReason, TEST_MARKER, isProspectSend } from "./sendRules.ts";

const FROM_EMAIL = "NewLight <team@newlightgen.com>";
const FROM_SMS = "+18555066111";

export interface SendResult { ok: boolean; status: "sent" | "failed" | "suppressed"; detail: string; id?: string | null }

async function writeLog(table: "email_send_log" | "message_send_log", row: Record<string, unknown>): Promise<void> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) { console.error(`[sendLog] cannot log to ${table}: backend keys missing`); return; }
  try {
    const res = await fetch(`${url}/rest/v1/${table}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
    });
    if (!res.ok) console.error(`[sendLog] ${table} insert failed`, res.status, await res.text().catch(() => ""));
  } catch (e) { console.error(`[sendLog] ${table} insert error`, (e as Error).message); }
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);
/** A firm's sends carry its id (meta.client_id) so its Exam Export and archive copy can find them (migration 0091). */
const firmIdOf = (meta?: Record<string, unknown>) => {
  const v = String(meta?.client_id ?? "");
  return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
};

/** Dec 28 2026: a firm's do-not-contact list (calls, texts and email together) — null = OK to send. */
/** "Legal name · postal address" for the footer of a firm's prospect emails. */
async function firmSender(clientId: string | null): Promise<string | null> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!clientId || !url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/clients?id=eq.${encodeURIComponent(clientId)}&select=business_name,legal_business_name,primary_location`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    const c = res.ok ? (await res.json())?.[0] : null;
    return c ? [c.legal_business_name || c.business_name, c.primary_location].filter(Boolean).join(" · ") || null : null;
  } catch { return null; }
}

async function firmBlock(clientId: string | null, phone: string | null, email: string | null): Promise<string | null> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!clientId || !url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/firm_contact_block`, {
      method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_client_id: clientId, p_phone: phone, p_email: email }),
    });
    if (!res.ok) return null;
    const v = await res.json();
    return typeof v === "string" && v ? `do not contact: ${v}` : null;
  } catch { return null; }
}

export async function deliverEmail(a: {
  to: string; subject: string; html?: string; text?: string; attachments?: MailAttachment[];
  /** Which flow sent it, e.g. "bdr-book", "meeting-sync". */
  template: string; meta?: Record<string, unknown>;
  /** Names that mark the send as test data even when the message itself doesn't carry them (firm, person). */
  testContext?: string;
  /** Firm sends (Dec 23 2026, Phase 2): shown sender name (still NewLight's verified address), where replies go,
   *  and the firm's archive address (Smarsh, Global Relay…) copied on every message. */
  fromName?: string | null; replyTo?: string | null; archiveBcc?: string | null;
  /** The firm's own verified address (firmFromAddress in _shared/sendingDomain.ts); null = NewLight's address. */
  fromAddress?: string | null;
}): Promise<SendResult> {
  const to = String(a.to || "").trim();
  if (!to) return { ok: false, status: "failed", detail: "no recipient" };
  let r: SendResult;
  const okAddr = (x?: string | null) => (x && /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(x.trim()) ? x.trim() : null);
  const fromName = String(a.fromName || "").replace(/[<>"\r\n,;]/g, "").trim().slice(0, 80);
  const fromAddr = okAddr(a.fromAddress) || "team@newlightgen.com";
  const from = fromName ? `${fromName} <${fromAddr}>` : fromAddr === "team@newlightgen.com" ? FROM_EMAIL : fromAddr;
  const replyTo = okAddr(a.replyTo), bcc = okAddr(a.archiveBcc);
  const prospect = isProspectSend(a.template, a.meta);
  const firmId = prospect ? firmIdOf(a.meta) : null;
  const why = suppressReason("email", to, `${a.subject}\n${a.text || ""}\n${a.html || ""}\n${a.testContext || ""}`)
    || (prospect ? await firmBlock(firmId, null, to) : null);
  // Firm emails to prospects carry an unsubscribe link and one-click headers (Gmail / Apple Mail).
  const unsub = firmId ? await unsubLink(Deno.env.get("SUPABASE_URL") || "", firmId, to) : null;
  if (unsub) { const f = unsubFooter(unsub, await firmSender(firmId)); if (a.html) a = { ...a, html: a.html.includes("</body>") ? a.html.replace("</body>", `${f.html}</body>`) : a.html + f.html }; a = { ...a, text: (a.text || "") + f.text }; }
  const key = Deno.env.get("RESEND_API_KEY");
  if (why) r = { ok: false, status: "suppressed", detail: why };
  else if (!key) r = { ok: false, status: "failed", detail: "email service key missing" };
  else {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from, to: [to], subject: a.subject,
          ...(replyTo ? { reply_to: replyTo } : {}), ...(bcc ? { bcc: [bcc] } : {}),
          ...(a.html ? { html: a.html } : {}), ...(a.text ? { text: a.text } : {}),
          ...(a.attachments && a.attachments.length ? { attachments: a.attachments } : {}),
          ...(unsub ? { headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
        }),
      });
      const body = await res.text().catch(() => "");
      if (!res.ok) { console.error(`[${a.template}] Resend error`, res.status, body); r = { ok: false, status: "failed", detail: clip(`${res.status}: ${body}`, 500) }; }
      else { let id: string | null = null; try { id = JSON.parse(body)?.id ?? null; } catch { /* no id */ } r = { ok: true, status: "sent", detail: "sent", id }; }
    } catch (e) { console.error(`[${a.template}] email send error`, e); r = { ok: false, status: "failed", detail: clip(String((e as Error).message), 500) }; }
  }
  await writeLog("email_send_log", {
    template_name: a.template, recipient_email: to, status: r.status, message_id: r.id ?? null,
    error_message: r.ok ? null : r.detail,
    client_id: firmIdOf(a.meta), subject: clip(a.subject, 500), body: clip(a.text || a.html || "", 50000),
    metadata: { subject: clip(a.subject, 200), attachments: (a.attachments || []).map((x) => x.filename), ...(bcc ? { archive_copy: bcc } : {}), ...(replyTo ? { reply_to: replyTo } : {}), ...(a.meta || {}) },
  });
  return r;
}

const phone10 = (s: string) => s.replace(/\D/g, "").slice(-10);

/** Numbers that replied STOP are never texted again, by any flow. */
async function optedOut(to: string): Promise<boolean> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key || phone10(to).length !== 10) return false;
  try {
    const res = await fetch(`${url}/rest/v1/nl_sms_optouts?phone_normalized=eq.${phone10(to)}&select=phone_normalized`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    return res.ok && ((await res.json()) as unknown[]).length > 0;
  } catch { return false; }
}
export async function recordOptOut(to: string, source: string, detail?: string): Promise<void> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key || phone10(to).length !== 10) return;
  try {
    await fetch(`${url}/rest/v1/nl_sms_optouts?on_conflict=phone_normalized`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ phone_normalized: phone10(to), source, detail: detail ? clip(detail, 300) : null }),
    });
  } catch (e) { console.error("[sendLog] opt-out not recorded", (e as Error).message); }
}

export async function deliverSms(a: {
  to: string; body: string; template: string; meta?: Record<string, unknown>;
  /** A reason this text must not go out (do-not-call, landline, quiet hours…): it is logged as held back, not sent. */
  block?: string | null;
  /** Meeting messages only: test data may text the owner's own phone. */
  allowTestSms?: boolean;
  testContext?: string;
}): Promise<SendResult> {
  const to = String(a.to || "").trim();
  if (!to) return { ok: false, status: "failed", detail: "no recipient" };
  let r: SendResult;
  const why = a.block || (await optedOut(to) ? "opted out (replied STOP)" : null)
    || (isProspectSend(a.template, a.meta) ? await firmBlock(firmIdOf(a.meta), to, null) : null)
    || suppressReason("sms", to, `${a.body}\n${a.testContext || ""}`, { allowTestSms: a.allowTestSms });
  const LOVABLE_API_KEY = twilioKeys().gatewayKey;
  const TWILIO_API_KEY = twilioKeys().connKey;
  if (why) r = { ok: false, status: "suppressed", detail: why };
  else if (!LOVABLE_API_KEY || !TWILIO_API_KEY) r = { ok: false, status: "failed", detail: "text service key missing" };
  else {
    try {
      const res = await fetch(`${twilioBase()}/Messages.json`, {
        method: "POST",
        headers: { ...twilioAuth(LOVABLE_API_KEY, TWILIO_API_KEY), "Content-Type": "application/x-www-form-urlencoded" },
        // Dec 26 2026 (Niko): every text sent for a client firm ends with the STOP line.
        body: new URLSearchParams({ To: to, From: FROM_SMS, Body: a.meta?.client_id && !/\bstop\b/i.test(a.body) ? `${a.body.trim()} Reply STOP to opt out.` : a.body }),
      });
      const body = await res.text().catch(() => "");
      if (!res.ok) {
        console.error(`[${a.template}] Twilio error`, res.status, body);
        r = { ok: false, status: "failed", detail: clip(`${res.status}: ${body}`, 500) };
        // 21610 = this number replied STOP to us: remember it so nothing is ever attempted again.
        if (/\b21610\b/.test(body)) await recordOptOut(to, "twilio_21610", "Twilio refused: recipient unsubscribed");
      }
      else { let id: string | null = null; try { id = JSON.parse(body)?.sid ?? null; } catch { /* no sid */ } r = { ok: true, status: "sent", detail: "sent", id }; }
    } catch (e) { console.error(`[${a.template}] SMS send error`, e); r = { ok: false, status: "failed", detail: clip(String((e as Error).message), 500) }; }
  }
  await writeLog("message_send_log", {
    channel: "sms", template_name: a.template, recipient: to, status: r.status, message_body: clip(a.body, 1000), client_id: firmIdOf(a.meta),
    error_message: r.ok ? null : r.detail, metadata: { provider_id: r.id ?? null, ...(a.meta || {}) },
  });
  return r;
}
