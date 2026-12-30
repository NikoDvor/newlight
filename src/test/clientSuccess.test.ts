import { describe, it, expect } from "vitest";
import { successSummary } from "@/lib/clientSuccess";

describe("client success (placement fees)", () => {
  const today = new Date(2026, 11, 30);
  const rows = [
    { premium_amount: 30000, opened_at: "2026-12-05", renewal_at: "2027-01-10" },
    { premium_amount: "20000", opened_at: "2026-10-01", renewal_at: "2026-12-31" },
    { premium_amount: 10000, opened_at: "2025-06-01" },
    { premium_amount: 99999, opened_at: "2026-12-01", status: "Fell through" },
    { premium_amount: 5000, opened_at: null },
  ];
  it("totals fees by period and skips cancelled or undated placements", () => {
    const s = successSummary(rows, today);
    expect(s.count).toBe(3);
    expect(s.fees).toBe(60000);
    expect(s.month).toBe(30000);
    expect(s.quarter).toBe(50000);
    expect(s.year).toBe(50000);
    expect(s.yearCount).toBe(2);
    expect(s.avgFee).toBe(20000);
  });
  it("counts guarantees ending in the next 30 days", () => {
    expect(successSummary(rows, today).guaranteesSoon).toBe(2);
  });
  it("lists the last 12 months, oldest first", () => {
    const s = successSummary(rows, today);
    expect(s.byMonth).toHaveLength(12);
    expect(s.byMonth[11].key).toBe("2026-12");
    expect(s.byMonth[11].fees).toBe(30000);
    expect(s.byMonth[9].fees).toBe(20000);
  });
  it("is empty without placements", () => {
    const s = successSummary([], today);
    expect(s.fees).toBe(0); expect(s.avgFee).toBe(0); expect(s.count).toBe(0);
  });
});
