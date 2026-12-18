import { describe, expect, it } from "vitest";
import { OUTCOMES, leadCallStats } from "@/lib/bdrOutcomes";

describe("per-lead call stats", () => {
  it("has the voicemail outcome", () => {
    expect(OUTCOMES.find((o) => o.label === "Left a Voicemail")?.category).toBe("no_contact");
  });
  it("counts calls, answered, talked and voicemails", () => {
    const m = leadCallStats(
      [{ lead_id: "a", dialed_at: "2026-12-01" }, { lead_id: "a", dialed_at: "2026-12-02" }, { lead_id: "a", dialed_at: "2026-12-03" }],
      [
        { lead_id: "a", outcome: "Didn't Answer" }, { lead_id: "a", outcome: "Left a Voicemail" }, { lead_id: "a", outcome: "Gatekeeper" },
        { lead_id: "b", outcome: "Not Interested", logged_at: "2026-12-05" },
      ],
    );
    expect(m.get("a")).toMatchObject({ calls: 3, answered: 1, talked: 0, voicemails: 1, lastCall: "2026-12-03" });
    // older lead with an outcome but no dial-log row still counts as called
    expect(m.get("b")).toMatchObject({ calls: 1, answered: 1, talked: 1 });
  });
});
