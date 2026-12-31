import { describe, it, expect } from "vitest";
import { guessPlacementMapping, isoDate, money, placementKey, placementStatus, toPlacementRow } from "@/lib/placementImport";

describe("placement import", () => {
  const headers = ["Candidate", "Client Company", "Job Title", "Base Salary", "Placement Fee", "Start Date", "Guarantee End", "Status", "Notes"];
  it("guesses the columns", () => {
    expect(guessPlacementMapping(headers)).toEqual({ candidate: "Candidate", hiring_firm: "Client Company", role: "Job Title", salary: "Base Salary", fee: "Placement Fee", start: "Start Date", guarantee_end: "Guarantee End", status: "Status", notes: "Notes" });
  });
  it("reads money and dates", () => {
    expect(money("$120,000")).toBe(120000); expect(money("24k")).toBe(24000); expect(money("")).toBeNull();
    expect(isoDate("3/5/2026")).toBe("2026-03-05"); expect(isoDate("2026-11-01")).toBe("2026-11-01"); expect(isoDate("nope")).toBeNull();
  });
  it("works out the status", () => {
    const t = "2026-12-30";
    expect(placementStatus("Fell through", "2026-01-01", null, t)).toBe("fell_off");
    expect(placementStatus("", "2027-02-01", null, t)).toBe("offer_accepted");
    expect(placementStatus("", "2026-11-01", "2027-02-01", t)).toBe("guarantee");
    expect(placementStatus("", "2025-01-01", "2025-04-01", t)).toBe("placed");
  });
  it("builds a row and skips rows without a candidate or firm", () => {
    const map = guessPlacementMapping(headers);
    const r = toPlacementRow(["Sam Lee", "Acme Wealth", "Lead Advisor", "$150,000", "$30,000", "11/1/2026", "2/1/2027", "", ""], headers, map, "2026-12-30");
    expect(r).toMatchObject({ candidate: "Sam Lee", hiring_firm: "Acme Wealth", role: "Lead Advisor", salary: 150000, fee: 30000, start: "2026-11-01", guarantee_end: "2027-02-01", status: "guarantee" });
    expect(toPlacementRow(["", "Acme"], headers, map, "2026-12-30")).toBeNull();
  });
  it("keys a placement so the same file adds nothing twice", () => {
    expect(placementKey("c1", " Acme  Wealth", "Lead Advisor", "2026-11-01")).toBe(placementKey("c1", "acme wealth", "lead advisor", "2026-11-01"));
  });
});
