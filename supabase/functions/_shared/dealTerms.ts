// Onboarding Prep (2) switches on a deal (Dec 18 2026, Niko) — crm_deals.terms jsonb:
//   { payment: bool, agreement: bool, recurring: bool, tax_rate: number | null }   (missing keys = on / no tax)
// Same rules as src/components/packages/PlanBuilder.tsx (termsOf) and src/lib/dealWon.ts.
//  - payment off  : nothing is charged; Pay & Sign shows the agreement only.
//  - agreement off: nothing to sign; Pay & Sign shows payment only. Paid = done.
//  - both off     : Pay & Sign is skipped; the deal is Won · no charge.
//  - recurring off: setup only — no monthly, commission or annual-renewal rows ever.
//  - tax_rate     : sales tax on top of every charge; nl_billing_schedule.amount is the total charged, tax_amount the tax.
//  - setup_wire   : (Dec 29 2026) the setup is paid by bank wire; off / missing = by card (every package).
//  - client_payment_choice : (Dec 29 2026) the client may turn Payment off themselves on Pay & Sign (3) (sign only).

export interface DealTerms { payment: boolean; agreement: boolean; recurring: boolean; tax_rate: number | null; setup_wire: boolean; client_payment_choice: boolean }

// deno-lint-ignore no-explicit-any
export function dealTerms(deal: any): DealTerms {
  const t = (deal && typeof deal.terms === "object" && deal.terms) || {};
  const rate = Number(t.tax_rate);
  return { payment: t.payment !== false, agreement: t.agreement !== false, recurring: t.recurring !== false, tax_rate: rate > 0 ? rate : null, setup_wire: t.setup_wire === true, client_payment_choice: t.client_payment_choice === true };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** A pre-tax amount → what's charged (amount incl. tax) and the tax part. */
export function withTax(base: number, rate: number | null): { amount: number; tax_amount: number } {
  const tax = rate && rate > 0 ? round2(base * rate / 100) : 0;
  return { amount: round2(base + tax), tax_amount: tax };
}

/** Won with no charge (server side): lead won; deal status won / closed_won / pay_sign_status no_charge. Never touches a paid deal. */
// deno-lint-ignore no-explicit-any
export async function markWonNoChargeServer(sb: any, dealId: string) {
  const { data: d } = await sb.from("crm_deals").select("paid_signed_at, pay_sign_status").eq("id", dealId).maybeSingle();
  if (!d || d.paid_signed_at || d.pay_sign_status === "paid_signed") return;
  const closeDate = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  await sb.from("crm_deals").update({ pay_sign_status: "no_charge", status: "won", pipeline_stage: "closed_won", close_date: closeDate }).eq("id", dealId);
  await sb.from("nl_bdr_leads").update({ pipeline_stage: "won" }).eq("crm_deal_id", dealId);
}
