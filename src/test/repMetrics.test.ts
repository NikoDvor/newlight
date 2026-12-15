import { describe, it, expect } from "vitest";
import { workdaysSoFar, pace, topObjection } from "@/lib/repMetrics";

describe("repMetrics", () => {
  const week = { start: new Date(2026, 11, 14), end: new Date(2026, 11, 21) }; // Mon Dec 14 – Mon Dec 21
  it("counts working days so far, today included", () => {
    expect(workdaysSoFar(week.start, week.end, new Date(2026, 11, 14, 9))).toBe(1);
    expect(workdaysSoFar(week.start, week.end, new Date(2026, 11, 16, 9))).toBe(3);
    expect(workdaysSoFar(week.start, week.end, new Date(2026, 11, 20, 9))).toBe(5); // Sunday
  });
  it("scales the weekly dial target to working days so far", () => {
    const now = new Date(2026, 11, 15, 12);
    const day = { start: new Date(2026, 11, 15), end: new Date(2026, 11, 16) };
    const calls = [
      { called_at: new Date(2026, 11, 14, 10).toISOString(), outcome: "booked" },
      { called_at: new Date(2026, 11, 15, 10).toISOString(), outcome: "talked" },
    ];
    const p = pace(calls, { daily_dials: 40, weekly_meetings: 5 }, week, day, now);
    expect(p.find((x) => x.k === "today")).toMatchObject({ have: 1, want: 40 });
    expect(p.find((x) => x.k === "week")).toMatchObject({ have: 2, want: 80 });
    expect(p.find((x) => x.k === "booked")).toMatchObject({ have: 1, want: 5 });
    expect(pace(calls, null, week, day, now)[0].want).toBeNull();
  });
  it("finds the top objection in the window and its save rate", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    const c = (o: string, outcome: string, daysAgo = 1) => ({ objection: o, outcome, called_at: new Date(now.getTime() - daysAgo * 864e5).toISOString() });
    const out = topObjection([c("Spouse", "booked"), c("Spouse", "not_interested"), c("Fees", "callback"), c("Fees", "talked", 40), c("Fees", "talked", 45)], 30, now);
    expect(out).toEqual({ objection: "Spouse", n: 2, savePct: 50 });
    expect(topObjection([], 30, now)).toBeNull();
  });
});
