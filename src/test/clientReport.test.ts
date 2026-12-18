import { describe, expect, it } from "vitest";
import { buildReport } from "@/lib/clientReport";

const base = { clientName: "Acme", month: "2026-11-01", done: [], events: [], keywords: [], citations: [], scans: [], guaranteeStart: null, initialFee: null, services: ["seo", "ads"] };

describe("monthly client report", () => {
  it("is empty with no data", () => {
    expect(buildReport({ ...base, metrics: [] }).empty).toBe(true);
  });
  it("uses tracked visits and leads, compares with last month, highlights gains", () => {
    const ev = (t: string, d: string, v: string) => ({ event_type: t, channel: "Google search", created_at: d, visitor_id: v });
    const r = buildReport({ ...base, metrics: [
      { client_id: "c", module: "ads", metric: "spend", period: "2026-11-01", value: 1000 },
      { client_id: "c", module: "ads", metric: "booked", period: "2026-11-01", value: 4 },
      { client_id: "c", module: "overall", metric: "pipeline_value", period: "2026-11-01", value: 50000 },
      { client_id: "c", module: "overall", metric: "pipeline_value", period: "2026-10-01", value: 20000 },
    ], events: [ev("pageview", "2026-11-03T10:00:00Z", "a"), ev("pageview", "2026-11-04T10:00:00Z", "b"), ev("form_submit", "2026-11-04T10:05:00Z", "b"), ev("pageview", "2026-10-04T10:00:00Z", "z")],
      keywords: [{ keyword: "retirement planner austin", position: 4, previous_position: 9, clicks: 12 }] });
    expect(r.kpis.find((k) => k.k === "visits")!.value).toBe(2);
    expect(r.kpis.find((k) => k.k === "leads")!.value).toBe(1);
    expect(r.kpis.find((k) => k.k === "cpb")!.value).toBe(250);
    expect(r.highlights.join(" ")).toMatch(/Pipeline generated up 150%/);
    expect(r.topKeywords[0].change).toBe(5);
    expect(r.channels[0]).toEqual({ channel: "Google search", visits: 2, leads: 1 });
    expect(r.empty).toBe(false);
  });
});
