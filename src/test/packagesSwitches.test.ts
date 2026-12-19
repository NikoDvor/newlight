import { describe, it, expect } from "vitest";
import { buildPlan, DEFAULT_PACKAGES } from "@/lib/packages";

const base = { pkg: DEFAULT_PACKAGES.growth, setup: 10000, monthly: 5000, cadence: "monthly" as const, paymentPlan: false, ongoing: "retainer" as const, signDate: new Date(Date.UTC(2026, 11, 18)) };

describe("Onboarding Prep (2) switches in the plan", () => {
  it("no recurring fee = setup only, no guarantee", () => {
    const p = buildPlan({ ...base, recurring: false });
    expect(p.lines.map((l) => l.kind)).toEqual(["setup"]);
    expect(p.guaranteeEnds).toBeNull();
    expect(p.firstYearTotal).toBe(10000);
    expect(p.milestones.length).toBe(0);
  });
  it("annual without recurring drops the renewal", () => {
    const p = buildPlan({ ...base, cadence: "annual", recurring: false });
    expect(p.lines.some((l) => l.kind === "annual_renewal")).toBe(false);
  });
  it("tax goes on top of every known charge", () => {
    const p = buildPlan({ ...base, taxRate: 6.25 });
    const setup = p.lines.find((l) => l.kind === "setup")!;
    expect(setup.amount).toBe(10000);
    expect(setup.tax).toBe(625);
    expect(p.taxRate).toBe(6.25);
    expect(p.firstYearTax).toBeGreaterThan(625);
  });
  it("defaults are unchanged", () => {
    const a = buildPlan(base), b = buildPlan({ ...base, recurring: true, taxRate: 0 });
    expect(b).toEqual(a);
  });
});
