import { describe, expect, it } from "vitest";
import { wonAt, waitingOnPaperwork } from "@/lib/recruiterBelt";
import { RECRUITER_PIPELINE } from "@/lib/recruiterPipeline";
import { GZONES } from "@/lib/salesPipeline";

describe("recruiter live pipeline (Dec 30 2026)", () => {
  it("won time needs both the agreement and the payment", () => {
    expect(wonAt({ agreement_signed: { at: "2026-12-30T10:00:00Z" } })).toBeNull();
    expect(wonAt({ agreement_signed: { at: "2026-12-30T10:00:00Z" }, payment_received: { at: "2026-12-30T12:00:00Z" } })).toBe("2026-12-30T12:00:00Z");
  });
  it("waiting = Hot hiring firm without both ticks; advisors never", () => {
    expect(waitingOnPaperwork({ signal_lane: "salary", pipeline_stage: "hot", close_record: {} })).toBe(true);
    expect(waitingOnPaperwork({ signal_lane: "candidate", pipeline_stage: "hot", close_record: {} })).toBe(false);
    expect(waitingOnPaperwork({ signal_lane: "ma", pipeline_stage: "warm", close_record: {} })).toBe(false);
  });
  it("every step has a known color, a full description and short title", () => {
    for (const s of RECRUITER_PIPELINE) {
      expect(GZONES[s.z]).toBeTruthy();
      expect(s.d.trim().endsWith(".")).toBe(true);
      expect(s.t.length).toBeLessThanOrEqual(32);
      expect(s.boxes.length).toBeGreaterThan(0);
    }
    expect(RECRUITER_PIPELINE.map((s) => s.id)).toEqual(["leads", "dial", "callback", "form1", "remind", "disc", "extra1", "missed", "form2", "setup", "form3", "won"]);
  });
});
