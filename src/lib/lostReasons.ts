// Dec 31 2026 (Niko): lost reasons and objections in each firm's own words. NewLight's own list (LOST_REASONS,
// MEETING_OBJECTIONS) is about selling marketing; a recruiter loses hiring firms and candidates for different reasons.
// Keys are stored on bdr_meeting_outcomes.primary_lost_reason / lost_reasons and nl_bdr_objections.objection_category,
// so the label helpers below must know every key (stats show the label, never the raw key).
import { LOST_REASONS } from "@/lib/meetingOutcomes";
import { MEETING_OBJECTIONS, shortObjection } from "@/lib/objections";

export type LeadSide = "firm" | "candidate";

export const RECRUITER_FIRM_LOST: Record<string, string> = {
  filled_internally: "Filled the seat themselves",
  other_recruiter: "Hired through another recruiter",
  fee_too_high: "Fee too high",
  role_on_hold: "Role put on hold / no budget",
  not_hiring: "Not hiring after all",
  hire_in_house: "Only hires in-house",
  candidates_not_fit: "Didn't like the candidates",
  terms: "Couldn't agree on terms (retained, contingent, guarantee)",
  process_stalled: "Their hiring process stalled",
  went_silent: "Went silent",
  other: "Other",
};

export const RECRUITER_CANDIDATE_LOST: Record<string, string> = {
  decided_to_stay: "Decided to stay",
  counter_offer: "Took a counter-offer",
  moved_without_us: "Moved on their own or with another recruiter",
  book_wont_move: "Book won't move (non-solicit, protocol)",
  pay_not_enough: "Pay or deal not enough",
  no_firm_fit: "No firm fit yet",
  bad_timing: "Bad timing",
  disclosure_issue: "Disclosure or compliance issue",
  went_silent: "Went silent",
  other: "Other",
};

export const RECRUITER_FIRM_OBJECTIONS: Record<string, string> = {
  r_fee: "Fee too high",
  r_has_recruiter: "Already use a recruiter",
  r_in_house: "We hire in-house",
  r_not_hiring: "Not hiring right now",
  r_send_profiles: "Send profiles first",
  r_partners: "Need to talk to partners",
  r_bad_experience: "Bad experience with recruiters",
  r_timing: "Bad timing",
};

export const RECRUITER_CANDIDATE_OBJECTIONS: Record<string, string> = {
  r_happy: "Happy where I am",
  r_book: "Worried my book won't follow",
  r_noncompete: "Non-solicit or non-compete",
  r_pay: "Pay or deal",
  r_confidential: "Worried about confidentiality",
  r_timing_c: "Timing",
  r_location: "Family or location",
};


// Dec 31 2026 (Niko, readiness): RIA, Advisor, Hybrid and Insurance accounts lose households and policyholders, not
// marketing clients. Same idea as the recruiter lists: their own keys (f_…), shared went_silent/other.
export const FIRM_CLIENT_LOST: Record<string, string> = {
  f_staying: "Staying with their current advisor",
  f_fees: "Fees too high",
  f_not_ready: "Not ready to move money yet",
  f_too_small: "Too small for our minimums",
  f_spouse_no: "Spouse or partner said no",
  f_trust: "Didn't trust the plan yet",
  f_risk: "Worried about market risk",
  f_chose_other: "Chose another firm",
  f_diy: "Wants to do it themselves",
  f_timing: "Bad timing",
  went_silent: "Went silent",
  other: "Other",
};
export const INSURANCE_LOST: Record<string, string> = {
  i_premium: "Premium too high",
  i_has_coverage: "Already has coverage",
  i_other_carrier: "Went with another agent or carrier",
  i_declined: "Didn't qualify / declined by carrier",
  i_spouse_no: "Spouse or partner said no",
  i_not_needed: "Doesn't think they need it",
  i_health_exam: "Didn't want the medical exam",
  i_timing: "Bad timing",
  went_silent: "Went silent",
  other: "Other",
};
export const FIRM_CLIENT_OBJECTIONS: Record<string, string> = {
  f_o_advisor: "I already have an advisor",
  f_o_fees: "What do you charge? Too much",
  f_o_diy: "I can do this myself",
  f_o_market: "Waiting for the market",
  f_o_spouse: "Need to talk to my spouse",
  f_o_trust: "How do I know I can trust you?",
  f_o_small: "I don't have enough to invest",
  f_o_timing: "Not the right time",
};
export const INSURANCE_OBJECTIONS: Record<string, string> = {
  i_o_price: "It's too expensive",
  i_o_have: "I already have coverage through work",
  i_o_need: "I don't need it right now",
  i_o_think: "I need to think about it",
  i_o_spouse: "Need to talk to my spouse",
  i_o_exam: "I don't want a medical exam",
  i_o_shop: "I want to shop around",
};
const financial = (ft: string | null | undefined) => ft === "ria" || ft === "advisor" || ft === "hybrid" || ft === "insurance";

