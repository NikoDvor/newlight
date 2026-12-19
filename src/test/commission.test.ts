import { describe, it, expect } from "vitest";
import { commissionFor, inFirstYear, needsReview } from "@/lib/commission";

describe("commission", () => {
  it("first year vs ongoing by the new client's start date", () => {
    expect(inFirstYear("2026-01-15", "2026-12-01")).toBe(true);
    expect(inFirstYear("2025-11-15", "2026-12-01")).toBe(false);
    expect(inFirstYear("2025-12-01", "2026-11-01")).toBe(true);
  });
  it("adds each confirmed client's revenue at its rate", () => {
    const r = commissionFor([
      { new_client_label: "Smith household", client_started_on: "2026-10-01", month: "2026-11-01", revenue: 1000 },
      { new_client_label: "Lee family", client_started_on: "2024-05-01", month: "2026-11-01", revenue: "500" },
    ], 25, 10);
    expect(r.lines.map(l => l.amount)).toEqual([250, 50]);
    expect(r.total).toBe(300);
  });
  it("holds commission rows until approved", () => {
    expect(needsReview({ kind: "commission", status: "scheduled", reminders_sent: [{ type: "wire_reminder" }] })).toBe(true);
    expect(needsReview({ kind: "commission", status: "scheduled", reminders_sent: [{ type: "commission_approved", at: "x" }] })).toBe(false);
    expect(needsReview({ kind: "monthly", status: "scheduled" })).toBe(false);
  });
});
