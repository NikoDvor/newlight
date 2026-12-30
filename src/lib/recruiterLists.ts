// Recruiter's two lists (Dec 30 2026, Niko): hiring firms and candidates move through Cold / Warm / Hot / Won the same
// way, with their own steps and their own forms.
//   Warm = first meeting booked (Dialer, text or the booking link).
//   Hot  = the form after the first meeting is filled: Job intake (hiring firm) / Advisor intake (candidate).
//          The next form sets up the paperwork: New client setup → Pay & Sign (fee agreement + first payment) for a
//          firm; OK to share for a candidate.
//   Won  = hiring firm: fee agreement signed + first payment (firm_close_guard); candidate: placed.
// Pure; tested in src/test/recruiterLists.test.ts.
export type Core = "cold" | "warm" | "hot" | "won";
export type Side = "firm" | "candidate";
export const CANDIDATE_STEPS = ["New candidate", "Intro booked", "Advisor intake done", "OK to share signed", "Placed"] as const;
const CAND_CORE: Record<string, Core> = { "new candidate": "cold", "intro booked": "warm", "advisor intake done": "hot", "ok to share signed": "hot", "placed": "won" };
const ORDER: Core[] = ["cold", "warm", "hot", "won"];

export const sideOf = (l: { signal_lane?: string | null }): Side => (l.signal_lane === "candidate" ? "candidate" : "firm");
export const candidateCore = (step: string | null | undefined): Core => CAND_CORE[String(step || "").trim().toLowerCase()] || "cold";

/** Which candidate step a lead is on: its own firm_step when it's a candidate step, else the first step of its stage. */
export function candidateStepOf(l: { firm_step?: string | null; pipeline_stage?: string | null }): string {
  const own = CANDIDATE_STEPS.find((s) => s.toLowerCase() === String(l.firm_step || "").toLowerCase());
  if (own) return own;
  const core = (ORDER as string[]).includes(String(l.pipeline_stage)) ? (l.pipeline_stage as Core) : "cold";
  return CANDIDATE_STEPS.find((s) => candidateCore(s) === core) || CANDIDATE_STEPS[0];
}

/** Where saving a recruiter form moves the lead. Never backwards, never off Won; null = no move. */
export function formMove(
  kind: string,
  lead: { signal_lane?: string | null; pipeline_stage?: string | null; firm_step?: string | null },
  firmStages: string[],
): { pipeline_stage: Core; firm_step: string; signal_lane?: "candidate" } | null {
  const now = (ORDER as string[]).indexOf(String(lead.pipeline_stage || "cold"));
  if (lead.pipeline_stage === "won") return null;
  if (kind === "candidate_intake" || kind === "candidate_onboarding") {
    const step = kind === "candidate_intake" ? "Advisor intake done" : "OK to share signed";
    const curStep = CANDIDATE_STEPS.findIndex((s) => s.toLowerCase() === String(lead.firm_step || "").toLowerCase());
    if (curStep >= CANDIDATE_STEPS.indexOf(step as any)) return null;
    return { pipeline_stage: "hot", firm_step: step, ...(lead.signal_lane ? {} : { signal_lane: "candidate" as const }) };
  }
  if (kind === "discovery" && sideOf(lead) === "firm") {
    const target = firmStages.find((s) => /job intake/i.test(s));
    if (!target) return now < 2 ? { pipeline_stage: "hot", firm_step: lead.firm_step || "" } : null;
    const at = (s: string | null | undefined) => firmStages.findIndex((x) => x.toLowerCase() === String(s || "").toLowerCase());
    if (at(lead.firm_step) >= at(target)) return null;
    return { pipeline_stage: "hot", firm_step: target };
  }
  return null;
}
