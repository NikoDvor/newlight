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

describe("firmInsights coaching and sources", () => {
  it("flags a salesman booking well below the team and the best lead source", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    const at = "2026-12-10T12:00:00Z";
    const calls = [
      ...Array.from({ length: 25 }, (_, i) => ({ rep_id: "a", outcome: i < 8 ? "booked" : "talked", called_at: at })),
      ...Array.from({ length: 25 }, (_, i) => ({ rep_id: "b", outcome: i < 1 ? "booked" : "talked", called_at: at })),
    ];
    const households = [
      ...Array.from({ length: 4 }, (_, i) => ({ status: i < 3 ? "client" : "prospect", stage: null, value_amount: 1, last_contact_at: at, created_at: "2025-01-01T00:00:00Z", source: "Referral" })),
      ...Array.from({ length: 4 }, () => ({ status: "prospect", stage: null, value_amount: 1, last_contact_at: at, created_at: "2025-01-01T00:00:00Z", source: "Google" })),
    ];
    const out = firmInsights({ now, calls, meetings: [], households, poolNew: 500, alerts: 0, stages: ["A", "B"], repNames: { b: "Bo" } });
    const coach = out.find((x) => x.key === "coach");
    expect(coach?.title).toContain("Bo books 4%");
    expect(out.find((x) => x.key === "source")?.title).toContain("Referral turns 75%");
  });
});
