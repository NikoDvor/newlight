import { describe, it, expect } from "vitest";
import { stateDayWindow, federalHolidays, stateCap } from "../../supabase/functions/_shared/stateCallRules";
import { canContact } from "@/lib/voiceRules";

describe("state call rules (Dec 28 2026)", () => {
  const dec = new Date("2026-12-28T18:00:00Z");
  it("federal 8–9 for states without rules; stricter windows where set", () => {
    expect(stateDayWindow("CA", 1, "2026-12-28", dec)).toEqual([480, 1260]);
    expect(stateDayWindow("RI", 6, "2026-12-26", dec)).toEqual([600, 1020]);
    expect(stateDayWindow("TX", 0, "2026-12-27", dec)).toEqual([720, 1260]);
    expect(stateDayWindow("PA", 1, "2026-12-28", dec)).toEqual([540, 1140]);
  });
  it("Sunday and holiday bans", () => {
    expect(stateDayWindow("PA", 0, "2026-12-27", dec)).toBeNull();
    expect(stateDayWindow("AL", 4, "2026-12-25", dec)).toBeNull();
    expect(stateDayWindow("FL", 4, "2026-12-25", dec)).toEqual([480, 1200]);
    expect(federalHolidays(2026).has("2026-11-26")).toBe(true);
    expect(federalHolidays(2027).has("2027-07-05")).toBe(true); // July 4 on a Sunday → Monday
  });
  it("Pennsylvania's rule only counts from Oct 18 2026", () => {
    expect(stateDayWindow("PA", 0, "2026-10-11", new Date("2026-10-11T18:00:00Z"))).toEqual([480, 1260]);
  });
  it("cap is 3 everywhere; canContact blocks a closed day", () => {
    expect(stateCap("CA")).toBe(3);
    const sunPa = canContact({ channel: "call", state: "PA", now: new Date("2027-01-03T17:00:00Z"), mode: "enforce" });
    expect(sunPa.level).toBe("block");
    expect(sunPa.reasons.join()).toMatch(/no sales calls today/);
  });
});
