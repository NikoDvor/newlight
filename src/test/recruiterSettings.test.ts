import { describe, it, expect } from "vitest";
import { emptyRecruiterSetup, recruiterSetupProblems, recruiterWaiting, recruiterRow, isDialingDay } from "@/lib/recruiterSettings";

describe("recruiter connections and add-ons (Dec 23 2026)", () => {
  it("defaults: weekdays on, 200–350 a day (4 pulls of 50), 120 firms / 80 candidates, Loxo history in", () => {
    const s = emptyRecruiterSetup();
    expect(s.dialing_days).toEqual([1, 2, 3, 4, 5]);
    expect([s.daily_min, s.daily_max, s.firm_share, s.candidate_share, s.pulls_per_night, s.leads_per_pull]).toEqual([200, 350, 120, 80, 4, 50]);
    expect(s.ats_history_import && s.push_calls_to_ats).toBe(true);
    expect(recruiterSetupProblems(s)).toEqual([]);
  });
  it("blocks a bad load and pulls without the data-provider confirmation", () => {
    const s = { ...emptyRecruiterSetup(), firm_share: 300, claude_pull_enabled: true };
    const p = recruiterSetupProblems(s).join(" ");
    expect(p).toMatch(/more than the daily cap/);
    expect(p).toMatch(/data-provider/);
  });
  it("in-app calling needs the recording announcement", () => {
    const s = emptyRecruiterSetup(); s.addons.in_app_calling = true;
    expect(recruiterSetupProblems(s).join(" ")).toMatch(/recording/);
    expect(recruiterWaiting(s).join(" ")).toMatch(/recording/);
  });
  it("row never carries a key and stamps the acknowledgment", () => {
    const r = recruiterRow("c1", { ...emptyRecruiterSetup(), data_provider_ack: true }, null, "2026-12-23T00:00:00Z");
    expect(r.data_provider_ack_at).toBe("2026-12-23T00:00:00Z");
    expect(Object.keys(r).some((k) => /key|password|token/i.test(k))).toBe(false);
  });
  it("dialing day follows the account's time zone", () => {
    const sunNightLA = new Date("2026-12-28T06:30:00Z"); // Sun 10:30 PM in LA, Mon in New York
    expect(isDialingDay([1, 2, 3, 4, 5], "America/Los_Angeles", sunNightLA)).toBe(false);
    expect(isDialingDay([1, 2, 3, 4, 5], "America/New_York", sunNightLA)).toBe(true);
  });
});

import { pullTimes } from "@/lib/recruiterSettings";
describe("overnight pull times (Dec 23 2026)", () => {
  it("four pulls one usage window apart, the last done before the 7:45 release", () => {
    expect(pullTimes(4)).toEqual(["14:30", "19:30", "00:30", "05:30"]);
    expect(pullTimes(3)).toEqual(["19:30", "00:30", "05:30"]);
  });
});
