import { describe, expect, it, afterEach } from "vitest";
import { editableDefaults, isCoreOutcome, outcomesFor, outcomesForLead, RECRUITER_OUTCOMES, setCustomOutcomes, withCustom } from "@/lib/bdrOutcomes";

describe("firm's own call buttons (Dec 31 2026)", () => {
  afterEach(() => setCustomOutcomes(null));
  it("keeps the core buttons and replaces the rest", () => {
    const out = withCustom(RECRUITER_OUTCOMES, [{ label: "Happy with current recruiter", category: "objection" }, { label: "Wants a call next week", category: "positive" }]);
    const labels = out.map((o) => o.label);
    for (const o of RECRUITER_OUTCOMES.filter(isCoreOutcome)) expect(labels).toContain(o.label);
    expect(labels).toContain("Happy with current recruiter");
    expect(labels).not.toContain("Fee Too High");
    expect(out.find((o) => o.label === "Happy with current recruiter")!.objection).toBe("Happy with current recruiter");
    expect(labels[0]).toBe("Won");
  });
  it("drops blanks and duplicates of core buttons", () => {
    const out = withCustom(RECRUITER_OUTCOMES, [{ label: "  ", category: "objection" }, { label: "won", category: "positive" }]);
    expect(out.filter((o) => o.label.toLowerCase() === "won")).toHaveLength(1);
  });
  it("applies to the Dialer per side once set", () => {
    setCustomOutcomes({ firm: [{ label: "Only partner hires", category: "objection" }], candidate: [{ label: "Non-compete worry", category: "objection" }] });
    expect(outcomesFor("recruiter").map((o) => o.label)).toContain("Only partner hires");
    expect(outcomesForLead("recruiter", { signal_lane: "candidate" }).map((o) => o.label)).toContain("Non-compete worry");
    expect(outcomesFor("agency").map((o) => o.label)).not.toContain("Only partner hires");
  });
  it("starts from the account's editable defaults", () => {
    expect(editableDefaults(RECRUITER_OUTCOMES).map((o) => o.label)).toContain("Fee Too High");
    expect(editableDefaults(RECRUITER_OUTCOMES).map((o) => o.label)).not.toContain("Won");
  });
});
