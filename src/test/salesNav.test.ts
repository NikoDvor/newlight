import { describe, it, expect } from "vitest";
import { SALES_TOP, SALES_GROUPS, salesGroupOf } from "@/lib/salesNav";

describe("salesman sidebar", () => {
  it("pins Dashboard, Lead Organization and Dialer on top, in that order", () => {
    expect(SALES_TOP.map((x) => x.title)).toEqual(["Dashboard", "Lead Organization", "Dialer"]);
  });
  it("never has a one-page dropdown", () => {
    for (const g of SALES_GROUPS) expect(g.items.length).toBeGreaterThanOrEqual(2);
  });
  it("lists every page once", () => {
    const urls = [...SALES_TOP, ...SALES_GROUPS.flatMap((g) => g.items)].map((x) => x.url);
    expect(new Set(urls).size).toBe(urls.length);
  });
  it("names the group of a sub-page", () => { expect(salesGroupOf("/employee/training/glossary")).toBe("My Progress"); });
});
