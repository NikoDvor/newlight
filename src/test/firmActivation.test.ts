import { describe, it, expect } from "vitest";
import { emptyFirm4, stagesFor, waitingItems, prefillFirm4, payWarning, firmTypeFromNiche } from "@/lib/firmActivation";

describe("firm Activation Meeting (4)", () => {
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
  it("prefills from Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3) without overwriting typed values", () => {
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

import { rolesFor, crmOptions, crmSync, emptyFirm4 as empty2, waitingItems as waiting2 } from "@/lib/firmActivation";
describe("firm roles, software and checklist (Dec 14)", () => {
  it("roles fit the firm type", () => {
    expect(rolesFor("insurance")).toContain("Writing agent (producer)");
    // Dec 26 2026: owner, compliance and the salesperson only.
    for (const t of ["ria", "advisor", "hybrid", "insurance", "recruiter", "agency"] as const) expect(rolesFor(t)).toHaveLength(3);
    expect(rolesFor("advisor")).toContain("Compliance / supervising principal");
    expect(rolesFor("")).toEqual(rolesFor("ria"));
  });
  it("CRM list and sync level", () => {
    expect(crmOptions("insurance")).toContain("AgencyBloc");
    expect(crmOptions("ria")).toContain("Redtail");
    expect(crmSync("Redtail").level).toBe("native");
    expect(crmSync("AgencyBloc").level).toBe("zapier");
    expect(crmSync("Spreadsheet").level).toBe("csv");
  });
  it("asks for archiving, BD and upline", () => {
    const h = { ...empty2(), firm_type: "hybrid" as const, package: "growth" as const };
    expect(waiting2(h)).toContain("Name the broker-dealer that approves marketing");
    expect(waiting2(h).some((x) => x.includes("archived"))).toBe(true);
    const i = { ...empty2(), firm_type: "insurance" as const, package: "growth" as const };
    expect(waiting2(i)).toContain("Name the FMO / IMO upline");
  });
  it("fills in from the client record when there is no lead or deal (null rows)", () => {
    const f = prefillFirm4(emptyFirm4(), { client: { business_name: "SquarelyLLC", owner_name: "Mike Gardia", service_package: "enterprise" }, lead: null, deal: null });
    expect(f.business_name).toBe("SquarelyLLC");
    expect(f.owner_name).toBe("Mike Gardia");
    expect(f.package).toBe("enterprise");
  });
});

import { firmTimezone } from "@/lib/firmActivation";
describe("firm time zone at activation", () => {
  it("uses the firm's state, not NewLight's Pacific default", () => {
    expect(firmTimezone("MA", "America/Los_Angeles")).toBe("America/New_York");
    expect(firmTimezone("Massachusetts", null)).toBe("America/New_York");
    expect(firmTimezone("TX", null)).toBe("America/Chicago");
    expect(firmTimezone("CA", "America/Los_Angeles")).toBe("America/Los_Angeles");
  });
  it("keeps a zone someone set on purpose, and falls back when the state is unknown", () => {
    expect(firmTimezone("MA", "America/Denver")).toBe("America/Denver");
    expect(firmTimezone("", null)).toBe("America/Los_Angeles");
    expect(firmTimezone("Ontario", "America/Los_Angeles")).toBe("America/Los_Angeles");
  });
});

import { DNC_CHOICES, type Firm4State } from "@/lib/firmActivation";
describe("Do Not Call choice (Dec 29 2026)", () => {
  const base = (): Firm4State => ({ ...emptyFirm4(), package: "enterprise", firm_type: "recruiter" });
  const dncItems = (s: Firm4State) => waitingItems(s).filter((x) => /Do Not Call/i.test(x));
  it("asks for a choice until one is made", () => {
    expect(dncItems(base())).toEqual(["Choose how the National Do Not Call registry is handled"]);
  });
  it("business only leaves nothing to do", () => {
    expect(dncItems({ ...base(), dnc_choice: "business_only" })).toEqual([]);
  });
  it("will register and decide later stay on the checklist", () => {
    expect(dncItems({ ...base(), dnc_choice: "will_register" })[0]).toMatch(/Sign up for the National Do Not Call registry/);
    expect(dncItems({ ...base(), dnc_choice: "not_now" })[0]).toMatch(/personal numbers stay blocked/);
  });
  it("registered needs the lists uploaded until a check date is given", () => {
    expect(dncItems({ ...base(), dnc_choice: "registered", dnc_san: "123" })[0]).toMatch(/Upload the Do Not Call registry/);
    expect(dncItems({ ...base(), dnc_choice: "registered", dnc_san: "123", dnc_checked_on: "2026-12-30" })).toEqual([]);
  });
  it("every choice explains what it does and what it means", () => {
    expect(DNC_CHOICES.map((c) => c.k)).toEqual(["registered", "will_register", "business_only", "not_now"]);
    for (const c of DNC_CHOICES) { expect(c.does.length).toBeGreaterThan(40); expect(c.means.length).toBeGreaterThan(40); }
  });
  it("packages without the Dialer don't ask", () => {
    expect(dncItems({ ...base(), package: "growth" })).toEqual([]);
  });
});
