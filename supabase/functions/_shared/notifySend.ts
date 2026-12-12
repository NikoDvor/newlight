import { deliverEmail, deliverSms } from "./sendLog.ts";
// Shared senders for NewLight notices (Twilio via the Lovable connector, Resend for email).
export async function sendSms(to: string, body: string): Promise<boolean> {
  if (!to) return false;
  return (await deliverSms({ to, body, template: "sales-notice" })).ok;
}

export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  if (!to) return false;
  return (await deliverEmail({ to, subject, html, text, template: "sales-notice" })).ok;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function formatPT(d: string) {
  return new Date(d).toLocaleString("en-US", {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
    timeZone: "America/Los_Angeles",
  }) + " PT";
}

/** Rep's email, phone (auth phone or profile metadata) and name. */
export async function repContact(admin: any, userId: string) {
  const { data } = await admin.auth.admin.getUserById(userId);
  const u = data?.user;
  const meta = (u?.user_metadata || {}) as Record<string, any>;
  return {
    email: (u?.email as string) || "",
    phone: (u?.phone ? `+${String(u.phone).replace(/^\+/, "")}` : "") || meta.phone || "",
    name: meta.full_name || meta.name || meta.display_name || (u?.email as string) || "Your salesman",
  };
}
