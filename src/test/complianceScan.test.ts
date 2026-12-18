import { describe, expect, it } from "vitest";
import { scanContent, applyFix, canApprove, segments } from "@/lib/compliance/scan";
import { regimeFor } from "@/lib/compliance/rules";

const ids = (t: string, channel: any = "website", regime: any = "ria") => scanContent(t, { channel, regime }).hits.map((h) => h.ruleId);

describe("compliance scanner", () => {
  it("blocks 'best advisor in [city]' and guarantees", () => {
    const r = scanContent("The best financial advisor in Austin, TX. Guaranteed returns, risk-free.", { channel: "website", regime: "ria" });
    expect(r.verdict).toBe("blocked");
    expect(r.hits.map((h) => h.ruleId)).toEqual(expect.arrayContaining(["SUP-LOC", "GUAR-RET", "GUAR-RISK"]));
    expect(canApprove(r)).toBe(false);
  });
  it("blocks conflict-free and regulator approval", () => {
    expect(ids("Conflict-free advice from an SEC-approved firm")).toEqual(expect.arrayContaining(["CONF-FREE", "REG-APPROVED"]));
  });
  it("CFP mark misuse", () => {
    expect(ids("Jane is a CFP. Our CFPs help you.")).toContain("CRED-CFP");
    expect(ids("Jane Doe, CFP® is a CFP® professional.")).not.toContain("CRED-CFP");
  });
  it("performance numbers are a hard stop on social, a fix on a website", () => {
    const s = scanContent("We averaged 12% annual returns.", { channel: "social", regime: "ria" });
    expect(s.hits.find((h) => h.ruleId === "PERF-PCT")?.sev).toBe("block");
    const w = scanContent("We averaged 12% annual returns.", { channel: "website", regime: "ria" });
    expect(w.hits.find((h) => h.ruleId === "PERF-PCT")?.sev).toBe("fix");
  });
  it("review gating and paid reviews", () => {
    expect(ids("Leave us 5 stars!", "gbp")).toContain("REV-GATE");
    expect(ids("Write us a review and get a $20 gift card", "email")).toContain("REV-PAY");
  });
  it("firm-type specific rules", () => {
    expect(ids("Talk to our financial advisor", "email", "bd")).toContain("CRED-ADVISOR-BD");
    expect(ids("Talk to our financial advisor", "email", "ria")).not.toContain("CRED-ADVISOR-BD");
    expect(scanContent("Fee-only planning", { channel: "website", regime: "hybrid" }).hits.find((h) => h.ruleId === "FEE-ONLY")?.sev).toBe("block");
    expect(regimeFor("advisor")).toBe("bd");
  });
  it("insurance terms", () => {
    expect(ids("This annuity is an investment plan, better than a CD", "ads", "insurance")).toEqual(expect.arrayContaining(["INS-INVEST", "INS-CD"]));
  });
  it("clean educational copy passes", () => {
    const r = scanContent("We help families in Dayton plan for retirement. Schedule a meeting at your convenience.", { channel: "social", regime: "ria" });
    expect(r.verdict).toBe("clear");
  });
  it("missing disclosures and one-click inserts", () => {
    const r = scanContent("★★★★★ \"They changed our life\" - Sarah K.", { channel: "website", regime: "ria", firmName: "Acme Wealth" });
    const d = r.hits.find((h) => h.ruleId === "DISC-TEST")!;
    expect(d).toBeTruthy();
    const fixed = applyFix("★★★★★ \"They changed our life\" - Sarah K.", d);
    expect(scanContent(fixed, { channel: "website", regime: "ria" }).hits.find((h) => h.ruleId === "DISC-TEST")).toBeFalsy();
    expect(r.hits.find((h) => h.ruleId === "DISC-RIA")?.insert).toContain("Acme Wealth");
  });
  it("one-click replace and highlight segments", () => {
    const t = "We offer conflict-free advice.";
    const r = scanContent(t, { channel: "website", regime: "ria" });
    const h = r.hits.find((x) => x.ruleId === "CONF-FREE")!;
    expect(applyFix(t, h)).not.toMatch(/conflict-free/i);
    expect(segments(t, r.hits).map((s) => s.t).join("")).toBe(t);
  });
});
