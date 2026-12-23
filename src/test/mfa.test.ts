import { describe, it, expect } from "vitest";
import { cleanCode, codeReady, idleExpired, mfaRequired, mfaStep, staleFactors } from "@/lib/mfa";

describe("two-step sign-in for firm users", () => {
  it("is required for the firm's own people on real firms only", () => {
    expect(mfaRequired({ isAdmin: false, role: "client_owner", firmIsDemo: false })).toBe(true);
    expect(mfaRequired({ isAdmin: false, role: "client_team", firmIsDemo: null })).toBe(true);
    expect(mfaRequired({ isAdmin: false, role: "client_team", firmIsDemo: true })).toBe(false);
    expect(mfaRequired({ isAdmin: true, role: "client_owner", firmIsDemo: false })).toBe(false);
    expect(mfaRequired({ isAdmin: false, role: "marketing_staff", firmIsDemo: false })).toBe(false);
  });
  it("picks set up, enter a code, or done", () => {
    expect(mfaStep("aal2", [])).toBe("ok");
    expect(mfaStep("aal1", [{ id: "a", status: "verified", factor_type: "totp" }])).toBe("challenge");
    expect(mfaStep("aal1", [{ id: "a", status: "unverified", factor_type: "totp" }])).toBe("enroll");
    expect(mfaStep(null, [])).toBe("enroll");
    expect(staleFactors([{ id: "a", status: "unverified" }, { id: "b", status: "verified" }]).map((f) => f.id)).toEqual(["a"]);
  });
  it("cleans codes and times out idle sessions", () => {
    expect(cleanCode(" 12 34-567x")).toBe("123456");
    expect(codeReady("12345")).toBe(false);
    expect(codeReady("123456")).toBe(true);
    expect(idleExpired(0, 29 * 60_000)).toBe(false);
    expect(idleExpired(0, 30 * 60_000)).toBe(true);
  });
});
