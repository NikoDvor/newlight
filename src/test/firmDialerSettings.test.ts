import { describe, it, expect } from "vitest";
import { defaultDialer, advancedAllowed, advancedForLead, setAdvanced, ADVANCED } from "@/lib/firmDialerSettings";

describe("firm Dialer settings (Form 4)", () => {
  it("defaults follow firm type", () => {
    expect(defaultDialer("insurance").reassign_minutes).toBe(5);
    expect(defaultDialer("insurance").out_of_state).toBe("block");
    expect(defaultDialer("advisor").record_calls).toBe(false);
    expect(defaultDialer("ria", 4).routing).toBe("round_robin");
    expect(defaultDialer("ria").texting_allowed).toBe(false);
    for (const a of ADVANCED) expect(defaultDialer("ria").advanced[a.k].on).toBe(false);
  });
  it("multi-line dialing is insurance only", () => {
    expect(advancedAllowed("multi_line", "ria", { on: true }).ok).toBe(false);
    expect(advancedAllowed("multi_line", "insurance", { on: true }).ok).toBe(true);
  });
  it("AI voice needs consent proof, and CCO sign-off at BD/hybrid firms", () => {
    expect(advancedAllowed("ai_voice", "ria", { on: true }).ok).toBe(false);
    expect(advancedAllowed("ai_voice", "ria", { on: true, proof: "Website form checkbox" }).ok).toBe(true);
    expect(advancedAllowed("ai_voice", "advisor", { on: true, proof: "x" }).ok).toBe(false);
    expect(advancedAllowed("ai_voice", "advisor", { on: true, proof: "x", cco_signed: true }).ok).toBe(true);
  });
  it("per lead: never Medicare or pool leads, only with written consent", () => {
    expect(advancedForLead("ai_voice", { intake: { written_consent: true } })).toBe(true);
    expect(advancedForLead("ai_voice", { intake: { written_consent: true, product_line: "Medicare" } })).toBe(false);
    expect(advancedForLead("multi_line", { lead_source: "pool", intake: { written_consent: true } })).toBe(false);
    expect(advancedForLead("voicemail_drop", { intake: {} })).toBe(false);
  });
  it("turning an option on is refused when the gate fails, and stamped when it passes", () => {
    const s = defaultDialer("ria");
    expect(setAdvanced(s, "multi_line", true, "ria", "me").error).toBeTruthy();
    const ok = setAdvanced(s, "est_wealth", true, "ria", "me");
    expect(ok.settings.advanced.est_wealth.on).toBe(true);
    expect(ok.settings.advanced.est_wealth.by).toBe("me");
  });
});
