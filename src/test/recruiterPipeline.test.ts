import { describe, it, expect } from "vitest";
import { OUTCOMES, RECRUITER_OUTCOMES, outcomesFor, NO_CONNECT } from "@/lib/bdrOutcomes";
import { recruiterCoreStage, defaultTemplate } from "@/lib/firmWorkspace";
import { DEAD_LABELS, reviveAfterDays } from "@/components/leadorg/touches";

describe("recruiter dialer outcomes (Dec 23 2026)", () => {
  it("recruiter accounts get recruiting outcomes; NewLight keeps its own (financial firms: person list, Dec 23)", () => {
    expect(outcomesFor("recruiter")).toBe(RECRUITER_OUTCOMES);
    expect(outcomesFor("agency")).toBe(OUTCOMES);
    expect(outcomesFor(null)).toBe(OUTCOMES);
    expect(RECRUITER_OUTCOMES.map((o) => o.label)).toEqual(expect.arrayContaining(["Hiring Now", "Send Me Profiles", "Already Use a Recruiter", "Not Hiring"]));
  });
  it("shared no-contact labels match NewLight's, so connect stats count the same", () => {
    for (const o of RECRUITER_OUTCOMES.filter((x) => x.category === "no_contact")) expect(NO_CONNECT.has(o.label)).toBe(true);
  });
  it("labels are unique", () => {
    const l = RECRUITER_OUTCOMES.map((o) => o.label);
    expect(new Set(l).size).toBe(l.length);
  });
  it("recruiter objections go dead with their own revive angle", () => {
    for (const l of ["not hiring", "already use a recruiter", "hire in-house", "fee too high"]) expect(DEAD_LABELS).toContain(l);
    expect(reviveAfterDays("Not Hiring").days).toBe(90);
    expect(reviveAfterDays("Already Use a Recruiter").angle).toMatch(/recruiter/);
    expect(reviveAfterDays("Already have someone").angle).toMatch(/second-opinion/);
  });
});

describe("recruiter steps inside Cold / Warm / Hot / Won", () => {
  it("maps every default step", () => {
    const map = Object.fromEntries(defaultTemplate("recruiter", "pipeline_stages").map((s) => [s, recruiterCoreStage(s)]));
    expect(map).toEqual({ Lead: "cold", "Trilogy Active": "cold", "Quarterly Touch": "cold", "Intro booked": "warm", "Job intake done": "hot", "Proposal sent": "hot", Engaged: "won" });
  });
  it("falls back to cold for unknown wording", () => { expect(recruiterCoreStage("Something else")).toBe("cold"); });
});
