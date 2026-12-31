import { describe, it, expect } from "vitest";
import { emptySearch, searchProblems, searchRow, draftFromRow, TALENT_POOL } from "@/lib/searches";

describe("job searches (Dec 23 2026)", () => {
  const d = { ...emptySearch(), hiring_firm: "Harbor Point Wealth", title: "Lead Advisor", location: "Irvine, CA", comp_min: "$150,000", comp_max: "220000",
    req: { ...emptySearch().req, licenses: "Series 65, Series 66", designations: "CFP®", min_years: "8", states: "ca, il", must_haves: "Book of $50M+" } };
  it("saves what the client wants as filters the pull can use", () => {
    const r = searchRow("c1", d);
    expect(r.comp_min).toBe(150000);
    expect(r.requirements).toMatchObject({ licenses: ["Series 65", "Series 66"], designations: ["CFP®"], min_years: 8, states: ["CA", "IL"], must_haves: "Book of $50M+" });
    expect(draftFromRow({ ...r, id: "x" }).req.licenses).toBe("Series 65, Series 66");
  });
  it("needs a title; CA/IL client roles need a pay range; confidential searches can't be named", () => {
    expect(searchProblems(emptySearch())).toEqual(["Add the role title."]);
    expect(searchProblems({ ...d, comp_max: "" })).toContain("California and Illinois roles need a pay range before anything is posted.");
    expect(searchProblems({ ...d, can_name_client: true })).toContain("A confidential search can't be named in posts; untick one.");
    expect(searchProblems(d)).toEqual([]);
  });
  it("a role + city with no client is a confidential talent-pool search (Dec 31 2026)", () => {
    const t = { ...emptySearch(), title: "Financial Planner", location: "Chicago, IL" };
    expect(searchProblems(t)).toEqual([]);
    const r = searchRow("c1", t);
    expect(r.hiring_firm).toBe(TALENT_POOL);
    expect(r.confidential).toBe(true);
    expect(draftFromRow(r).hiring_firm).toBe("");
  });
});
