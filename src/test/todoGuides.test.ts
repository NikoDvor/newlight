import { describe, expect, it } from "vitest";
import { guideFor, guideKey, TODO_GUIDES } from "@/lib/todoGuides";

describe("to-do guides", () => {
  it("reads the guide key from notes", () => {
    expect(guideKey("guide:training")).toBe("training");
    expect(guideFor("guide:script")?.to).toBe("/firm/training?script=edit#call-script");
    expect(guideFor("linkedin-review:2026-12-27")).toBeNull();
    expect(guideFor(null)).toBeNull();
  });
  it("every guide has a firm link or an in-place answer, at least 3 steps, in recruiter words", () => {
    for (const g of Object.values(TODO_GUIDES)) {
      expect(g.input ? !!g.input.rpc : !!g.to?.startsWith("/firm/")).toBe(true);
      expect(g.steps.length).toBeGreaterThanOrEqual(3);
      expect(g.steps.join(" ")).not.toMatch(/NewLight|Pay & Sign|35%|package/i);
    }
  });
});
