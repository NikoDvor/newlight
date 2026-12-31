// Shared BDR outcome definitions used by the Dialer.
// Each outcome is its own distinct value. objection === null skips the 50-hit unlock tracker.
export type OutcomeCategory = "no_contact" | "positive" | "objection" | "closed";

export const OUTCOMES: { label: string; objection: string | null; category: OutcomeCategory }[] = [
  { label: "Won", objection: null, category: "closed" },
  { label: "Lost", objection: null, category: "closed" },
  { label: "Said They Would Reach Out", objection: "We Will Reach Out", category: "positive" },
  { label: "Didn't Answer", objection: null, category: "no_contact" },
  { label: "Left a Voicemail", objection: null, category: "no_contact" }, // Dec 18 2026 (Niko)
  { label: "Gatekeeper", objection: "Gatekeeper", category: "no_contact" },
  { label: "Didn't Get Past Gatekeeper", objection: null, category: "no_contact" },
  { label: "Not Interested", objection: "Not Interested", category: "objection" },
  { label: "Don't See the Value", objection: "Don't See the Value", category: "objection" },
  { label: "Need to Think", objection: "Need to Think", category: "objection" },
  { label: "Need to Talk to Someone", objection: "Need to Talk to Someone", category: "objection" },
  { label: "Too Expensive", objection: "Too Expensive", category: "objection" },
  { label: "What's Your Pricing", objection: "What's Your Pricing", category: "objection" },
  { label: "Bad Experience", objection: "Bad Experience", category: "objection" },
  { label: "Already Have Someone", objection: "Already Have Someone", category: "objection" },
  { label: "In-House Team", objection: "In-House Team", category: "objection" },
  { label: "Stacked Objections", objection: "Stacked Objections", category: "objection" },
  { label: "Schedule Callback", objection: null, category: "positive" },
];

/**
 * Recruiter accounts (Dec 23 2026, Niko): their dialer calls hiring firms, so the outcomes are recruiting ones.
 * Labels shared with NewLight's list keep the same text, so call stats, connects and callbacks count the same way.
 */
export const RECRUITER_OUTCOMES: { label: string; objection: string | null; category: OutcomeCategory }[] = [
  { label: "Won", objection: null, category: "closed" },
  { label: "Lost", objection: null, category: "closed" },
  { label: "Hiring Now", objection: null, category: "positive" },
  { label: "Hiring in 3-6 Months", objection: null, category: "positive" },
  { label: "Send Me Profiles", objection: null, category: "positive" },
  { label: "Schedule Callback", objection: null, category: "positive" },
  { label: "Didn't Answer", objection: null, category: "no_contact" },
  { label: "Left a Voicemail", objection: null, category: "no_contact" },
  { label: "Gatekeeper", objection: "Gatekeeper", category: "no_contact" },
  { label: "Didn't Get Past Gatekeeper", objection: null, category: "no_contact" },
  { label: "Not Hiring", objection: "Not Hiring", category: "objection" },
  { label: "Already Use a Recruiter", objection: "Already Use a Recruiter", category: "objection" },
  { label: "Hire In-House", objection: "Hire In-House", category: "objection" },
  { label: "Fee Too High", objection: "Fee Too High", category: "objection" },
  { label: "Need to Think", objection: "Need to Think", category: "objection" },
  { label: "Need to Talk to Someone", objection: "Need to Talk to Someone", category: "objection" },
  { label: "Not Interested", objection: "Not Interested", category: "objection" },
];

/** Dec 23 2026 (Mike meeting): recruiter calls to ADVISORS (the candidate list) — a different conversation from a
 *  hiring firm. Shared labels keep NewLight's text so call stats count the same way. */
export const RECRUITER_CANDIDATE_OUTCOMES: { label: string; objection: string | null; category: OutcomeCategory }[] = [
  { label: "Won", objection: null, category: "closed" },
  { label: "Lost", objection: null, category: "closed" },
  { label: "Open to a Move", objection: null, category: "positive" },
  { label: "Send Me Roles", objection: null, category: "positive" },
  { label: "Schedule Callback", objection: null, category: "positive" },
  { label: "Referred Someone", objection: null, category: "positive" },
  { label: "Didn't Answer", objection: null, category: "no_contact" },
  { label: "Left a Voicemail", objection: null, category: "no_contact" },
  { label: "Wrong Number", objection: null, category: "no_contact" },
  { label: "Not Now", objection: "Not Now", category: "objection" },
  { label: "Happy Where I Am", objection: "Happy Where I Am", category: "objection" },
  { label: "Need to Think", objection: "Need to Think", category: "objection" },
  { label: "Not Interested", objection: "Not Interested", category: "objection" },
];
/** Which outcome list a lead gets: candidates on a recruiter account get the candidate list. */
export function outcomesForLead(firmType: string | null | undefined, lead: { signal_lane?: string | null; signal_list?: string | null }) {
  if (firmType === "recruiter" && (lead.signal_lane === "candidate" || lead.signal_list === "candidate")) return withCustom(RECRUITER_CANDIDATE_OUTCOMES, custom?.candidate);
  return outcomesFor(firmType);
}

