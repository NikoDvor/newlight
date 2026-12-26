import { afterEach, describe, expect, it } from "vitest";
import { ALL_ACCESS, firmNav, firmPositions, isSalesperson, positionAccess, positionHome, setCustomAccess, withPerson } from "@/lib/firmModules";

afterEach(() => setCustomAccess([], null));
const keys = (pos: string, sells = false) => firmNav("ria", [1, 2, 3], pos, sells).flatMap((g) => g.modules.map((m) => m.key));

describe("custom firm access (Dec 26 2026)", () => {
  it("built-in positions work as before", () => {
    expect(positionAccess("Owner / principal").access).toBe(ALL_ACCESS);
    expect(isSalesperson("Sales rep (licensed)")).toBe(true);
  });
  it("a firm's own position decides its pages, home and pinned order", () => {
    setCustomAccess([{ name: "Junior advisor", based_on: "Associate advisor", modules: ["insights", "households", "calendars"], home: "clients/households", nav_order: ["households"] }], null);
    expect(keys("Junior advisor").sort()).toEqual(["calendars", "households", "insights"]);
    expect(firmNav("ria", [1, 2, 3], "Junior advisor")[0].label).toBe("Pinned");
    expect(positionHome("Junior advisor")).toBe("/firm/clients/households");
    expect(firmPositions("ria")).toContain("Junior advisor");
  });
  it("a custom position copied from a built-in keeps its pages until edited", () => {
    setCustomAccess([{ name: "Planner", based_on: "Paraplanner", modules: null }], null);
    expect(positionAccess("Planner").access).toEqual(positionAccess("Paraplanner").access);
  });
  it("own-leads-only positions become salespeople; the built-in rep rule can't be turned off", () => {
    setCustomAccess([{ name: "Closer", modules: ["my-today"], own_leads_only: true }, { name: "Sales rep (licensed)", modules: ["insights"], own_leads_only: false }], null);
    expect(isSalesperson("Closer")).toBe(true);
    expect(isSalesperson("Sales rep (licensed)")).toBe(true);
  });
  it("one person can get extra pages or lose some", () => {
    expect(withPerson(["insights"], [], { extra: ["recordings"], removed: [] })).toEqual(["insights", "recordings"]);
    expect(withPerson(ALL_ACCESS, ["insights", "statistics"], { extra: [], removed: ["statistics"] })).toEqual(["insights"]);
    setCustomAccess([], { position: "Paraplanner", extra: ["statistics"], removed: ["recordings"] });
    expect(keys("Paraplanner")).toContain("statistics");
    expect(keys("Paraplanner")).not.toContain("recordings");
  });
  it("a firm can hide a built-in position (never the owner)", () => {
    setCustomAccess([{ name: "Paraplanner", archived: true }, { name: "Owner / principal", archived: true }], null);
    expect(firmPositions("ria")).not.toContain("Paraplanner");
    expect(firmPositions("ria")).toContain("Owner / principal");
  });
});
