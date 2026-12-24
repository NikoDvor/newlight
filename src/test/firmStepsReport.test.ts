import { describe, expect, it } from "vitest";
import { stepEntries, stepsReport } from "@/lib/firmStepsReport";

const st = ["Inquiry", "Intro call", "Discovery", "Accounts transferred"];
const ch = (lead: string, from: string | null, to: string, at: string) => ({ row_id: lead, changed_at: at, before: { firm_step: from }, after: { firm_step: to } });

describe("reports by the firm's own steps", () => {
  it("reads step entries from the change log", () => {
    const e = stepEntries([ch("a", null, "Inquiry", "2026-12-01T00:00:00Z"), ch("a", "Inquiry", "Inquiry", "2026-12-02T00:00:00Z"), { row_id: "a", changed_at: "x", before: {}, after: { other: 1 } }]);
    expect(e).toEqual([{ lead: "a", step: "Inquiry", at: "2026-12-01T00:00:00Z" }]);
  });
  it("counts a stage change as entering that stage's first step when the lead has no step of its own", () => {
    const e = stepEntries([{ row_id: "z", changed_at: "2026-12-04T00:00:00Z", before: { pipeline_stage: "cold" }, after: { pipeline_stage: "warm" } }], (c) => (c === "warm" ? "Intro call" : "Inquiry"));
    expect(e).toEqual([{ lead: "z", step: "Intro call", at: "2026-12-04T00:00:00Z" }]);
  });
  it("counts entries, moves to a later step and median days", () => {
    const e = stepEntries([
      ch("a", null, "Inquiry", "2026-12-01T00:00:00Z"), ch("a", "Inquiry", "Intro call", "2026-12-03T00:00:00Z"),
      ch("b", null, "Inquiry", "2026-12-02T00:00:00Z"), ch("b", "Inquiry", "Discovery", "2026-12-06T00:00:00Z"),
      ch("c", null, "Inquiry", "2026-12-05T00:00:00Z"),
      ch("a", "Intro call", "Accounts transferred", "2026-12-10T00:00:00Z"),
    ]);
    const r = stepsReport(st, e, new Date("2026-12-01T00:00:00Z"), new Date("2027-01-01T00:00:00Z"));
    expect(r[0]).toMatchObject({ step: "Inquiry", entered: 3, movedOn: 2, medianDays: 3 });
    expect(r[0].conversion).toBeCloseTo(2 / 3);
    expect(r[1]).toMatchObject({ step: "Intro call", entered: 1, movedOn: 1, medianDays: 7 });
    expect(r[3]).toMatchObject({ step: "Accounts transferred", entered: 1, conversion: null });
  });
});
