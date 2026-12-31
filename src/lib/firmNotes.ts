// Where a notification in the firm's bell opens (Dec 26 2026). Pure; tested in src/test/firmNotes.test.ts.
export interface FirmNote { id: string; type: string; title: string; message: string | null; linked_type: string | null; linked_id: string | null; is_read: boolean; created_at: string; recipient_user_id: string | null }

/** A /firm path, "help" for the Help panel, or null when there is nowhere to go. */
export function firmNoteLink(n: Pick<FirmNote, "linked_type" | "linked_id">): string | null {
  switch (n.linked_type) {
    case "svc_record": case "svc_asset": return "/firm/growth/compliance";
    case "svc_work_item": return "/firm/growth";
    case "client_report": return "/firm/growth/reports";
    case "firm_calendar_event": return "/firm/my/calendar";
    case "firm_sign": return "/firm/clients/documents"; // Dec 31 2026: an agreement was e-signed
    case "support_request": return "help";
    case "firm_nl_bdr_lead": case "nl_bdr_lead": return n.linked_id ? `/firm/lead-organization?lead=${n.linked_id}` : "/firm/lead-organization";
    default: return null;
  }
}