const NL_OBJECTIONS: Record<string, string> = Object.fromEntries(MEETING_OBJECTIONS.map((o) => [o.key, shortObjection(o.label)]));

/** The lost reasons to offer for this account and lead side (key → label, in display order). */
export function lostReasonsFor(firmType: string | null | undefined, side: LeadSide | null | undefined): Record<string, string> {
  if (firmType === "recruiter") return side === "candidate" ? RECRUITER_CANDIDATE_LOST : RECRUITER_FIRM_LOST;
  if (firmType === "insurance") return INSURANCE_LOST;
  if (financial(firmType)) return FIRM_CLIENT_LOST;
  return LOST_REASONS as unknown as Record<string, string>;
}

/** The objections to offer for this account and lead side (key → label). */
export function objectionsFor(firmType: string | null | undefined, side: LeadSide | null | undefined): Record<string, string> {
  if (firmType === "recruiter") return side === "candidate" ? RECRUITER_CANDIDATE_OBJECTIONS : RECRUITER_FIRM_OBJECTIONS;
  if (firmType === "insurance") return INSURANCE_OBJECTIONS;
  if (financial(firmType)) return FIRM_CLIENT_OBJECTIONS;
  return NL_OBJECTIONS;
}

const ALL_REASONS: Record<string, string> = { ...(LOST_REASONS as unknown as Record<string, string>), ...RECRUITER_FIRM_LOST, ...RECRUITER_CANDIDATE_LOST, ...FIRM_CLIENT_LOST, ...INSURANCE_LOST };
const ALL_OBJECTIONS: Record<string, string> = { ...NL_OBJECTIONS, ...RECRUITER_FIRM_OBJECTIONS, ...RECRUITER_CANDIDATE_OBJECTIONS, ...FIRM_CLIENT_OBJECTIONS, ...INSURANCE_OBJECTIONS };

/** Label for any stored lost-reason key (falls back to the key with underscores as spaces). */
export const lostReasonLabel = (k: string | null | undefined) => (k ? ALL_REASONS[k] || k.replace(/_/g, " ") : "");
/** Label for any stored objection key. */
export const objectionLabel = (k: string | null | undefined) => (k ? ALL_OBJECTIONS[k] || k.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) : "");

/** A lead's side for a recruiter: candidates vs hiring firms (signal_lane 'candidate'). */
export const sideOfLane = (lane: string | null | undefined): LeadSide => (lane === "candidate" ? "candidate" : "firm");

/**
 * Meetings a lead had, for the lost-lead form: what counts, how it's named, and the stage the loss is filed at.
 * Cancelled and rescheduled copies don't count (same rule as conversion.ts); dialer-only rows aren't meetings.
 */
export interface LeadMeeting { id: string; meeting_kind: string | null; attempt_number: number | null; meeting_sequence?: number | null; followup_number?: number | null; starts_at: string; attendance: string | null; source?: string | null; title?: string | null }
export function meetingTally(ms: LeadMeeting[], now = new Date()) {
  const real = ms.filter((m) => m.meeting_kind && (m.source || "") !== "dialer");
  const counted = real.filter((m) => !["cancelled", "rescheduled"].includes(m.attendance || ""));
  const past = counted.filter((m) => new Date(m.starts_at) <= now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return {
    total: counted.length,
    held: past.filter((m) => m.attendance === "attended" || m.attendance === "pending" || !m.attendance).length,
    noShows: real.filter((m) => m.attendance === "no_show").length,
    rescheduled: real.filter((m) => m.attendance === "rescheduled").length,
    upcoming: counted.filter((m) => new Date(m.starts_at) > now).length,
    past,
  };
}

/** Name of a meeting step in the firm's words (recruiter: Intro call / Follow-up meeting). */
export function meetingStepName(kind: string | null | undefined, n: number, firmType?: string | null): string {
  if (firmType === "recruiter") return `${kind === "closing" ? "Follow-up meeting" : "Intro call"} #${n}`;
  const base: Record<string, string> = { discovery: "First meeting", closing: "Second meeting", onboarding: "Onboarding", check_in: "Check-in" };
  return `${base[kind || ""] || "Meeting"} #${n}`;
}
