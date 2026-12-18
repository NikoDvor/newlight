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

import { scanSite } from "@/lib/compliance/scan";
describe("website scan", () => {
  it("judges disclosures across the whole site and scores it", () => {
    const s = scanSite("https://x.test", [
      { url: "https://x.test/", title: "Home", text: "The best financial advisor in Austin, TX. Guaranteed returns." },
      { url: "https://x.test/about", title: "About", text: "Acme Wealth is an investment adviser registered with the SEC. Registration does not imply a certain level of skill or training." },
      { url: "https://x.test/team", error: "HTTP 404" },
    ], { form_crs: true }, "ria");
    expect(s.verdict).toBe("blocked");
    expect(s.pages[0].result!.hits.map((h) => h.ruleId)).toEqual(expect.arrayContaining(["SUP-LOC", "GUAR-RET"]));
    expect(s.siteHits.find((h) => h.ruleId === "DISC-RIA")).toBeFalsy();
    expect(s.score).toBeLessThan(80);
    expect(s.pages[2].error).toBe("HTTP 404");
  });
  it("flags a broker-dealer site with no BrokerCheck link", () => {
    const s = scanSite("https://y.test", [{ url: "https://y.test/", title: "Home", text: "Securities offered through Big BD, Member FINRA/SIPC. We help families plan." }], {}, "bd");
    expect(s.siteHits.map((h) => h.ruleId)).toEqual(expect.arrayContaining(["DISC-BROKERCHECK", "SITE-FINRA-LINK"]));
  });
});
