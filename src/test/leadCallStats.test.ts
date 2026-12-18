import { describe, expect, it } from "vitest";
import { OUTCOMES, groupIntoCalls, leadCallStats } from "@/lib/bdrOutcomes";

const at = (min: number) => new Date(Date.UTC(2026, 11, 18, 17, 0) + min * 60_000).toISOString();

describe("per-lead call stats (counted per call)", () => {
  it("has the voicemail outcome", () => {
    expect(OUTCOMES.find((o) => o.label === "Left a Voicemail")?.category).toBe("no_contact");
  });
  it("two outcomes on one call count once (gatekeeper, then the owner)", () => {
    const m = leadCallStats([{ lead_id: "a", dialed_at: at(0) }], [
      { lead_id: "a", outcome: "Gatekeeper", logged_at: at(1) },
      { lead_id: "a", outcome: "Need to Think", logged_at: at(4) },
    ]);
    expect(m.get("a")).toMatchObject({ calls: 1, answered: 1, talked: 1, voicemails: 0 });
  });
  it("separate calls, voicemails, and call-backs kept apart", () => {
    const m = leadCallStats(
      [{ lead_id: "a", dialed_at: at(0) }, { lead_id: "a", dialed_at: at(60) }, { lead_id: "a", dialed_at: at(120) }],
      [
        { lead_id: "a", outcome: "Didn't Answer", logged_at: at(1) },
        { lead_id: "a", outcome: "Left a Voicemail", logged_at: at(61) },
        { lead_id: "a", outcome: "Gatekeeper", logged_at: at(121) },
        { lead_id: "a", outcome: "Schedule Callback", logged_at: at(300), direction: "inbound" },
      ],
    );
    expect(m.get("a")).toMatchObject({ calls: 3, answered: 1, talked: 0, voicemails: 1, inbound: 1 });
  });
  it("older leads with outcomes but no dial-log rows still count their calls", () => {
    const m = leadCallStats([], [{ lead_id: "b", outcome: "Not Interested", logged_at: at(0) }, { lead_id: "b", outcome: "Didn't Answer", logged_at: at(1000) }]);
    expect(m.get("b")).toMatchObject({ calls: 2, answered: 1, talked: 1 });
  });
  it("groups by gap", () => {
    expect(groupIntoCalls([{ logged_at: at(0) }, { logged_at: at(10) }, { logged_at: at(30) }]).map((g) => g.length)).toEqual([2, 1]);
  });
});
