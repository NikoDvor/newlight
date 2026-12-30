import { describe, it, expect } from "vitest";
import { monthGrid } from "@/lib/monthGrid";
describe("monthGrid", () => {
  it("covers January 2027 in whole Sunday-first weeks", () => {
    const g = monthGrid(2027, 0);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g[0][0].key).toBe("2026-12-27");
    expect(g[0][5]).toMatchObject({ key: "2027-01-01", inMonth: true });
    expect(g[g.length - 1][6].key).toBe("2027-02-06");
  });
  it("starts on the 1st when the month starts on a Sunday", () => {
    expect(monthGrid(2026, 10)[0][0]).toMatchObject({ key: "2026-11-01", inMonth: true });
  });
});
