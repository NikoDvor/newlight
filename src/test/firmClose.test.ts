import { describe, it, expect } from "vitest";
import { dealNameFor, householdKindFor } from "@/lib/firmClose";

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
});
