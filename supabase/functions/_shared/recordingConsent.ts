// Recording consent by state (Dec 23 2026, Niko). Pure; tested in src/test/recordingConsent.test.ts.
// In all-party (two-party) consent states, everyone on a recorded call or video meeting must agree to the recording.
// The safe rule: if either side is in an all-party state, ask everyone and keep the "yes". Medicare sales calls must be
// recorded (CMS), so the consent line is always read there. Not legal advice: the firm's compliance officer decides.

/** States that require every party's consent to record a private conversation (common reading; some have nuances). */
export const ALL_PARTY_STATES = new Set(["CA", "CT", "DE", "FL", "IL", "MD", "MA", "MI", "MT", "NV", "NH", "OR", "PA", "WA"]);

const NAMES: Record<string, string> = {
  california: "CA", connecticut: "CT", delaware: "DE", florida: "FL", illinois: "IL", maryland: "MD", massachusetts: "MA",
  michigan: "MI", montana: "MT", nevada: "NV", "new hampshire": "NH", oregon: "OR", pennsylvania: "PA", washington: "WA",
};
export function stateCode(s: string | null | undefined): string | null {
  const v = String(s || "").trim();
  if (!v) return null;
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  return NAMES[v.toLowerCase()] || null;
}

export type ConsentNeed = "all_party" | "one_party" | "unknown";
/** Whose rules apply: all-party if either the prospect's or the salesperson's state requires it. */
export function consentNeed(prospectState: string | null | undefined, repState?: string | null, medicare = false): ConsentNeed {
  const a = stateCode(prospectState), b = stateCode(repState);
  if (medicare || (a && ALL_PARTY_STATES.has(a)) || (b && ALL_PARTY_STATES.has(b))) return "all_party";
  if (!a) return "unknown";
  return "one_party";
}

/** The line the salesperson reads at the start, before recording begins. */
export function consentScript(firm: string, medicare = false): string {
  const base = `Before we start: this call is recorded for quality and our firm's records at ${firm || "our firm"}. Is that OK with you?`;
  return medicare ? `${base} (Medicare: this call must be recorded. If they say no, end the sales part of the call.)` : base;
}

export interface ConsentMark { at: string; by: string | null; how: "verbal" | "written"; answer: "yes" | "no" }
/** May the meeting be recorded? All-party states need a "yes" on record; unknown states are treated the same. */
export function mayRecord(need: ConsentNeed, mark: ConsentMark | null | undefined): boolean {
  if (need === "one_party") return !mark || mark.answer !== "no";
  return mark?.answer === "yes";
}
