import { describe, expect, it } from "vitest";
import {
  MODULE_SLUGS, METRICS, STARTER, canFinish, change, contract, currentStage, guarantee, headlineMetric, isLate, modulesForSteps,
  monthKey, moduleStages, nextRecurring, prevMonth, rollup, serviceHealth, starterItems, stepOfModule, type WorkItem,
} from "@/lib/serviceOps";

const NOW = new Date("2026-12-17T18:00:00Z");
const item = (p: Partial<WorkItem> = {}): WorkItem => ({ id: "i", client_id: "c", module: "seo", stage: 0, title: "x", status: "todo", due_on: "2026-12-20", needs_approval: false, approval_status: null, ...p });

describe("services and steps (newlightgen.com)", () => {
  it("Step One is Get Found, Step Two is Fill the Calendar (with Market Research)", () => {
    expect(MODULE_SLUGS).toEqual(["market-research", "website", "seo", "ai-visibility", "social-media", "ads", "landing-pages", "funnels"]);
    expect(modulesForSteps([1])).toEqual(["website", "seo", "ai-visibility", "social-media"]);
    expect(modulesForSteps([2])).toEqual(["market-research", "ads", "landing-pages", "funnels"]);
    expect(modulesForSteps([3])).toEqual([]);
    expect(stepOfModule("market-research")).toBe(2); // Dec 18 2026: Market Research is Step Two
  });
  it("every service has four stages, a headline number and starter work inside its stages", () => {
    for (const m of MODULE_SLUGS) {
      expect(moduleStages(m)).toHaveLength(4);
      expect(headlineMetric(m)).toBeTruthy();
      expect(METRICS[m].length).toBeGreaterThan(1);
      expect(STARTER[m].every((t) => t.stage >= 0 && t.stage < 4 && t.days > 0)).toBe(true);
    }
    expect(headlineMetric("overall")?.k).toBe("pipeline_value");
  });
});

describe("starter work", () => {
  it("dates each piece from the start date and keeps approvals and monthly work", () => {
    const rows = starterItems("c1", "ads", "2026-12-17");
    expect(rows[0]).toMatchObject({ client_id: "c1", module: "ads", stage: 0, due_on: "2026-12-22", needs_approval: true, recurrence: null, status: "todo" });
    expect(rows.filter((r) => r.recurrence === "monthly")).toHaveLength(2);
  });
});

describe("work rules", () => {
  it("late = open, past due, and not sitting with the client", () => {
    expect(isLate(item({ due_on: "2026-12-16" }), "2026-12-17")).toBe(true);
    expect(isLate(item({ due_on: "2026-12-16", status: "waiting_client" }), "2026-12-17")).toBe(false);
    expect(isLate(item({ due_on: "2026-12-16", status: "done" }), "2026-12-17")).toBe(false);
    expect(isLate(item({ due_on: null }), "2026-12-17")).toBe(false);
  });
  it("approval work can't be finished until the client approves", () => {
    expect(canFinish(item({ needs_approval: true })).ok).toBe(false);
    expect(canFinish(item({ needs_approval: true, approval_status: "pending" })).why).toMatch(/Waiting/);
    expect(canFinish(item({ needs_approval: true, approval_status: "changes" })).why).toMatch(/changes/);
    expect(canFinish(item({ needs_approval: true, approval_status: "approved" })).ok).toBe(true);
    expect(canFinish(item()).ok).toBe(true);
  });
  it("monthly work comes back a month after its due date", () => {
    expect(nextRecurring(item({ recurrence: "monthly", due_on: "2026-12-20" }))?.due_on).toBe("2027-01-20");
    expect(nextRecurring(item())).toBeNull();
  });
  it("the current stage is the earliest with open one-off work", () => {
    expect(currentStage([item({ stage: 2 }), item({ stage: 1, status: "done" }), item({ stage: 3, recurrence: "monthly" })], 4)).toBe(2);
    expect(currentStage([item({ stage: 0, status: "done" })], 4)).toBe(3);
  });
  it("rolls up open, late, due soon, waiting and done this month", () => {
    const r = rollup([
      item({ due_on: "2026-12-10" }),
      item({ due_on: "2026-12-20" }),
      item({ status: "waiting_client", approval_status: "pending", sent_for_approval_at: "2026-12-01T00:00:00Z" }),
      item({ status: "done", done_at: "2026-12-05T00:00:00Z" }),
    ], NOW);
    expect(r).toEqual({ open: 3, late: 1, dueSoon: 2, waiting: 1, waitingOld: 1, doneMonth: 1 });
  });
});

