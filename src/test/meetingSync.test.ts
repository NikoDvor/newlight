import { describe, expect, it } from "vitest";
import { buildIcs, foldLine, icsSeq, icsUid, repInvite } from "../../supabase/functions/_shared/meetingIcs";
import {
  type MeetingRow, clientEmailsAllowed, planCancel, planCreate, planUpdate, shouldAlertRep,
} from "../../supabase/functions/_shared/manualMeetingLogic";

const NOW = Date.parse("2026-12-12T17:00:00Z");
const at = (mins: number) => new Date(NOW + mins * 60_000).toISOString();
const manual = (over: Partial<MeetingRow> = {}): MeetingRow => ({
  id: "e1", user_id: "rep-1", client_id: null, lead_id: "lead-1", source: "manual",
  starts_at: at(24 * 60), ends_at: at(24 * 60 + 30), attendance: "pending", metadata: {}, zoom_meeting_id: null, ...over,
});
const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const decode = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

describe("a meeting a salesman adds by hand", () => {
  it("with a lead, in the future, no Zoom yet: gets Zoom and the client is emailed (lead's email)", () => {
    expect(planCreate(manual(), "client@firm.com", NOW)).toEqual({ act: true, emailClient: true, clientEmail: "client@firm.com" });
  });
  it("with only an attendee email typed on the event: same", () => {
    const row = manual({ lead_id: null, metadata: { email: "jane@acme.com" } });
    expect(planCreate(row, null, NOW)).toEqual({ act: true, emailClient: true, clientEmail: "jane@acme.com" });
  });
  it("checkbox OFF: Zoom is still created, the client is not emailed", () => {
    const row = manual({ metadata: { notify_client: false, email: "jane@acme.com" } });
    expect(planCreate(row, null, NOW)).toEqual({ act: true, emailClient: false, clientEmail: "jane@acme.com" });
  });
  it("a public meeting-link booking is left to the booking flow (no second Zoom, no second email)", () => {
    const row = manual({ lead_id: null, metadata: { email: "jane@acme.com", via: "meeting_link" } });
    expect(planCreate(row, null, NOW)).toEqual({ act: false, reason: "booked_by_link" });
  });
  it("a lead with no email: Zoom for the salesman, nobody to email", () => {
    expect(planCreate(manual(), null, NOW)).toEqual({ act: true, emailClient: false, clientEmail: null });
  });
  it('internal events ("lunch": no lead, no attendee email) get nothing', () => {
    expect(planCreate(manual({ lead_id: null }), null, NOW)).toEqual({ act: false, reason: "internal_event" });
    expect(planCreate(manual({ lead_id: null, metadata: { email: "not-an-email" } }), null, NOW)).toEqual({ act: false, reason: "internal_event" });
  });
  it("nothing for past meetings, meetings that already have Zoom, booked ones, client workspaces, recurring or away", () => {
    expect(planCreate(manual({ starts_at: at(-5) }), "c@f.com", NOW)).toEqual({ act: false, reason: "in_the_past" });
    expect(planCreate(manual({ zoom_meeting_id: "123" }), "c@f.com", NOW)).toEqual({ act: false, reason: "already_has_zoom" });
    expect(planCreate(manual({ source: "booking_form" }), "c@f.com", NOW)).toEqual({ act: false, reason: "not_manual" });
    expect(planCreate(manual({ client_id: "client-1" }), "c@f.com", NOW)).toEqual({ act: false, reason: "client_workspace" });
    expect(planCreate(manual({ recurrence_series_id: "s1" }), "c@f.com", NOW)).toEqual({ act: false, reason: "recurring" });
    expect(planCreate(manual({ is_external: true }), "c@f.com", NOW)).toEqual({ act: false, reason: "away_from_zoom" });
    expect(planCreate(manual({ attendance: "cancelled" }), "c@f.com", NOW)).toEqual({ act: false, reason: "cancelled" });
  });
});

describe("a meeting whose time is changed", () => {
  it("updates the Zoom meeting; the client is told only if we invited them", () => {
    const invited = manual({ zoom_meeting_id: "123", metadata: { client_invited_at: at(-60) } });
    expect(planUpdate(invited, "c@f.com", NOW)).toEqual({ act: true, updateZoom: true, emailClient: true, clientEmail: "c@f.com" });
    const notInvited = manual({ zoom_meeting_id: "123", metadata: { notify_client: false } });
    expect(planUpdate(notInvited, "c@f.com", NOW)).toMatchObject({ act: true, updateZoom: true, emailClient: false });
    const booked = manual({ source: "booking_form", zoom_meeting_id: "123", metadata: { client_invited_at: at(-60) } });
    expect(planUpdate(booked, "c@f.com", NOW)).toMatchObject({ act: true, updateZoom: true, emailClient: false });
  });
  it("does nothing for cancelled or past meetings", () => {
    expect(planUpdate(manual({ attendance: "cancelled", zoom_meeting_id: "1" }), null, NOW)).toEqual({ act: false, reason: "cancelled" });
    expect(planUpdate(manual({ starts_at: at(-1), zoom_meeting_id: "1" }), null, NOW)).toEqual({ act: false, reason: "in_the_past" });
  });
});

