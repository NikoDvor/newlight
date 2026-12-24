import { describe, it, expect } from "vitest";
import { pickDemos, demoLabel } from "@/lib/demoAccounts";

describe("demo accounts in the switcher", () => {
  it("picks one per type, sales demo first, in a fixed order", () => {
    const rows = [
      { id: "r", firm_type: "recruiter", business_name: "Squarely Financial" },
      { id: "a2", firm_type: "advisor", business_name: "B", sales_demo: false },
      { id: "a1", firm_type: "advisor", business_name: "Z", sales_demo: true },
      { id: "x", firm_type: "ria", business_name: "Cedar", sales_demo: true },
    ];
    expect(pickDemos(rows).map((r) => r.id)).toEqual(["x", "a1", "r"]);
    expect(demoLabel("insurance")).toBe("Insurance");
  });
});
