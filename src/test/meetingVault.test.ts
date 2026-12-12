import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { isVaultMeeting, vaultType, vaultOutcome, filterVault, vaultCsv, isArchivedLead, filterArchive, archiveCsv, type VaultRow, type ArchiveRow } from "@/lib/meetingVault";

const NOW = Date.parse("2026-12-12T12:00:00Z");
const row = (p: Partial<VaultRow>): VaultRow => ({
  id: "e1", starts_at: "2026-11-10T18:00:00Z", ends_at: null, created_at: "2026-11-01T18:00:00Z", firm: "ZZE2E Capital", person: "Pat Doe",
  email: "pat@example.com", phone: "(805) 555-0142", state: "CA", rep_id: "r1", rep: "Sam", type: "discovery", kind: "discovery", source: "booking_form",
  attendance: "no_show", outcome: "no_show", lost_reason: null, outcome_notes: null, lead_id: "l1", lead_released: true, lead_stage: "cold",
  zoom_meeting_id: "123", zoom_join_url: null, has_recording: false, amount: null, reschedules: 0, ...p,
});

describe("Meeting Vault: which meetings belong", () => {
  it("lists every sales meeting kind, whatever its status", () => {
    for (const k of ["discovery", "closing", "onboarding"]) expect(isVaultMeeting({ meeting_kind: k, source: "dialer" })).toBe(true);
  });
  it("lists a hand-added or link-booked meeting with a prospect as manual", () => {
    const e = { meeting_kind: null, source: "manual", metadata: { email: "a@b.com" } };
    expect(isVaultMeeting(e)).toBe(true);
    expect(vaultType(e)).toBe("manual");
  });
  it("leaves out dialer call-log entries, internal meetings and client service meetings", () => {
    expect(isVaultMeeting({ meeting_kind: null, source: "dialer", lead_id: "l1" })).toBe(false);
    expect(isVaultMeeting({ meeting_kind: null, source: "manual", metadata: {} })).toBe(false);
    expect(isVaultMeeting({ meeting_kind: null, source: "admin_weekly_recurring", metadata: { email: "a@b.com" } })).toBe(false);
    expect(isVaultMeeting({ meeting_kind: "service", source: "service_meeting", lead_id: "l1" })).toBe(false);
  });
});

describe("Meeting Vault: outcome", () => {
  const past = "2026-12-01T18:00:00Z", ahead = "2026-12-20T18:00:00Z";
  it("cancelled and rescheduled meetings keep that status", () => {
    expect(vaultOutcome({ attendance: "cancelled", starts_at: past }, { result: "lost" }, NOW)).toBe("cancelled");
    expect(vaultOutcome({ attendance: "rescheduled", starts_at: past }, null, NOW)).toBe("rescheduled");
  });
  it("uses the logged result, then attendance", () => {
    expect(vaultOutcome({ attendance: "attended", starts_at: past }, { result: "lost" }, NOW)).toBe("lost");
    expect(vaultOutcome({ attendance: "attended", starts_at: past }, { result: "won" }, NOW)).toBe("won");
    expect(vaultOutcome({ attendance: "no_show", starts_at: past }, null, NOW)).toBe("no_show");
    expect(vaultOutcome({ attendance: "no_show", starts_at: past }, { result: "rescheduled", attendance: "no_show" }, NOW)).toBe("no_show");
    expect(vaultOutcome({ attendance: "attended", starts_at: past }, { result: "rescheduled", attendance: "attended" }, NOW)).toBe("rescheduled");
    expect(vaultOutcome({ attendance: "attended", starts_at: past }, null, NOW)).toBe("held");
  });
  it("a pending meeting is upcoming before its time and 'no outcome logged' after", () => {
    expect(vaultOutcome({ attendance: "pending", starts_at: ahead }, null, NOW)).toBe("upcoming");
    expect(vaultOutcome({ attendance: "pending", starts_at: past }, null, NOW)).toBe("not_logged");
  });
});

