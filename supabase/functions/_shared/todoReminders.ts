// To-do reminders (Dec 18 2026): emails the list owner when an item's remind_at passes. Run from meeting-reminder-scan
// every 5 minutes. One-off items are marked reminded_at; a repeating item's template moves its remind_at to the next
// occurrence (skipping the send if that day's copy is already ticked). Sends only through deliverEmail.
import { deliverEmail } from "./sendLog.ts";
import { nextRemindAt, type Recur } from "./todoReminderRules.ts";

const APP = "https://newlight-app.com";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export async function sendTodoReminders(supabase: any, now = new Date()) {
  const { data: due, error } = await supabase.from("nl_todos")
    .select("id, user_id, title, notes, due_on, done_at, urgent, is_template, recur, ended_on, remind_at, reminded_at")
    .lte("remind_at", now.toISOString()).is("done_at", null).limit(200);
  if (error) throw error;
  const out: unknown[] = [];
  const emails = new Map<string, string | null>();
  for (const t of (due || []) as any[]) {
    if (!t.is_template && t.reminded_at) continue;
    if (t.is_template && t.ended_on && t.ended_on < now.toISOString().slice(0, 10)) continue;
    // claim first so two runs never send twice
    const next = t.is_template ? nextRemindAt(t.remind_at, t.recur as Recur, now) : null;
    const claim = t.is_template
      ? supabase.from("nl_todos").update({ remind_at: next, reminded_at: now.toISOString() }).eq("id", t.id).eq("remind_at", t.remind_at)
      : supabase.from("nl_todos").update({ reminded_at: now.toISOString() }).eq("id", t.id).is("reminded_at", null);
    const { data: got } = await claim.select("id");
    if (!got?.length) continue;
    if (t.is_template) {
      const day = String(t.remind_at).slice(0, 10);
      const { data: copy } = await supabase.from("nl_todos").select("done_at").eq("template_id", t.id).eq("due_on", day).maybeSingle();
      if (copy?.done_at) { out.push({ id: t.id, skipped: "done" }); continue; }
    }
    if (!emails.has(t.user_id)) {
      const { data: u } = await supabase.auth.admin.getUserById(t.user_id);
      emails.set(t.user_id, u?.user?.email || null);
    }
    const to = emails.get(t.user_id);
    if (!to) { out.push({ id: t.id, skipped: "no email" }); continue; }
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", t.user_id);
    const link = (roles || []).some((r: any) => r.role === "admin") ? `${APP}/admin/growth-advisor` : `${APP}/employee/todos`;
    const subject = `${t.urgent ? "URGENT: " : "Reminder: "}${t.title}`;
    const notes = t.notes ? `\n\n${t.notes}` : "";
    const text = `${t.urgent ? "Urgent, needs to be done today: " : "Reminder from your NewLight to-do list: "}${t.title}${notes}\n\nOpen your list: ${link}`;
    const html = `<p>${t.urgent ? "<b style=\"color:#dc2626\">Urgent, needs to be done today:</b>" : "Reminder from your NewLight to-do list:"}</p><p style="font-size:16px"><b>${esc(t.title)}</b></p>${t.notes ? `<p style="color:#555;white-space:pre-wrap">${esc(t.notes)}</p>` : ""}<p><a href="${link}">Open your to-do list</a></p>`;
    const r = await deliverEmail({ to, subject, text, html, template: "todo-reminder", meta: { todo_id: t.id } });
    out.push({ id: t.id, sent: r.ok, status: r.status });
  }
  return out;
}
