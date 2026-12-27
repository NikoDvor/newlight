import { describe, expect, it } from "vitest";
import { bestRows, periodKey, spendTable } from "@/lib/adSpend";

describe("ad spend", () => {
  it("connected numbers replace typed ones for the same campaign-day", () => {
    const r = bestRows([
      { client_id: "c", campaign_id: "k", metric_date: "2026-12-01", spend_amount: 100, source: "manual" },
      { client_id: "c", campaign_id: "k", metric_date: "2026-12-01", spend_amount: 120, source: "google" },
      { client_id: "c", campaign_id: "k", metric_date: "2026-12-02", spend_amount: 50, source: "manual" },
    ]);
    expect(r.reduce((s, x) => s + (x.spend_amount || 0), 0)).toBe(170);
  });
  it("rolls up by month, quarter and year per campaign", () => {
    expect(periodKey("2026-11-15", "quarter")).toBe("2026 Q4");
    const rows = [
      { client_id: "c", campaign_id: "a", metric_date: "2026-10-01", spend_amount: 10 },
      { client_id: "c", campaign_id: "a", metric_date: "2026-12-01", spend_amount: 30, source: "meta" },
      { client_id: "c", campaign_id: "b", metric_date: "2026-12-05", spend_amount: 5 },
    ];
    const t = spendTable(rows, [{ id: "a", client_id: "c", campaign_name: "Retirement", platform: "meta" }], "month");
    expect(t.cols).toEqual(["2026-10", "2026-12"]);
    expect(t.lines[0]).toMatchObject({ name: "Retirement", total: 40, live: true });
    expect(t.totals["2026-12"]).toBe(35);
    expect(spendTable(rows, [], "year").grand).toBe(45);
  });
});
