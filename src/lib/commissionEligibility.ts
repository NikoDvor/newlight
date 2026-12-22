/**
 * Commission pricing (Dec 18 2026, Niko — final):
 *  - Offered to RIAs and hybrid firms only, in every state, by firm type alone (hybrid = advisory fees only).
 *    Dec 22 2026 (Niko): and recruiters, on placement fees, with no promoter papers (needsPromoterDocs).
 *    Advisors at broker-dealers and insurance firms are always flat-fee (FINRA Rule 2040 / insurance producer licensing).
 *  - No licensing gate and no state or territory logic.
 *  - One switch, "Attorney paperwork" (Packages & Pricing → Commission setup): when ON, every commission client's Pay & Sign
 *    also carries the attorney's Promoter Agreement and Promoter Disclosure (signed with the service agreement, emailed,
 *    kept in the Legal Vault). When OFF, the regular service agreement only.
 * Stored as JSON in nl_contractor_settings (key "commission_setup"): admins write, signed-in users read. The edge
 * functions close-prep-submit / update-deal-terms read the same key (supabase/functions/_shared/promoterDocs.ts).
 */
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export interface CommissionSetup {
  paperwork_on: boolean;
  attorney_name: string;
  attorney_approved_on: string;
  agreement_text: string;
  disclosure_text: string;
}
export const SETUP_KEY = "commission_setup";
// Dec 22 2026 (Niko): recruiters too — a share of the placement fees from hires NewLight brings in. No promoter papers for them.
export const COMMISSION_FIRM_TYPES: FirmTypeKey[] = ["ria", "hybrid", "recruiter"];

export const emptySetup = (): CommissionSetup => ({ paperwork_on: false, attorney_name: "", attorney_approved_on: "", agreement_text: "", disclosure_text: "" });

export function parseSetup(raw: string | null | undefined): CommissionSetup {
  try {
    const v = JSON.parse(raw || "");
    return {
      paperwork_on: !!v?.paperwork_on, attorney_name: String(v?.attorney_name ?? ""), attorney_approved_on: String(v?.attorney_approved_on ?? ""),
      agreement_text: String(v?.agreement_text ?? ""), disclosure_text: String(v?.disclosure_text ?? ""),
    };
  } catch { return emptySetup(); }
}

/** The SEC promoter papers (Schedule P / D) are for investment advisers only, never recruiters. Same rule as _shared/promoterDocs.ts. */
export const needsPromoterDocs = (firmTypeOrNiche: string | null | undefined) => !/recruit|staffing|search firm/i.test(String(firmTypeOrNiche || ""));

/** The switch can only be on when both documents have text. */
export const paperworkReady = (s: CommissionSetup) => s.agreement_text.trim().length >= 40 && s.disclosure_text.trim().length >= 40;
export const paperworkActive = (s: CommissionSetup) => s.paperwork_on && paperworkReady(s);

export const FIRM_TYPE_LABEL: Record<string, string> = { ria: "RIA", hybrid: "Hybrid (RIA + broker-dealer)", advisor: "Advisor at a broker-dealer", insurance: "Insurance", recruiter: "Recruiter", agency: "Agency" };

/** Can this firm be offered commission? Firm type only. `reason` says why not (shown on the locked option). */
export function commissionEligibility(firmType: string | null | undefined): { ok: boolean; reason: string; note?: string } {
  if (!firmType) return { ok: false, reason: "Pick the firm type first — commission is for RIAs, hybrid firms and recruiters only." };
  if (!COMMISSION_FIRM_TYPES.includes(firmType as FirmTypeKey)) {
    return { ok: false, reason: firmType === "insurance"
      ? "Insurance firms are flat-fee: commission on insurance sales needs an insurance producer license."
      : firmType === "advisor" ? "Advisors at a broker-dealer are flat-fee: FINRA Rule 2040 bars sharing their commissions."
      : "Commission is for RIAs, hybrid firms and recruiters only." };
  }
  return { ok: true, reason: "", note: firmType === "hybrid" ? "Hybrid: commission is on their advisory fees only — never brokerage commissions."
    : firmType === "recruiter" ? "Recruiter: commission is a share of the placement fees from hires NewLight's channels bring in. No Promoter Agreement (that's only for investment advisers)." : undefined };
}
