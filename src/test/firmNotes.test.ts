import { describe, expect, it } from "vitest";
import { firmNoteLink } from "@/lib/firmNotes";

describe("firm bell links", () => {
  it("opens the right place", () => {
    expect(firmNoteLink({ linked_type: "svc_record", linked_id: "x" })).toBe("/firm/growth/compliance");
    expect(firmNoteLink({ linked_type: "svc_asset", linked_id: "x" })).toBe("/firm/growth/compliance");
    expect(firmNoteLink({ linked_type: "svc_work_item", linked_id: "x" })).toBe("/firm/growth");
    expect(firmNoteLink({ linked_type: "client_report", linked_id: "x" })).toBe("/firm/growth/reports");
    expect(firmNoteLink({ linked_type: "support_request", linked_id: "x" })).toBe("help");
    expect(firmNoteLink({ linked_type: "firm_nl_bdr_lead", linked_id: "L1" })).toBe("/firm/lead-organization?lead=L1");
    expect(firmNoteLink({ linked_type: "client", linked_id: "x" })).toBeNull();
  });
});
