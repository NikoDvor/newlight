import { describe, it, expect } from "vitest";
import { csvToPool, digits10, guessPoolMapping, poolSummary } from "@/lib/firmLeadPool";

describe("firm lead pool", () => {
  it("guesses CSV columns", () => {
    const m = guessPoolMapping(["Company Name", "Contact", "Phone Number", "Email", "City", "State", "Zip Code"]);
    expect(m).toMatchObject({ business_name: "Company Name", contact_name: "Contact", phone: "Phone Number", email: "Email", city: "City", state: "State", zip: "Zip Code" });
  });

  it("turns a CSV into pool rows, dropping blanks and duplicates", () => {
    const csv = "Company Name,Contact,Phone,City,State\nSmile Dental,Dr Ana,(512) 555-0100,Austin,tx\nSmile Dental,Dr Ana,512-555-0100,Austin,TX\n,,,,\nNo Phone Co,Bo,,Dallas,TX\n";
    const { rows, skipped } = csvToPool(csv, guessPoolMapping(["Company Name", "Contact", "Phone", "City", "State"]), { consent: "Purchased list, DNC-scrubbed 12/2026", isBusiness: true, listName: "Dentists" });
    expect(rows).toHaveLength(2);
    expect(skipped).toBe(1); // the duplicate; empty lines are dropped by the CSV reader
    expect(rows[0]).toMatchObject({ business_name: "Smile Dental", phone_normalized: "5125550100", state: "TX", source: "csv:Dentists", consent_source: "Purchased list, DNC-scrubbed 12/2026", is_business: true });
    expect(rows[1].phone_normalized).toBeNull();
  });

  it("normalizes phones to 10 digits", () => {
    expect(digits10("+1 (805) 340-8945")).toBe("8053408945");
    expect(digits10("555-0100")).toBe("");
  });

  it("summarizes what's available by city", () => {
    const s = poolSummary([
      { state: "TX", city: "Austin", status: "new", assigned_to: null },
      { state: "TX", city: "Austin", status: "new", assigned_to: null },
      { state: "TX", city: "Dallas", status: "new", assigned_to: null },
      { state: "TX", city: "Austin", status: "working", assigned_to: "u1" },
      { state: "CO", city: "Denver", status: "dnc", assigned_to: null },
    ]);
    expect(s).toMatchObject({ total: 5, available: 3, assigned: 1, dnc: 1, states: ["TX"] });
    expect(s.cities[0]).toEqual({ city: "Austin, TX", count: 2 });
  });
});
