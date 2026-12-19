/**
 * Who can be offered commission pricing (Dec 18 2026, Niko + compliance research):
 *  - Firm types: RIA and hybrid only. Hybrid = commission on ADVISORY fees only. Advisors at broker-dealers ("advisor")
 *    and insurance firms get flat pricing (FINRA Rule 2040 / state insurance producer-licensing rules).
 *  - NewLight must be set up first: someone holds the Series 65, an attorney approved the commission / promoter terms,
 *    and the promoter disclosure text is written. Until then commission shows locked everywhere.
 *  - States: the attorney's state survey marks each state. "not_allowed" blocks commission for firms there;
 *    "licensed" needs a licensed person registered in that state; "open" needs nothing more; "unknown" counts as "licensed".
 * Stored as JSON in nl_contractor_settings (key "commission_setup"): admins write, staff read.
 */
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export type StateRule = "open" | "licensed" | "not_allowed" | "unknown";
export interface LicensedPerson { name: string; series65_passed_on: string; registered_states: string[] }
export interface CommissionSetup {
  licensed: LicensedPerson[];
  attorney_name: string;
  attorney_approved_on: string;
  disclosure_text: string;
  states: Record<string, StateRule>;
}
export const SETUP_KEY = "commission_setup";
export const COMMISSION_FIRM_TYPES: FirmTypeKey[] = ["ria", "hybrid"];

export const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];

export const emptySetup = (): CommissionSetup => ({ licensed: [], attorney_name: "", attorney_approved_on: "", disclosure_text: "", states: {} });

export function parseSetup(raw: string | null | undefined): CommissionSetup {
  try { const v = JSON.parse(raw || ""); return { ...emptySetup(), ...v, licensed: Array.isArray(v?.licensed) ? v.licensed : [], states: v?.states || {} }; }
  catch { return emptySetup(); }
}

/** The NewLight-side checklist. */
export function setupChecklist(s: CommissionSetup) {
  return [
    { key: "series65", label: "Someone at NewLight passed the Series 65", done: s.licensed.some((p) => !!p.series65_passed_on && !!p.name.trim()) },
    { key: "attorney", label: "A securities attorney approved the commission / promoter terms", done: !!s.attorney_name.trim() && !!s.attorney_approved_on },
    { key: "disclosure", label: "Promoter disclosure written (what prospects are told: we're paid, not a client, the conflict)", done: s.disclosure_text.trim().length >= 40 },
    { key: "states", label: "Attorney's state survey entered (at least one state marked)", done: Object.values(s.states).some((r) => r && r !== "unknown") },
  ];
}
export const setupReady = (s: CommissionSetup) => setupChecklist(s).every((c) => c.done);

export const stateRule = (s: CommissionSetup, st?: string | null): StateRule => (st ? s.states[st.toUpperCase()] || "unknown" : "unknown");
export const licensedIn = (s: CommissionSetup, st: string) => s.licensed.filter((p) => p.series65_passed_on && p.registered_states.map((x) => x.toUpperCase()).includes(st.toUpperCase()));

export const FIRM_TYPE_LABEL: Record<string, string> = { ria: "RIA", hybrid: "Hybrid (RIA + broker-dealer)", advisor: "Advisor at a broker-dealer", insurance: "Insurance", agency: "Agency" };

/** Can this firm be offered commission? `reason` says why not (shown on the locked option). */
export function commissionEligibility(firmType: string | null | undefined, firmState: string | null | undefined, s: CommissionSetup): { ok: boolean; reason: string; note?: string } {
  if (!firmType) return { ok: false, reason: "Pick the firm type first — commission is for RIAs and hybrid firms only." };
  if (!COMMISSION_FIRM_TYPES.includes(firmType as FirmTypeKey)) {
    return { ok: false, reason: firmType === "insurance"
      ? "Insurance firms are flat-fee: commission on insurance sales needs an insurance producer license."
      : firmType === "advisor" ? "Advisors at a broker-dealer are flat-fee: FINRA Rule 2040 bars sharing their commissions." : "Commission is for RIAs and hybrid firms only." };
  }
  if (!setupReady(s)) return { ok: false, reason: "Commission isn't set up yet — finish Commission setup (Series 65, attorney approval, disclosure, state survey)." };
  const st = (firmState || "").trim().toUpperCase();
  if (!st) return { ok: false, reason: "Add the firm's state — commission depends on the state's rules." };
  const rule = stateRule(s, st);
  if (rule === "not_allowed") return { ok: false, reason: `Commission isn't allowed for firms in ${st} (attorney's state survey).` };
  if ((rule === "licensed" || rule === "unknown") && !licensedIn(s, st).length) {
    return { ok: false, reason: rule === "unknown" ? `${st} isn't in the state survey yet — mark it, or register a licensed person there.` : `${st} needs a licensed person registered there — none is yet.` };
  }
  return { ok: true, reason: "", note: firmType === "hybrid" ? "Hybrid: commission is on their advisory fees only — never brokerage commissions." : undefined };
}
