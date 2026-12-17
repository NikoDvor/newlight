// Runs once per deal when a client chooses to pay by wire on Pay & Sign:
// bank details saved → email the client the step-by-step instructions; not saved → alert admins to fill them in.
import { deliverEmail } from "./sendLog.ts";
import { APP_BASE_URL, OPS_EMAIL, once } from "./nlBilling.ts";
import { type WireDetails, WIRE_HELP_EMAIL, WIRE_HELP_PHONE, wireChoiceAction, wireFields, wireOverdueTitle } from "./wireRules.ts";

// deno-lint-ignore no-explicit-any
type SB = any;
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const usd = (n: unknown) => Number(n || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });

function shell(title: string, body: string) {
  return `<!DOCTYPE html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#111;background:#f5f7fb;margin:0;">
<div style="max-width:560px;margin:0 auto;padding:28px 20px;"><div style="background:#fff;border-radius:12px;padding:24px;border:1px solid #e5e7eb;">
<div style="font-size:11px;letter-spacing:.2em;color:#00B4FF;font-weight:700;">NEWLIGHT BILLING</div>
<h1 style="font-size:19px;margin:8px 0 14px;color:#001A3D;">${esc(title)}</h1>${body}
</div><p style="font-size:11px;color:#6b7280;text-align:center;margin-top:14px;">NewLight will never change our bank details by email. If a message says otherwise, call ${WIRE_HELP_PHONE} first.</p></div></body></html>`;
}

export function wireEmail(a: { clientName: string; amount: number; reference: string; wire: WireDetails }) {
  const fields = wireFields(a.wire);
  const p = (s: string) => `<p style="font-size:14px;line-height:1.6;margin:0 0 10px;">${s}</p>`;
  const html = shell("How to send your wire", [
    p(`Hi ${esc(a.clientName)}, here is everything your bank needs.`),
    p(`<b>1.</b> Log into your bank and choose <b>domestic wire</b> (sending from outside the US: choose international and use the SWIFT code).`),
    p(`<b>2.</b> Enter these details exactly:`),
    `<table style="width:100%;border-collapse:collapse;margin:0 0 12px;">${fields.map(([k, v]) =>
      `<tr><td style="font-size:12px;color:#6b7280;padding:6px 8px;border-bottom:1px solid #eef0f4;">${esc(k)}</td><td style="font-size:14px;font-weight:700;padding:6px 8px;border-bottom:1px solid #eef0f4;">${esc(v)}</td></tr>`).join("")}</table>`,
    p(`<b>3.</b> Amount: <b>${usd(a.amount)}</b> (exact).`),
    p(`<b>4.</b> Memo / reference: <b style="font-size:16px;">${esc(a.reference)}</b> — must be included so we can match your payment.`),
    p(`<b>5.</b> After sending, email your bank's confirmation to <a href="mailto:${WIRE_HELP_EMAIL}">${WIRE_HELP_EMAIL}</a>. Questions: ${WIRE_HELP_PHONE}.`),
    a.wire.note ? p(esc(a.wire.note)) : "",
  ].join(""));
  const text = [
    "How to send your wire", "",
    "1. Log into your bank and choose domestic wire (international: use the SWIFT code).",
    "2. Enter these details exactly:", ...fields.map(([k, v]) => `   ${k}: ${v}`),
    `3. Amount: ${usd(a.amount)} (exact).`,
    `4. Memo / reference: ${a.reference} (must be included so we can match your payment).`,
    `5. After sending, email your bank's confirmation to ${WIRE_HELP_EMAIL}. Questions: ${WIRE_HELP_PHONE}.`,
    "", "NewLight will never change our bank details by email.",
  ].join("\n");
  return { subject: `Your NewLight wire instructions (${a.reference})`, html, text };
}

/** Never throws: showing the wire must not fail because of an email. */
export async function wireChosen(sb: SB, a: {
  dealId: string; clientName: string; clientEmail: string | null; amount: number; reference: string; wire: WireDetails | null;
}): Promise<"emailed_client" | "alerted_admin" | "nothing"> {
  try {
    if (wireChoiceAction(a.wire) === "email_client") {
      if (!a.clientEmail) return "nothing";
      const key = `wire_instructions:${a.dealId}`;
      if (!(await once(sb, key, "wire_instructions_emailed", a.dealId))) return "nothing";
      const m = wireEmail({ clientName: a.clientName, amount: a.amount, reference: a.reference, wire: a.wire! });
      const r = await deliverEmail({ to: a.clientEmail, ...m, template: "wire-instructions", meta: { deal_id: a.dealId, reference: a.reference } });
      // A failed send may be tried again on the client's next visit.
      if (r.status === "failed") await sb.from("nl_billing_events").delete().eq("dedupe_key", key);
      return r.status === "failed" ? "nothing" : "emailed_client";
    }
    if (!(await once(sb, `wire_admin_alert:${a.dealId}`, "wire_details_missing", a.dealId))) return "nothing";
    // Dec 17 2026: wires are handled outside the app. NewLight sends the instructions itself, then marks the wire
    // received in Packages & Pricing → Billing when it lands (that is what starts the plan).
    const title = `${a.clientName} chose wire — send them wire instructions`;
    const message = `${a.clientName} chose to pay by wire (${usd(a.amount)}, reference ${a.reference}). Send them the wire instructions within 1 business day, as they were told. When the wire arrives, mark it received in Packages & Pricing → Billing.`;
    await sb.from("notifications").insert({
      client_id: null, recipient_user_id: null, type: "warning", title, message, linked_type: "deal", linked_id: a.dealId, is_read: false,
    });
    await deliverEmail({
      to: OPS_EMAIL, subject: title, template: "wire-details-missing", meta: { deal_id: a.dealId, reference: a.reference },
      text: `${message}\n${APP_BASE_URL}/admin/packages-pricing?tab=billing`,
      html: shell(title, `<p style="font-size:14px;line-height:1.6;margin:0 0 10px;">${esc(message)}</p>
<p style="font-size:14px;line-height:1.6;margin:0 0 10px;">Client email: ${esc(a.clientEmail || "none on file")}</p>
<p style="margin:20px 0 0;"><a href="${APP_BASE_URL}/admin/packages-pricing?tab=billing" style="background:#00B4FF;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:700;font-size:14px;">Open Billing to mark it received</a></p>`),
    });
    return "alerted_admin";
  } catch (e) {
    console.error("[wireChosen]", (e as Error).message);
    return "nothing";
  }
}

