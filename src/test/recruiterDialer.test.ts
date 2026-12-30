import { describe, expect, it } from "vitest";
import { aumBand, bookAum, estFee, inRecords, matchCandidates, payMidpoint, recordKey, signalTypesOf, urgency } from "@/lib/recruiterDialer";
import type { SignalDetail } from "@/lib/signalDetail";

const now = new Date("2026-12-30T12:00:00Z");
const firm = (f: SignalDetail["firm"]): SignalDetail => ({ firm: f, contacts: [], currentFirm: null, linkedin: null });

describe("recruiter dialer rules (Dec 29 2026)", () => {
  it("urgency rises with tier, freshness and losses, and says why", () => {
    const u = urgency({ signal_tier: "A", signal_lane: "salary" }, firm({ role_posted_on: "2026-12-28", advisors_lost_12m: 2 }), null, now);
    expect(u.score).toBe(88);
    expect(u.reasons).toEqual(["Tier A", "Signal 2d ago", "Lost 2 advisors"]);
    expect(u.parts.map((p) => p.pts)).toEqual([60, 20, 8]);
    expect(urgency({ signal_tier: "C" }, null, null, now).score).toBe(25);
  });
  it("reads pay midpoints and books", () => {
    expect(payMidpoint("$160K–$210K + bonus")).toBe(185000);
    expect(payMidpoint("Est. $200K+")).toBe(200000);
    expect(payMidpoint("competitive")).toBeNull();
    expect(bookAum({ why_now: "Jane Doe ($420M book) left" }, null)).toBe(420e6);
  });
  it("estimates the fee only from real inputs", () => {
    const h = estFee({ signal_lane: "salary", why_now: "advisor ($420M book) left" }, firm({}), null)!;
    expect(h.amount).toBe(336000);
    expect(h.basis).toBe("8% of est. T-12 (1% of a $420M book)");
    expect(h.steps).toEqual(["Book: $420M (from the why-now line)", "Yearly revenue (T-12) ≈ 1% of the book = $4.2M", "Success fee 8% of T-12 = $336K"]);
    expect(estFee({ signal_lane: "candidate", why_now: "$10M book" }, null, { min_fee: 25000 })!.amount).toBe(25000);
    expect(estFee({ signal_lane: "salary" }, firm({ role_pay: "$95K–$120K" }), null)).toBeNull();
    expect(estFee({ signal_lane: "salary" }, firm({ role_pay: "$95K–$120K" }), { salary_pct: 20 })).toMatchObject({ amount: 21500, basis: "20% of $108K midpoint pay" });
    expect(estFee({ signal_lane: "ma", why_now: "$900M book" }, null, null)).toBeNull();
  });
  it("suggests candidates by place, CFP and title", () => {
    const c = (id: string, state: string, title: string, des: string[]) => ({ id, name: id, state, sd: { firm: null, contacts: [{ full_name: id, title, designations: des, years_experience: 9 }], currentFirm: null, linkedin: null } });
    const m = matchCandidates({ signal_lane: "salary", state: "CA" }, firm({ role_posted: "Lead Advisor, CFP®" }), [c("a", "CA", "Wealth Advisor", ["CFP®"]), c("b", "TX", "Planner", []), c("c", "TX", "Lead Advisor", ["CFP®"])]);
    expect(m.map((x) => x.id)).toEqual(["a", "c"]);
    expect(m[0].why).toBe("in CA, CFP®, Wealth Advisor");
    expect(matchCandidates({ signal_lane: "ma" }, null, [c("a", "CA", "x", [])])).toEqual([]);
  });
  it("bands AUM, lists signal types, matches records by name", () => {
    expect(aumBand(640e6)).toBe("250to1b");
    expect(aumBand(null)).toBeNull();
    expect(signalTypesOf([{ type: "job_post" }, { type: "job_post" }, { type: "advisor_left" }])).toEqual(["job_post", "advisor_left"]);
    expect(inRecords("Crestview Wealth, LLC", new Set([recordKey("crestview wealth")]))).toBe(true);
  });
});
