// Firm Workspaces vault (Dec 16 2026): one green / yellow / red flag per firm, from payments, activity, team and
// compliance, with the reasons. Reads admin_firm_overview(). Pure; tested in src/test/firmHealth.test.ts.

export interface FirmOverview {
  id: string; name: string; firm_type: string; package: string | null; is_demo: boolean; created_at: string;
  sales: { dials: number; dials_prev: number; last_call_at: string | null; booked: number; booked_prev: number; held: number; no_shows: number; won: number; won_value: number; won_prev: number; won_all: number; with_meeting: number; clients: number };
  team: { total: number; salespeople: number; active: number; pending: number; pending_old: number; quiet_7d: number; last_login: string | null };
  money: { next: { due_date: string; amount: number | null; label: string; status: string; method: string | null } | null; late_count: number; late_amount: number; failed: number; paid_total: number };
  compliance: { waiting: number; oldest_waiting_at: string | null; changes_requested: number; a2p_status: string | null };
}
export type Flag = "red" | "yellow" | "green";
export interface Health { flag: Flag; reasons: { flag: Exclude<Flag, "green">; text: string }[] }

const DAY = 86400000;
const daysSince = (iso: string | null, now: Date) => (iso ? (now.getTime() - new Date(iso).getTime()) / DAY : Infinity);
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Firms with a sales system (step 3) are expected to be calling; Growth-only firms only to be logging in. */
/** startedAt: when the firm went live (Activation (4)); the week of grace counts from the later of that and created_at. */
export function firmHealth(f: FirmOverview, sells: boolean, now = new Date(), startedAt?: string | null): Health {
  const reasons: Health["reasons"] = [];
  const red = (text: string) => reasons.push({ flag: "red", text });
  const yellow = (text: string) => reasons.push({ flag: "yellow", text });

  // Money
  if (f.money.failed > 0) red(`Payment failed (${f.money.failed})`);
  if (f.money.late_count > 0) red(`${f.money.late_count} payment${f.money.late_count === 1 ? "" : "s"} late · ${money(f.money.late_amount)}`);
  else if (f.money.next && (new Date(f.money.next.due_date.slice(0, 10) + "T23:59:59").getTime() - now.getTime()) / DAY <= 7) yellow(`Payment due ${f.money.next.due_date.slice(5, 10).replace("-", "/")}`);

  // Activity (a firm under a week old gets time to start)
  const settled = Math.min(daysSince(f.created_at, now), daysSince(startedAt ?? null, now)) > 7;
  const lastLogin = daysSince(f.team.last_login, now);
  const lastCall = daysSince(f.sales.last_call_at, now);
  // Demo firms (incl. NewLight Account) have made-up teams with no logins: judge them on calls only.
  if (f.is_demo) {
    if (sells && settled && lastCall > 3) yellow(lastCall === Infinity ? "No calls made yet" : `No calls in ${Math.floor(lastCall)} days`);
  } else if (settled && f.team.total > 0) {
    if (lastLogin > 7 && (!sells || lastCall > 7)) red(sells ? "No calls or logins in 7+ days" : "No logins in 7+ days");
    else if (sells && f.team.salespeople > 0 && lastCall > 3) yellow(lastCall === Infinity ? "No calls made yet" : `No calls in ${Math.floor(lastCall)} days`);
    else if (lastLogin > 3) yellow(lastLogin === Infinity ? "No one has logged in yet" : `No logins in ${Math.floor(lastLogin)} days`);
  }
  if (!f.is_demo && settled && f.team.total === 0) yellow("No team set up");

  // Team
  if (!f.is_demo && f.team.pending_old > 0) yellow(`${f.team.pending_old} invite${f.team.pending_old === 1 ? "" : "s"} not set up after 3 days`);
  if (!f.is_demo && f.team.quiet_7d > 0 && f.team.active > 0 && f.team.quiet_7d >= Math.ceil(f.team.active / 2)) yellow(`${f.team.quiet_7d} of ${f.team.active} people quiet for 7+ days`);

  // Sales trend (only once there's a track record)
  if (sells && f.sales.booked_prev >= 4 && f.sales.booked < f.sales.booked_prev / 2 && now.getDate() > 15) yellow(`Meetings booked down: ${f.sales.booked} vs ${f.sales.booked_prev} last month`);

  // Compliance
  const waitDays = daysSince(f.compliance.oldest_waiting_at, now);
  if (f.compliance.waiting > 0 && waitDays > 7) red(`Approvals waiting ${Math.floor(waitDays)} days`);
  else if (f.compliance.waiting > 0 && waitDays > 3) yellow(`${f.compliance.waiting} approval${f.compliance.waiting === 1 ? "" : "s"} waiting 3+ days`);

  const flag: Flag = reasons.some((r) => r.flag === "red") ? "red" : reasons.length ? "yellow" : "green";
  return { flag, reasons: reasons.sort((a, b) => (a.flag === b.flag ? 0 : a.flag === "red" ? -1 : 1)) };
}

/** Change vs last month as "+25%" / "−40%" / "new" / "". */
export function trend(now: number, prev: number): string {
  if (!prev) return now ? "new" : "";
  const p = Math.round(((now - prev) / prev) * 100);
  return p === 0 ? "same" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`;
}

export const FLAG_ORDER: Record<Flag, number> = { red: 0, yellow: 1, green: 2 };
