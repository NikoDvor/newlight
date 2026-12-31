import { describe, it, expect } from "vitest";
import { dealNameFor, householdKindFor, placementRow } from "@/lib/firmClose";

describe("firm close flow", () => {
  it("names the deal after the firm or person", () => {
    expect(dealNameFor({ business_name: " Harbor Wealth ", owner_name: "Sam" })).toBe("Harbor Wealth");
    expect(dealNameFor({ business_name: null, owner_name: "Sam Ortiz" })).toBe("Sam Ortiz");
    expect(dealNameFor({ business_name: null, owner_name: null })).toBe("New prospect");
  });
  it("files people as households and companies as businesses", () => {
    expect(householdKindFor({ business_name: "The Harper Family", owner_name: null })).toBe("household");
    expect(householdKindFor({ business_name: null, owner_name: "Sam" })).toBe("household");
    expect(householdKindFor({ business_name: "Edward Jones", owner_name: "Sam" }, "recruiter", "candidate")).toBe("individual");
    expect(householdKindFor({ business_name: null, owner_name: "Sam" }, "recruiter", "salary")).toBe("business");
    expect(householdKindFor({ business_name: "Smile Dental Group", owner_name: "Ana" })).toBe("business");
  });
  it("a placed candidate's search becomes a placement with the role and hiring firm, nothing guessed (Dec 31 2026)", () => {
    const r = placementRow("h1", { title: "Lead Advisor", hiring_firm: "Harbor Wealth" }, "2027-01-04")!;
    expect(r).toMatchObject({ household_id: "h1", kind: "placement", label: "Lead Advisor", provider: "Harbor Wealth", opened_at: "2027-01-04", status: "guarantee" });
    expect(r).not.toHaveProperty("premium_amount");
    expect(placementRow("h1", { title: "Planner", hiring_firm: "Talent pool (no client yet)" }, "2027-01-04")!.provider).toBeNull();
    expect(placementRow("h1", null, "2027-01-04")).toBeNull();
  });
});
