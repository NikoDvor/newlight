import { describe, it, expect } from "vitest";
import { emptyRecruiterSetup, recruiterSetupProblems, recruiterWaiting, recruiterRow, isDialingDay } from "@/lib/recruiterSettings";

describe("recruiter connections and add-ons (Dec 23 2026)", () => {
  it("defaults: weekdays on, 250–350 a day, 150 firms / 100 candidates, Loxo history in", () => {
    const s = emptyRecruiterSetup();
    expect(s.dialing_days).toEqual([1, 2, 3, 4, 5]);
    expect([s.daily_min, s.daily_max, s.firm_share, s.candidate_share]).toEqual([250, 350, 150, 100]);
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
