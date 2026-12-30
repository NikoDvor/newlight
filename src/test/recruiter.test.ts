// Recruiter accounts (Dec 22 2026): the fifth firm type, from Activation Meeting (4) to the firm's pages and compliance.
import { describe, it, expect } from "vitest";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import { firmGroups, positionAccess, firmPositions } from "@/lib/firmModules";
import { firmText } from "@/lib/firmAdminNav";
import { firmWords, defaultTemplate, monitorAlerts } from "@/lib/firmWorkspace";
import { starterPlaybook, profileFields } from "@/lib/firmPlaybook";
import { formTemplate } from "@/lib/firmForms";
import { firmTypeFromNiche, crmOptions, waitingItems, emptyFirm4, templatesFor } from "@/lib/firmActivation";
import { starterDisclosures } from "@/lib/firmCompliance";
import { scanContent } from "@/lib/compliance/scan";
import { regimeFor } from "@/lib/compliance/rules";
import { demoRows, demoChildRows } from "@/lib/firmDemoSeed";
import { placementTotals } from "@/pages/firm/FirmPlacements";
import { commissionEligibility, needsPromoterDocs } from "@/lib/commissionEligibility";
import { firmDemoContent } from "@/lib/firmDemoContent";

describe("Recruiter firm type", () => {
  it("can be picked at Activation Meeting (4)", () => {
    expect(FIRM_TYPES.map((t) => t.k)).toContain("recruiter");
    expect(firmTypeFromNiche("Recruiting agency")).toBe("recruiter");
    expect(firmTypeFromNiche("Staffing firm")).toBe("recruiter");
    expect(firmTypeFromNiche("Financial advisor recruiter")).toBe("recruiter");
    expect(firmTypeFromNiche("RIA")).toBe("ria");
  });
  it("speaks of candidates and hiring firms", () => {
    expect(firmWords("recruiter")).toMatchObject({ clients: "Candidates", holdings: "Placements", won: "Hiring Firms" });
    // admin pages talk about what the sales side wins: hiring firms, not candidates
    expect(firmText("Won Clients", "recruiter", "Acme Talent")).toBe("Hiring Firms");
    expect(firmText("Every deal NewLight closed", "recruiter", "Acme Talent")).toBe("Every prospect Acme Talent closed");
    expect(firmText("Won Clients", "ria", "Cedar")).toBe("Households");
  });
  it("has recruiting modules, positions and access", () => {
    const mods = firmGroups("recruiter").flatMap((g) => g.modules);
    expect(mods.find((m) => m.key === "households")?.title).toBe("Candidates & Hiring Firms");
    expect(mods.find((m) => m.key === "accounts")?.title).toBe("Placements");
    expect(mods.find((m) => m.key === "crm-import")?.title).toBe("Bring your ATS");
    expect(firmGroups("recruiter").map((g) => g.label)).toContain("Recruiting");
    expect(firmPositions("recruiter")).toContain("Business development (sales rep)");
    expect(positionAccess("Recruiter").access).toContain("households");
    expect(positionAccess("Business development (sales rep)").access).toContain("my-dialer");
  });
  it("starts with recruiting templates, playbook and forms", () => {
    expect(defaultTemplate("recruiter", "pipeline_stages")).toContain("Job intake done");
    expect(defaultTemplate("recruiter", "pipeline_stages").at(-1)).toBe("Engaged");
    const pb = starterPlaybook("recruiter");
    expect(pb.objections[0].objection).toBe("We're not hiring right now");
    expect(pb.steps.find((s) => s.k === "paid")?.text).toContain("[Fee]");
    expect(profileFields("recruiter").map((f) => f.k)).toContain("Guarantee");
    expect(formTemplate("recruiter", "discovery").title).toBe("Job intake");
    const bk = formTemplate("recruiter", "booking").fields;
    expect(bk.some((x) => x.audience === "firm") && bk.some((x) => x.audience === "candidate")).toBe(true);
    const intake = formTemplate("recruiter", "discovery").fields.map((x) => x.label).join(" | ");
    for (const w of ["Custodian", "Broker Protocol", "Minimum book", "Non-solicit", "licenses"]) expect(intake).toContain(w);
    for (const k of ["booking", "discovery", "onboarding"] as const) expect(formTemplate("recruiter", k).fields.some((x) => /birth|\bage\b/i.test(x.label))).toBe(false);
    expect(crmOptions("recruiter")).toContain("Bullhorn");
    expect(templatesFor("recruiter").objections.length).toBeGreaterThan(3);
    expect(starterDisclosures("recruiter").map((d) => d.label)).toContain("EEO");
    const s = { ...emptyFirm4(), firm_type: "recruiter" as const, package: "enterprise" as const };
    expect(waitingItems(s)).toContain("Confirm agency licenses or registrations by state (where required)");
  });
  it("is in the edge functions' snapshot (prospect demos)", () => {
    expect(Object.keys(firmDemoContent())).toContain("recruiter");
  });
  it("is flat-fee (Dec 23 2026: no commission for recruiters)", () => {
    expect(commissionEligibility("recruiter").ok).toBe(false);
    expect(commissionEligibility("recruiter").reason).toMatch(/retainer/);
    expect(needsPromoterDocs("recruiter")).toBe(false);
    expect(needsPromoterDocs("Recruiting agency")).toBe(false);
    expect(needsPromoterDocs("ria")).toBe(true);
  });
});

