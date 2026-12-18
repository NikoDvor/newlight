import { describe, expect, it } from "vitest";
import { dayView, missingInstances, occursOn, upcoming, type Todo } from "@/lib/todos";

const T = (o: Partial<Todo>): Todo => ({ id: Math.random().toString(36).slice(2), user_id: "u", title: "x", due_on: "2026-12-18", source: "manual", ...o });

describe("repeating items", () => {
  it("daily, weekly (same weekday), monthly (clamped to month end)", () => {
    expect(occursOn({ due_on: "2026-12-18", recur: "daily" }, "2026-12-20")).toBe(true);
    expect(occursOn({ due_on: "2026-12-18", recur: "daily" }, "2026-12-17")).toBe(false);
    expect(occursOn({ due_on: "2026-12-18", recur: "weekly" }, "2026-12-25")).toBe(true);
    expect(occursOn({ due_on: "2026-12-18", recur: "weekly" }, "2026-12-24")).toBe(false);
    expect(occursOn({ due_on: "2027-01-31", recur: "monthly" }, "2027-02-28")).toBe(true);
    expect(occursOn({ due_on: "2027-01-31", recur: "monthly" }, "2027-03-31")).toBe(true);
    expect(occursOn({ due_on: "2026-12-18", recur: "daily", ended_on: "2026-12-19" }, "2026-12-20")).toBe(false);
  });
  it("creates today's row once", () => {
    const t = T({ id: "t1", is_template: true, recur: "daily", due_on: "2026-12-01" });
    expect(missingInstances([t], "2026-12-18").map((x) => x.id)).toEqual(["t1"]);
    expect(missingInstances([t, T({ template_id: "t1", due_on: "2026-12-18" })], "2026-12-18")).toEqual([]);
  });
});

describe("today's list", () => {
  it("carries unticked items over, keeps today's ticks, drops old ticks", () => {
    const rows = dayView([
      T({ id: "a", due_on: "2026-12-16" }),
      T({ id: "b", due_on: "2026-12-17", done_at: "2026-12-17T20:00:00Z" }),
      T({ id: "c", due_on: "2026-12-17", done_at: "2026-12-18T09:00:00Z" }),
      T({ id: "d", due_on: "2026-12-18", source: "claude" }),
      T({ id: "e", due_on: "2026-12-19" }),
    ], "2026-12-18", "2026-12-18");
    expect(rows.map((r) => r.item.id)).toEqual(["d", "a", "c"]);
    expect(rows.find((r) => r.item.id === "a")!.carriedFrom).toBe("2026-12-16");
  });
  it("a repeating item carries only its newest unticked day", () => {
    const rows = dayView([
      T({ id: "t", is_template: true, recur: "daily", due_on: "2026-12-01" }),
      T({ id: "y1", template_id: "t", due_on: "2026-12-16" }),
      T({ id: "y2", template_id: "t", due_on: "2026-12-17" }),
    ], "2026-12-18", "2026-12-18");
    expect(rows.map((r) => r.item.id)).toEqual(["y2"]);
  });
  it("future days preview repeating items; coming-up counts", () => {
    const items = [T({ id: "t", is_template: true, recur: "weekly", due_on: "2026-12-18" }), T({ id: "s", due_on: "2026-12-21" })];
    expect(dayView(items, "2026-12-25", "2026-12-18").map((r) => r.preview)).toEqual([true]);
    expect(upcoming(items, "2026-12-18").find((u) => u.day === "2026-12-21")!.open).toBe(1);
  });
});

import { nextRemindAt } from "@/lib/todos";
import { nextRemindAt as edgeNext } from "../../supabase/functions/_shared/todoReminderRules";
describe("nextRemindAt", () => {
  const now = new Date("2026-12-18T21:00:00Z");
  it("one-off: keeps a future time, drops a past one", () => {
    expect(nextRemindAt("2026-12-19T17:00:00Z", null, now)).toBe("2026-12-19T17:00:00.000Z");
    expect(nextRemindAt("2026-12-18T17:00:00Z", null, now)).toBeNull();
  });
  it("repeating: moves past times forward by the repeat", () => {
    expect(nextRemindAt("2026-12-18T17:00:00Z", "daily", now)).toBe("2026-12-19T17:00:00.000Z");
    expect(nextRemindAt("2026-12-10T17:00:00Z", "weekly", now)).toBe("2026-12-24T17:00:00.000Z");
    expect(nextRemindAt("2026-11-18T17:00:00Z", "monthly", now)).toBe("2027-01-18T17:00:00.000Z");
  });
  it("edge copy matches", () => {
    for (const r of [null, "daily", "weekly", "monthly"] as const) expect(edgeNext("2026-12-01T09:30:00Z", r, now)).toBe(nextRemindAt("2026-12-01T09:30:00Z", r, now));
  });
});
