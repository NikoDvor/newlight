import { describe, expect, it } from "vitest";
import { codeUsable, jwtSessionId, makeCode, maskTo, sha256, twoStepApplies } from "../../supabase/functions/_shared/twoStepRules";

describe("two-step by email or text", () => {
  it("applies by the firm's choice", () => {
    expect(twoStepApplies("none", { role: "client_owner" })).toBe(true); // Dec 28: owners always
    expect(twoStepApplies("none", { role: "client_team", position: "Compliance", manager: true })).toBe(true);
    expect(twoStepApplies("none", { role: "client_team", position: "Sales rep" })).toBe(false);
    expect(twoStepApplies("owner", { role: "client_owner" })).toBe(true);
    expect(twoStepApplies("owner", { role: "client_team", position: "Owner" })).toBe(true);
    expect(twoStepApplies("owner", { role: "client_team", position: "Salesperson" })).toBe(false);
    expect(twoStepApplies("all", { role: "client_team" })).toBe(true);
  });
  it("makes 6-digit codes and masks where they went", () => {
    expect(makeCode(new Uint32Array([42]))).toBe("000042");
    expect(makeCode(new Uint32Array([4_294_967_295]))).toHaveLength(6);
    expect(maskTo("jane@cedar.com", "email")).toBe("j•••@cedar.com");
    expect(maskTo("(805) 555-1234", "sms")).toBe("•••-•••-1234");
  });
  it("expires codes and limits attempts", () => {
    const now = new Date("2026-12-23T10:00:00Z");
    expect(codeUsable({ expires_at: "2026-12-23T10:05:00Z", attempts: 0, used_at: null }, now)).toBe(true);
    expect(codeUsable({ expires_at: "2026-12-23T09:59:00Z", attempts: 0, used_at: null }, now)).toBe(false);
    expect(codeUsable({ expires_at: "2026-12-23T10:05:00Z", attempts: 5, used_at: null }, now)).toBe(false);
    expect(codeUsable({ expires_at: "2026-12-23T10:05:00Z", attempts: 0, used_at: "x" }, now)).toBe(false);
  });
  it("reads the session id from a token and hashes codes", async () => {
    const payload = btoa(JSON.stringify({ sub: "u", session_id: "s-123" })).replace(/=+$/, "");
    expect(jwtSessionId(`h.${payload}.sig`)).toBe("s-123");
    expect(jwtSessionId("bad")).toBeNull();
    expect(await sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

import { signInLink } from "../../supabase/functions/_shared/twoStepRules";
describe("sign-in link in the code email (Dec 28 2026)", () => {
  it("only https app addresses, own paths, code in the fragment", () => {
    expect(signInLink("https://newlight-app.com", "/admin", "123456")).toBe("https://newlight-app.com/admin#nl2step=123456");
    expect(signInLink("http://newlight-app.com", "/admin", "123456")).toBeNull();
    expect(signInLink("https://newlight-app.com", "//evil.com", "123456")).toBe("https://newlight-app.com/#nl2step=123456");
    expect(signInLink("https://newlight-app.com", "/a", "12ab56")).toBeNull();
    expect(signInLink(undefined, "/a", "123456")).toBeNull();
  });
});