describe("monthly numbers", () => {
  it("months and change from last month", () => {
    expect(monthKey(new Date(2026, 11, 17))).toBe("2026-12-01");
    expect(prevMonth("2026-01-01")).toBe("2025-12-01");
    const rows = [{ client_id: "c", module: "ads", metric: "booked", period: "2026-12-01", value: 9 }, { client_id: "c", module: "ads", metric: "booked", period: "2026-11-01", value: 6 }];
    expect(change(rows, "c", "ads", "booked", "2026-12-01")).toEqual({ now: 9, prev: 6, delta: 3 });
    expect(change(rows, "c", "ads", "booked", "2026-11-01").delta).toBeNull();
  });
});

describe("90-day ROI promise", () => {
  const start = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 86400000).toISOString();
  it("not started without a start date or an initial investment", () => {
    expect(guarantee({ startedAt: null, target: 10000, generated: 0 }, NOW).state).toBe("not_started");
    expect(guarantee({ startedAt: start(5), target: 0, generated: 0 }, NOW).state).toBe("not_started");
  });
  it("hit once the pipeline returns the investment", () => {
    expect(guarantee({ startedAt: start(40), target: 10000, generated: 12000 }, NOW)).toMatchObject({ state: "hit", pct: 120 });
  });
  it("gives three weeks to ramp, then expects a steady pace", () => {
    expect(guarantee({ startedAt: start(15), target: 10000, generated: 0 }, NOW).state).toBe("on_track");
    expect(guarantee({ startedAt: start(56), target: 10000, generated: 6000 }, NOW).state).toBe("on_track");
    expect(guarantee({ startedAt: start(56), target: 10000, generated: 2000 }, NOW).state).toBe("behind");
    expect(guarantee({ startedAt: start(95), target: 10000, generated: 9000 }, NOW)).toMatchObject({ state: "past_90", daysLeft: 0 });
  });
});

describe("contract", () => {
  it("renews 12 months after signing", () => {
    expect(contract("2026-01-10T00:00:00Z", NOW)).toEqual({ renews: "2027-01-10", daysToRenewal: 24 });
    expect(contract(null, NOW).renews).toBeNull();
  });
});

describe("serviceHealth", () => {
  const ok = { state: "on_track", day: 30, daysLeft: 60, target: 1, generated: 1, pct: 50, label: "" } as const;
  const base = { services: ["seo", "ads"], started: ["seo", "ads"], work: { open: 2, late: 0, dueSoon: 0, waiting: 0, waitingOld: 0, doneMonth: 1 },
    resultsThisMonth: [], resultsLastMonth: ["seo", "ads"], guarantee: ok, activatedAt: "2026-09-01T00:00:00Z", setupOpen: 0, daysToRenewal: 200 };
  it("green when everything is moving", () => {
    expect(serviceHealth(base as any, NOW).flag).toBe("green");
  });
  it("flags services never started, late work, behind on the return and missing results", () => {
    const h = serviceHealth({ ...base, started: ["seo"], work: { ...base.work, late: 3 }, guarantee: { ...ok, state: "behind" }, resultsLastMonth: [] } as any, NOW);
    expect(h.flag).toBe("red");
    expect(h.reasons.map((r) => r.text)).toEqual([
      "1 service not started: Ads", "3 pieces of work late", "Behind on the 90-day return (50%, day 30)", "Last month's results missing: SEO",
    ]);
  });
  it("past day 90 is red; renewal coming up is yellow", () => {
    expect(serviceHealth({ ...base, guarantee: { ...ok, state: "past_90" } } as any, NOW).flag).toBe("red");
    expect(serviceHealth({ ...base, daysToRenewal: 30 } as any, NOW).reasons[0].text).toBe("Renews in 30 days");
  });
});

import { moneyFor } from "@/lib/serviceOps";
describe("moneyFor", () => {
  it("finds the next charge and what's late or failed", () => {
    const rows = [
      { client_id: "c", due_date: "2026-12-01", amount: 500, status: "scheduled", label: "Monthly" },
      { client_id: "c", due_date: "2026-12-10", amount: 200, status: "failed", label: "Setup" },
      { client_id: "c", due_date: "2027-01-01", amount: 500, status: "scheduled", label: "Monthly" },
      { client_id: "c", due_date: "2026-11-01", amount: 500, status: "paid", label: "Monthly" },
      { client_id: "x", due_date: "2026-12-01", amount: 9, status: "scheduled", label: "" },
    ];
    const m = moneyFor(rows, "c", "2026-12-17");
    expect(m.next?.due_date).toBe("2027-01-01");
    expect(m).toMatchObject({ lateCount: 2, lateAmount: 700, failed: 1 });
  });
});
