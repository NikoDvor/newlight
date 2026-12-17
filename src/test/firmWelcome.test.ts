import { describe, expect, it } from "vitest";
import { MAX_CHECKLIST, firmWelcome, repGoLive } from "../../supabase/functions/_shared/firmWelcome";

const base = { firmName: "Harbor Financial", ownerName: "Sam Ortiz", bookingUrl: "https://newlight-app.com/meet/sam", appUrl: "https://newlight-app.com", checklist: ["Name a compliance contact"] };

describe("firm welcome email", () => {
  it("names the firm, the owner's first name and the booking link", () => {
    const m = firmWelcome(base);
    expect(m.subject).toBe("Harbor Financial is live on NewLight");
    expect(m.text).toContain("Hi Sam,");
    expect(m.text).toContain("https://newlight-app.com/meet/sam");
    expect(m.html).toContain("Name a compliance contact");
  });
  it("works without a booking link or checklist", () => {
    const m = firmWelcome({ ...base, bookingUrl: null, checklist: [] });
    expect(m.text).toContain("set up after you sign in");
    expect(m.text).toContain("Nothing else is needed");
  });
  it("caps the checklist and counts the rest", () => {
    const m = firmWelcome({ ...base, checklist: Array.from({ length: MAX_CHECKLIST + 3 }, (_, i) => `Item ${i}`) });
    expect(m.text).toContain("and 3 more");
    expect(m.text).not.toContain(`Item ${MAX_CHECKLIST}`);
  });
  it("escapes names in the HTML", () => {
    expect(firmWelcome({ ...base, firmName: "A&B <Wealth>" }).html).toContain("A&amp;B &lt;Wealth&gt;");
  });
  it("falls back to a greeting without an owner name", () => {
    expect(firmWelcome({ ...base, ownerName: null }).text).toContain("Hi there,");
  });
});

describe("repGoLive", () => {
  it("tells the salesman the firm is live, by first name, and escapes the firm name", () => {
    const m = repGoLive({ repName: "Dana Reyes", firmName: "Smith & <Co>", packageLabel: "Enterprise", appUrl: "https://newlight-app.com" });
    expect(m.subject).toBe("Smith & <Co> is live");
    expect(m.text).toContain("Hi Dana,");
    expect(m.text).toContain("now live on Enterprise");
    expect(m.html).toContain("Smith &amp; &lt;Co&gt;");
    expect(m.html).not.toContain("<Co>");
  });
  it("works without a name or package", () => {
    const m = repGoLive({ firmName: "Harbor", appUrl: "x" });
    expect(m.text).toContain("Hi there,");
    expect(m.text).toContain("is now live.");
  });
});
