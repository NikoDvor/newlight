import { describe, expect, it } from "vitest";
import { leadAnswers, whyOpen, roleChoice } from "@/lib/formAutofill";
import { carryAnswers, formTemplate, fieldsFor, CANDIDATE_FORMS } from "@/lib/firmForms";
import { signalDetail } from "@/lib/signalDetail";

describe("forms filled from the lead (Dec 30 2026, Mike meeting)", () => {
  const sd = signalDetail({ firm_detail: { firm_type: "ria", aum: 1.2e9, custodians: ["Schwab", "Fidelity"], role_posted: "Lead Advisor" } });
  const sig = [{ type: "advisor_left", label: "Jane Roe left for Big Wire", date: "2026-11-02", source: "AdvizorPro" }];
  it("says why the seat is open and when the last person left", () => {
    expect(whyOpen(sig)).toEqual({ choice: "Someone left", detail: "Jane Roe left for Big Wire", leftOn: "2026-11-02" });
    expect(whyOpen([{ type: "job_post", label: "Posted on Indeed" }])?.choice).toBe("New seat (growth)");
    expect(whyOpen([])).toBeNull();
  });
  it("fills the booking form's firm path and the Job intake", () => {
    const facts = leadAnswers({ business_name: "Acme Wealth", city: "Ojai", state: "CA", signal_lane: "salary" }, sd, sig);
    const bk = fieldsFor(formTemplate("recruiter", "booking").fields, "firm");
    const got = carryAnswers(bk, [{ answers: facts }]);
    const val = (label: string) => got[bk.find((x) => x.label === label)!.id];
    expect(val("Firm name")).toBe("Acme Wealth");
    expect(val("Title of the role they're filling")).toBe("Lead Advisor");
    expect(val("Why is it open?")).toBe("Someone left");
    expect(val("When did the last person leave?")).toBe("2026-11-02");
    expect(val("Office location or remote")).toBe("Ojai, CA");
    const ji = formTemplate("recruiter", "discovery").fields;
    const g2 = carryAnswers(ji, [{ answers: facts }]);
    expect(g2[ji.find((x) => x.label === "Firm type")!.id]).toBe("RIA");
    expect(g2[ji.find((x) => x.label === "Firm AUM")!.id]).toBe("$1B–$5B");
    expect(g2[ji.find((x) => x.label === "Custodian(s)")!.id]).toEqual(["Schwab", "Fidelity"]);
  });
  it("typed answers win over lead facts; nothing is invented", () => {
    const facts = leadAnswers({ business_name: "Acme Wealth" }, null, []);
    const bk = formTemplate("recruiter", "booking").fields;
    const firmName = bk.find((x) => x.label === "Firm name")!;
    expect(carryAnswers(bk, [{ answers: { a: { q: "Firm name", a: "Acme Wealth LLC" } } }, { answers: facts }])[firmName.id]).toBe("Acme Wealth LLC");
    expect(Object.keys(facts)).toEqual(["Firm name"]);
  });
  it("candidates get their own facts", () => {
    const c = signalDetail({ current_firm: "Big Wire", contacts: [{ full_name: "A B", years_experience: 12, book_aum: 180e6, licenses: ["Series 7"], designations: ["CFP"] }] });
    const facts = leadAnswers({ signal_lane: "candidate", state: "IL" }, c, []);
    const f = CANDIDATE_FORMS.candidate_intake.fields;
    const got = carryAnswers(f, [{ answers: facts }]);
    expect(got[f.find((x) => x.label === "Current firm")!.id]).toBe("Big Wire");
    expect(got[f.find((x) => x.label === "Assets you manage")!.id]).toBe("$100M–$250M");
    expect(got[f.find((x) => x.label === "Licenses and designations")!.id]).toEqual(["Series 7", "CFP®"]);
  });
});

describe("booking form autofill (Dec 30 2026)", () => {
  it("uses the newest departure and puts the why-now into Additional notes", async () => {
    const { leadAnswers } = await import("@/lib/formAutofill");
    const a = leadAnswers({ business_name: "Waldron", why_now: "Lost A on Dec 24.\nLost B on Nov 18." }, null, [
      { type: "advisor_left", label: "Lost B", date: "2026-11-18" },
      { type: "advisor_left", label: "Lost A", date: "2026-12-24" },
    ]);
    expect(a["Why is it open?"].a).toBe("Someone left");
    expect(a["When did the last person leave?"].a).toBe("2026-12-24");
    expect(a["Additional notes"].a).toBe("Lost A on Dec 24.\nLost B on Nov 18.");
  });
  it("leaves why/when blank when no signal says so", async () => {
    const { leadAnswers } = await import("@/lib/formAutofill");
    const a = leadAnswers({ business_name: "Valley", why_now: "Owner holds 75%." }, null, [{ type: "ma_target", date: "2026-06-01" }]);
    expect(a["Why is it open?"]).toBeUndefined();
    expect(a["When did the last person leave?"]).toBeUndefined();
  });
});

describe("firm type and seat age (Dec 31 2026)", () => {
  it("maps AdvizorPro firm types in any case to the form's choices", async () => {
    const { firmTypeChoice } = await import("@/lib/formAutofill");
    expect(firmTypeChoice("RIA")).toBe("RIA");
    expect(firmTypeChoice("Hybrid RIA")).toBe("Hybrid RIA");
    expect(firmTypeChoice("Broker-Dealer")).toBe("Broker-dealer / IBD");
    expect(firmTypeChoice("ria")).toBe("RIA");
    expect(firmTypeChoice("Insurance agency")).toBeNull();
  });
  it("turns the last departure into how long the seat has been open", async () => {
    const { openFor } = await import("@/lib/formAutofill");
    const now = new Date("2026-12-31T12:00:00");
    expect(openFor("2026-12-23", now)).toBe("Under 30 days");
    expect(openFor("2026-11-01", now)).toBe("1–3 months");
    expect(openFor("2026-06-01", now)).toBe("Over 3 months");
    expect(openFor(null, now)).toBeNull();
  });
});

describe("candidate search fills the advisor forms (Dec 31 2026)", () => {
  const lead = { business_name: "Sam Lee", city: "Irvine", state: "CA", signal_lane: "candidate" };
  it("role, where the job is and the hiring firm come from the search", () => {
    const a = leadAnswers(lead, null, [], { title: "Lead Advisor", location: "Dallas, TX", remote: true, hiring_firm: "Harbor Wealth" });
    expect(a["Where you'd like to work (or remote)"].a).toBe("Dallas, TX · remote OK");
    expect(a["Role you want"].a).toBe("Lead advisor with a book");
    expect(a["Firms you OK us to share your profile with"].a).toBe("Harbor Wealth");
  });
  it("a talent-pool search names no firm; no search keeps their own city", () => {
    expect(leadAnswers(lead, null, [], { title: "Planner", location: "Reno, NV", hiring_firm: "Talent pool (no client yet)" })["Firms you OK us to share your profile with"]).toBeUndefined();
    expect(leadAnswers(lead, null, [])["Where you'd like to work (or remote)"].a).toBe("Irvine, CA");
  });
  it("maps role titles to the form's choices", () => {
    expect(roleChoice("Paraplanner")).toBe("Paraplanner");
    expect(roleChoice("Associate Advisor")).toBe("Associate / service advisor");
    expect(roleChoice("CFP Planner")).toBe("CFP® planner");
    expect(roleChoice("Chief Investment Officer")).toBe("Portfolio manager / CIO");
    expect(roleChoice("")).toBeNull();
  });
});
