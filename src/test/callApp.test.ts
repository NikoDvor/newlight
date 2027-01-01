import { describe, expect, it } from "vitest";
import { callHref, e164 } from "@/lib/callApp";

describe("call app links", () => {
  it("formats numbers", () => {
    expect(e164("(805) 555-0142")).toBe("+18055550142");
    expect(e164("1-805-555-0142")).toBe("+18055550142");
    expect(e164("")).toBeNull();
  });
  it("RingCentral on a computer and on a phone", () => {
    expect(callHref("tel:8055550142", "ringcentral", false)).toBe("rcapp://r/call?number=%2B18055550142");
    expect(callHref("tel:+1 (805) 555-0142", "ringcentral", true)).toBe("rcapp://r/call?number=%2B18055550142");
    expect(callHref("tel:8055550142", "phone", false)).toBe("tel:8055550142");
    expect(callHref("tel:", "ringcentral", false)).toBe("tel:");
  });
});

import { effectiveCallApp } from "@/lib/callApp";
describe("call app toggle per device (Dec 31 2026)", () => {
  it("a device's own pick wins; otherwise firm setting on a computer, the phone's app on a phone", () => {
    expect(effectiveCallApp("ringcentral", "phone", false)).toBe("phone");
    expect(effectiveCallApp("phone", "ringcentral", true)).toBe("ringcentral");
    expect(effectiveCallApp("ringcentral", null, false)).toBe("ringcentral");
    expect(effectiveCallApp("ringcentral", null, true)).toBe("phone");
  });
});