/**
 * Wire details were just saved (or the daily run): email the instructions to every client still waiting on a first
 * wire who never got them. wireChosen keeps it to once per deal.
 */
export async function sendPendingWireInstructions(sb: SB): Promise<number> {
  let sent = 0;
  try {
    const { data: wire } = await sb.from("nl_wire_settings").select("account_name, bank_name, routing_number, account_number, swift_code, bank_address, note").eq("id", true).maybeSingle();
    if (wireChoiceAction(wire) !== "email_client") return 0;
    const { data: rows } = await sb.from("nl_billing_schedule").select("deal_id, amount")
      .in("kind", ["setup", "setup_installment_1", "annual"]).eq("method", "wire").eq("status", "scheduled").limit(500);
    for (const row of rows || []) {
      const { data: already } = await sb.from("nl_billing_events").select("id").eq("dedupe_key", `wire_instructions:${row.deal_id}`).maybeSingle();
      if (already) continue;
      const { data: env } = await sb.from("document_envelopes").select("recipient_name, recipient_email, status")
        .eq("related_type", "crm_deal").eq("related_id", row.deal_id).not("recipient_email", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!env?.recipient_email || ["declined", "expired", "cancelled", "voided"].includes(String(env.status))) continue;
      const { data: deal } = await sb.from("crm_deals").select("deal_name").eq("id", row.deal_id).maybeSingle();
      const r = await wireChosen(sb, {
        dealId: row.deal_id, clientName: env.recipient_name || deal?.deal_name || "Client", clientEmail: env.recipient_email,
        amount: Number(row.amount), reference: `NL-${String(row.deal_id).slice(0, 8).toUpperCase()}`, wire,
      });
      if (r === "emailed_client") sent++;
    }
  } catch (e) { console.error("[sendPendingWireInstructions]", (e as Error).message); }
  return sent;
}

/** Once per charge: tell admins a wire is still not in 3 days after its due date. Never throws. */
export async function wireOverdueAlert(sb: SB, row: { id: string; deal_id: string; amount: unknown; due_date: string; label?: string | null }, deal: { id: string; deal_name?: string | null; provisioned_client_id?: string | null } | null): Promise<boolean> {
  try {
    if (!(await once(sb, `wire-overdue-admin:${row.id}`, "wire_overdue_admin", row.deal_id, row.id))) return false;
    let client = deal?.deal_name || "a client";
    if (deal?.provisioned_client_id) {
      const { data: c } = await sb.from("clients").select("business_name").eq("id", deal.provisioned_client_id).maybeSingle();
      if (c?.business_name) client = c.business_name;
    }
    const reference = `NL-${String(row.deal_id).slice(0, 8).toUpperCase()}`;
    const title = wireOverdueTitle(client, usd(row.amount), reference);
    const message = `${row.label || "Wire payment"} was due ${row.due_date} and has not been marked received. If it arrived, mark it "Wire received" on the client's plan.`;
    await sb.from("notifications").insert({
      client_id: null, recipient_user_id: null, type: "warning", title, message, linked_type: "deal", linked_id: row.deal_id, is_read: false,
    });
    await deliverEmail({
      to: OPS_EMAIL, subject: title, template: "wire-overdue", meta: { deal_id: row.deal_id, schedule_id: row.id, reference },
      text: `${title}\n${message}\n${APP_BASE_URL}/admin/client-records`,
      html: shell(title, `<p style="font-size:14px;line-height:1.6;margin:0 0 10px;">${esc(message)}</p>
<p style="margin:20px 0 0;"><a href="${APP_BASE_URL}/admin/client-records" style="background:#00B4FF;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:700;font-size:14px;">Open Client Records</a></p>`),
    });
    return true;
  } catch (e) {
    console.error("[wireOverdueAlert]", (e as Error).message);
    return false;
  }
}
