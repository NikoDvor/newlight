import { describe, it, expect } from "vitest";
import { computeAvailableSlots, weeklyMapToRows, daysOffOf, toggleDayOff } from "@/lib/availabilitySlots";

const av = { mon: { enabled: true, start: "09:00", end: "11:00" }, tue: { enabled: true, start: "09:00", end: "11:00" }, _days_off: ["2026-12-29"] } as any;
const now = new Date("2026-12-27T20:00:00Z"); // Sunday in LA

describe("calendar days off (Dec 23 2026)", () => {
  it("reads only valid dates", () => {
    expect(daysOffOf({ _days_off: ["2026-12-29", "nope", 3] })).toEqual(["2026-12-29"]);
    expect(daysOffOf(null)).toEqual([]);
  });
  it("every picker built from availability skips the day off", () => {
    const slots = computeAvailableSlots(weeklyMapToRows(av), { durationMinutes: 60, slotIntervalMinutes: 60, minNoticeMinutes: 0, daysAhead: 4, timeZone: "America/Los_Angeles", now });
    const days = new Set(slots.map((d) => d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" })));
    expect(days.has("2026-12-28")).toBe(true);
    expect(days.has("2026-12-29")).toBe(false);
  });
  it("explicit daysOff works when the rows come from defaults", () => {
    const slots = computeAvailableSlots(weeklyMapToRows({ mon: { start: "09:00", end: "11:00" } } as any), { durationMinutes: 60, minNoticeMinutes: 0, daysAhead: 3, timeZone: "America/Los_Angeles", now, daysOff: ["2026-12-28"] });
    expect(slots.length).toBe(0);
  });
  it("toggling adds, removes, sorts and drops past days, keeping other keys", () => {
    const a = toggleDayOff({ mon: { enabled: true }, _days_off: ["2026-12-01"] }, "2026-12-31", "2026-12-23");
    expect(a._days_off).toEqual(["2026-12-31"]);
    expect(a.mon).toEqual({ enabled: true });
    expect(toggleDayOff(a, "2026-12-31", "2026-12-23")._days_off).toEqual([]);
  });
});
