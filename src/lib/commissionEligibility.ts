/**
 * Who can be offered commission pricing (Dec 18 2026, Niko):
 *  - Firm types: RIA and hybrid only. Hybrid = commission on ADVISORY fees only. Advisors at broker-dealers ("advisor")
 *    and insurance firms are always flat-fee (FINRA Rule 2040 / state insurance producer licensing).
 *  - NewLight switches it on with the paperwork switches in Packages & Pricing → Commission setup (Series 65, attorney
 *    approval, promoter agreement, promoter disclosure, bad-actor check). Until all are on, commission shows locked.
 *  - No state or territory logic in the app (Niko): state rules are taught in the training guide
 *    (Our Offer → "Growth after 90 days — retainer or commission").
 * Stored as JSON in nl_contractor_settings (key "commission_setup"): admins write, signed-in users read.
 */
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export interface CommissionSetup {
  series65_done: boolean;
  attorney_done: boolean;
  agreement_done: boolean;
  disclosure_done: boolean;
  bad_actor_done: boolean;
  /** Optional details under each switch. */
  series65_holder: string;
  series65_passed_on: string;
  attorney_name: string;
  attorney_approved_on: string;
  disclosure_text: string;
}
export const SETUP_KEY = "commission_setup";
export const COMMISSION_FIRM_TYPES: FirmTypeKey[] = ["ria", "hybrid"];

export const emptySetup = (): CommissionSetup => ({
  series65_done: false, attorney_done: false, agreement_done: false, disclosure_done: false, bad_actor_done: false,
  series65_holder: "", series65_passed_on: "", attorney_name: "", attorney_approved_on: "", disclosure_text: "",
});

export function parseSetup(raw: string | null | undefined): CommissionSetup {
  try {
    const v = JSON.parse(raw || "");
    const e = emptySetup();
    return {
      series65_done: !!v?.series65_done, attorney_done: !!v?.attorney_done, agreement_done: !!v?.agreement_done, disclosure_done: !!v?.disclosure_done, bad_actor_done: !!v?.bad_actor_done,
      series65_holder: String(v?.series65_holder ?? e.series65_holder), series65_passed_on: String(v?.series65_passed_on ?? ""),
      attorney_name: String(v?.attorney_name ?? ""), attorney_approved_on: String(v?.attorney_approved_on ?? ""), disclosure_text: String(v?.disclosure_text ?? ""),
    };
  } catch { return emptySetup(); }
}

/** The paperwork switches — all must be on before commission can be offered. */
export type SetupSwitch = "series65_done" | "attorney_done" | "agreement_done" | "disclosure_done" | "bad_actor_done";
export const SETUP_SWITCHES: { key: SetupSwitch; label: string; hint: string }[] = [
  { key: "series65_done", label: "Series 65 passed", hint: "Someone at NewLight holds the Series 65 (and is registered where a state requires it)." },
  { key: "attorney_done", label: "Attorney approved the commission terms", hint: "A securities attorney reviewed our commission pricing and promoter arrangement." },
  { key: "agreement_done", label: "Promoter agreement ready", hint: "The written agreement the SEC Marketing Rule requires — the commission and promoter terms in our service agreement, in the attorney's wording." },
  { key: "disclosure_done", label: "Promoter disclosure ready", hint: "What a commission client's prospects are told: NewLight is paid by the firm, isn't a client of the firm, and the conflict that creates." },
  { key: "bad_actor_done", label: "Bad-actor check done", hint: "No one at NewLight is disqualified (certain SEC orders or convictions). Re-check once a year." },
];
export function setupChecklist(s: CommissionSetup) {
  return SETUP_SWITCHES.map((x) => ({ ...x, done: !!s[x.key] }));
}
export const setupReady = (s: CommissionSetup) => setupChecklist(s).every((c) => c.done);

export const FIRM_TYPE_LABEL: Record<string, string> = { ria: "RIA", hybrid: "Hybrid (RIA + broker-dealer)", advisor: "Advisor at a broker-dealer", insurance: "Insurance", agency: "Agency" };

/** Can this firm be offered commission? `reason` says why not (shown on the locked option). */
export function commissionEligibility(firmType: string | null | undefined, s: CommissionSetup): { ok: boolean; reason: string; note?: string } {
  if (!firmType) return { ok: false, reason: "Pick the firm type first — commission is for RIAs and hybrid firms only." };
  if (!COMMISSION_FIRM_TYPES.includes(firmType as FirmTypeKey)) {
    return { ok: false, reason: firmType === "insurance"
      ? "Insurance firms are flat-fee: commission on insurance sales needs an insurance producer license."
      : firmType === "advisor" ? "Advisors at a broker-dealer are flat-fee: FINRA Rule 2040 bars sharing their commissions." : "Commission is for RIAs and hybrid firms only." };
  }
  if (!setupReady(s)) return { ok: false, reason: "Commission isn't switched on yet — the commission paperwork isn't all done (Packages & Pricing → Commission setup)." };
  return { ok: true, reason: "", note: firmType === "hybrid" ? "Hybrid: commission is on their advisory fees only — never brokerage commissions." : undefined };
}
