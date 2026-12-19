import { describe, it, expect } from "vitest";
import { commissionEligibility, emptySetup, parseSetup, setupReady, type CommissionSetup } from "@/lib/commissionEligibility";

const ready = (): CommissionSetup => ({ ...emptySetup(), series65_done: true, attorney_done: true, agreement_done: true, disclosure_done: true, bad_actor_done: true });

describe("commission eligibility", () => {
  it("only RIAs and hybrids", () => {
    expect(commissionEligibility("insurance", ready()).ok).toBe(false);
    expect(commissionEligibility("advisor", ready()).ok).toBe(false);
    expect(commissionEligibility("ria", ready()).ok).toBe(true);
    expect(commissionEligibility("hybrid", ready()).note).toMatch(/advisory fees only/);
    expect(commissionEligibility("", ready()).ok).toBe(false);
  });
  it("locked until every paperwork switch is on", () => {
    expect(setupReady(emptySetup())).toBe(false);
    expect(commissionEligibility("ria", emptySetup()).reason).toMatch(/isn't switched on/);
    expect(commissionEligibility("ria", { ...ready(), attorney_done: false }).ok).toBe(false);
    expect(commissionEligibility("ria", { ...ready(), bad_actor_done: false }).ok).toBe(false);
    expect(setupReady(ready())).toBe(true);
  });
  it("parses stored JSON safely", () => {
    expect(parseSetup("not json")).toEqual(emptySetup());
    expect(parseSetup(JSON.stringify({ series65_done: true, licensed: [] })).series65_done).toBe(true);
  });
});
