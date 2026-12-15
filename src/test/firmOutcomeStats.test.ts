import { describe, it, expect } from "vitest";
import { funnel, delta, outcomeMix, trend, heatmap, objectionImpact, sourcePerf, meetingsByType, stageStats, logCsv } from "@/lib/firmOutcomeStats";

const iso = (d: string) => new Date(d).toISOString();
const calls = [
  { rep_id: "a", outcome: "no_answer", called_at: iso("2026-12-14T17:00:00Z"), lead_id: "1" },
  { rep_id: "a", outcome: "talked", called_at: iso("2026-12-14T17:30:00Z"), objection: "Too pricey", lead_id: "1" },
  { rep_id: "b", outcome: "booked", called_at: iso("2026-12-15T18:00:00Z"), objection: "Too pricey", lead_id: "2" },
  { rep_id: "b", outcome: "not_interested", called_at: iso("2026-12-15T18:10:00Z"), objection: "Spouse", lead_id: "3" },
];
const meetings = [
  { rep_id: "a", kind: "Intro", starts_at: iso("2026-12-14T19:00:00Z"), outcome: "attended", next_stage: "Won", objections: ["Spouse"] },
  { rep_id: "a", kind: "Intro", starts_at: iso("2026-12-15T19:00:00Z"), outcome: "no_show" },
  { rep_id: "b", kind: "Review", starts_at: iso("2026-12-20T19:00:00Z"), outcome: null },
];

describe("firm outcome stats", () => {
  it("funnel and rates", () => {
    const f = funnel(calls, meetings, "Won");
    expect(f).toMatchObject({ dials: 4, conversations: 3, booked: 1, held: 1, won: 1, noShows: 1, connectRate: 75, bookRate: 33, showRate: 50, closeRate: 100, dialsPerBooking: 4 });
    expect(delta(12, 10)).toBe(20); expect(delta(5, 0)).toBeNull();
  });
  it("outcome mix, trend, heatmap", () => {
    expect(outcomeMix(calls).find((x) => x.k === "booked")?.pct).toBe(25);
    const t = trend(calls, meetings, new Date("2026-12-14T08:00:00Z"), new Date("2026-12-21T08:00:00Z"));
    expect(t.grain).toBe("day"); expect(t.rows.reduce((a, r) => a + r.dials, 0)).toBe(4);
    const h = heatmap(calls);
    expect(h.grid.flat().reduce((a, c) => a + c.dials, 0)).toBe(4);
  });
  it("objections, sources, meetings", () => {
    const o = objectionImpact(calls, meetings);
    expect(o[0]).toMatchObject({ objection: "Too pricey", calls: 2, saved: 1, saveRate: 50 });
    expect(o.find((x) => x.objection === "Spouse")?.total).toBe(2);
    const s = sourcePerf([{ id: "1", source: "npi", status: "working" }, { id: "2", source: "sos", status: "booked" }, { id: "3", source: "sos", status: "dead" }], calls);
    expect(s[0]).toMatchObject({ source: "sos", leads: 2, dialed: 2, booked: 1, bookRate: 50 });
    const m = meetingsByType(meetings, "Won");
    expect(m[0]).toMatchObject({ kind: "Intro", total: 2, attended: 1, no_show: 1, won: 1, showRate: 50 });
  });
  it("stage stats and csv", () => {
    const now = new Date("2026-12-15T00:00:00Z").getTime();
    const hh = [
      { id: "1", status: "prospect", stage: "Lead", value_amount: 100, created_at: iso("2026-12-01T00:00:00Z") },
      { id: "2", status: "prospect", stage: "Quote", value_amount: 200, created_at: iso("2026-11-01T00:00:00Z") },
      { id: "3", status: "client", stage: null, value_amount: 300, created_at: iso("2026-10-01T00:00:00Z") },
    ];
    const st = stageStats(hh, ["Lead", "Quote", "Won"], now);
    expect(st.map((x) => x.count)).toEqual([1, 1, 1]);
    expect(st[1]).toMatchObject({ value: 200, stale: 1, reachRate: 67 });
    expect(logCsv([{ at: "x", rep: "A", lead: "B \"Co\"", outcome: "talked", objection: "", notes: "" }])).toContain('"B ""Co"""');
  });
});
import { wonDeals, revenueStats, closeByMonth, lossStats, coachNotes } from "@/lib/firmOutcomeStats";
describe("firm statistics tabs", () => {
  const hh = [{ id: "h1", status: "client", stage: null, value_amount: 500, created_at: "2026-01-01T00:00:00Z", name: "A" }, { id: "h2", status: "prospect", stage: "Lead", value_amount: 200, created_at: "2026-01-01T00:00:00Z" }, { id: "h3", status: "former", stage: null, value_amount: 0, created_at: "2026-01-01T00:00:00Z" }];
  const ms = [{ rep_id: "a", household_id: "h1", kind: "Intro", starts_at: "2026-12-10T19:00:00Z", outcome: "attended", next_stage: "Won" }, { rep_id: "a", household_id: "h2", kind: "Intro", starts_at: "2026-12-11T19:00:00Z", outcome: "no_show" }];
  it("revenue and wins", () => {
    expect(wonDeals(ms, hh, "Won")[0]).toMatchObject({ name: "A", value: 500 });
    const r = revenueStats(hh, ms, "Won", 3, new Date("2026-12-15T12:00:00Z"));
    expect(r).toMatchObject({ clients: 1, clientValue: 500, pipelineValue: 200, former: 1, wonAllTime: 1 });
    expect(r.byMonth.at(-1)).toMatchObject({ month: "2026-12", deals: 1, value: 500 });
  });
  it("close by month, losses, coaching", () => {
    const c = closeByMonth([{ rep_id: "a", outcome: "booked", called_at: "2026-12-05T19:00:00Z" }], ms, "Won", 2, new Date("2026-12-15T12:00:00Z"));
    expect(c[1]).toMatchObject({ month: "2026-12", booked: 1, held: 1, won: 1, closeRate: 100, showRate: 50 });
    const l = lossStats([{ rep_id: "a", outcome: "not_interested", called_at: "x", objection: "Fees" }, { rep_id: "a", outcome: "wrong_number", called_at: "x" }], ms, hh);
    expect(l).toMatchObject({ notInterested: 1, noShows: 1, deadNumbers: 1, formerClients: 1 });
    expect(l.reasons[0]).toEqual({ reason: "Fees", count: 1 });
    const team = { dials: 100, conversations: 50, booked: 10, held: 8, won: 4, noShows: 2, connectRate: 50, bookRate: 20, showRate: 80, closeRate: 50, dialsPerBooking: 10 };
    expect(coachNotes({ ...team, showRate: 60 }, team).some((n) => n.includes("show rate"))).toBe(true);
  });
});
