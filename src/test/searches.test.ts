import { describe, it, expect } from "vitest";
import { emptySearch, searchProblems, searchRow, draftFromRow, TALENT_POOL, stillNeeded, searchLabel, START_TARGET } from "@/lib/searches";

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
  it("starts with 10 candidates, Get 10 more raises the target, the pull asks for what's still needed (Dec 31 2026)", () => {
    expect(emptySearch().target).toBe(START_TARGET);
    expect(START_TARGET).toBe(10);
    expect(stillNeeded(10, 0)).toBe(10);
    expect(stillNeeded(10, 4)).toBe(6);
    expect(stillNeeded(20, 25)).toBe(0);
    expect(searchProblems({ ...emptySearch(), title: "Planner", target: 0 })).toContain("Candidates wanted must be between 1 and 1,000.");
  });
  it("a hiring firm picked from his leads is linked; talent pool and typed firms aren't (Dec 31 2026)", () => {
    const picked = searchRow("c1", { ...emptySearch(), title: "Lead Advisor", hiring_firm: "Harbor Wealth", hiring_firm_lead_id: "lead-1", target: 12 });
    expect([picked.hiring_firm, picked.hiring_firm_lead_id, picked.target]).toEqual(["Harbor Wealth", "lead-1", 12]);
    expect(searchRow("c1", { ...emptySearch(), title: "Lead Advisor", hiring_firm: "", hiring_firm_lead_id: "lead-1" }).hiring_firm_lead_id).toBeNull();
    expect(draftFromRow({ ...picked, id: "x" }).hiring_firm_lead_id).toBe("lead-1");
  });
  it("labels the Dialer search with the hiring firm (Mike always sees it)", () => {
    expect(searchLabel({ title: "Lead Advisor", hiring_firm: "Harbor Wealth", location: "Dallas, TX" })).toBe("Lead Advisor for Harbor Wealth · Dallas, TX");
    expect(searchLabel({ title: "Planner", hiring_firm: TALENT_POOL, location: null })).toBe("Planner (talent pool)");
  });
});

describe("searchFromJobIntake (Dec 31 2026: start a role from the hiring firm)", () => {
  it("fills role, city, pay and must-haves from the newest Job intake, tied to the firm", async () => {
    const { searchFromJobIntake, answerMap } = await import("@/lib/searches");
    const newest = { a1: { q: "Title of the role they're filling", a: "Lead Advisor" }, a2: { q: "Office location(s)", a: "Dallas, TX" },
      a3: { q: "Work setting", a: "Hybrid" }, a4: { q: "Base salary range (low)", a: "120000" }, a5: { q: "Base salary range (high)", a: "150000" },
      a6: { q: "Must-have licenses and designations", a: ["Series 65", "CFP"] }, a7: { q: "Minimum book the advisor should bring", a: "$50M" } };
    const older = { b1: { q: "Role you're hiring for", a: "Paraplanner" }, b2: { q: "Office location or remote", a: "Austin, TX" } };
    const d = searchFromJobIntake({ id: "L1", name: "Harbor Wealth" }, [newest, older]);
    expect(d.hiring_firm).toBe("Harbor Wealth");
    expect(d.hiring_firm_lead_id).toBe("L1");
    expect(d.title).toBe("Lead Advisor");
    expect(d.location).toBe("Dallas, TX");
    expect(d.remote).toBe(true);
    expect([d.comp_min, d.comp_max]).toEqual(["120000", "150000"]);
    expect(d.req.licenses).toBe("Series 65");
    expect(d.req.designations).toBe("CFP");
    expect(d.req.states).toBe("TX");
    expect(d.req.must_haves).toContain("Book of $50M");
    expect(answerMap([newest, older])["office location or remote"]).toBe("Austin, TX");
  });
  it("leaves blanks blank when there is no intake", async () => {
    const { searchFromJobIntake } = await import("@/lib/searches");
    const d = searchFromJobIntake({ id: "L2", name: "Acme" }, []);
    expect([d.title, d.location, d.comp_min]).toEqual(["", "", ""]);
    expect(d.hiring_firm_lead_id).toBe("L2");
  });
});
