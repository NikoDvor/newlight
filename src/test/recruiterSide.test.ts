import { describe, it, expect } from "vitest";
import { keepRows, laneOnSide } from "@/lib/recruiterSide";

describe("recruiter numbers by list", () => {
  it("puts candidates on their own list and everything else with hiring firms", () => {
    expect(laneOnSide("candidate", "candidate")).toBe(true);
    expect(laneOnSide("salary", "candidate")).toBe(false);
    expect(laneOnSide("ma", "firm")).toBe(true);
    expect(laneOnSide(null, "firm")).toBe(true);
    expect(laneOnSide("candidate", "firm")).toBe(false);
    expect(laneOnSide("candidate", "both")).toBe(true);
  });
  it("drops linked rows from the other list and rows with no lead", () => {
    const sets = { leads: new Set(["a"]), deals: new Set(["d1"]) };
    expect(keepRows([{ lead_id: "a" }, { lead_id: "b" }, { lead_id: null }], "lead_id", sets)).toEqual([{ lead_id: "a" }]);
    expect(keepRows([{ id: "d1" }, { id: "d2" }], "deal", sets)).toEqual([{ id: "d1" }]);
  });
});
