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
    expect(r.sections.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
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
    expect(r.sections.find((s) => s.key === "agenda")!.lines.join(" ")).toMatch(/dialing days/i);
  });
  it("works for a non-recruiter firm and renders a file", () => {
    const r = buildReview(base({ firmType: "ria", dialingDays: null }));
    expect(r.sections[7].title).toBe("Households & service");
    expect(reviewDoc(r)).toContain("15. Next week");
  });
});

import { bottleneckSection, objectionSection, serviceSection, SECTION_HELP } from "@/lib/weeklyReview";
describe("weekly meeting report sections (Dec 31 2026)", () => {
  const inWeek = (iso?: string | null) => !!iso && iso >= "2027-01-04" && iso < "2027-01-11";
  const inPrev = (iso?: string | null) => !!iso && iso >= "2026-12-28" && iso < "2027-01-04";
  it("objection trends: most heard first, vs before, rising, firms vs advisors", () => {
    const o = objectionSection([
      { label: "Fee Too High", at: "2027-01-05", via: "call" }, { label: "Fee Too High", at: "2027-01-06", via: "call" },
      { label: "Happy Where I Am", at: "2027-01-06", via: "call", side: "candidate" }, { label: "Fee Too High", at: "2026-12-30", via: "call" },
    ], inWeek, inPrev, true);
    expect(o.lines[0]).toBe("Most heard: Fee Too High (2)");
    expect(o.stats[0]).toMatchObject({ value: 3, prev: 1 });
    expect(o.lines.join(" ")).toMatch(/Rising: Fee Too High/);
    expect(o.lines.join(" ")).toMatch(/Hiring firms: 2 · advisors: 1/);
    expect(objectionSection([], inWeek, inPrev, false).lines[0]).toMatch(/No objections/);
  });
  it("bottlenecks: late callbacks, stalled warm/hot, never called", () => {
    const now = new Date("2027-01-10T12:00:00Z");
    const base = { lead_source: null, source_type: null, status: null };
    const b = bottleneckSection([
      { ...base, created_at: "2027-01-01", pipeline_stage: "cold" },
      { ...base, created_at: "2026-12-20", updated_at: "2027-01-01", pipeline_stage: "warm" },
      { ...base, created_at: "2026-12-01", updated_at: "2026-12-20", pipeline_stage: "hot", signal_lane: "candidate" },
      { ...base, created_at: "2026-12-01", pipeline_stage: "cold", called: true, callback_at: "2027-01-05" },
    ], now, true);
    expect(b.stats.map((x) => x.value)).toEqual([1, 1, 1, 1]);
    expect(b.lines[0]).toMatch(/1 callback past due/);
  });
  it("service overview counts this week's finished work and live content", () => {
    const s = serviceSection([{ module: "website", title: "Booking buttons", at: "2027-01-05", kind: "work" }, { module: "social-media", title: "Post", at: "2026-12-29", kind: "content" }], inWeek);
    expect(s.stats[0].value).toBe(1);
    expect(s.lines).toHaveLength(1);
  });
  it("every section has a plain explanation", () => {
    for (const k of ["brought", "prospecting", "meetings", "pipeline", "stats", "clients", "service", "objections", "bottlenecks", "approve", "compliance", "health", "agenda"]) expect(SECTION_HELP[k]).toBeTruthy();
  });
});

import { brandedReportDoc } from "@/lib/weeklyReview";
describe("brandedReportDoc", () => {
  it("brands with the firm, keeps notes and agenda, never names NewLight", () => {
    const r: any = { title: "Weekly report · Michael Gardia", period: { label: "Dec 21 – Dec 27", end: "2026-12-28" }, sections: [
      { key: "agenda", title: "Next week", stats: [], lines: ["Review posts"] },
      { key: "stats", title: "Statistics", stats: [{ label: "Dials", value: 40, prev: 30 }], lines: ["NewLight booked 2"] }] };
    const html = brandedReportDoc(r, { firm: "Squarely Financial", color: "#123456", notes: { stats: "Good week <b>", agenda: "", linkedin_ideas: "x" }, agenda: [{ text: "Approve 3 posts", done: true }] });
    expect(html).toContain("SQUARELY FINANCIAL");
    expect(html).toContain("#123456");
    expect(html).toContain("☑ Approve 3 posts");
    expect(html).toContain("Good week &lt;b&gt;");
    expect(html).not.toMatch(/NewLight/);
  });
  it("falls back to a safe color", () => {
    const html = brandedReportDoc({ title: "x", period: { label: "y", end: "z" }, sections: [] } as any, { firm: "F", color: "red;}" });
    expect(html).toContain("#1d4ed8");
  });
});
describe("brandedReportDoc LinkedIn ideas", () => {
  it("shows the meeting's LinkedIn ideas under content to approve", () => {
    const r: any = { title: "t", period: { label: "p", end: "e" }, sections: [{ key: "approve", title: "Content to approve", stats: [], lines: [] }] };
    const html = brandedReportDoc(r, { firm: "F", notes: { linkedin_ideas: "Breakaway teams\nChicago planner" } });
    expect(html).toContain("LinkedIn post ideas for next week");
    expect(html).toContain("Breakaway teams<br/>Chicago planner");
  });
});
