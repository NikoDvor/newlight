// Pure wording for "commission owed to the salesman" reminders (no runtime deps; tested in src/test/commissionRules.test.ts).
// Amounts are typed in by an admin, never calculated.
export type OwedRow = { amount: number | string | null; salesman_name: string | null; client_name: string | null; kind?: string | null; payment_label?: string | null };

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
export const needsAmount = (r: OwedRow) => r.amount == null || r.amount === "";

/** "Pay {salesman} ${amount} commission for {client}" — or "Enter commission amount for {client}" while it is blank. */
export function owedLine(r: OwedRow): string {
  const client = r.client_name || "a client";
  const who = r.salesman_name || "the salesman";
  if (needsAmount(r)) return `Enter commission amount for ${client} (salesman: ${who})`;
  return `Pay ${who} ${usd(Number(r.amount))} commission for ${client}`;
}

export function digestSubject(rows: OwedRow[]): string {
  const total = rows.reduce((t, r) => t + (needsAmount(r) ? 0 : Number(r.amount)), 0);
  const blank = rows.filter(needsAmount).length;
  return `Commission owed: ${rows.length} unpaid${total ? ` (${usd(total)})` : ""}${blank ? `, ${blank} need an amount` : ""}`;
}
