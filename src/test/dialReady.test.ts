import { describe, expect, it } from "vitest";
import { canStartDialing, dialSteps, dncOk } from "@/lib/dialReady";

const base = { numberReady: false, dncOk: false, leads: 0, wording: 0, texts: false };
describe("start dialing guide", () => {
  it("lists the steps with who does each, and never names NewLight", () => {
    const s = dialSteps(base);
    expect(s.map((x) => x.k)).toEqual(["number", "registry", "dnc", "leads", "wording", "texting"]);
    expect(s.find((x) => x.k === "leads")!.who).toBe("You");
    expect(s.find((x) => x.k === "texting")!.optional).toBe(true);
    expect(s.map((x) => x.title + x.why).join(" ")).not.toMatch(/NewLight/);
  });
  it("can dial once the Do Not Call check is done and there are leads (a number isn't required: tel: links work)", () => {
    expect(canStartDialing(dialSteps(base))).toBe(false);
    expect(canStartDialing(dialSteps({ ...base, dncOk: true, leads: 3 }))).toBe(true);
  });
  it("shows the caller ID and registry date when done", () => {
    const s = dialSteps({ ...base, numberReady: true, callerId: "+16175550100", registryOn: "2026-12-29" });
    expect(s[0].done && s[0].why).toContain("+16175550100");
    expect(s[1].done && s[1].why).toContain("2026-12-29");
  });
  it("Do Not Call check lasts 31 days; business-only callers skip it", () => {
    const now = Date.parse("2026-12-29T12:00:00Z");
    expect(dncOk("2026-12-10", false, now)).toBe(true);
    expect(dncOk("2026-11-01", false, now)).toBe(false);
    expect(dncOk(null, true, now)).toBe(true);
  });
});

describe("start dialing guide per account type", () => {
  const txt = (firmType: string) => dialSteps({ ...base, firmType }).map((s) => s.why).join(" ");
  it("adds the Medicare rule for insurance, the CCO rule for broker-dealer and hybrid, HR wording for recruiters", () => {
    expect(txt("insurance")).toMatch(/Medicare: call only people who asked/);
    expect(txt("advisor")).toMatch(/CCO also approves texting/);
    expect(txt("hybrid")).toMatch(/CCO also approves texting/);
    expect(txt("recruiter")).toMatch(/compliance \/ HR lead/);
    expect(txt("ria")).not.toMatch(/Medicare|CCO also/);
    for (const t of ["ria", "advisor", "hybrid", "insurance", "recruiter"]) expect(txt(t)).not.toMatch(/NewLight/);
  });
});
