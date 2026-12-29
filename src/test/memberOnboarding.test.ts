import { describe, it, expect } from "vitest";
import { onboardingSteps, onboardingProgress } from "@/lib/memberOnboarding";

describe("team member onboarding (Dec 28 2026)", () => {
  const base = { phone: null, meetingRoom: null, sells: true, calendarLinked: false, hoursSet: false, practiceOn: false, practiced: false, calls: 0 };
  it("sellers get calendar and calling steps; practice only when it's on", () => {
    expect(onboardingSteps(base).map((s) => s.k)).toEqual(["phone", "hours", "calendar", "room", "first_call"]);
    expect(onboardingSteps({ ...base, practiceOn: true }).map((s) => s.k)).toContain("practice");
    expect(onboardingSteps({ ...base, sells: false }).map((s) => s.k)).toEqual(["phone"]);
  });
  it("works out what's done from saved data", () => {
    const s = onboardingSteps({ ...base, phone: "(805) 555-0101", meetingRoom: "https://zoom.us/j/1", calendarLinked: true, hoursSet: true, calls: 3 });
    expect(onboardingProgress(s)).toEqual({ done: 5, total: 5, complete: true });
    expect(onboardingSteps({ ...base, meetingRoom: "zoom.us/j/1" }).find((x) => x.k === "room")!.done).toBe(false);
  });
});
