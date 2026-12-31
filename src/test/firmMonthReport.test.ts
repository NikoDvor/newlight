import { describe, expect, it } from "vitest";
import { monthReport, monthReportHtml } from "@/lib/firmMonthReport";

describe("monthly firm report", () => {
  it("counts meetings, show rate, wins and cost per win for the month", () => {
    const r = monthReport("2026-12",
      [{ starts_at: "2026-12-02T15:00:00Z", attendance: "attended" }, { starts_at: "2026-12-03T15:00:00Z", attendance: "no_show" },
       { starts_at: "2026-12-04T15:00:00Z", attendance: "cancelled" }, { starts_at: "2026-11-30T15:00:00Z", attendance: "attended" },
       { starts_at: "2026-12-20T15:00:00Z", attendance: "attended" }],
      [{ created_at: "2026-12-01", pipeline_stage: "won", updated_at: "2026-12-10" }, { created_at: "2026-11-01", pipeline_stage: "won", updated_at: "2026-12-15" }, { created_at: "2026-12-05", pipeline_stage: "warm" }],
      [{ month: "2026-12-01", amount: 3000 }, { month: "2026-11-01", amount: 999 }]);
    expect(r).toMatchObject({ booked: 3, held: 2, noShows: 1, wins: 2, leads: 2, spend: 3000, costPerMeeting: 1000, costPerWin: 1500 });
    expect(r.showRate).toBeCloseTo(2 / 3);
    expect(monthReportHtml("Cedar <Wealth>", r, "Accounts funded")).toContain("Cedar &lt;Wealth&gt;");
  });
  it("shows dashes when there's no spend or no wins", () => {
    const r = monthReport("2026-12", [], [], []);
    expect(r.costPerWin).toBeNull();
    expect(monthReportHtml("X", r, "Wins")).toContain("—");
  });
});

import { monthReport as mr2 } from "@/lib/firmMonthReport";
import { recruiterWins } from "@/lib/weeklyReview";
describe("recruiter wins split (Dec 30 2026)", () => {
  it("counts placed candidates apart from hiring firms won", () => {
    const leads = [
      { created_at: "2026-12-01", updated_at: "2026-12-10", pipeline_stage: "won", signal_lane: "salary" },
      { created_at: "2026-12-01", updated_at: "2026-12-11", pipeline_stage: "won", signal_lane: "candidate" },
      { created_at: "2026-12-01", updated_at: "2026-12-12", pipeline_stage: "warm", signal_lane: "candidate" },
    ];
    const r = mr2("2026-12", [], leads, []);
    expect(r.wins).toBe(1); expect(r.placed).toBe(1);
    const w = recruiterWins(leads, () => true);
    expect(w.firms).toBe(1); expect(w.placed).toBe(1); expect(w.byStage.candidate.warm).toBe(1);
  });
});

