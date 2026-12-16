import { describe, expect, it } from "vitest";
import { PENDING_MAX_MS, afterOutcome, callBlockedBy, parsePending } from "@/lib/callOutcomeGate";

const now = 1_800_000_000_000;
const p = { leadId: "a", name: "Harbor Financial", at: now - 60_000 };

describe("dialer outcome gate", () => {
  it("blocks a call to another lead while the last call has no outcome", () => {
    expect(callBlockedBy(p, "b", now)).toMatch(/Harbor Financial/);
  });
  it("always allows calling the same lead again", () => {
    expect(callBlockedBy(p, "a", now)).toBeNull();
  });
  it("allows any call when nothing is pending", () => {
    expect(callBlockedBy(null, "b", now)).toBeNull();
  });
  it("stops blocking once the pending call is too old", () => {
    expect(callBlockedBy({ ...p, at: now - PENDING_MAX_MS }, "b", now)).toBeNull();
  });
  it("an outcome on the pending lead clears it; others don't", () => {
    expect(afterOutcome(p, "a")).toBeNull();
    expect(afterOutcome(p, "b")).toBe(p);
  });
  it("reads stored values safely", () => {
    expect(parsePending(JSON.stringify(p), now)).toEqual(p);
    expect(parsePending("not json", now)).toBeNull();
    expect(parsePending(JSON.stringify({ leadId: "", at: now }), now)).toBeNull();
    expect(parsePending(JSON.stringify({ ...p, at: now - PENDING_MAX_MS - 1 }), now)).toBeNull();
    expect(parsePending(JSON.stringify({ leadId: "a", at: now }), now)?.name).toBe("your last lead");
  });
});