describe("Recruiter compliance rules", () => {
  const scan = (t: string, channel: any = "ads") => scanContent(t, { channel, regime: regimeFor("recruiter") });
  const ids = (t: string, channel?: any) => scan(t, channel).hits.map((h) => h.ruleId);
  it("flags age, sex and protected-trait preferences", () => {
    expect(ids("Looking for young, energetic sales reps under 30.")).toContain("HIRE-AGE");
    expect(ids("Women preferred for front desk.")).toContain("HIRE-SEX");
    expect(ids("Native English speakers only.")).toContain("HIRE-PROTECTED");
    expect(scan("Looking for young, energetic sales reps under 30.").verdict).toBe("blocked");
  });
  it("flags candidate fees, guaranteed jobs, earnings claims and AI screening", () => {
    expect(ids("Candidates pay a $99 registration fee.")).toContain("HIRE-CANDFEE");
    expect(ids("Candidates never pay a fee to apply with us.")).not.toContain("HIRE-CANDFEE");
    expect(ids("Guaranteed placement in 30 days!")).toContain("HIRE-GUARJOB");
    expect(ids("Earn up to $250K with unlimited earning potential.")).toContain("HIRE-EARN");
    expect(ids("Our AI screens and ranks every candidate.")).toContain("HIRE-AI");
    expect(ids("The #1 recruiting agency in Dallas.")).toContain("HIRE-SUP");
  });
  it("flags advisor-recruiting claims (FINRA)", () => {
    expect(ids("Bring your book: your clients will follow you.")).toContain("FIN-BOOK");
    expect(ids("Up to 300% of your T-12 as a forgivable loan.")).toContain("FIN-DEAL");
    expect(ids("No license needed: start advising day one.")).toContain("FIN-LICENSE");
  });
  it("asks for a pay range and an opt-out", () => {
    expect(ids("We're hiring a Senior Accountant in Austin. Apply today.", "social")).toContain("DISC-PAY");
    expect(ids("We're hiring a Senior Accountant in Austin. Pay range: $80,000–$95,000. Apply today.", "social")).not.toContain("DISC-PAY");
    expect(ids("Hi Maya, a new controller role just opened that fits you.", "text")).toContain("DISC-STOP");
  });
  it("doesn't run investment-adviser rules on recruiting content, and keeps them for financial firms", () => {
    const rec = ids("Our placement fee is 20% of first-year salary, with a 90-day guarantee.");
    expect(rec.filter((r) => /^(PERF|GUAR|DISC-PERF|FEE)/.test(r))).toEqual([]);
    expect(ids("Looking for young, energetic sales reps under 30.").length).toBeGreaterThan(0);
    expect(scanContent("Young professionals, invest with us.", { channel: "ads", regime: "ria" }).hits.map((h) => h.ruleId)).not.toContain("HIRE-AGE");
  });
});

describe("Recruiter data", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  it("demo rows hold candidates and hiring firms", () => {
    const { households } = demoRows("c1", "recruiter", ["Lead", "Intro call", "Job intake", "Fee agreement sent", "Fee agreement signed", "First placement"], now);
    expect(households.filter((h) => h.kind === "individual").length).toBe(10);
    expect(households.filter((h) => h.kind === "business").length).toBe(5);
    const hh = households.map((h, i) => ({ id: `h${i}`, name: h.name, status: h.status }));
    const { holdings, members } = demoChildRows("c1", "recruiter", hh, now);
    expect(holdings.every((x) => x.kind === "placement")).toBe(true);
    expect(holdings.length).toBe(4);
    expect(members.every((m) => m.birth_date === null)).toBe(true); // no ages on candidates
  });
  it("a placement's guarantee end shows up in check-ins", () => {
    const alerts = monitorAlerts([{ id: "h1", name: "Maya Chen", status: "client", last_contact_at: now.toISOString(), last_review_at: now.toISOString(), review_every_months: 3, created_at: now.toISOString() }], [],
      [{ household_id: "h1", label: "Senior Accountant", kind: "placement", status: "guarantee", renewal_at: "2027-01-05" }], now);
    expect(alerts.find((a) => a.kind === "guarantee")?.title).toBe("Senior Accountant: guarantee ends soon");
  });
  it("placement totals", () => {
    const t = placementTotals([
      { status: "guarantee", premium_amount: 24000, opened_at: "2026-11-01", renewal_at: "2027-01-10" },
      { status: "complete", premium_amount: 30000, opened_at: "2025-06-01", renewal_at: "2025-09-01" },
    ], now);
    expect(t).toMatchObject({ count: 2, fees: 54000, feesYear: 24000, inGuarantee: 1, endingSoon: 1 });
  });
});

import { guessMapping as gm, toImportRow as tir } from "@/lib/firmWorkspace";
describe("AdvizorPro CSV import", () => {
  it("maps CRD, current firm and title into the candidate's notes", () => {
    const headers = ["First Name", "Last Name", "Email", "City", "State", "CRD", "Firm Name", "Title"];
    const map = gm(headers);
    expect(map.external_id).toBe("CRD");
    expect(map.company).toBe("Firm Name");
    const r = tir(["Ana", "Ruiz", "ana@x.com", "Austin", "TX", "1234567", "Acme Wealth", "Advisor"], headers, map);
    expect(r.name).toBe("Ana Ruiz");
    expect(r.external_id).toBe("1234567");
    expect(r.notes).toBe("Title: Advisor · Current firm: Acme Wealth · CRD 1234567");
  });
});
