// One place to send a NewLight email (Resend), with optional attachments such as a calendar invite.
import type { MailAttachment } from "./meetingIcs.ts";

export async function sendMail(to: string, subject: string, html: string, text: string, attachments?: MailAttachment[]): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) { console.log(`[EMAIL QUEUED - no RESEND_API_KEY] to=${to} subject="${subject}"`); return false; }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "NewLight <team@newlightgen.com>", to: [to], subject, html, text,
        ...(attachments && attachments.length ? { attachments } : {}),
      }),
    });
    if (!res.ok) { console.error("Resend error", res.status, await res.text().catch(() => "")); return false; }
    return true;
  } catch (e) { console.error("Email send error", e); return false; }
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
