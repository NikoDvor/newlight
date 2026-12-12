import { describe, it, expect } from "vitest";
import { computeBdrPipelineRevenue, type BdrLeadRow } from "@/lib/bdrPipelineRevenue";

const lead = (id: string, stage: string, released_at: string | null = null): BdrLeadRow => ({
  id, user_id: "u1", business_name: id, pipeline_stage: stage, status: stage, called: true,
  meeting_booked: stage === "cold" ? null : "2026-12-01", objection_category: null, crm_deal_id: null,
  estimated_annual_value: null, created_at: "2026-12-01T00:00:00Z", updated_at: null, released_at,
});

describe("archived leads leave the live pipeline", () => {
  it("drops released warm leads from pipeline rows but keeps live ones", () => {
    const r = computeBdrPipelineRevenue({
      leads: [lead("live", "warm"), lead("gone", "warm", "2026-12-11T00:00:00Z")],
      deals: [], events: [], revenueTarget: null,
    });
    expect(r.rows.map((x) => x.id)).toEqual(["live"]);
  });
});
