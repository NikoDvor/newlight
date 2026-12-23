import { describe, it, expect } from "vitest";
import { recordingTarget } from "../../supabase/functions/_shared/recordingTarget";
describe("Zoom recordings go to the account that held the meeting (Dec 23 2026)", () => {
  it("NewLight's own meetings stay in the admin account", () => {
    expect(recordingTarget(null)).toEqual({ clientId: null, folder: "admin", events: "bdr_calendar_events", leads: "nl_bdr_leads" });
  });
  it("a firm's meetings save under the firm (storage folder = client id)", () => {
    expect(recordingTarget("c1")).toEqual({ clientId: "c1", folder: "c1", events: "firm_bdr_calendar_events", leads: "firm_nl_bdr_leads" });
  });
});
