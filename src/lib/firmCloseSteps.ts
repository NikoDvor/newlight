// The tailored sale (Dec 23 2026, Niko · Phase 3): each financial firm type closes with its own required records,
// and the firm's own pipeline steps sit inside Cold / Warm / Hot / Won so the belt and close rates still work.
// Pure; tested in src/test/firmCloseSteps.test.ts. The same step lists are checked by private.firm_close_missing
// (migration 0092) before a real firm's lead can be marked won — keep both in step.
import type { FirmTypeKey } from "@/lib/subAccountPlan";
import { recruiterCoreStage } from "@/lib/firmWorkspace";

export type Core = "cold" | "warm" | "hot" | "won";
export type Product = "medicare" | "annuity" | "candidate" | null;
export interface CloseStep { k: string; l: string; hint: string }
export interface CloseRecord { [k: string]: { at: string; by: string | null; note?: string | null } | undefined }

const S = (k: string, l: string, hint: string): CloseStep => ({ k, l, hint });
const CRS = S("crs_delivered", "Form CRS delivered", "Given before or at the first recommendation or agreement (SEC Form CRS).");
// Dec 31 2026 (research): NAIC Model #613 as each state adopts it — life insurance and annuity sales only (not Medicare plans).
const REPLACE = S("replacement_checked", "Replacement checked", "Asked if this replaces a policy or annuity they have. If yes: the state replacement notice signed at application and the sales material left with them (NAIC #613).");
const TRUSTED = S("trusted_contact", "Trusted contact asked", "Name and contact of a trusted person requested when the account opens (FINRA 4512).");

export const CLOSE_STEPS: Record<"ria" | "advisor" | "hybrid" | "insurance" | "recruiter", CloseStep[]> = {
  ria: [
    CRS,
    S("adv_delivered", "Form ADV 2A/2B delivered", "Brochure and brochure supplement given before or at signing."),
    S("agreement_signed", "Advisory agreement signed", "Signed investment advisory agreement stored in the Vault."),
    S("accounts_transferred", "Accounts transferred", "Custodian confirms the accounts moved or opened."),
  ],
  advisor: [
    CRS,
    S("regbi_record", "Reg BI recommendation recorded", "Why the recommendation is in the customer's best interest, with costs and alternatives considered."),
    TRUSTED,
    S("account_opened", "Account opened", "New account form approved by the broker-dealer."),
    S("funded", "Funded", "First deposit or transfer received."),
  ],
  hybrid: [
    CRS,
    S("capacity_disclosed", "Capacity disclosed", "Told in writing whether each recommendation is advisory or brokerage."),
    S("agreement_signed", "Advisory agreement signed", "For advisory accounts."),
    S("regbi_record", "Reg BI recommendation recorded", "For brokerage recommendations."),
    TRUSTED,
    S("account_opened", "Account opened", "New account approved."),
    S("funded", "Funded", "First deposit or transfer received."),
  ],
  insurance: [
    S("quote", "Quote given", "Illustration or quote shared with the client."),
    REPLACE,
    S("application", "Application signed", "Application submitted to the carrier."),
    S("underwriting", "Underwriting complete", "Carrier decision received."),
    S("issued", "Policy issued", "Policy number recorded."),
    S("delivered", "Policy delivered", "Delivery receipt signed; free-look period starts."),
  ],
  // Dec 30 2026 (Niko): a recruiter wins a hiring firm only with the signed fee agreement AND the first payment
  // (retainer, or the first invoice on a contingent search). Candidates (product "candidate") need neither.
  recruiter: [
    S("agreement_signed", "Fee agreement signed", "Attach the signed retained or contingent agreement."),
    S("payment_received", "First payment received", "Retainer or first invoice paid. Attach the wire confirmation or receipt."),
  ],
};
/** Extra records for regulated products (CMS for Medicare, NAIC #275 for annuities). */
export const PRODUCT_STEPS: Record<"medicare" | "annuity", CloseStep[]> = {
  medicare: [
    S("soa_signed", "Scope of Appointment signed", "Signed before the sales meeting (no waiting period from Oct 1 2026); kept 6 years (CMS)."),
    S("tpmo_disclaimer", "TPMO disclaimer given", "Said out loud before discussing any plan benefits (CMS, from Oct 1 2026)."),
  ],
  annuity: [S("best_interest_record", "Best-interest record", "Consumer profile, why this annuity, and the disclosures given (NAIC #275).")],
};

const financial = (t?: string | null): t is keyof typeof CLOSE_STEPS => !!t && t in CLOSE_STEPS;

/** Every record this sale needs before it can be marked won. Agencies have none; recruiters need agreement + payment for firms. */
export function closeSteps(firmType: string | null | undefined, product: Product = null): CloseStep[] {
  if (!financial(firmType)) return [];
  if (firmType === "recruiter") return product === "candidate" ? [] : CLOSE_STEPS.recruiter;
  const extra = firmType === "insurance" || firmType === "hybrid" ? (product === "medicare" || product === "annuity" ? PRODUCT_STEPS[product] : []) : product === "annuity" ? PRODUCT_STEPS.annuity : [];
  // Replacement: Insurance always (except Medicare plans); Advisor and Hybrid when the sale is an annuity.
  const base = CLOSE_STEPS[firmType].filter((x) => !(x.k === REPLACE.k && product === "medicare"));
  const repl = firmType !== "insurance" && product === "annuity" ? [REPLACE] : [];
  return [...extra, ...repl, ...base];
}
export function closeMissing(firmType: string | null | undefined, rec: CloseRecord | null | undefined, product: Product = null): CloseStep[] {
  return closeSteps(firmType, product).filter((s) => !rec?.[s.k]?.at);
}
export const canMarkWon = (firmType: string | null | undefined, rec: CloseRecord | null | undefined, product: Product = null) =>
  closeMissing(firmType, rec, product).length === 0;

/** Tick or untick one record, keeping who and when. */
export function tickStep(rec: CloseRecord | null | undefined, k: string, on: boolean, by: string | null, at = new Date().toISOString(), note?: string | null): CloseRecord {
  const next: CloseRecord = { ...(rec || {}) };
  if (on) next[k] = { at, by, note: note ?? next[k]?.note ?? null }; else delete next[k];
  return next;
}

/** Which of Cold / Warm / Hot / Won a firm's own step sits in. First step cold, second warm, last won, the rest hot. */
export function firmCoreStage(firmType: string | null | undefined, stages: string[], step: string | null | undefined): Core {
  if (firmType === "recruiter") return recruiterCoreStage(step);
  const i = stages.findIndex((s) => s.trim().toLowerCase() === String(step || "").trim().toLowerCase());
  if (i < 0) return "cold";
  if (i === stages.length - 1) return "won";
  if (i === 0) return "cold";
  if (i === 1) return "warm";
  return "hot";
}
/** The firm's step shown for a lead whose own step isn't set yet: the first step inside its core stage. */
export function stepForCore(firmType: string | null | undefined, stages: string[], core: string | null | undefined): string | null {
  if (core === "won") return stages[stages.length - 1] || null;
  return stages.find((s) => firmCoreStage(firmType, stages, s) === core) || stages[0] || null;
}

/** What a won sale is worth, in the firm's terms. */
export const VALUE_LABEL: Record<FirmTypeKey, string> = {
  ria: "AUM", advisor: "Assets", hybrid: "Assets", insurance: "Annual premium", recruiter: "Placement fee", agency: "Contract value",
};
