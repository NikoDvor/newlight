/**
 * Commission billing (Dec 18 2026). The commission for a month is worked out automatically from the revenue the client
 * CONFIRMED came from NewLight that month (nl_attributed_revenue): the first-year rate while that new client is in its
 * first year, the ongoing rate after. The billing run creates the row on/after the 1st and HOLDS it until NewLight
 * approves it in AI Growth Advisor; only then is it charged through Stripe. Tracking that the client hasn't confirmed
 * is shown for context and never billed. Same maths as supabase/functions/_shared/nlBilling.ts → ensureCommission.
 */
export interface RevenueLine { new_client_label: string; client_started_on: string; month: string; revenue: number | string }
export interface CommissionLine { label: string; revenue: number; rate: number; firstYear: boolean; amount: number }

const round2 = (n: number) => Math.round(n * 100) / 100;

/** First year = the month being billed starts before the new client's one-year anniversary. */
export function inFirstYear(clientStartedOn: string, month: string): boolean {
  const s = new Date(`${clientStartedOn.slice(0, 10)}T00:00:00Z`);
  const anniversary = new Date(Date.UTC(s.getUTCFullYear() + 1, s.getUTCMonth(), s.getUTCDate()));
  return new Date(`${month.slice(0, 7)}-01T00:00:00Z`) < anniversary;
}

export function commissionFor(lines: RevenueLine[], rateFirstYear = 25, rateOngoing = 10): { lines: CommissionLine[]; total: number } {
  const out = lines.map(l => {
    const firstYear = inFirstYear(l.client_started_on, l.month);
    const rate = firstYear ? rateFirstYear : rateOngoing;
    const revenue = Number(l.revenue) || 0;
    return { label: l.new_client_label, revenue, rate, firstYear, amount: round2(revenue * rate / 100) };
  });
  return { lines: out, total: round2(out.reduce((s, l) => s + l.amount, 0)) };
}

/** The approval is kept as an entry in the row's reminders_sent list: { type: "commission_approved", at, by, note }. */
export const approvalOf = (remindersSent: any): any | null =>
  Array.isArray(remindersSent) ? remindersSent.find((x: any) => x?.type === "commission_approved") ?? null : null;

/** A commission row waits for review until it carries an approval. */
export const needsReview = (row: { kind: string; status: string; reminders_sent?: any }) =>
  row.kind === "commission" && row.status === "scheduled" && !approvalOf(row.reminders_sent);

/** Who may approve a commission charge (Dec 18 2026, Niko): Jordan only. Mirrors COMMISSION_APPROVERS in nl-billing. */
export const COMMISSION_APPROVERS = ["7f1f00c6-5c46-4a09-ac95-69443ed6953a"];
export const canApproveCommission = (userId: string | null | undefined) => !!userId && COMMISSION_APPROVERS.includes(userId);
