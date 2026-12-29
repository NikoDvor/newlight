import { describe, expect, it } from "vitest";
import { setupSteps, type SetupFacts } from "@/components/firm/FirmGetStarted";

const f = (p: Partial<SetupFacts> = {}): SetupFacts => ({ branded: false, teamInvited: 0, teamTotal: 1, calendar: false, approvedWording: 0, registryOk: false, a2p: null, leads: 0, sells: true, ...p });

describe("firm getting started", () => {
  it("a sales firm has seven steps, a growth-only firm two", () => {
    expect(setupSteps(f()).length).toBe(7);
    expect(setupSteps(f({ sells: false })).map((s) => s.k)).toEqual(["brand", "team"]);
  });
  it("team is done once everyone but the owner is invited", () => {
    expect(setupSteps(f({ teamTotal: 1 })).find((s) => s.k === "team")!.done).toBe(false);
    expect(setupSteps(f({ teamTotal: 4, teamInvited: 2 })).find((s) => s.k === "team")!.done).toBe(false);
    expect(setupSteps(f({ teamTotal: 4, teamInvited: 3 })).find((s) => s.k === "team")!.done).toBe(true);
  });
  it("texting is NewLight's step and only done when approved", () => {
    const t = (a2p: string | null) => setupSteps(f({ a2p })).find((s) => s.k === "texting")!;
    expect(t("submitted").done).toBe(false);
    expect(t("approved").done).toBe(true);
    expect(t(null).newlight).toBe(true);
  });
});

it("everything but approving the wording is done for the firm (Dec 26 2026)", () => {
  const steps = setupSteps({ branded: false, teamInvited: 0, teamTotal: 1, calendar: false, approvedWording: 0, registryOk: false, a2p: null, leads: 0, sells: true });
  expect(steps.filter((s) => !s.newlight).map((s) => s.k)).toEqual(["wording"]);
});
