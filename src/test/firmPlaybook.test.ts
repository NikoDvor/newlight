import { describe, it, expect } from "vitest";
import { starterPlaybook, normalizePlaybook, fill, missingBlanks, profileDone, findPlay, blanksIn, profileFields } from "@/lib/firmPlaybook";

describe("firm playbook", () => {
  it("starter fits the firm type", () => {
    expect(starterPlaybook("insurance").objections[1].objection).toMatch(/through work/);
    expect(starterPlaybook("hybrid").steps.find((s) => s.k === "paid")!.label).toMatch(/early/);
    expect(profileFields("insurance").some((f) => f.k === "Carriers")).toBe(true);
    expect(profileFields("ria").some((f) => f.k === "Fee example")).toBe(true);
  });
  it("fills blanks and keeps unknown ones", () => {
    expect(fill("Hi [Prospect name], [Firm name] here. [Other]", { "Prospect name": "Ann", "Firm name": "Cedar" })).toBe("Hi Ann, Cedar here. [Other]");
    expect(fill("[Firm name]", { "Firm name": "  " })).toBe("[Firm name]");
    expect(blanksIn("[a] [b] [a]")).toEqual(["a", "b"]);
  });
  it("lists missing profile blanks, not call-time ones", () => {
    const pb = starterPlaybook("ria", { "Firm name": "Cedar" });
    const miss = missingBlanks(pb);
    expect(miss).not.toContain("Firm name");
    expect(miss).not.toContain("Prospect name");
    expect(miss).toContain("Who we help");
    expect(profileDone(pb, "ria")).toBeGreaterThan(0);
  });
  it("normalizes stored data and finds plays", () => {
    const pb = normalizePlaybook({ profile: { "Firm name": "X" }, objections: [{ objection: "Too pricey", response: "r", followup: "f" }] }, "ria");
    expect(pb.profile["Who we help"]).toBe("");
    expect(pb.steps.length).toBeGreaterThan(3);
    expect(findPlay(pb, " too pricey ")?.response).toBe("r");
    expect(normalizePlaybook(["bad"], "insurance").objections[0].objection).toMatch(/expensive/);
  });
});
