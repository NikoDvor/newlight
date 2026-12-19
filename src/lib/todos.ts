/**
 * Per-login to-do lists (Dec 18 2026, Niko). Every NewLight team login has its own list (nl_todos); the owner sees
 * only theirs, admins (Niko, Jordan) can open anyone's. Items are typed by hand, added by Claude (source 'claude',
 * highlighted), or made from a repeating item (a template row: is_template, recur daily/weekly/monthly, due_on = first
 * day). Unticked items carry over: they stay on today's list marked with the day they were from. For a repeating item
 * only its newest unticked day carries over (yesterday's "daily standup" isn't stacked up). Pure; tested in
 * src/test/todos.test.ts.
 */
export type Recur = "daily" | "weekly" | "monthly";
export interface Todo {
  id: string; user_id: string; title: string; notes?: string | null; due_on: string; done_at?: string | null;
  source: "manual" | "claude" | "recurring"; recur?: Recur | null; is_template?: boolean; template_id?: string | null;
  ended_on?: string | null; created_by?: string | null; created_at?: string;
  /** Dec 18 2026: urgent = must happen today (manual items); remind_at = when to email the owner. */
  urgent?: boolean | null; remind_at?: string | null; reminded_at?: string | null;
  /** Dec 18 2026: which list — "service" (AI Growth Advisor) or "sales" (AI Insights). */
  list?: "service" | "sales" | null;
}

const d = (s: string) => new Date(`${s}T12:00:00Z`);
export const iso = (x: Date) => x.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => { const x = d(day); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** Does a repeating item fall on this day? Monthly on the 31st falls on the last day of shorter months. */
export function occursOn(t: Pick<Todo, "due_on" | "recur" | "ended_on">, day: string): boolean {
  if (!t.recur || day < t.due_on || (t.ended_on && day > t.ended_on)) return false;
  if (t.recur === "daily") return true;
  const a = d(t.due_on), b = d(day);
  if (t.recur === "weekly") return a.getUTCDay() === b.getUTCDay();
  const last = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
  return b.getUTCDate() === Math.min(a.getUTCDate(), last);
}

/** Repeating items that fall on `day` and have no row for it yet (to create when the list opens). */
export function missingInstances(items: Todo[], day: string): Todo[] {
  const have = new Set(items.filter((i) => i.template_id).map((i) => `${i.template_id}|${i.due_on}`));
  return items.filter((t) => t.is_template && occursOn(t, day) && !have.has(`${t.id}|${day}`));
}

export interface Row { item: Todo; carriedFrom: string | null; preview?: boolean }

/**
 * What a day shows. Today: everything due today, plus unticked earlier items (carried), plus anything ticked today.
 * A future day: what's scheduled for it plus repeating items that will fall on it (previews). A past day: its own items.
 */
export function dayView(items: Todo[], day: string, today: string): Row[] {
  const real = items.filter((i) => !i.is_template);
  const rows: Row[] = [];
  if (day === today) {
    // newest unticked instance per repeating item
    const newest = new Map<string, string>();
    for (const i of real) if (i.template_id && !i.done_at && i.due_on <= today && (!newest.has(i.template_id) || i.due_on > newest.get(i.template_id)!)) newest.set(i.template_id, i.due_on);
    for (const i of real) {
      if (i.due_on === today) rows.push({ item: i, carriedFrom: null });
      else if (i.due_on < today && !i.done_at && (!i.template_id || newest.get(i.template_id) === i.due_on)) rows.push({ item: i, carriedFrom: i.due_on });
      else if (i.due_on < today && i.done_at && i.done_at.slice(0, 10) >= today) rows.push({ item: i, carriedFrom: i.due_on });
    }
  } else {
    for (const i of real) if (i.due_on === day) rows.push({ item: i, carriedFrom: null });
    if (day > today) {
      const have = new Set(real.filter((i) => i.due_on === day && i.template_id).map((i) => i.template_id));
      for (const t of items) if (t.is_template && occursOn(t, day) && !have.has(t.id)) rows.push({ item: { ...t, is_template: false, template_id: t.id, source: "recurring" }, carriedFrom: null, preview: true });
    }
  }
  // open first (Claude's on top, then oldest carried), done last
  return rows.sort((a, b) => Number(!!a.item.done_at) - Number(!!b.item.done_at)
    || Number(b.item.source === "claude") - Number(a.item.source === "claude")
    || (a.carriedFrom || "9").localeCompare(b.carriedFrom || "9")
    || String(a.item.created_at || "").localeCompare(String(b.item.created_at || "")));
}

/** Open counts for the next days (the "Coming up" strip). */
export function upcoming(items: Todo[], today: string, days = 7) {
  return Array.from({ length: days }, (_, k) => {
    const day = addDays(today, k + 1);
    return { day, open: dayView(items, day, today).filter((r) => !r.item.done_at).length };
  });
}

export const recurLabel = (r?: Recur | null) => (r === "daily" ? "Every day" : r === "weekly" ? "Every week" : r === "monthly" ? "Every month" : "");

/**
 * Reminders (Dec 18 2026). An item can carry remind_at; it shows as a notice at the top of AI Growth Advisor (no email).
 * A repeating item's reminder lives on its template and moves forward by its repeat when dismissed or done, so it shows
 * on every day the item falls on.
 */
export function nextRemindAt(remindAt: string, recur: Recur | null | undefined, now: Date): string | null {
  const t = new Date(remindAt);
  if (!recur) return t > now ? t.toISOString() : null;
  let guard = 0;
  while (t <= now && guard++ < 1000) {
    if (recur === "daily") t.setUTCDate(t.getUTCDate() + 1);
    else if (recur === "weekly") t.setUTCDate(t.getUTCDate() + 7);
    else t.setUTCMonth(t.getUTCMonth() + 1);
  }
  return t.toISOString();
}

/**
 * Reminders to show now (Dec 18 2026: shown as a notice at the top of AI Growth Advisor, no email). A one-off shows
 * once remind_at passes until it's ticked or dismissed (reminded_at). A repeating item's reminder sits on its template:
 * it shows unless that day's copy is ticked; dismissing moves remind_at to the next occurrence with nextRemindAt.
 */
export function dueReminders(items: Todo[], now: Date): Todo[] {
  const done = new Set(items.filter((i) => i.template_id && i.done_at).map((i) => `${i.template_id}|${i.due_on}`));
  return items.filter((t) => {
    if (!t.remind_at || t.done_at || new Date(t.remind_at) > now) return false;
    if (!t.is_template) return !t.reminded_at;
    if (t.ended_on && t.ended_on < t.remind_at.slice(0, 10)) return false;
    return !done.has(`${t.id}|${localToday(new Date(t.remind_at))}`);
  }).sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent) || String(a.remind_at).localeCompare(String(b.remind_at)));
}

