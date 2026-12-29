import { describe, it, expect } from "vitest";

describe("recruiter calling (Dec 23 2026, Mike)", () => {
  it("calls until 9pm their time where the state allows, with no repeat-attempt cap", async () => {
    const { canContact } = await import("../../supabase/functions/_shared/voiceRules");
    // 8:30pm in Chicago on a Tuesday (02:30 UTC Wednesday)
    const now = new Date("2026-12-30T02:30:00Z");
    expect(canContact({ channel: "call", state: "IL", now, mode: "enforce" }).level).toBe("block");
    expect(canContact({ channel: "call", state: "IL", now, mode: "enforce", recruiter: true }).level).toBe("ok");
    const noon = new Date("2026-12-29T18:00:00Z");
    expect(canContact({ channel: "call", state: "IL", now: noon, attempts24h: 5, mode: "enforce" }).level).toBe("block");
    expect(canContact({ channel: "call", state: "IL", now: noon, attempts24h: 5, mode: "enforce", recruiter: true }).level).toBe("ok");
    expect(canContact({ channel: "call", state: "IL", now: noon, dnc: true, mode: "enforce", recruiter: true }).level).toBe("block");
  });
});
