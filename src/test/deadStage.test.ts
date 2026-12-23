import { describe, it, expect } from "vitest";
import { diedAtStage, diedAtLabel, deadByStage } from "@/lib/deadStage";

describe("dead leads keep the stage they died at (Dec 23 2026)", () => {
  it("reads the stamped stage, falling back to cold", () => {
    expect(diedAtStage({ dead_stage: "hot" })).toBe("hot");
    expect(diedAtStage({ dead_stage: null, pipeline_stage: "warm" })).toBe("warm");
    expect(diedAtStage({ dead_stage: null, pipeline_stage: "lost" })).toBe("cold");
  });
  it("labels with the meeting count", () => {
    expect(diedAtLabel({ dead_stage: "warm", dead_meetings: 1 })).toBe("Died at Warm · 1 meeting");
    expect(diedAtLabel({ dead_stage: "hot", dead_meetings: 3 })).toBe("Died at Hot · 3 meetings");
    expect(diedAtLabel({ dead_stage: "cold" })).toBe("Died at Cold");
  });
  it("counts by stage", () => {
    expect(deadByStage([{ dead_stage: "cold" }, { dead_stage: "warm" }, { dead_stage: "warm" }, {}])).toEqual({ cold: 2, warm: 2, hot: 0 });
  });
});
