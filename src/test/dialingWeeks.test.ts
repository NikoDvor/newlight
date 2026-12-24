import { describe, it, expect } from "vitest";
import { weekStartOf, nextWeekStart, daysForWeek, isDialingDate, daysLabel, needsDialingTodo, localDay } from "@/lib/dialingWeeks";

describe("week-by-week dialing days (Dec 23 2026)", () => {
  it("weeks start Monday", () => {
    expect(weekStartOf("2026-12-23")).toBe("2026-12-21");
    expect(weekStartOf("2026-12-27")).toBe("2026-12-21"); // Sunday belongs to the week before
    expect(nextWeekStart("2026-12-23")).toBe("2026-12-28");
  });
  it("a week's own choice wins; untouched weeks use the default", () => {
    const weeks = [{ week_start: "2026-12-28", days: [4, 2] }];
    expect(daysForWeek(weeks, [1, 2, 3, 4, 5], "2026-12-28")).toEqual({ days: [2, 4], custom: true });
    expect(daysForWeek(weeks, [1, 2, 3, 4, 5], "2027-01-04")).toEqual({ days: [1, 2, 3, 4, 5], custom: false });
    expect(isDialingDate(weeks, [1, 2, 3, 4, 5], "2026-12-29")).toBe(true);  // Tue
    expect(isDialingDate(weeks, [1, 2, 3, 4, 5], "2026-12-28")).toBe(false); // Mon, not picked that week
    expect(daysLabel([4, 2])).toBe("Tue, Thu");
    expect(daysLabel([])).toBe("No dialing");
  });
  it("local day follows the account's time zone", () => {
    expect(localDay(new Date("2026-12-28T06:30:00Z"), "America/Los_Angeles")).toBe("2026-12-27");
    expect(localDay(new Date("2026-12-28T06:30:00Z"), "America/New_York")).toBe("2026-12-28");
  });
  it("Jordan's to-do: only when it makes sense", () => {
    const base = { live: true, signalLeadsOn: true, weeks: [] as { week_start: string; days: number[] }[] };
    expect(needsDialingTodo({ ...base, today: "2026-12-22" })).toBeNull();                       // Tue: too early
    expect(needsDialingTodo({ ...base, today: "2026-12-25" })).toEqual({ due: "2026-12-27", weekStart: "2026-12-28" }); // Fri
    expect(needsDialingTodo({ ...base, today: "2026-12-23", checkinDay: "2026-12-23" })).toEqual({ due: "2026-12-23", weekStart: "2026-12-28" }); // check-in day
    expect(needsDialingTodo({ ...base, today: "2026-12-25", weeks: [{ week_start: "2026-12-28", days: [2] }] })).toBeNull(); // already set
    expect(needsDialingTodo({ ...base, live: false, today: "2026-12-25" })).toBeNull();          // demo / not live
    expect(needsDialingTodo({ ...base, signalLeadsOn: false, today: "2026-12-25" })).toBeNull(); // add-on off
  });
});

import { shortfallStatus } from "@/lib/dialingWeeks";
describe("short morning list (Dec 23 2026)", () => {
  it("flags only on dialing days, after 8 AM, under the floor", () => {
    expect(shortfallStatus({ dialingDay: true, localHour: 9, loadedToday: 180, floor: 250 })).toEqual({ loaded: 180, floor: 250, gap: 70 });
    expect(shortfallStatus({ dialingDay: true, localHour: 7, loadedToday: 0, floor: 250 })).toBeNull();   // overnight pulls still running
    expect(shortfallStatus({ dialingDay: false, localHour: 9, loadedToday: 0, floor: 250 })).toBeNull();  // not dialing today
    expect(shortfallStatus({ dialingDay: true, localHour: 9, loadedToday: 260, floor: 250 })).toBeNull();
  });
});

describe("lead-mix-only week rows (Dec 23 2026)", () => {
  it("a week saved only for its lead mix keeps the default dialing days", async () => {
    const { daysForWeek } = await import("@/lib/dialingWeeks");
    expect(daysForWeek([{ week_start: "2026-12-28", days: null }], [1, 2, 3], "2026-12-28")).toEqual({ days: [1, 2, 3], custom: false });
  });
});
