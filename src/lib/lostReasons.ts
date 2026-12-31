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

const NL_OBJECTIONS: Record<string, string> = Object.fromEntries(MEETING_OBJECTIONS.map((o) => [o.key, shortObjection(o.label)]));

/** The lost reasons to offer for this account and lead side (key → label, in display order). */
export function lostReasonsFor(firmType: string | null | undefined, side: LeadSide | null | undefined): Record<string, string> {
  if (firmType === "recruiter") return side === "candidate" ? RECRUITER_CANDIDATE_LOST : RECRUITER_FIRM_LOST;
  return LOST_REASONS as unknown as Record<string, string>;
}

/** The objections to offer for this account and lead side (key → label). */
export function objectionsFor(firmType: string | null | undefined, side: LeadSide | null | undefined): Record<string, string> {
  if (firmType === "recruiter") return side === "candidate" ? RECRUITER_CANDIDATE_OBJECTIONS : RECRUITER_FIRM_OBJECTIONS;
  return NL_OBJECTIONS;
}

const ALL_REASONS: Record<string, string> = { ...(LOST_REASONS as unknown as Record<string, string>), ...RECRUITER_FIRM_LOST, ...RECRUITER_CANDIDATE_LOST };
const ALL_OBJECTIONS: Record<string, string> = { ...NL_OBJECTIONS, ...RECRUITER_FIRM_OBJECTIONS, ...RECRUITER_CANDIDATE_OBJECTIONS };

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
