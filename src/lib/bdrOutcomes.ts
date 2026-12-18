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

export function stageForOutcome(label: string, fallback?: string | null): "cold" | "warm" | "hot" | "won" {
  if (label === "Won") return "won";
  if (label === "Lost") return "cold";
  if (label === "Schedule Callback") return "hot";
  if (label === "Call Back" || label === "Come Back") return "warm";
  if (label === "Didn't Answer" || label === "Left a Voicemail") return ((fallback as any) || "cold");
  return "warm";
}

/** Nobody picked up (the phone rang out or went to voicemail). */
export const NOT_ANSWERED = new Set(["Didn't Answer", "Left a Voicemail"]);
/** Didn't reach the owner or a decision maker (nobody picked up, or stopped at the front desk). */
export const NO_CONNECT = new Set([...NOT_ANSWERED, "Gatekeeper", "Didn't Get Past Gatekeeper"]);

export interface LeadCallStats { calls: number; answered: number; talked: number; voicemails: number; lastCall: string | null }
/**
 * Per lead (Dec 18 2026): calls = dials in the dial log (each tap on a number or press of Called); answered = outcomes
 * where someone picked up (front desk included); talked = reached the owner or a decision maker; voicemails left.
 * A lead with outcomes but no dial-log rows (older leads) counts each outcome as a call.
 */
export function leadCallStats(dials: { lead_id: string | null; dialed_at: string }[], outcomes: { lead_id: string | null; outcome: string; logged_at?: string | null }[]): Map<string, LeadCallStats> {
  const m = new Map<string, LeadCallStats>();
  const get = (id: string) => { let s = m.get(id); if (!s) { s = { calls: 0, answered: 0, talked: 0, voicemails: 0, lastCall: null }; m.set(id, s); } return s; };
  for (const d of dials) { if (!d.lead_id) continue; const s = get(d.lead_id); s.calls++; if (!s.lastCall || d.dialed_at > s.lastCall) s.lastCall = d.dialed_at; }
  const outs = new Map<string, number>();
  for (const o of outcomes) {
    if (!o.lead_id) continue;
    const s = get(o.lead_id);
    outs.set(o.lead_id, (outs.get(o.lead_id) || 0) + 1);
    if (!NOT_ANSWERED.has(o.outcome)) s.answered++;
    if (!NO_CONNECT.has(o.outcome)) s.talked++;
    if (o.outcome === "Left a Voicemail") s.voicemails++;
    if (o.logged_at && (!s.lastCall || o.logged_at > s.lastCall)) s.lastCall = o.logged_at;
  }
  for (const [id, s] of m) s.calls = Math.max(s.calls, outs.get(id) || 0);
  return m;
}
