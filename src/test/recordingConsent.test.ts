import { describe, expect, it } from "vitest";
import { consentNeed, consentScript, mayRecord, stateCode } from "@/lib/recordingConsent";

describe("recording consent by state", () => {
  it("reads state names and codes", () => {
    expect(stateCode("California")).toBe("CA");
    expect(stateCode("tx")).toBe("TX");
    expect(stateCode("")).toBeNull();
  });
  it("uses the stricter side's rule, and always all-party for Medicare", () => {
    expect(consentNeed("TX", "CA")).toBe("all_party");
    expect(consentNeed("Florida")).toBe("all_party");
    expect(consentNeed("TX", "NY")).toBe("one_party");
    expect(consentNeed("TX", null, true)).toBe("all_party");
    expect(consentNeed(null)).toBe("unknown");
  });
  it("records only with a yes where everyone must agree", () => {
    const yes = { at: "t", by: "u", how: "verbal" as const, answer: "yes" as const };
    expect(mayRecord("all_party", null)).toBe(false);
    expect(mayRecord("all_party", yes)).toBe(true);
    expect(mayRecord("unknown", null)).toBe(false);
    expect(mayRecord("one_party", null)).toBe(true);
    expect(mayRecord("one_party", { ...yes, answer: "no" })).toBe(false);
    expect(consentScript("Cedar Wealth", true)).toContain("must be recorded");
  });
});
