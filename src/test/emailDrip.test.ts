import { describe, it, expect } from "vitest";
import { dripOffset, emailsInWeek, newLeadsPerDay, planDay } from "@/lib/emailDrip";

describe("Mike's email drip (Dec 23 2026)", () => {
  it("4 emails in week 1, 3 in week 2, 2 in week 3, 1 in week 4, then quarterly", () => {
    expect([1, 2, 3, 4].map((w) => emailsInWeek(w as 1))).toEqual([4, 3, 2, 1]);
    expect([dripOffset(9), dripOffset(10), dripOffset(11)]).toEqual([21, 112, 203]);
  });
  it("800 a day supports about 80 new leads a day once the drip is full", () => {
    expect(newLeadsPerDay(800)).toBe(80);
  });
  it("follow-ups first, then CFP Board, then Indeed/LinkedIn, then AdvizorPro; skips leads he's talking to; dead leads only quarterly", () => {
    const rows = [
      { id: "adv", step: 0, priority: 3, next_due: "2026-12-23", status: "active" },
      { id: "cfp", step: 0, priority: 1, next_due: "2026-12-23", status: "active" },
      { id: "fup", step: 2, priority: 3, next_due: "2026-12-22", status: "active" },
      { id: "talk", step: 1, priority: 1, next_due: "2026-12-20", status: "active", talking: true },
      { id: "dead", step: 3, priority: 1, next_due: "2026-12-20", status: "active", dead: true },
      { id: "q", step: 10, priority: 3, next_due: "2026-12-23", status: "quarterly", dead: true },
      { id: "later", step: 0, priority: 1, next_due: "2026-12-24", status: "active" },
      { id: "unsub", step: 1, priority: 1, next_due: "2026-12-01", status: "unsubscribed" },
    ];
    expect(planDay(rows, "2026-12-23").send.map((r) => r.id)).toEqual(["fup", "q", "cfp", "adv"]);
    expect(planDay(rows, "2026-12-23", 2)).toMatchObject({ waiting: 2 });
  });
});
