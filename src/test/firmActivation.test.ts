import { describe, it, expect } from "vitest";
import { emptyFirm4, stagesFor, waitingItems, prefillFirm4, payWarning, firmTypeFromNiche } from "@/lib/firmActivation";

describe("firm Form 4", () => {
  it("trims stages by package", () => {
    expect(stagesFor("growth").map((s) => s.id)).toEqual(["confirm", "business", "found", "ads", "review"]);
    expect(stagesFor("command_center").map((s) => s.id)).toEqual(["confirm", "business", "team", "templates", "phone", "review"]);
    expect(stagesFor("enterprise")).toHaveLength(8);
  });
  it("lists only what the package needs as waiting items", () => {
    const s = { ...emptyFirm4(), package: "growth" as const };
    const w = waitingItems(s);
    expect(w.some((x) => x.includes("Search Console"))).toBe(true);
    expect(w.some((x) => x.includes("team"))).toBe(false);
    s.access1["Google Search Console"].status = "granted";
    expect(waitingItems(s).some((x) => x.includes("Search Console"))).toBe(false);
  });
  it("prefills from Forms 1–3 without overwriting typed values", () => {
    const s = { ...emptyFirm4(), owner_name: "Typed" };
    const p = prefillFirm4(s, { lead: { business_name: "Acme Wealth", owner_name: "Lead Owner", niche: "RIA", city: "Austin", crd: "123" }, deal: { package: "growth" } });
    expect(p.business_name).toBe("Acme Wealth");
    expect(p.owner_name).toBe("Typed");
    expect(p.firm_type).toBe("ria");
    expect(p.package).toBe("growth");
    expect(p.crd).toBe("123");
  });
  it("warns on commission for unlicensed staff", () => {
    expect(payWarning({ name: "", email: "", role: "Booker / assistant (unlicensed)", license: "", states: "", pay_type: "Commission % or split", pay_amount: "", notes: "" })).not.toBe("");
    expect(firmTypeFromNiche("Insurance agency")).toBe("insurance");
  });
});
