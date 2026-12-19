import { describe, it, expect } from "vitest";
import { commissionEligibility, emptySetup, parseSetup, setupReady, type CommissionSetup } from "@/lib/commissionEligibility";

const ready = (): CommissionSetup => ({
  licensed: [{ name: "Niko", series65_passed_on: "2027-02-01", registered_states: ["MA", "NC"] }],
  attorney_name: "Jane Law", attorney_approved_on: "2027-02-10",
  disclosure_text: "NewLight is paid by the firm for introducing you; NewLight is not a client of the firm. This is a conflict of interest.",
  states: { MO: "open", NC: "licensed", TX: "licensed", WI: "not_allowed" },
});

describe("commission eligibility", () => {
  it("only RIAs and hybrids", () => {
    expect(commissionEligibility("insurance", "MO", ready()).ok).toBe(false);
    expect(commissionEligibility("advisor", "MO", ready()).ok).toBe(false);
    expect(commissionEligibility("ria", "MO", ready()).ok).toBe(true);
    expect(commissionEligibility("hybrid", "MO", ready()).note).toMatch(/advisory fees only/);
    expect(commissionEligibility("", "MO", ready()).ok).toBe(false);
  });
  it("locked until NewLight's setup is done", () => {
    expect(setupReady(emptySetup())).toBe(false);
    expect(commissionEligibility("ria", "MO", emptySetup()).reason).toMatch(/isn't set up/);
    expect(setupReady(ready())).toBe(true);
  });
  it("follows the state survey", () => {
    expect(commissionEligibility("ria", "WI", ready()).ok).toBe(false);
    expect(commissionEligibility("ria", "nc", ready()).ok).toBe(true);   // licensed person registered there
    expect(commissionEligibility("ria", "TX", ready()).ok).toBe(false);  // needs registration, none
    expect(commissionEligibility("ria", "FL", ready()).ok).toBe(false);  // not surveyed
    expect(commissionEligibility("ria", "", ready()).ok).toBe(false);
  });
  it("parses stored JSON safely", () => {
    expect(parseSetup("not json").licensed).toEqual([]);
    expect(parseSetup(JSON.stringify(ready())).attorney_name).toBe("Jane Law");
  });
});
