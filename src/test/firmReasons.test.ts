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
describe("recruiter script blanks", () => {
  it("fills his own firm and number, not the prospect's", () => {
    expect(fillScriptBlanks("Hi [first name], Michael with [firm] about your open [role]. Call me at [number].", { firm: "Squarely Financial", phone: "(555) 010-0100" }))
      .toBe("Hi [first name], Michael with Squarely Financial about your open [role]. Call me at (555) 010-0100.");
    expect(fillScriptBlanks("We place people at firms like [firm].", { firm: "Squarely Financial" })).toBe("We place people at firms like [firm].");
  });
  it("no discovery wording for recruiters", () => {
    expect(salesWords("No discovery meetings yet.", "recruiter")).toBe("No intro calls yet.");
  });
});
describe("recruiter waiting wording", () => {
  it("reads waiting on fee agreement, not waiting to be engaged", () => {
    expect(salesWords("Agreements waiting", "recruiter")).toBe("Waiting on fee agreement");
    expect(salesWords("Hot — waiting on signed agreement", "recruiter")).toBe("Hot — waiting on fee agreement");
    expect(salesWords("Agreements waiting", "ria")).toBe("Waiting to be signed");
  });
});
