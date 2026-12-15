import { describe, it, expect } from "vitest";
import { firmInsights } from "@/lib/firmInsights";

const now = new Date("2026-12-14T12:00:00Z");
const d = (days: number) => new Date(now.getTime() - days * 86400000).toISOString();

describe("firm insights", () => {
  it("flags low show rate, unlogged meetings, low pool, and top objection", () => {
    const meetings = [
      ...Array.from({ length: 3 }, () => ({ starts_at: d(5), outcome: "attended", objections: ["Fees"] })),
      ...Array.from({ length: 3 }, () => ({ starts_at: d(5), outcome: "no_show", objections: ["Fees"] })),
      { starts_at: d(1), outcome: null },
    ];
    const keys = firmInsights({ now, calls: [], meetings, households: [], poolNew: 5, alerts: 0, stages: [] }).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["show-rate", "unlogged", "pool-low", "objection", "no-dials"]));
    expect(keys[0]).toBe("show-rate");
  });
  it("spots a drop in dials", () => {
    const calls = [...Array.from({ length: 4 }, () => ({ rep_id: "a", outcome: "no_answer", called_at: d(2) })), ...Array.from({ length: 10 }, () => ({ rep_id: "a", outcome: "no_answer", called_at: d(9) }))];
    expect(firmInsights({ now, calls, meetings: [], households: [], poolNew: 100, alerts: 0, stages: [] }).map((i) => i.key)).toContain("dials-down");
  });
});
