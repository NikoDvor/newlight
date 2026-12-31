import { describe, it, expect } from "vitest";
import { candidateCore, candidateGate, candidateStepOf, formMove, sideOf } from "@/lib/recruiterLists";

const FIRM = ["Lead", "Intro booked", "Job intake done", "Proposal sent", "Engaged"];

describe("recruiter lists", () => {
  it("splits candidates from hiring firms by lane", () => {
    expect(sideOf({ signal_lane: "candidate" })).toBe("candidate");
    expect(sideOf({ signal_lane: "salary" })).toBe("firm");
    expect(sideOf({})).toBe("firm");
  });
  it("maps candidate steps into cold / warm / hot / won", () => {
    expect(candidateCore("Intro booked")).toBe("warm");
    expect(candidateCore("Advisor intake done")).toBe("hot");
    expect(candidateCore("Placed")).toBe("won");
    expect(candidateStepOf({ pipeline_stage: "warm" })).toBe("Intro booked");
    expect(candidateStepOf({ firm_step: "OK to share signed", pipeline_stage: "hot" })).toBe("OK to share signed");
  });
  it("Job intake moves a hiring firm to Hot, never backwards or off Won", () => {
    expect(formMove("discovery", { pipeline_stage: "warm", firm_step: "Intro booked" }, FIRM)).toEqual({ pipeline_stage: "hot", firm_step: "Job intake done" });
    expect(formMove("discovery", { pipeline_stage: "hot", firm_step: "Proposal sent" }, FIRM)).toBeNull();
    expect(formMove("discovery", { pipeline_stage: "won" }, FIRM)).toBeNull();
    expect(formMove("discovery", { signal_lane: "candidate", pipeline_stage: "warm" }, FIRM)).toBeNull();
  });
  it("Advisor intake and OK to share move a candidate to Hot", () => {
    expect(formMove("candidate_intake", { pipeline_stage: "warm" }, FIRM)).toEqual({ pipeline_stage: "hot", firm_step: "Advisor intake done", signal_lane: "candidate" });
    expect(formMove("candidate_onboarding", { signal_lane: "candidate", pipeline_stage: "hot", firm_step: "Advisor intake done" }, FIRM)).toEqual({ pipeline_stage: "hot", firm_step: "OK to share signed" });
    expect(formMove("candidate_intake", { signal_lane: "candidate", pipeline_stage: "hot", firm_step: "OK to share signed" }, FIRM)).toBeNull();
    expect(formMove("onboarding", { pipeline_stage: "hot" }, FIRM)).toBeNull();
  });
});

describe("candidate consent gate", () => {
  it("blocks submittal before OK to share, allows after", () => {
    expect(candidateGate("Advisor intake done", "Submitted to a firm")).toMatch(/OK to share/);
    expect(candidateGate("New candidate", "Placed")).toMatch(/OK to share/);
    expect(candidateGate("OK to share signed", "Submitted to a firm")).toBeNull();
    expect(candidateGate("Interviewing", "Offer out")).toBeNull();
    expect(candidateGate("New candidate", "Advisor intake done")).toBeNull();
    expect(candidateCore("Interviewing")).toBe("hot");
  });
});