/**
 * A schedule across several days (Dec 18 2026): what's on each day in [from, to], days with nothing left out.
 * Today's group is dayView(today) (so carried-over items show there, and only there); other days show their own items; future days
 * within `previewDays` of today also show repeating items that will fall on them (so a year view isn't 365 copies).
 */
export function scheduleView(items: Todo[], from: string, to: string, today: string, previewDays = 31): { day: string; rows: Row[] }[] {
  const real = items.filter((i) => !i.is_template);
  const days = new Set<string>();
  for (const i of real) if (i.due_on >= from && i.due_on <= to) days.add(i.due_on);
  if (today >= from && today <= to) days.add(today);
  const lastPreview = addDays(today, previewDays);
  if (to > today) {
    const start = from > today ? from : addDays(today, 1);
    const end = to < lastPreview ? to : lastPreview;
    for (let d = start; d <= end; d = addDays(d, 1)) if (items.some((t) => t.is_template && occursOn(t, d))) days.add(d);
  }
  // An unticked earlier item shows once: carried on today when today is in the range, else on its own day.
  const onToday = today >= from && today <= to ? new Set(dayView(items, today, today).map((r) => r.item.id)) : new Set<string>();
  return [...days].sort().map((day) => ({
    day,
    rows: day === today ? dayView(items, day, today) : dayView(day > lastPreview ? real : items, day, today).filter((r) => !onToday.has(r.item.id)),
  })).filter((g) => g.rows.length > 0);
}
