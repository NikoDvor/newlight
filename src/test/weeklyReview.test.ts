import { describe, it, expect } from "vitest";
import { buildReview, reviewPeriod, reviewDoc, type ReviewInput } from "@/lib/weeklyReview";

const base = (over: Partial<ReviewInput> = {}): ReviewInput => ({
  clientName: "Squarely Financial", firmType: "recruiter", now: new Date("2026-12-23T18:00:00Z"),
  period: { start: "2026-12-16T17:00:00.000Z", end: "2026-12-23T17:00:00.000Z", label: "x", checkinAt: "2026-12-23T17:00:00.000Z" },
  work: [], brought: null, leads: [], dials: [], outcomes: [], meetings: [], deals: [], households: [], holdings: [],
  scans: [], approvals: [], team: [], daysOff: [], tasks: [], dialingDays: [1, 2, 3, 4, 5], ...over,
});

describe("weekly review period follows the weekly check-in (Dec 23 2026)", () => {
  it("ends at the next check-in and starts at the one before", () => {
    const p = reviewPeriod([{ starts_at: "2026-12-16T17:00:00.000Z" }, { starts_at: "2026-12-23T17:00:00.000Z" }, { starts_at: "2026-12-30T17:00:00.000Z" }], new Date("2026-12-21T12:00:00Z"));
    expect(p.start).toBe("2026-12-16T17:00:00.000Z");
    expect(p.end).toBe("2026-12-23T17:00:00.000Z");
  });
  it("moving the meeting moves the report; cancelled copies are ignored", () => {
    const p = reviewPeriod([{ starts_at: "2026-12-16T17:00:00.000Z" }, { starts_at: "2026-12-23T17:00:00.000Z", attendance: "rescheduled" }, { starts_at: "2026-12-24T20:00:00.000Z" }], new Date("2026-12-21T12:00:00Z"));
    expect(p.end).toBe("2026-12-24T20:00:00.000Z");
  });
  it("falls back to last Monday–Sunday with no check-in", () => {
    const p = reviewPeriod([], new Date("2026-12-23T12:00:00"));
    expect(p.checkinAt).toBeNull();
    expect(p.label).toMatch(/no weekly check-in/);
  });
});

describe("10-section weekly review", () => {
  it("always has the 10 sections in order", () => {
    const r = buildReview(base());
    expect(r.sections.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(r.sections[6].key).toBe("stats");
    expect(r.sections[2].title).toBe("What NewLight brought");
  });
  it("signal leads count as their own prospecting, never NewLight-brought", () => {
    const r = buildReview(base({ leads: [{ created_at: "2026-12-18T10:00:00Z", lead_source: "signal", source_type: null, pipeline_stage: "cold", status: "new_lead" }] }));
    const s4 = r.sections[3];
    expect(s4.stats.find((x) => x.label === "Signal leads loaded")?.value).toBe(1);
    expect(r.sections[2].lines.join(" ")).toMatch(/Tracking isn't set up/);
  });
  it("dials, connects, placements and dead-by-stage", () => {
    const r = buildReview(base({
      dials: [{ dialed_at: "2026-12-17T16:00:00Z" }, { dialed_at: "2026-12-18T16:00:00Z" }, { dialed_at: "2026-12-10T16:00:00Z" }],
      outcomes: [{ outcome: "Didn't Answer", logged_at: "2026-12-17T16:01:00Z" }, { outcome: "Hiring Now", logged_at: "2026-12-18T16:01:00Z" }],
      holdings: [{ kind: "placement", opened_at: "2026-12-19T00:00:00Z", renewal_at: "2027-01-10T00:00:00Z", premium_amount: 30000, value_amount: 150000, status: "active" }],
      leads: [{ created_at: "2026-11-01T00:00:00Z", lead_source: null, source_type: null, pipeline_stage: "warm", status: "Not Hiring", dead_at: "2026-12-19T00:00:00Z", dead_stage: "warm", dead_reason: "Not Hiring" }],
    }));
    const s4 = r.sections[3];
    expect(s4.stats[0]).toMatchObject({ label: "Dials", value: 2, prev: 1 });
    expect(s4.stats[1].value).toBe(1);
    expect(r.sections[7].stats.find((x) => x.label === "Placements started")?.value).toBe(1);
    expect(r.sections[7].stats.find((x) => x.label === "Guarantees ending in 30 days")?.value).toBe(1);
    expect(r.sections[6].stats.find((x) => x.label === "Dials")).toMatchObject({ value: 2, prev: 1 });
    expect(r.sections[6].stats.find((x) => x.label === "Lost")?.value).toBe(1);
    expect(r.sections[5].lines[0]).toMatch(/1 at Warm/);
    expect(r.sections[10].lines.join(" ")).toMatch(/dialing days/i);
  });
  it("works for a non-recruiter firm and renders a file", () => {
    const r = buildReview(base({ firmType: "ria", dialingDays: null }));
    expect(r.sections[7].title).toBe("Households & service");
    expect(reviewDoc(r)).toContain("11. Next week");
  });
});
