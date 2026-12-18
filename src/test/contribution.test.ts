import { describe, expect, it } from "vitest";
import { contribution, isOurs } from "@/lib/contribution";

describe("what NewLight contributed", () => {
  const input = {
    webEvents: [
      { client_id: "f", event_type: "pageview", channel: "Google search", visitor_id: "v1", created_at: "2026-12-02T10:00:00Z" },
      { client_id: "f", event_type: "pageview", channel: "Google search", visitor_id: "v2", created_at: "2026-12-03T10:00:00Z" },
    ],
    calls: [{ client_id: "f", event_type: "call", channel: "Google Business Profile", source: null, contact_phone: "1", occurred_at: "2026-12-04T10:00:00Z" }],
    contacts: [
      { id: "c1", client_id: "f", lead_source: "Website · Google search", tags: ["website-lead"], pipeline_stage: null, number_of_appointments: 1, created_at: "2026-12-02T11:00:00Z" },
      { id: "c2", client_id: "f", lead_source: "Website · Google search", tags: ["website-lead"], pipeline_stage: null, number_of_appointments: 0, created_at: "2026-12-05T11:00:00Z" },
      { id: "c3", client_id: "f", lead_source: "Referral", tags: [], pipeline_stage: null, number_of_appointments: 0, created_at: "2026-12-05T11:00:00Z" },
    ],
    firmLeads: [
      { client_id: "f", crm_contact_id: "c1", lead_source: "Website · Google search", source_type: null, outreach_channel: null, meeting_booked: true, pipeline_stage: "won", created_at: "2026-12-02T12:00:00Z" },
      { client_id: "f", crm_contact_id: null, lead_source: "csv", source_type: null, outreach_channel: null, meeting_booked: true, pipeline_stage: "warm", created_at: "2026-12-06T12:00:00Z" },
    ],
    revenue: [{ client_id: "f", matched_amount: 12000, status: "confirmed", created_at: "2026-12-20T00:00:00Z", channel: "Website" }, { client_id: "f", matched_amount: 5000, status: "suggested", created_at: "2026-12-20T00:00:00Z", channel: null }],
  };
  it("counts only NewLight channels as ours, without double counting a web contact that became a lead", () => {
    const c = contribution(input, "2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z");
    expect(c.visitors).toBe(2);
    expect(c.leads).toMatchObject({ ours: 3, all: 5 }); // c1 lead + c2 web contact + 1 call; all adds the csv lead and the referral contact
    expect(c.meetings).toMatchObject({ ours: 1, all: 2 });
    expect(c.won).toMatchObject({ ours: 1, all: 1 });
    expect(c.revenue).toBe(12000);
  });
  it("knows our sources from theirs", () => {
    expect(isOurs({ lead_source: "Google Business Profile", source_type: null, outreach_channel: null })).toBe(true);
    expect(isOurs({ lead_source: "referral", source_type: null, outreach_channel: null })).toBe(false);
  });
});