/** The dialer's outcome list for an account: recruiters get recruiting outcomes, everyone else NewLight's. */
/** Dec 23 2026 (Niko): financial firms (RIA, BD advisor, hybrid, insurance) call PEOPLE and households, not businesses
 *  buying NewLight — so their Dialer gets a person-mode list (claude/research-3-dialer-plan-by-firm-type-2026-12-23.md (f)).
 *  Dead labels reuse DEAD_LABELS ("Not Interested", "Already Have Someone"); "Do not call" stays the per-number button. */
export const PERSON_OUTCOMES: { label: string; objection: string | null; category: OutcomeCategory }[] = [
  { label: "Won", objection: null, category: "closed" },
  { label: "Lost", objection: null, category: "closed" },
  { label: "Booked a Meeting", objection: null, category: "positive" },
  { label: "Schedule Callback", objection: null, category: "positive" },
  { label: "Interested, Send Info", objection: null, category: "positive" },
  { label: "OK to Text", objection: null, category: "positive" },
  { label: "Didn't Answer", objection: null, category: "no_contact" },
  { label: "Left a Voicemail", objection: null, category: "no_contact" },
  { label: "Wrong Number", objection: null, category: "no_contact" },
  // Dec 26 2026 (Niko · cold calling): front desk, wrong person, dead numbers and spoken opt-outs.
  { label: "Gatekeeper", objection: "Gatekeeper", category: "no_contact" },
  { label: "Didn't Get Past Gatekeeper", objection: null, category: "no_contact" },
  { label: "Not the Decision Maker", objection: null, category: "no_contact" },
  { label: "Disconnected Number", objection: null, category: "no_contact" },
  { label: "Asked Not to Be Called", objection: null, category: "closed" },
  { label: "Not Now", objection: "Not Now", category: "objection" },
  { label: "Need to Think", objection: "Need to Think", category: "objection" },
  { label: "Need to Talk to Someone", objection: "Need to Talk to Someone", category: "objection" },
  { label: "Already Have Someone", objection: "Already Have Someone", category: "objection" },
  { label: "Not Qualified", objection: "Not Qualified", category: "objection" },
  { label: "Not Interested", objection: "Not Interested", category: "objection" },
];
const PERSON_TYPES = new Set(["ria", "advisor", "hybrid", "insurance"]);
export const outcomesFor = (firmType?: string | null) =>
  firmType === "recruiter" ? withCustom(RECRUITER_OUTCOMES, custom?.firm)
    : firmType && PERSON_TYPES.has(firmType) ? withCustom(PERSON_OUTCOMES, custom?.firm) : OUTCOMES;

// ── The firm's own call buttons (Dec 31 2026, Niko) ──
// Owners edit their Dialer's answer and objection buttons in Team → Training → Call buttons (firm_templates kind
// 'call_outcomes': { firm: [...], candidate: [...] }). The core buttons (Won, Lost, Schedule Callback, no-answer,
// voicemail, gatekeeper, wrong number…) always stay, because pipeline moves and call stats depend on them.
export type CustomOutcome = { label: string; category: "positive" | "objection" };
export type CustomOutcomes = { firm?: CustomOutcome[] | null; candidate?: CustomOutcome[] | null };
let custom: CustomOutcomes | null = null;
/** Set once a firm account loads its call_outcomes template (null clears it). */
export function setCustomOutcomes(c: CustomOutcomes | null) {
  custom = c;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("nl-custom-outcomes"));
}
export const isCoreOutcome = (o: { label: string; category: OutcomeCategory }) =>
  o.category === "closed" || o.category === "no_contact" || o.label === "Schedule Callback";
/** Core buttons kept, the editable ones replaced by the firm's list (when it has one). Pure; tested. */
export function withCustom<T extends { label: string; objection: string | null; category: OutcomeCategory }>(base: T[], list?: CustomOutcome[] | null): T[] {
  if (!list || !list.length) return base;
  const core = base.filter(isCoreOutcome);
  const seen = new Set(core.map((o) => o.label.toLowerCase()));
  const extra = list.map((c) => ({ label: c.label.trim().slice(0, 40), category: c.category }))
    .filter((c) => c.label && !seen.has(c.label.toLowerCase()) && (seen.add(c.label.toLowerCase()), true))
    .map((c) => ({ label: c.label, objection: c.category === "objection" ? c.label : null, category: c.category }) as T);
  // Won / Lost first, then the firm's buttons, then the no-answer and callback buttons, as today.
  return [...core.filter((o) => o.category === "closed"), ...extra.filter((o) => o.category === "positive"), ...core.filter((o) => o.category !== "closed"), ...extra.filter((o) => o.category === "objection")];
}
/** The editable buttons a firm starts from (its account type's defaults minus the core ones). */
export const editableDefaults = (base: { label: string; objection: string | null; category: OutcomeCategory }[]): CustomOutcome[] =>
  base.filter((o) => !isCoreOutcome(o)).map((o) => ({ label: o.label, category: o.category === "objection" ? "objection" : "positive" }));

