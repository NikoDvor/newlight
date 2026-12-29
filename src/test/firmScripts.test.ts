import { describe, it, expect } from "vitest";
import { firmScriptTabs, pairObjections } from "@/lib/firmScripts";
import { defaultTemplate } from "@/lib/firmWorkspace";

const t = (ft: string) => ({ booking_questions: defaultTemplate(ft, "booking_questions"), objections: defaultTemplate(ft, "objections"), scripts: defaultTemplate(ft, "scripts") });

describe("firm call scripts", () => {
  it("person-first tabs, front desk only for business leads", () => {
    expect(firmScriptTabs("ria", t("ria"), false).map((x) => x.label)).toEqual(["They asked", "First call", "Questions", "Objections", "Voicemail"]);
    expect(firmScriptTabs("ria", t("ria"), true).map((x) => x.label)).toContain("Front desk");
  });
  it("insurance gets the Medicare disclaimer tab", () => {
    const tabs = firmScriptTabs("insurance", t("insurance"), false);
    expect(tabs.find((x) => x.key === "medicare")!.lines.join(" ")).toMatch(/1-800-MEDICARE/);
  });
  it("pairs objections with answers", () => {
    const p = pairObjections(["I need to talk to my spouse", "Fees"], ["Spouse: \"Let's set a call with both of you.\"", "Fees: \"In dollars...\""]);
    expect(p[0]).toContain("→");
    expect(p[1]).toContain("In dollars");
  });
  it("starter wording avoids risky claims", () => {
    for (const ft of ["ria", "advisor", "hybrid", "insurance", "recruiter"]) {
      const all = firmScriptTabs(ft, t(ft), true).flatMap((x) => x.lines).join(" ");
      expect(all).not.toMatch(/guarantee|risk-free|best|beat the market|returns of/i);
    }
  });
});
