import { describe, it, expect } from "vitest";
import { textingSteps, textingFirmReady } from "@/lib/firmTexting";

const full = { legal_name: "Cedar Point Wealth LLC", website: "https://cedar.com", privacy_url: "https://cedar.com/privacy", terms_url: "https://cedar.com/terms", opt_in: "Checkbox on our contact form, unchecked by default", samples: "Hi, it's Jo at Cedar Point. Reply STOP to opt out.\nYour meeting is tomorrow at 2. Reply STOP to opt out.", archive: "Smarsh" };

describe("firm texting setup", () => {
  it("lists eight steps and knows when the firm's part is done", () => {
    expect(textingSteps("ria").length).toBe(8);
    expect(textingFirmReady("ria", {})).toBe(false);
    expect(textingFirmReady("ria", full)).toBe(true);
  });
  it("needs CCO approval for broker-dealer and hybrid firms", () => {
    expect(textingFirmReady("advisor", full)).toBe(false);
    expect(textingFirmReady("hybrid", { ...full, cco_ok: true })).toBe(true);
  });
  it("needs https links and a STOP line in the samples", () => {
    expect(textingFirmReady("ria", { ...full, website: "cedar.com" })).toBe(false);
    expect(textingFirmReady("ria", { ...full, samples: "Hi\nHello" })).toBe(false);
  });
  it("tracks NewLight and carrier steps by status", () => {
    const s = textingSteps("insurance", { ...full, status: "approved" });
    expect(s.every((x) => x.done)).toBe(true);
  });
});
