import { describe, expect, it } from "vitest";
import { annualSignOffs, endorsementMissing, endorsementNeeds, reReviewDue, secLinks, signOffDone } from "@/lib/endorsementRules";

describe("endorsement and rating checklist", () => {
  it("knows when a testimonial or rating checklist applies", () => {
    expect(endorsementNeeds("review", "Great to work with")).toEqual({ testimonial: true, rating: false });
    expect(endorsementNeeds("post", "We were named a Forbes top 100 advisor")).toEqual({ testimonial: false, rating: true });
    expect(endorsementNeeds("post", "“Jane helped us plan our retirement with total confidence” — a client")).toEqual({ testimonial: true, rating: false });
    expect(endorsementNeeds("post", "Year-end tax tips for retirees")).toEqual({ testimonial: false, rating: false });
  });
  it("blocks approval until every item is ticked", () => {
    expect(endorsementMissing("review", "x", {}).length).toBe(5);
    const all = { client_status: true, compensation: true, conflicts: true, written_agreement: true, not_cherry_picked: true };
    expect(endorsementMissing("review", "x", all)).toEqual([]);
    expect(endorsementMissing("post", "Tax tips", {})).toEqual([]);
  });
  it("library re-review is due a year after approval or on the set date", () => {
    const today = new Date("2026-12-23T12:00:00Z");
    expect(reReviewDue({ approved_at: "2025-12-01T00:00:00Z" }, today)).toBe(true);
    expect(reReviewDue({ approved_at: "2026-06-01T00:00:00Z" }, today)).toBe(false);
    expect(reReviewDue({ approved_at: "2026-06-01T00:00:00Z", next_review_at: "2026-12-01" }, today)).toBe(true);
  });
  it("builds SEC links from a CRD and lists yearly sign-offs", () => {
    expect(secLinks("CRD# 123456")?.crs).toBe("https://reports.adviserinfo.sec.gov/crs/crs_123456.pdf");
    expect(secLinks("")).toBeNull();
    expect(annualSignOffs("advisor")).toContain("Regulation Best Interest");
    expect(signOffDone("2026-02-01T00:00:00Z", new Date("2026-12-23"))).toBe(true);
    expect(signOffDone("2025-12-31T00:00:00Z", new Date("2026-12-23"))).toBe(false);
  });
});

import { endorsementNeeds as needs2 } from "@/lib/endorsementRules";
describe("testimonial wording (scan fix)", () => {
  it("plain posts about reviews of your plan don't need the testimonial checklist", () => {
    expect(needs2("social", "Year-end is a good time to review your retirement contributions.").testimonial).toBe(false);
    expect(needs2("social", "Book your annual review before the holidays.").testimonial).toBe(false);
    expect(needs2("email", "Our CFO said the market was volatile this year.").testimonial).toBe(false);
  });
  it("real testimonials still do", () => {
    expect(needs2("social", "Read our Google reviews!").testimonial).toBe(true);
    expect(needs2("social", "A client story from the Harper family").testimonial).toBe(true);
    expect(needs2("social", "Five-star reviews from our clients").testimonial).toBe(true);
    expect(needs2("social", "“They made retirement feel simple and calm for us,” says Ellen").testimonial).toBe(true);
    expect(needs2("review", "anything").testimonial).toBe(true);
  });
});
