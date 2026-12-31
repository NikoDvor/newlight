import { describe, it, expect } from "vitest";
import { dialBlockers, parseStates, type GuardData } from "@/lib/firmDialGuard";

const g = (p: Partial<GuardData> = {}): GuardData => ({ dnc: new Set(), leadState: new Map([["5125550100", "TX"], ["3055550100", "FL"]]), licensed: null, start: "08:00", end: "21:00", ...p });
const at = (iso: string) => new Date(iso);

// Dec 31 2026 (Niko): firms have no dialing restrictions. The guard never blocks a call.
describe("firm dial guard", () => {
  it("never blocks: do-not-call, licensed states, hours, registry", () => {
    expect(dialBlockers("+1 512 555 0100", g({ dnc: new Set(["5125550100"]) }), at("2026-12-16T18:00:00Z"))).toEqual([]);
    expect(dialBlockers("5125550100", g({ licensed: ["CA"] }), at("2026-12-16T18:00:00Z"))).toEqual([]);
    expect(dialBlockers("5125550100", g(), at("2026-12-16T12:00:00Z"))).toEqual([]); // 6 AM Austin
    expect(dialBlockers("8055550100", g({ registry: { checkedOn: null } }), at("2026-12-16T20:00:00Z"))).toEqual([]);
    expect(dialBlockers("555-0100", g())).toEqual([]);
  });
  it("reads licensed states", () => {
    expect(parseStates("ca, tx / az")).toEqual(["CA", "TX", "AZ"]);
    expect(parseStates("")).toBeNull();
  });
});
