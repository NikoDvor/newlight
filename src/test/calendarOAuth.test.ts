import { describe, it, expect } from "vitest";
import { authUrl, tokenBody, idTokenEmail, googleBusy, microsoftBusy, eventBody, pushStep, eventHash, safeReturn, orphanPushes } from "../../supabase/functions/_shared/calendarOAuth";

const ev = { id: "e1", title: "Discovery · Smith", starts_at: "2026-12-30T17:00:00Z", ends_at: "2026-12-30T18:00:00Z", join_url: "https://zoom.us/j/1", cancelled: false };
describe("Connect Calendar (Dec 28 2026)", () => {
  it("builds the consent links with offline access", () => {
    const g = new URL(authUrl("google", "cid", "https://x.supabase.co/functions/v1/calendar-oauth", "st"));
    expect(g.searchParams.get("access_type")).toBe("offline");
    expect(g.searchParams.get("scope")).toContain("calendar.freebusy");
    const m = new URL(authUrl("microsoft", "cid", "https://x/cb", "st"));
    expect(m.hostname).toBe("login.microsoftonline.com");
    expect(m.searchParams.get("scope")).toContain("offline_access");
    expect(tokenBody("google", { clientId: "a", clientSecret: "b", redirectUri: "r", refreshToken: "t" }).get("grant_type")).toBe("refresh_token");
  });
  it("reads the email from the id token", () => {
    const tok = `x.${btoa(JSON.stringify({ email: "Pat@Firm.com" })).replace(/=+$/, "")}.y`;
    expect(idTokenEmail(tok)).toBe("pat@firm.com");
    expect(idTokenEmail("bad")).toBeNull();
  });
  it("turns provider answers into busy times, skipping free, cancelled and our own events", () => {
    expect(googleBusy({ calendars: { primary: { busy: [{ start: "2026-12-30T17:00:00Z", end: "2026-12-30T18:00:00Z" }] } } })).toEqual([{ s: "2026-12-30T17:00:00.000Z", e: "2026-12-30T18:00:00.000Z" }]);
    const ms = { value: [
      { id: "a", start: { dateTime: "2026-12-30T17:00:00.0000000" }, end: { dateTime: "2026-12-30T18:00:00.0000000" }, showAs: "busy" },
      { id: "b", start: { dateTime: "2026-12-30T19:00:00" }, end: { dateTime: "2026-12-30T20:00:00" }, showAs: "free" },
      { id: "c", start: { dateTime: "2026-12-30T21:00:00" }, end: { dateTime: "2026-12-30T22:00:00" }, isCancelled: true },
      { id: "ours", start: { dateTime: "2026-12-30T23:00:00" }, end: { dateTime: "2026-12-30T23:30:00" }, showAs: "busy" } ] };
    expect(microsoftBusy(ms, new Set(["ours"]))).toEqual([{ s: "2026-12-30T17:00:00.000Z", e: "2026-12-30T18:00:00.000Z" }]);
  });
  it("decides create / update / delete / skip", () => {
    expect(pushStep(ev, null)).toBe("create");
    expect(pushStep(ev, { external_id: "g1", pushed_hash: eventHash(ev) })).toBe("skip");
    expect(pushStep({ ...ev, starts_at: "2026-12-30T18:00:00Z" }, { external_id: "g1", pushed_hash: eventHash(ev) })).toBe("update");
    expect(pushStep({ ...ev, cancelled: true }, { external_id: "g1", pushed_hash: "x" })).toBe("delete");
    expect(pushStep({ ...ev, cancelled: true }, null)).toBe("skip");
    expect((eventBody("microsoft", ev) as any).start).toEqual({ dateTime: "2026-12-30T17:00:00.000", timeZone: "UTC" });
    expect(safeReturn("//evil.com")).toBe("/");
    expect(safeReturn("/firm/my/calendar")).toBe("/firm/my/calendar");
  });
});

describe("meetings deleted in the app come off the calendar (Dec 29 2026)", () => {
  const prev = [{ event_id: "kept", external_id: "x1" }, { event_id: "deleted", external_id: "x2" }, { event_id: "aged", external_id: "x3" }, { event_id: "moved", external_id: "x4" }];
  it("removes deleted or reassigned meetings, never ones that only left the window", () => {
    const out = orphanPushes(prev, new Set(["kept"]), new Map([["aged", "me"], ["moved", "someone-else"]]), "me");
    expect(out.map((r) => r.event_id).sort()).toEqual(["deleted", "moved"]);
  });
});
