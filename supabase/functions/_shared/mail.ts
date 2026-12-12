// One place to send a NewLight email (Resend), with optional attachments such as a calendar invite.
import type { MailAttachment } from "./meetingIcs.ts";

import { deliverEmail } from "./sendLog.ts";
export async function sendMail(to: string, subject: string, html: string, text: string, attachments?: MailAttachment[], template = "meeting-sync"): Promise<boolean> {
  return (await deliverEmail({ to, subject, html, text, attachments, template })).ok;
}

export const escHtml = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function whenPT(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Los_Angeles",
  }) + " PT";
}

// deno-lint-ignore no-explicit-any
export async function repContact(sb: any, userId: string | null | undefined): Promise<{ email: string; name: string }> {
  if (!userId) return { email: "", name: "" };
  try {
    const { data } = await sb.auth.admin.getUserById(userId);
    const u = data?.user;
    let name = (u?.user_metadata?.full_name || u?.user_metadata?.name || "") as string;
    if (!name) {
      const { data: emp } = await sb.from("employee_profiles").select("full_name").eq("user_id", userId).maybeSingle();
      name = emp?.full_name || "";
    }
    return { email: u?.email || "", name };
  } catch (e) { console.error("[repContact]", (e as Error).message); return { email: "", name: "" }; }
}
