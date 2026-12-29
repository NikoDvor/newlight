// Compliance center completion (Dec 23 2026, Niko · Phase 5). Pure; tested in src/test/endorsementRules.test.ts.
// SEC Marketing Rule (206(4)-1) and the Dec 16 2025 risk alert: testimonials and endorsements need clear and
// prominent disclosures (client or not, paid or not, conflicts), a written agreement for paid promoters over the
// de minimis, and the adviser's oversight; third-party ratings need the date, period, provider and that the
// questionnaire wasn't designed to produce a set result. private.firm_endorsement_missing (migration 0093) checks
// the same keys before a review/testimonial item can be approved.

export interface CheckItem { k: string; l: string }
export const TESTIMONIAL_ITEMS: CheckItem[] = [
  { k: "client_status", l: "Says whether each person is a current client or not" },
  { k: "compensation", l: "Says whether they were paid or given anything (and how much, if more than nominal)" },
  { k: "conflicts", l: "Describes any material conflicts of interest from the relationship" },
  { k: "written_agreement", l: "Paid promoters have a written agreement on file (or compensation is under the de minimis)" },
  { k: "not_cherry_picked", l: "Not selected to give a misleading picture of client experience" },
];
export const RATING_ITEMS: CheckItem[] = [
  { k: "rating_date", l: "Shows the date the rating was given and the period it covers" },
  { k: "rating_provider", l: "Names the third party that made the rating" },
  { k: "rating_paid", l: "Says if anything was paid to get or use the rating" },
  { k: "rating_fair", l: "The questionnaire wasn't built to produce a set result (reviewed it)" },
];

const RATING_WORDS = /\b(rated|rating|ranked|ranking|award|best of|top \d+|five[- ]star|5[- ]star|forbes|barron'?s|financial times)\b/i;
// Dec 28 2026 (scan): "review" alone matched every "annual review" / "portfolio review" post and "says/said" matched
// ordinary sentences, forcing the testimonial checklist on plain posts. Now only review-as-praise wording counts
// (our/client/Google/online reviews, left us a review…), plus quoted praise. Mirrors private.firm_endorsement_missing.
const TESTIMONIAL_WORDS = /\b(testimonials?|endorse\w*|client (story|stories|reviews?)|google reviews?|(our|their|client|customer|online|yelp|facebook|5[- ]star|five[- ]star) reviews?|left (us )?a review|reviews? (from|on) (google|yelp|facebook)|recommend(s|ed)? (us|him|her|them))\b|["“][^"”]{15,}["”]/i;

/** Which checklists an approval item needs: by kind ("review") or by what the wording says. */
export function endorsementNeeds(kind: string | null | undefined, content: string | null | undefined): { testimonial: boolean; rating: boolean } {
  const c = String(content || "");
  const rating = RATING_WORDS.test(c);
  const testimonial = kind === "review" || TESTIMONIAL_WORDS.test(c);
  return { testimonial: testimonial && !(kind !== "review" && rating && !/testimonial|review|endorse/i.test(c)), rating };
}
export function endorsementItems(kind: string | null | undefined, content: string | null | undefined): CheckItem[] {
  const n = endorsementNeeds(kind, content);
  return [...(n.testimonial ? TESTIMONIAL_ITEMS : []), ...(n.rating ? RATING_ITEMS : [])];
}
export function endorsementMissing(kind: string | null | undefined, content: string | null | undefined, check: Record<string, boolean> | null | undefined): CheckItem[] {
  return endorsementItems(kind, content).filter((i) => !check?.[i.k]);
}

/** Library items need a fresh look: a year after approval by default, or on the date set. */
export function reReviewDue(item: { approved_at?: string | null; next_review_at?: string | null }, today = new Date()): boolean {
  const base = item.next_review_at ? new Date(item.next_review_at + "T00:00:00Z") : item.approved_at ? new Date(new Date(item.approved_at).getTime() + 365 * 86400000) : null;
  return !!base && base.getTime() <= today.getTime();
}

/** The firm's public SEC pages from its CRD number (Investment Adviser Public Disclosure). */
export function secLinks(crd: string | null | undefined): { adv: string; crs: string } | null {
  const n = String(crd || "").replace(/\D/g, "");
  if (!n || n.length > 8) return null;
  return { adv: `https://adviserinfo.sec.gov/firm/summary/${n}`, crs: `https://reports.adviserinfo.sec.gov/crs/crs_${n}.pdf` };
}

/** Annual sign-offs every firm user completes each year, by firm type. */
export function annualSignOffs(firmType: string | null | undefined): string[] {
  const base = ["The firm's written policies and code of ethics", "Cybersecurity and protecting customer information (Reg S-P)"];
  if (firmType === "ria") return ["SEC Marketing Rule (ads, testimonials, performance)", ...base];
  if (firmType === "advisor") return ["FINRA 2210 communications", "Regulation Best Interest", ...base];
  if (firmType === "hybrid") return ["SEC Marketing Rule (ads, testimonials, performance)", "FINRA 2210 communications", "Regulation Best Interest", ...base];
  if (firmType === "insurance") return ["Annuity best-interest standard (NAIC #275)", "Medicare marketing rules (CMS), if you sell Medicare", ...base];
  return base;
}
export const signOffDone = (doneAt: string | null | undefined, today = new Date()) =>
  !!doneAt && new Date(doneAt).getUTCFullYear() === today.getUTCFullYear();
