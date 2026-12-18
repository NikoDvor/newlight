import { describe, expect, it } from "vitest";
import { customRange, inRange, rangeAt, rangePhrase, stepRange } from "@/lib/dayRange";

describe("dayRange", () => {
  it("builds Pacific ranges with inclusive ends", () => {
    expect(rangeAt("day", "2026-12-18")).toMatchObject({ from: "2026-12-18", to: "2026-12-18" });
    expect(rangeAt("week", "2026-12-18")).toMatchObject({ from: "2026-12-14", to: "2026-12-20" });
    expect(rangeAt("month", "2026-12-18")).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(rangeAt("quarter", "2026-12-18")).toMatchObject({ from: "2026-10-01", to: "2026-12-31" });
    expect(rangeAt("year", "2026-12-18")).toMatchObject({ from: "2026-01-01", to: "2026-12-31" });
  });
  it("steps into the future and back", () => {
    expect(stepRange(rangeAt("week", "2026-12-18"), 1)).toMatchObject({ from: "2026-12-21", to: "2026-12-27" });
    expect(stepRange(rangeAt("month", "2026-12-18"), 1)).toMatchObject({ from: "2027-01-01", to: "2027-01-31" });
    expect(stepRange(customRange("2026-12-10", "2026-12-12"), 1)).toMatchObject({ from: "2026-12-13", to: "2026-12-15" });
    expect(stepRange(rangeAt("all", "2026-12-18"), 1).grain).toBe("all");
  });
  it("custom orders its ends; phrases read naturally", () => {
    expect(customRange("2026-12-20", "2026-12-10")).toMatchObject({ from: "2026-12-10", to: "2026-12-20" });
    expect(inRange("2026-12-15", customRange("2026-12-10", "2026-12-20"))).toBe(true);
    expect(rangePhrase(rangeAt("day", "2026-12-18"), "2026-12-18")).toBe("today");
    expect(rangePhrase(rangeAt("week", "2026-12-18"), "2026-12-18")).toBe("this week");
    expect(rangePhrase(rangeAt("day", "2026-12-19"), "2026-12-18")).toBe("tomorrow");
  });
});
