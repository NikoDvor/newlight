// Reminders to NewLight admins about hand-paid salesman commission (rows in nl_closer_commission_owed).
import { deliverEmail } from "./sendLog.ts";
import { APP_BASE_URL, OPS_EMAIL, emailHtml, once } from "./nlBilling.ts";
import { digestSubject, owedLine } from "./commissionRules.ts";

// deno-lint-ignore no-explicit-any
type SB = any;
const PAGE = `${APP_BASE_URL}/admin/commissions`;
const from = (r: any) => `${r.kind === "monthly" ? "Monthly" : "Setup"} commission, from payment: ${r.payment_label || "client payment"}${r.payment_received_on ? ` received ${r.payment_received_on}` : ""}.`;

/** Once per owed row, right when the client's payment is received: admin notification + email. Never throws. */
export async function notifyNewCommissionOwed(sb: SB): Promise<number> {
  let n = 0;
  try {
    const { data: rows } = await sb.from("nl_closer_commission_owed").select("*").eq("status", "owed").is("notified_at", null).order("created_at").limit(50);
    for (const r of rows || []) {
      const { data: mine } = await sb.from("nl_closer_commission_owed").update({ notified_at: new Date().toISOString() }).eq("id", r.id).is("notified_at", null).select("id");
      if (!mine || mine.length === 0) continue;
      const title = owedLine(r);
      await sb.from("notifications").insert({ client_id: null, recipient_user_id: null, type: "warning", title, message: from(r), linked_type: "deal", linked_id: r.deal_id, is_read: false });
      await deliverEmail({ to: OPS_EMAIL, subject: title, template: "commission-owed", meta: { deal_id: r.deal_id, owed_id: r.id },
        html: emailHtml(title, [from(r), "Commission is paid by hand. After you send it, open Commissions and mark it paid."], PAGE, "Open Commissions"),
        text: `${title}\n${from(r)}\n${PAGE}` });
      n++;
    }
  } catch (e) { console.error("[commission owed notify]", (e as Error).message); }
  return n;
}

/** Daily, while anything is still Owed: one email listing every unpaid commission. */
export async function commissionOwedDigest(sb: SB, todayS: string): Promise<number> {
  try {
    const { data: rows } = await sb.from("nl_closer_commission_owed").select("*").eq("status", "owed").order("created_at").limit(200);
    if (!rows || rows.length === 0) return 0;
    if (!(await once(sb, `commission-digest:${todayS}`, "commission_digest", null))) return 0;
    const subject = digestSubject(rows);
    const lines = rows.map((r: any) => `${owedLine(r)} — ${r.kind === "monthly" ? "monthly" : "setup"}, ${r.payment_label || "client payment"}`);
    await deliverEmail({ to: OPS_EMAIL, subject, template: "commission-owed-digest", meta: { count: rows.length },
      html: emailHtml(subject, lines, PAGE, "Open Commissions"), text: `${subject}\n\n${lines.join("\n")}\n\n${PAGE}` });
    return rows.length;
  } catch (e) { console.error("[commission digest]", (e as Error).message); return 0; }
}
