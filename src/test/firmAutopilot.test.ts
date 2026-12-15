import { describe, it, expect } from "vitest";
import { refillNeed, pullPlans, type AutoRule } from "../../supabase/functions/_shared/firmAutopilotRules";

const base: AutoRule = { rep_user_id: "u1", rep_name: "Sam", active: true, sources: ["npi", "sos"], states: ["co"], cities: ["Denver"], zips: null, specialties: ["Dentist"], daily_dials: 40, pull_size: 100 };

describe("firm lead autopilot", () => {
  it("tops a list up to the pull size once it drops below ~two days of dialing", () => {
    expect(refillNeed(base, 80)).toBe(0); // threshold = 80
    expect(refillNeed(base, 79)).toBe(21);
    expect(refillNeed(base, 30)).toBe(70);
    expect(refillNeed({ ...base, refill_below: 20 }, 30)).toBe(0);
    expect(refillNeed({ ...base, auto_refill: false }, 0)).toBe(0);
    expect(refillNeed({ ...base, active: false }, 0)).toBe(0);
    expect(refillNeed({ ...base, rep_user_id: null }, 0)).toBe(0);
    expect(refillNeed({ ...base, pull_size: 5000 }, 0)).toBe(500); // capped
  });
  it("plans registry pulls from the salesman's sources and territory", () => {
    const p = pullPlans(base, 70);
    expect(p).toEqual([
      { source: "npi", filters: { state: "CO", city: "Denver", specialty: "Dentist", org_only: true, max: 70 } },
      { source: "sos", filters: { sos_state: "CO", city: "Denver", max: 70 } },
    ]);
    expect(pullPlans({ ...base, states: ["TX"], sources: ["sos"] }, 50)).toEqual([]); // no TX registry yet
    expect(pullPlans({ ...base, states: [] }, 50)).toEqual([]); // no state = can't search safely
    expect(pullPlans({ ...base, zips: ["80202", "80203"], sources: ["npi"] }, 10)[0].filters).toMatchObject({ zips: "80202,80203", max: 50 });
    expect(pullPlans({ ...base, specialties: ["A", "B", "C", "D"], cities: ["X", "Y", "Z"] }, 100).length).toBe(6); // capped per night
  });
});