describe("Meeting Vault: search and filters", () => {
  const rows = [row({}), row({ id: "e2", firm: "Other Wealth", person: "Lee", email: "lee@other.com", phone: "3105550199", state: "NV", rep_id: "r2", type: "closing", outcome: "lost", starts_at: "2026-12-05T18:00:00Z" })];
  it("searches firm, person, email and phone", () => {
    expect(filterVault(rows, { q: "zze2e" }).map((r) => r.id)).toEqual(["e1"]);
    expect(filterVault(rows, { q: "lee@other" }).map((r) => r.id)).toEqual(["e2"]);
    expect(filterVault(rows, { q: "805-555-0142" }).map((r) => r.id)).toEqual(["e1"]);
    expect(filterVault(rows, { q: "Pat" }).map((r) => r.id)).toEqual(["e1"]);
  });
  it("filters by salesman, type, outcome, state and date range", () => {
    expect(filterVault(rows, { rep: "r2" }).map((r) => r.id)).toEqual(["e2"]);
    expect(filterVault(rows, { type: "discovery" }).map((r) => r.id)).toEqual(["e1"]);
    expect(filterVault(rows, { outcome: "lost" }).map((r) => r.id)).toEqual(["e2"]);
    expect(filterVault(rows, { state: "nv" }).map((r) => r.id)).toEqual(["e2"]);
    expect(filterVault(rows, { from: "2026-12-01", to: "2026-12-31" }).map((r) => r.id)).toEqual(["e2"]);
    expect(filterVault(rows, { rep: "all", type: "all", outcome: "all", state: "all" })).toHaveLength(2);
  });
  it("keeps released leads' meetings in the list", () => {
    expect(filterVault(rows, {}).some((r) => r.lead_released)).toBe(true);
  });
});

describe("Meeting Vault: CSV", () => {
  it("has one line per meeting plus the header, and escapes quotes and formulas", () => {
    const csv = vaultCsv([row({ firm: 'Say "Hi", LLC', person: "=cmd()" })]);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0].startsWith('"Date","Time","Firm"')).toBe(true);
    expect(lines[1]).toContain('"Say ""Hi"", LLC"');
    expect(lines[1]).toContain(`"'=cmd()"`);
    expect(lines[1]).toContain('"Released (history kept)"');
  });
});

describe("Lead archive", () => {
  const arow = (p: Partial<ArchiveRow>): ArchiveRow => ({
    id: "l1", firm: "ZZE2E Capital", person: "Pat Doe", email: "pat@example.com", phone: "(805) 555-0142", state: "CA", rep_id: "r1", rep: "Sam",
    pulled_at: "2026-10-01T18:00:00Z", released_at: "2026-12-01T18:00:00Z", reason: "Released to the pool", stage: "cold",
    calls: 4, texts: 1, linkedin: 0, emails: 0, meetings: 1, last_meeting: "no_show", last_meeting_at: "2026-11-10T18:00:00Z", deal_status: null, amount: null, ...p,
  });
  const rows = [arow({}), arow({ id: "l2", firm: "Other Wealth", person: "Lee", email: "lee@other.com", phone: "3105550199", state: "NV", rep_id: "r2",
    released_at: "2026-12-10T18:00:00Z", meetings: 0, last_meeting: null, last_meeting_at: null })];
  it("a lead is archived only once it was released; a lost lead its salesman still holds is not", () => {
    expect(isArchivedLead({ released_at: "2026-12-01T18:00:00Z" })).toBe(true);
    expect(isArchivedLead({ released_at: null })).toBe(false);
    expect(isArchivedLead({})).toBe(false);
    expect(isArchivedLead(null)).toBe(false);
  });
  it("searches firm, person, email and phone", () => {
    expect(filterArchive(rows, { q: "zze2e" }).map((r) => r.id)).toEqual(["l1"]);
    expect(filterArchive(rows, { q: "lee@other" }).map((r) => r.id)).toEqual(["l2"]);
    expect(filterArchive(rows, { q: "805-555-0142" }).map((r) => r.id)).toEqual(["l1"]);
  });
  it("filters by release date, last salesman, state and whether a meeting happened", () => {
    expect(filterArchive(rows, { from: "2026-12-05" }).map((r) => r.id)).toEqual(["l2"]);
    expect(filterArchive(rows, { to: "2026-12-05" }).map((r) => r.id)).toEqual(["l1"]);
    expect(filterArchive(rows, { rep: "r2" }).map((r) => r.id)).toEqual(["l2"]);
    expect(filterArchive(rows, { state: "ca" }).map((r) => r.id)).toEqual(["l1"]);
    expect(filterArchive(rows, { met: "yes" }).map((r) => r.id)).toEqual(["l1"]);
    expect(filterArchive(rows, { met: "no" }).map((r) => r.id)).toEqual(["l2"]);
    expect(filterArchive(rows, {}).length).toBe(2);
  });
  it("exports one line per lead with the work done and the last meeting result", () => {
    const lines = archiveCsv(rows).split("\r\n");
    expect(lines.length).toBe(3);
    expect(lines[0]).toContain('"Why it ended"');
    expect(lines[1]).toContain('"ZZE2E Capital"');
    expect(lines[1]).toContain('"No-show"');
    expect(lines[1]).toContain('"4"');
    expect(archiveCsv([arow({ firm: "=HYPERLINK(1)" })])).toContain(`"'=HYPERLINK(1)"`);
  });
});