export function stageForOutcome(label: string, fallback?: string | null): "cold" | "warm" | "hot" | "won" {
  if (label === "Won") return "won";
  if (label === "Lost") return "cold";
  if (label === "Schedule Callback") return "hot";
  if (label === "Call Back" || label === "Come Back") return "warm";
  if (label === "Didn't Answer" || label === "Left a Voicemail" || label === "Wrong Number") return ((fallback as any) || "cold");
  return "warm";
}

/** Nobody picked up (the phone rang out or went to voicemail). */
export const NOT_ANSWERED = new Set(["Didn't Answer", "Left a Voicemail"]);
/** Didn't reach the owner or a decision maker (nobody picked up, or stopped at the front desk). */
export const NO_CONNECT = new Set([...NOT_ANSWERED, "Gatekeeper", "Didn't Get Past Gatekeeper", "Wrong Number", "Not the Decision Maker", "Disconnected Number"]);

export interface LeadCallStats { calls: number; answered: number; talked: number; voicemails: number; inbound: number; lastCall: string | null }
/** Outcomes logged within this many minutes of the one before belong to the same call (e.g. Gatekeeper → owner). */
export const SAME_CALL_MINUTES = 15;
/** Picking a different outcome within this many minutes asks: replace the last one (a correction) or add it to the call. */
export const CORRECTION_MINUTES = 10;

type OutcomeIn = { lead_id: string | null; outcome: string; logged_at?: string | null; direction?: string | null };

/** Groups one lead's outcomes into calls: a gap of more than SAME_CALL_MINUTES starts a new call. */
export function groupIntoCalls<T extends { logged_at?: string | null }>(rows: T[]): T[][] {
  const sorted = [...rows].sort((a, b) => String(a.logged_at || "").localeCompare(String(b.logged_at || "")));
  const out: T[][] = [];
  let lastT = -Infinity;
  for (const r of sorted) {
    const t = r.logged_at ? Date.parse(r.logged_at) : NaN;
    if (!out.length || isNaN(t) || t - lastT > SAME_CALL_MINUTES * 60_000) out.push([r]); else out[out.length - 1].push(r);
    if (!isNaN(t)) lastT = t;
  }
  return out;
}

/**
 * Per lead (Dec 18 2026), counted per CALL, not per outcome:
 *  calls      = the rep's calls: dial-log rows (a tap on a number or a press of Called), or the outbound calls
 *               the outcomes add up to when that's more (older leads logged outcomes without dials);
 *  answered   = outbound calls where someone picked up (front desk included);
 *  talked     = outbound calls that reached the owner or a decision maker;
 *  voicemails = outbound calls where a voicemail was left;
 *  inbound    = times the prospect called the rep back (logged as "They called us"), kept out of the rest.
 */
export function leadCallStats(dials: { lead_id: string | null; dialed_at: string }[], outcomes: OutcomeIn[]): Map<string, LeadCallStats> {
  const m = new Map<string, LeadCallStats>();
  const get = (id: string) => { let s = m.get(id); if (!s) { s = { calls: 0, answered: 0, talked: 0, voicemails: 0, inbound: 0, lastCall: null }; m.set(id, s); } return s; };
  for (const d of dials) { if (!d.lead_id) continue; const s = get(d.lead_id); s.calls++; if (!s.lastCall || d.dialed_at > s.lastCall) s.lastCall = d.dialed_at; }
  const byLead = new Map<string, OutcomeIn[]>();
  for (const o of outcomes) if (o.lead_id) { const a = byLead.get(o.lead_id); if (a) a.push(o); else byLead.set(o.lead_id, [o]); }
  for (const [id, rows] of byLead) {
    const s = get(id);
    const outCalls = groupIntoCalls(rows.filter((r) => r.direction !== "inbound"));
    s.inbound = groupIntoCalls(rows.filter((r) => r.direction === "inbound")).length;
    s.answered = outCalls.filter((c) => c.some((r) => !NOT_ANSWERED.has(r.outcome))).length;
    s.talked = outCalls.filter((c) => c.some((r) => !NO_CONNECT.has(r.outcome))).length;
    s.voicemails = outCalls.filter((c) => c.some((r) => r.outcome === "Left a Voicemail")).length;
    s.calls = Math.max(s.calls, outCalls.length);
    for (const r of rows) if (r.logged_at && (!s.lastCall || r.logged_at > s.lastCall)) s.lastCall = r.logged_at;
  }
  return m;
}
