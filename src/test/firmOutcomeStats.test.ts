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
