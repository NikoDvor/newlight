import { test, expect } from "vitest";
import { ptMidnight, ymd } from "@/lib/pacific";
import { weekStart, isoDay } from "@/lib/salesBoard";

test("Pacific day and week", () => {
  // Wed Dec 9 2026, 1pm Pacific
  const now = new Date("2026-12-09T21:00:00Z");
  expect(ptMidnight(now).toISOString()).toBe("2026-12-09T08:00:00.000Z");
  expect(weekStart(now).toISOString()).toBe("2026-12-07T08:00:00.000Z"); // Monday
  expect(isoDay(now)).toBe("2026-12-09");
  // 11pm Pacific is still the same Pacific day (07:00Z next day)
  expect(ymd(new Date("2026-12-10T07:00:00Z"))).toBe("2026-12-09");
  // Across the March DST change
  expect(ptMidnight(new Date("2026-03-08T20:00:00Z"), 1).toISOString()).toBe("2026-03-09T07:00:00.000Z");
});
