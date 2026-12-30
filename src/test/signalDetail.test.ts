import { describe, it, expect } from "vitest";
import { signalDetail, laneLine, facebookSearchUrl, fillDm } from "@/lib/signalDetail";
import { cleanContact, cleanFirmDetail, laneFor, normalizeSignalLead } from "../../supabase/functions/_shared/signalRules";
import { laneSplit, revenueMaShare, searchQuotas, searchRunsToday } from "@/lib/leadPlan";
import { RECRUITER_CANDIDATE_OUTCOMES, outcomesForLead, RECRUITER_OUTCOMES } from "@/lib/bdrOutcomes";

const now = new Date("2026-12-23T18:00:00Z");
describe("Mike's lead plan (Dec 23 2026 meeting)", () => {
  it("40 business leads at 40% M&A = 24 salary roles + 16 M&A; the split follows the weekly share", () => {
    expect(laneSplit(40, 40)).toEqual({ salary: 24, ma: 16 });
    expect(laneSplit(40, 55)).toEqual({ salary: 18, ma: 22 });
    expect(laneSplit(40, 150)).toEqual({ salary: 0, ma: 40 });
  });
  it("shows the M&A share of revenue", () => {
    expect(revenueMaShare(20000, 80000)).toBe(20);
    expect(revenueMaShare(0, 0)).toBeNull();
  });
  it("splits a 50-candidate run across open searches by weight, adding up exactly", () => {
    const q = searchQuotas([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], 50);
    expect(Object.values(q).reduce((x, y) => x + y, 0)).toBe(50);
    expect(Object.values(q).sort()).toEqual([12, 12, 13, 13]);
    expect(searchQuotas([{ id: "a", weight: 3 }, { id: "b", weight: 1 }, { id: "x", status: "filled" }], 40)).toEqual({ a: 30, b: 10 });
  });
  it("a search runs on the weekly day, or every day while urgent", () => {
    expect(searchRunsToday(1, 1, "2026-12-28")).toBe(true);
    expect(searchRunsToday(1, 3, "2026-12-23", "2026-12-24")).toBe(true);
    expect(searchRunsToday(1, 3, "2026-12-23", "2026-12-22")).toBe(false);
  });
});

describe("lanes and decision makers from the pull", () => {
  it("M&A signal (75%+ owner) → M&A lane, tier A; plain firm → salary roles; advisors → candidates", () => {
    const m = normalizeSignalLead({ name: "Prairie Lane", signals: [{ type: "ma_target", label: "Owner holds 75%+", date: "2026-12-20", source: "SEC Form ADV" }] })!;
    expect([m.lane, m.tier]).toEqual(["ma", "A"]);
    expect(laneFor("firm", undefined, [{ type: "job_post" }])).toBe("salary");
    expect(laneFor("candidate", "ma", [])).toBe("candidate");
    const c = normalizeSignalLead({ list: "candidate", name: "Mark E", search_id: "6f1c2a9e-1111-4a2b-9c3d-123456789abc", signals: [{ type: "acquisition", label: "Firm acquired" }] })!;
    expect([c.lane, c.search_id]).toEqual(["candidate", "6f1c2a9e-1111-4a2b-9c3d-123456789abc"]);
  });
  it("keeps firm facts and every decision maker, never age or gender", () => {
    expect(cleanContact({ name: "Tom Reyes", title: "Founder", is_owner: true, mobile: "(949) 555-0142", age: 61, estimated_age: 60, gender: "M" }))
      .toEqual({ full_name: "Tom Reyes", title: "Founder", is_owner: true, mobile_phone: "(949) 555-0142" });
    expect(cleanFirmDetail({ aum: "$1,200,000,000", employees: 14, team_avg_age: 52, owner_75_pct: true })).toEqual({ aum: 1200000000, employees: 14, owner_75_pct: true });
    const l = normalizeSignalLead({ name: "Harbor Point", firm_detail: { aum: 1.2e9 }, contacts: [{ name: "Lisa Park" }, { name: "Tom Reyes", is_owner: true }] })!;
    expect((l.columns.contacts as any[]).length).toBe(2);
  });
  it("owners first, and one lane line per lane", () => {
    const det = signalDetail({ firm_detail: { role_posted: "Lead Advisor", role_pay: "$150k", role_posted_on: "2026-12-20", advisors_lost_12m: 2 }, contacts: [{ full_name: "Lisa" }, { full_name: "Tom", is_owner: true }] });
    expect(det.contacts[0].full_name).toBe("Tom");
    expect(laneLine("salary", det, null, now)).toBe("Hiring: Lead Advisor · $150k · posted 3d ago · lost 2 advisors in 12 mo");
    expect(laneLine("ma", signalDetail({ firm_detail: { owner_75_pct: true, aum_growth_3y_pct: 4, advisory_clients: 310 } }))).toBe("Owner holds 75%+ · AUM +4% in 3 yrs · 310 clients");
    expect(laneLine("candidate", signalDetail({ current_firm: "Prairie Lane", contacts: [{ full_name: "Mark", years_experience: 16, designations: ["CFP®"], current_firm_since: "2019-12-01" }] }), "Senior Advisor · Naperville", now))
      .toBe("For: Senior Advisor · Naperville · Prairie Lane · 7 yrs there · 16 yrs experience · CFP®");
  });
  it("Facebook: a people search link and the draft filled in (sent by hand)", () => {
    expect(facebookSearchUrl("Mark Ellison", "Naperville, IL")).toBe("https://www.facebook.com/search/people/?q=Mark%20Ellison%20Naperville%2C%20IL");
    expect(fillDm("Hi {first_name}, I'm {sender}. {role} in {area}?", { first_name: "Mark", sender: "Michael", role: "Senior Advisor" })).toBe("Hi Mark, I'm Michael. Senior Advisor in your area?");
  });
  it("candidates get candidate outcomes on recruiter accounts", () => {
    expect(outcomesForLead("recruiter", { signal_lane: "candidate" })).toBe(RECRUITER_CANDIDATE_OUTCOMES);
    expect(outcomesForLead("recruiter", { signal_lane: "salary" })).toBe(RECRUITER_OUTCOMES);
    expect(RECRUITER_CANDIDATE_OUTCOMES.map((o) => o.label)).toContain("Open to a Move");
  });
});

