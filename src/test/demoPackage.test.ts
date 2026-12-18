import { describe, expect, it } from "vitest";
import { demoLocked, unlockedBy } from "@/lib/demoPackage";

describe("demo package locks", () => {
  it("Enterprise unlocks everything", () => {
    for (const r of ["all", [1, 2], [3], "enterprise"] as const) expect(demoLocked(r as any, "enterprise")).toBe(false);
  });
  it("Growth locks the Command Center modules, and vice versa", () => {
    expect(demoLocked([3], "growth")).toBe(true);
    expect(demoLocked([1, 2], "growth")).toBe(false);
    expect(demoLocked([1, 2], "command_center")).toBe(true);
    expect(demoLocked([3], "command_center")).toBe(false);
    expect(demoLocked("enterprise", "growth")).toBe(true);
    expect(demoLocked("all", "growth")).toBe(false);
  });
  it("names the package that unlocks it", () => {
    expect(unlockedBy([3])).toBe("Command Center and Enterprise");
    expect(unlockedBy([1, 2])).toBe("Growth and Enterprise");
  });
});
