import { describe, it, expect } from "vitest";
import { itemsFor, partnerRanking, profileTodo, results, sourceOf, trainingProgress } from "@/lib/firmGrowth";

const today = new Date("2026-12-16T12:00:00");
const p = (x: any) => ({ id: "1", channel: "gbp", kind: "company", name: "x", status: "active", last_post_at: "2026-12-10", posts_per_month: 4, reviews: 20, rating: 4.8, followers: null, ...x });

describe("firm growth", () => {
  it("lists listing to-dos", () => {
    expect(profileTodo(p({}), today)).toEqual([]);
    expect(profileTodo(p({ status: "setup", last_post_at: null, reviews: 0 }), today)[0]).toMatch(/Claim/);
    expect(profileTodo(p({ last_post_at: "2026-11-01" }), today)).toContain("Post is overdue (send one for approval)");
    expect(profileTodo(p({ channel: "linkedin", reviews: 0 }), today)).toEqual([]);
  });
  it("adds up results by source with cost per booked meeting", () => {
    const leads = [
      { lead_source: "npi", source_type: null, outreach_channel: null, meeting_booked: true, pipeline_stage: "won", created_at: "2026-12-02" },
      { lead_source: "npi", source_type: null, outreach_channel: null, meeting_booked: true, pipeline_stage: null, created_at: "2026-12-03" },
      { lead_source: null, source_type: "CSV", outreach_channel: null, meeting_booked: false, pipeline_stage: null, created_at: "2026-12-03" },
      { lead_source: "npi", source_type: null, outreach_channel: null, meeting_booked: true, pipeline_stage: null, created_at: "2026-10-01" },
    ];
    const r = results(leads as any, [{ month: "2026-12-01", channel: "npi", amount: 300 }, { month: "2026-12-01", channel: "ads", amount: 500 }], new Date("2026-12-01"));
    const npi = r.find((x) => x.source === "npi")!;
    expect(npi).toMatchObject({ leads: 2, booked: 2, won: 1, spend: 300, costPerMeeting: 150, bookRate: 100 });
    expect(r.find((x) => x.source === "ads")).toMatchObject({ leads: 0, spend: 500, costPerMeeting: null });
    expect(sourceOf(leads[2] as any)).toBe("csv");
  });
  it("tracks training by position", () => {
    const items = [{ id: "a", positions: [], required: true }, { id: "b", positions: ["Booker"], required: true }, { id: "c", positions: ["Sales rep (licensed)"], required: true }, { id: "d", positions: [], required: false }];
    expect(itemsFor(items, "booker").map((i) => i.id)).toEqual(["a", "b", "d"]);
    expect(trainingProgress(items, "Booker", new Set(["a"]))).toEqual({ done: 1, total: 2, ready: false });
    expect(trainingProgress(items, "Booker", new Set(["a", "b"])).ready).toBe(true);
  });
  it("ranks referral partners", () => {
    const r = partnerRanking([{ id: "x", name: "CPA" }, { id: "y", name: "Atty" }], [{ source_id: "y", status: "won" }, { source_id: "y", status: "new" }, { source_id: "x", status: "asked" }]);
    expect(r.map((s) => [s.name, s.sent, s.won])).toEqual([["Atty", 2, 1], ["CPA", 0, 0]]);
  });
});
