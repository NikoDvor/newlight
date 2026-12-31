import { describe, expect, it } from "vitest";
import { lostReasonLabel, lostReasonsFor, meetingTally, objectionLabel, objectionsFor, sideOfLane } from "@/lib/lostReasons";
import { lostStageOptions } from "@/lib/lostStage";

describe("lost reasons", () => {
  it("recruiter lists per side, NewLight's otherwise", () => {
    expect(Object.keys(lostReasonsFor("recruiter", "firm"))).toContain("filled_internally");
    expect(Object.keys(lostReasonsFor("recruiter", "candidate"))).toContain("counter_offer");
    expect(Object.keys(lostReasonsFor("ria", "firm"))).not.toContain("counter_offer");
    expect(Object.keys(objectionsFor("recruiter", "candidate"))).toContain("r_book");
  });
  it("labels any stored key", () => {
    expect(lostReasonLabel("counter_offer")).toBe("Took a counter-offer");
    expect(lostReasonLabel("some_new_key")).toBe("some new key");
    expect(objectionLabel("r_fee")).toBe("Fee too high");
    expect(sideOfLane("candidate")).toBe("candidate");
    expect(sideOfLane("salary")).toBe("firm");
  });
  it("tallies meetings and names the stages", () => {
    const now = new Date("2026-12-31T12:00:00Z");
    const ms = [
      { id: "a", meeting_kind: "discovery", attempt_number: 1, starts_at: "2026-12-20T15:00:00Z", attendance: "rescheduled" },
      { id: "b", meeting_kind: "discovery", attempt_number: 2, starts_at: "2026-12-22T15:00:00Z", attendance: "attended" },
      { id: "c", meeting_kind: "closing", attempt_number: 1, starts_at: "2026-12-28T15:00:00Z", attendance: "no_show" },
      { id: "d", meeting_kind: "closing", attempt_number: 2, starts_at: "2027-01-05T15:00:00Z", attendance: null },
    ];
    const t = meetingTally(ms, now);
    expect(t.total).toBe(3);
    expect(t.held).toBe(1);
    expect(t.noShows).toBe(1);
    expect(t.rescheduled).toBe(1);
    expect(t.upcoming).toBe(1);
    const opts = lostStageOptions(t.past, "recruiter");
    expect(opts.map((o) => o.label.split(" · ")[0])).toEqual(["Intro call #1", "Follow-up meeting #1"]);
    expect(opts[1].label).toContain("(no-show)");
  });
});
