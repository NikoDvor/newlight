import { describe, it, expect } from "vitest";
import { commissionEligibility, emptySetup, paperworkActive, parseSetup } from "@/lib/commissionEligibility";

const long = "x".repeat(50);
describe("commission eligibility", () => {
  it("firm type only: RIAs and hybrids", () => {
    expect(commissionEligibility("insurance").ok).toBe(false);
    expect(commissionEligibility("advisor").ok).toBe(false);
    expect(commissionEligibility("ria").ok).toBe(true);
    expect(commissionEligibility("hybrid").note).toMatch(/advisory fees only/);
    expect(commissionEligibility("").ok).toBe(false);
  });
  it("attorney paperwork only goes out when the switch is on and both documents have text", () => {
    expect(paperworkActive(emptySetup())).toBe(false);
    expect(paperworkActive({ ...emptySetup(), paperwork_on: true })).toBe(false);
    expect(paperworkActive({ ...emptySetup(), paperwork_on: true, agreement_text: long, disclosure_text: long })).toBe(true);
    expect(paperworkActive({ ...emptySetup(), paperwork_on: false, agreement_text: long, disclosure_text: long })).toBe(false);
  });
  it("parses stored JSON safely (older shapes too)", () => {
    expect(parseSetup("not json")).toEqual(emptySetup());
    expect(parseSetup(JSON.stringify({ series65_done: true })).paperwork_on).toBe(false);
  });
});
