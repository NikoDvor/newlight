import { describe, it, expect } from "vitest";
import { dialBlockers, parseStates, type GuardData } from "@/lib/firmDialGuard";

const g = (p: Partial<GuardData> = {}): GuardData => ({ dnc: new Set(), leadState: new Map([["5125550100", "TX"], ["3055550100", "FL"]]), licensed: null, start: "08:00", end: "21:00", ...p });
const at = (iso: string) => new Date(iso);

describe("firm dial guard", () => {
  it("allows a normal call", () => {
    expect(dialBlockers("(512) 555-0100", g(), at("2026-12-16T18:00:00Z"))).toEqual([]); // noon in Austin
  });
  it("blocks do-not-call numbers", () => {
    expect(dialBlockers("+1 512 555 0100", g({ dnc: new Set(["5125550100"]) }), at("2026-12-16T18:00:00Z"))[0]).toMatch(/do-not-call/);
  });
  it("blocks states the salesperson isn't licensed in", () => {
    expect(dialBlockers("5125550100", g({ licensed: ["CA", "AZ"] }), at("2026-12-16T18:00:00Z"))[0]).toMatch(/licensed in TX/);
    expect(dialBlockers("5125550100", g({ licensed: ["TX"] }), at("2026-12-16T18:00:00Z"))).toEqual([]);
  });
  it("blocks outside calling hours in the lead's time zone, with Florida's 8 PM end", () => {
    expect(dialBlockers("5125550100", g(), at("2026-12-16T12:00:00Z"))[0]).toMatch(/Outside calling hours/); // 6 AM Austin
    expect(dialBlockers("3055550100", g(), at("2026-12-17T01:30:00Z"))[0]).toMatch(/FL/); // 8:30 PM Miami
    expect(dialBlockers("5125550100", g({ end: "17:00" }), at("2026-12-16T23:30:00Z"))[0]).toMatch(/Outside/); // firm ends at 5 PM
  });
  it("rejects junk numbers", () => {
    expect(dialBlockers("555-0100", g())).toEqual(["Not a valid 10-digit number"]);
  });
  it("reads licensed states", () => {
    expect(parseStates("ca, tx / az")).toEqual(["CA", "TX", "AZ"]);
    expect(parseStates("")).toBeNull();
  });
});

describe("national DNC registry check", () => {
  const base = { dnc: new Set<string>(), leadState: new Map([["8055550100", "CA"]]), licensed: null, start: "08:00", end: "21:00" };
  const noon = new Date("2026-12-16T20:00:00Z"); // noon in CA
  it("is skipped for business-only or demo firms", () => {
    expect(dialBlockers("8055550100", { ...base, registry: null }, noon)).toEqual([]);
  });
  it("blocks when never checked or older than 31 days", () => {
    expect(dialBlockers("8055550100", { ...base, registry: { checkedOn: null } }, noon).join()).toMatch(/registry/);
    expect(dialBlockers("8055550100", { ...base, registry: { checkedOn: "2026-11-01" } }, noon).join()).toMatch(/registry/);
  });
  it("allows a check within 31 days", () => {
    expect(dialBlockers("8055550100", { ...base, registry: { checkedOn: "2026-12-01" } }, noon)).toEqual([]);
  });
});
