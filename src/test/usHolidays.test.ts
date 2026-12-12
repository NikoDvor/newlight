import { describe, it, expect } from "vitest";
import { usHolidayKeys, computeAvailableSlots } from "@/lib/availabilitySlots";

describe("US holidays on sales calendars", () => {
  it("knows the fixed and floating holidays", () => {
    const h = usHolidayKeys(2026);
    expect(h.has("2026-12-25")).toBe(true);
    expect(h.has("2026-11-26")).toBe(true); // Thanksgiving
    expect(h.has("2026-11-27")).toBe(true); // day after
    expect(h.has("2026-12-14")).toBe(false);
    expect(usHolidayKeys(2027).has("2027-01-18")).toBe(true); // MLK
  });
  it("skips Christmas only when asked", () => {
    const rows = [5].map((d) => ({ day_of_week: d, start_time: "09:00", end_time: "10:00", enabled: true }));
    const opts = { durationMinutes: 60, minNoticeMinutes: 0, daysAhead: 21, timeZone: "America/Los_Angeles", now: new Date("2026-12-20T08:00:00Z") };
    const all = computeAvailableSlots(rows as any, opts);
    const skip = computeAvailableSlots(rows as any, { ...opts, skipUsHolidays: true });
    expect(all.length).toBe(3); // Dec 25, Jan 1, Jan 8
    expect(skip.length).toBe(1);
  });
});
