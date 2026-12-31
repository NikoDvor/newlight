import { describe, it, expect } from "vitest";
import { lostReasonsFor, objectionsFor, lostReasonLabel, objectionLabel } from "@/lib/lostReasons";
import { salesWords } from "@/lib/firmWords";

describe("financial firm lost reasons and objections", () => {
  it("never offers NewLight's marketing reasons to a firm", () => {
    for (const t of ["ria", "advisor", "hybrid", "insurance"]) {
      const text = JSON.stringify([lostReasonsFor(t, "firm"), objectionsFor(t, "firm")]);
      expect(text).not.toMatch(/clientele|agency|commission|Compliance won't approve/i);
    }
    expect(lostReasonsFor("insurance", "firm").i_premium).toBe("Premium too high");
    expect(lostReasonsFor(null, null).no_more_clients).toBeTruthy();
  });
  it("labels the new keys in stats", () => {
    expect(lostReasonLabel("f_fees")).toBe("Fees too high");
    expect(objectionLabel("i_o_exam")).toBe("I don't want a medical exam");
  });
  it("says an intro call", () => {
    expect(salesWords("A prospect asks for a first meeting", "ria")).toBe("A prospect asks for an intro call");
  });
});

import { fillScriptBlanks } from "@/lib/firmScripts";
describe("script blanks", () => {
  it("fills the rep's booking link, name and firm, leaves the rest", () => {
    expect(fillScriptBlanks("Hi [Prospect name], [Your name] with [Firm name]: [Booking link].", { booking: "https://x/meet/a", me: "Mike", firm: "Squarely Financial" }))
      .toBe("Hi [Prospect name], Mike with Squarely Financial: https://x/meet/a.");
    expect(fillScriptBlanks("pick here: [Booking link]", {})).toBe("pick here: [Booking link]");
  });
});
