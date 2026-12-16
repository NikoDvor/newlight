// Firm meeting messages (Dec 16 2026): which confirmation/reminder is due, and the wording. Pure, so the app's tests
// can import it (src/test/firmReminders.test.ts). Firms only ever send wording their compliance officer approved:
// a library item (firm_marketing_approvals, approved + in_library) whose title names the step.

export type Step = "confirm" | "24h" | "2h";
export interface EventLike { id: string; starts_at: string; created_at: string; attendance?: string | null; reminder_24h_sent_at?: string | null; reminder_3h_sent_at?: string | null; metadata?: Record<string, unknown> | null }
export interface TemplateLike { title: string; kind: string; content: string | null; status: string; in_library: boolean; expires_at?: string | null }

const H = 3600_000;
/** The one message due for this meeting right now (most urgent first), or null. */
export function dueStep(e: EventLike, now = new Date()): Step | null {
  if (["cancelled", "rescheduled", "no_show", "attended"].includes(String(e.attendance || ""))) return null;
  const until = new Date(e.starts_at).getTime() - now.getTime();
  if (until <= 0) return null;
  if (until <= 2 * H && !e.reminder_3h_sent_at) return "2h";
  if (until <= 24 * H && until > 2 * H && !e.reminder_24h_sent_at) return "24h";
  const confirmed = !!(e.metadata && (e.metadata as any).confirm_sent_at);
  const age = now.getTime() - new Date(e.created_at).getTime();
  if (!confirmed && age <= 72 * H && until > 24 * H) return "confirm";
  return null;
}

const STEP_WORDS: Record<Step, RegExp> = { confirm: /confirm/i, "24h": /remind/i, "2h": /remind/i };
/** The approved library template for this step and channel, if the firm has one. */
export function pickTemplate(lib: TemplateLike[], step: Step, channel: "text" | "email", today = new Date()): TemplateLike | null {
  const ok = lib.filter((t) => t.status === "approved" && t.in_library && t.kind === channel && t.content
    && !(t.expires_at && new Date(t.expires_at + "T23:59:59") < today) && STEP_WORDS[step].test(t.title));
  const dayBefore = (t: TemplateLike) => /24|day|tomorrow/i.test(t.title);
  if (step === "2h") return ok.find((t) => !dayBefore(t) && /(\b2\s*h|two|hour|today)/i.test(t.title)) || ok.find((t) => !dayBefore(t)) || ok[0] || null;
  if (step === "24h") return ok.find(dayBefore) || ok[0] || null;
  return ok[0] || null;
}

/** Fills {first_name} {name} {firm} {date} {time} {salesman}; unknown placeholders stay visible for review. */
export function fill(tpl: string, v: Record<string, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
}

/** Texts only between 8 AM and 9 PM in the recipient's time zone (8 PM for FL, OK, MD). */
export function textQuiet(localHour: number | null, state: string | null | undefined): boolean {
  if (localHour == null) return true;
  const end = ["FL", "OK", "MD"].includes(String(state || "").toUpperCase()) ? 20 : 21;
  return localHour < 8 || localHour >= end;
}

/** The marks to save after a step went out. */
export function markFor(step: Step, at: string, metadata: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (step === "24h") return { reminder_24h_sent_at: at };
  if (step === "2h") return { reminder_3h_sent_at: at };
  return { metadata: { ...(metadata || {}), confirm_sent_at: at } };
}