describe("a meeting that is cancelled or deleted", () => {
  it("deletes the Zoom meeting and tells the salesman", () => {
    expect(planCancel(manual({ zoom_meeting_id: "123" }), false, NOW)).toEqual({ deleteZoom: true, emailRep: true });
  });
  it("keeps the Zoom meeting when another live meeting still uses the same link", () => {
    expect(planCancel(manual({ zoom_meeting_id: "123" }), true, NOW)).toEqual({ deleteZoom: false, emailRep: true });
  });
  it("leaves past meetings alone (their recording stays)", () => {
    expect(planCancel(manual({ zoom_meeting_id: "123", starts_at: at(-30) }), false, NOW)).toEqual({ deleteZoom: false, emailRep: false });
  });
});

describe("salesman's 15-minute email", () => {
  it("fires inside the last 15 minutes, once", () => {
    expect(shouldAlertRep(manual({ starts_at: at(14) }), NOW)).toBe(true);
    expect(shouldAlertRep(manual({ starts_at: at(20) }), NOW)).toBe(false);
    expect(shouldAlertRep(manual({ starts_at: at(-1) }), NOW)).toBe(false);
    expect(shouldAlertRep(manual({ starts_at: at(14), rep_alert_15m_sent_at: at(-1) }), NOW)).toBe(false);
  });
  it("covers booked meetings too, but not internal events, call logs, cancelled meetings or client workspaces", () => {
    expect(shouldAlertRep(manual({ starts_at: at(10), source: "booking_form" }), NOW)).toBe(true);
    expect(shouldAlertRep(manual({ starts_at: at(10), lead_id: null }), NOW)).toBe(false);
    expect(shouldAlertRep(manual({ starts_at: at(10), source: "dialer" }), NOW)).toBe(false);
    expect(shouldAlertRep(manual({ starts_at: at(10), attendance: "rescheduled" }), NOW)).toBe(false);
    expect(shouldAlertRep(manual({ starts_at: at(10), client_id: "c1" }), NOW)).toBe(false);
  });
});

describe("client reminders", () => {
  it("stay on unless the salesman unticked the invite box", () => {
    expect(clientEmailsAllowed({})).toBe(true);
    expect(clientEmailsAllowed(null)).toBe(true);
    expect(clientEmailsAllowed({ notify_client: true })).toBe(true);
    expect(clientEmailsAllowed({ notify_client: false })).toBe(false);
  });
});

describe("salesman calendar invite (.ics)", () => {
  const base = {
    eventId: "e1", meta: {}, title: "Meeting: Acme, Inc.", startsAt: "2026-12-14T18:00:00Z", endsAt: "2026-12-14T18:30:00Z",
    repEmail: "rep@newlight.test", joinUrl: "https://zoom.us/j/123", startUrl: "https://zoom.us/s/123?zak=" + "x".repeat(300),
    now: new Date(NOW),
  };
  it("first invite: REQUEST, sequence 0, join link as location, host link in the description", () => {
    const inv = repInvite(base);
    const ics = unfold(inv.ics);
    expect(inv.uid).toBe("e1@newlight-app.com");
    expect(inv.sequence).toBe(0);
    expect(ics).toContain("METHOD:REQUEST");
    expect(ics).toContain("UID:e1@newlight-app.com");
    expect(ics).toContain("SEQUENCE:0");
    expect(ics).toContain("DTSTART:20261214T180000Z");
    expect(ics).toContain("DTEND:20261214T183000Z");
    expect(ics).toContain("SUMMARY:Meeting: Acme\\, Inc.");
    expect(ics).toContain("LOCATION:https://zoom.us/j/123");
    expect(ics).toMatch(/DESCRIPTION:.*Zoom host link \(start the meeting\): https:\/\/zoom\.us\/s\/123\?zak=x+/);
    expect(ics).toContain("mailto:rep@newlight.test");
    expect(inv.attachment.content_type).toBe("text/calendar; charset=utf-8; method=REQUEST");
    expect(decode(inv.attachment.content)).toBe(inv.ics);
  });
  it("no line is longer than 75 characters, and lines end with CRLF", () => {
    const { ics } = repInvite(base);
    for (const line of ics.split("\r\n")) expect(line.length).toBeLessThanOrEqual(75);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(foldLine("a".repeat(200)).replace(/\r\n /g, "")).toBe("a".repeat(200));
  });
  it("a moved meeting keeps the UID (even on a rescheduled copy) with a higher sequence", () => {
    const meta = { ics_uid: "e1@newlight-app.com", ics_seq: 0 };
    const inv = repInvite({ ...base, eventId: "copy-2", meta, sequence: icsSeq(meta) + 1 });
    expect(inv.uid).toBe("e1@newlight-app.com");
    expect(inv.sequence).toBe(1);
    expect(unfold(inv.ics)).toContain("SEQUENCE:1");
    expect(icsUid("copy-2", meta)).toBe("e1@newlight-app.com");
    expect(icsSeq({ ics_seq: 3 })).toBe(3);
    expect(icsSeq({})).toBe(0);
  });
  it("a cancellation is METHOD:CANCEL with the same UID and a higher sequence", () => {
    const meta = { ics_uid: "e1@newlight-app.com", ics_seq: 1 };
    const inv = repInvite({ ...base, meta, sequence: icsSeq(meta) + 1, cancel: true });
    const ics = unfold(inv.ics);
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("UID:e1@newlight-app.com");
    expect(ics).toContain("SEQUENCE:2");
    expect(ics).not.toContain("BEGIN:VALARM");
    expect(inv.attachment.content_type).toContain("method=CANCEL");
  });
  it("the client's file stays a plain calendar entry", () => {
    const ics = buildIcs({ uid: "e1@newlight-app.com", title: "Meeting with NewLight", startsAt: base.startsAt, endsAt: base.endsAt, location: base.joinUrl });
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics).not.toContain("ATTENDEE");
  });
});

