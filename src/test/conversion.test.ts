import { describe, expect, it } from "vitest";
import { cohortOf, conversion, leadPaths, type CData } from "@/lib/conversion";

const D = (o: Partial<CData>): CData => ({ leads: [], calls: [], dials: [], texts: [], events: [], wonAt: {}, ...o });
const L = (id: string, user = "u1", deal: string | null = null) => ({ id, user_id: user, crm_deal_id: deal, created_at: "2026-12-01T00:00:00Z" });
const ev = (lead: string, starts: string, attendance: string | null = "attended") => ({ lead_id: lead, user: "u1", kind: "discovery", attendance, starts_at: starts, created_at: "2026-12-02T00:00:00Z" });

describe("conversion engine", () => {
  const d = D({
    leads: [L("a", "u1", "da"), L("b"), L("c", "u2"), L("d", "u2")],
    dials: [{ lead_id: "a", user: "u1", at: "2026-12-01T10:00:00Z" }, { lead_id: "b", user: "u1", at: "2026-12-01T11:00:00Z" }, { lead_id: "c", user: "u2", at: "2026-12-01T12:00:00Z" }],
    calls: [{ lead_id: "a", user: "u1", outcome: "Schedule Callback", at: "2026-12-01T10:01:00Z" }, { lead_id: "b", user: "u1", outcome: "Didn't Answer", at: "2026-12-01T11:01:00Z" }, { lead_id: "c", user: "u2", outcome: "Not Interested", at: "2026-12-01T12:01:00Z" }],
    texts: [{ lead_id: "d", user: "u2", text_at: "2026-12-03T00:00:00Z", li_at: null, li_accepted_at: null, result: "replied", outcome: null, outcome_channel: "text" }],
    events: [ev("a", "2026-12-05T00:00:00Z"), ev("a", "2026-12-08T00:00:00Z"), ev("a", "2026-12-09T00:00:00Z", "cancelled"), ev("a", "2026-12-12T00:00:00Z")],
    wonAt: { da: "2026-12-13T00:00:00Z" },
  });
  const paths = leadPaths(d);
  it("builds a flexible meeting path and channels", () => {
    const a = paths.find((p) => p.id === "a")!;
    expect(a.meetings.map((m) => m.n)).toEqual([1, 2, 3]); // cancelled copy left out
    expect(a.won).toBe(true);
    expect(paths.find((p) => p.id === "d")!.reachedVia.has("text")).toBe(true);
    expect(paths.find((p) => p.id === "b")!.reachedVia.size).toBe(0);
  });
  it("computes the path, categories and breakdowns", () => {
    const c = conversion(cohortOf(paths, "2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z"));
    expect(c.cohort).toBe(4);
    const get = (k: string) => c.steps.find((s) => s.key === k)!.count;
    expect([get("touched"), get("reached"), get("interested"), get("m1-booked"), get("m3-held"), get("won")]).toEqual([4, 3, 1, 1, 1, 1]);
    expect(c.headline.closeRate.pct).toBe(1);
    expect(c.headline.overall.pct).toBe(0.25);
    expect(c.channels.find((x) => x.channel === "dialer")!.touched).toBe(3);
    expect(c.outcomes.find((o) => o.outcome === "Schedule Callback")!.won.pct).toBe(1);
    expect(c.meetings.map((m) => m.n)).toEqual([1, 2, 3]);
    expect(c.meetings[2].closedHere.pct).toBe(1);
  });
  it("filters by salesmen (team) and period", () => {
    expect(cohortOf(paths, null, null, new Set(["u2"])).map((p) => p.id).sort()).toEqual(["c", "d"]);
    expect(cohortOf(paths, "2026-12-02T00:00:00Z", null).map((p) => p.id)).toEqual(["d"]);
  });
});