import { recruiterFit } from "@/lib/signalDetail";
describe("recruiter Role & fit column (Dec 29 2026)", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  it("salary-role firm: the role, pay, posting and losses", () => {
    const v = recruiterFit("salary", { firm: { firm_type: "ria", custodians: ["Schwab"], role_posted: "Lead Advisor", role_pay: "$150K–$200K", role_posted_on: "2026-12-27", role_source: "CFP Board", advisors_lost_12m: 2 }, contacts: [], currentFirm: null, linkedin: null }, null, now);
    expect(v.headline).toBe("Hiring: Lead Advisor");
    expect(v.facts).toEqual(["$150K–$200K", "Posted 3d ago on CFP Board", "Lost 2 advisors in 12 mo"]);
    expect(v.chips).toEqual(["RIA", "Schwab"]);
  });
  it("M&A firm: ownership and growth", () => {
    const v = recruiterFit("ma", { firm: { owner_75_pct: true, aum_growth_3y_pct: 22, advisory_clients: 310, avg_account_size: 1_400_000, year_founded: 1998 }, contacts: [], currentFirm: null, linkedin: null }, null, now);
    expect(v.facts).toEqual(["Owner holds 75%+", "AUM +22% in 3 yrs", "310 clients", "$1M avg account", "Founded 1998"]);
  });
  it("candidate: current firm, tenure, credentials and the search", () => {
    const v = recruiterFit("candidate", { firm: null, contacts: [{ full_name: "A B", title: "Senior Advisor", current_firm_since: "2019-12-01", years_experience: 14, designations: ["CFP®"], licenses: ["65"], prior_firm: "Merrill" }], currentFirm: "Edward Jones", linkedin: null }, "Lead Advisor · Irvine", now);
    expect(v.headline).toBe("Senior Advisor at Edward Jones");
    expect(v.facts).toEqual(["7 yrs at current firm", "14 yrs in the industry", "CFP®", "Licenses: 65", "Before: Merrill", "For your search: Lead Advisor · Irvine"]);
  });
  it("leaves out what it doesn't know", () => {
    expect(recruiterFit("salary", null, null, now)).toEqual({ lane: "salary", headline: null, facts: [], chips: [] });
  });
});

import { careerTimeline } from "@/lib/signalDetail";
describe("candidate career timeline (Dec 29 2026)", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  it("current firm on top with years", () => {
    const t = careerTimeline({ firm: null, currentFirm: null, linkedin: null, contacts: [{ full_name: "R", career: [
      { firm: "Merrill Lynch", title: "Advisor", from: "2013-06-01", to: "2018-02-28" }, { firm: "Cascade", title: "Senior Advisor", from: "2018-03-01" }] }] }, now);
    expect(t[0]).toEqual({ firm: "Cascade", title: "Senior Advisor", when: "2018–now · 8.8 yrs", current: true });
    expect(t[1].when).toBe("2013–2018 · 4.7 yrs");
  });
  it("falls back to current + prior firm", () => {
    expect(careerTimeline({ firm: null, currentFirm: "Lakeshore", linkedin: null, contacts: [{ full_name: "D", title: "FA", prior_firm: "Edward Jones" }] }, now).map((c) => c.firm)).toEqual(["Lakeshore", "Edward Jones"]);
  });
});