describe("client check-ins (service meetings)", async () => {
  const m = await import("../../supabase/functions/_shared/manualMeetingLogic");
  const checkin = (over: Partial<MeetingRow> = {}): MeetingRow => manual({ client_id: "c1", lead_id: null, source: "admin_weekly", meeting_kind: "service", metadata: { email: "owner@firm.com" }, recurrence_series_id: "s1", ...over });
  it("only service check-ins with a client qualify; sales rules still skip them", () => {
    expect(m.isServiceCheckin(checkin())).toBe(true);
    expect(m.isServiceCheckin(manual())).toBe(false);
    expect(planCreate(checkin(), null, NOW).act).toBe(false);
  });
  it("every occurrence gets Zoom, only the first of a series emails the client", () => {
    expect(m.planServiceCreate(checkin(), true, NOW)).toEqual({ act: true, emailClient: true, clientEmail: "owner@firm.com" });
    expect(m.planServiceCreate(checkin(), false, NOW)).toEqual({ act: true, emailClient: false, clientEmail: "owner@firm.com" });
    expect(m.planServiceCreate(checkin({ starts_at: at(-10) }), true, NOW).act).toBe(false);
    expect(m.planServiceCreate(checkin({ zoom_meeting_id: "z" }), true, NOW).act).toBe(false);
    expect(m.planServiceCreate(checkin({ metadata: { email: "owner@firm.com", notify_client: false } }), true, NOW)).toMatchObject({ act: true, emailClient: false });
  });
  it("moves and cancellations always reach the client (future only)", () => {
    expect(m.planServiceUpdate(checkin({ zoom_meeting_id: "z" }), NOW)).toMatchObject({ act: true, updateZoom: true, emailClient: true });
    expect(m.planServiceCancel(checkin({ zoom_meeting_id: "z" }), NOW)).toMatchObject({ deleteZoom: true, emailClient: true });
    expect(m.planServiceCancel(checkin({ zoom_meeting_id: "z", starts_at: at(-60) }), NOW)).toMatchObject({ deleteZoom: false, emailClient: false });
  });
});

describe("check-in series renewal", async () => {
  const { renewPlan } = await import("../../supabase/functions/_shared/manualMeetingLogic");
  it("adds 12 more at the same spacing when under 3 weeks are left", () => {
    const r = renewPlan({ starts_at: at(10 * 24 * 60), ends_at: at(10 * 24 * 60 + 45), recurrence_frequency: "weekly" }, NOW);
    expect(r.plan).toBe(true); expect(r.next).toHaveLength(12);
    expect(Date.parse(r.next[0].starts_at) - Date.parse(at(10 * 24 * 60))).toBe(7 * 86400_000);
    expect(Date.parse(r.next[0].ends_at) - Date.parse(r.next[0].starts_at)).toBe(45 * 60000);
  });
  it("biweekly spacing; not yet when far out; once only", () => {
    expect(Date.parse(renewPlan({ starts_at: at(60), recurrence_frequency: "biweekly" }, NOW).next[0].starts_at) - Date.parse(at(60))).toBe(14 * 86400_000);
    expect(renewPlan({ starts_at: at(30 * 24 * 60) }, NOW).plan).toBe(false);
    expect(renewPlan({ starts_at: at(60), metadata: { series_renewed_at: "x" } }, NOW).plan).toBe(false);
  });
});
