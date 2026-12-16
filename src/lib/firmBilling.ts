// Firm accounts (Dec 16 2026): the firm's next payment to NewLight, the red "Payment Due" band and the settings
// countdown. Reads the schedule nl-billing's client_plan returns. Pure; tested in src/test/firmBilling.test.ts.

export interface BillRow { id: string; label: string; amount: number | null; due_date: string; status: string; method: string | null }
export type DueState = "overdue" | "failed" | "due" | "upcoming";
export interface NextPayment { row: BillRow; state: DueState; deadline: Date; msLeft: number }

/** Days before the due date that the red band starts showing. */
export const BAND_DAYS = 7;

/** Minutes east of UTC that Pacific time sits on a given date (−480 PST, −420 PDT). */
function pacificOffsetMin(d: Date): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", timeZoneName: "shortOffset" }).formatToParts(d);
  const m = (p.find((x) => x.type === "timeZoneName")?.value || "GMT-8").match(/GMT([+-]\d+)(?::(\d+))?/);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] || 0) : -480;
}
/** A payment is due by the end of its due date, Pacific time (when NewLight's daily billing run works). */
export function dueDeadline(ymd: string): Date {
  const noon = new Date(`${ymd.slice(0, 10)}T12:00:00Z`);
  const off = pacificOffsetMin(noon);
  return new Date(Date.parse(`${ymd.slice(0, 10)}T23:59:59Z`) - off * 60000);
}

/** The next unpaid payment and how urgent it is; null when nothing is owed. */
export function nextPayment(schedule: BillRow[] | null | undefined, now = new Date()): NextPayment | null {
  const open = (schedule || []).filter((r) => r.status === "scheduled" || r.status === "failed").sort((a, b) => a.due_date.localeCompare(b.due_date));
  const row = open[0];
  if (!row) return null;
  const deadline = dueDeadline(row.due_date);
  const msLeft = deadline.getTime() - now.getTime();
  const state: DueState = row.status === "failed" ? "failed" : msLeft < 0 ? "overdue" : msLeft <= BAND_DAYS * 86400000 ? "due" : "upcoming";
  return { row, state, deadline, msLeft };
}

/** The red band shows for anything due within BAND_DAYS, overdue, or a failed charge. */
export const showBand = (n: NextPayment | null) => !!n && n.state !== "upcoming";

/** "3d 04h 12m 09s" (or "overdue 2d 01h …"). */
export function countdown(ms: number): string {
  const late = ms < 0;
  let s = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${late ? "overdue " : ""}${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
}

export function bandText(n: NextPayment): string {
  const amt = n.row.amount != null ? `$${Number(n.row.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "Your payment";
  const date = new Date(n.row.due_date.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  if (n.state === "failed") return `${amt} didn't go through. Update your payment method to keep everything running.`;
  if (n.state === "overdue") return `${amt} was due ${date}.`;
  return `${amt} due ${date}${n.row.method === "wire" ? " by bank wire" : ""}.`;
}
