import { describe, it, expect } from "vitest";
import { busyBlocks, feedIcs, parseIcsDate, zonedToUtc } from "../../supabase/functions/_shared/icsBusy";

const cal = (body: string, tz = "America/Los_Angeles") => `BEGIN:VCALENDAR\r\nX-WR-TIMEZONE:${tz}\r\n${body}END:VCALENDAR\r\n`;
const ev = (lines: string) => `BEGIN:VEVENT\r\n${lines}\r\nEND:VEVENT\r\n`;
const now = new Date("2026-12-28T12:00:00Z");

describe("calendar busy import (Dec 28 2026)", () => {
  it("reads UTC, TZID and all-day events; skips free and cancelled", () => {
    const b = busyBlocks(cal(
      ev("DTSTART:20261229T170000Z\r\nDTEND:20261229T180000Z\r\nSUMMARY:Private") +
      ev("DTSTART;TZID=America/New_York:20261230T090000\r\nDTEND;TZID=America/New_York:20261230T100000") +
      ev("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101") +
      ev("DTSTART:20261229T200000Z\r\nDTEND:20261229T210000Z\r\nTRANSP:TRANSPARENT") +
      ev("DTSTART:20261229T220000Z\r\nDTEND:20261229T230000Z\r\nSTATUS:CANCELLED")), { now });
    expect(b).toEqual([
      { s: "2026-12-29T17:00:00.000Z", e: "2026-12-29T18:00:00.000Z" },
      { s: "2026-12-30T14:00:00.000Z", e: "2026-12-30T15:00:00.000Z" },
      { s: "2026-12-31T08:00:00.000Z", e: "2027-01-01T08:00:00.000Z" },
    ]);
    expect(JSON.stringify(b)).not.toContain("Private");
  });
  it("repeats weekly on listed days, keeps wall clock over daylight saving, honours COUNT and EXDATE", () => {
    const b = busyBlocks(cal(ev("DTSTART;TZID=America/Los_Angeles:20270301T090000\r\nDTEND;TZID=America/Los_Angeles:20270301T093000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6\r\nEXDATE;TZID=America/Los_Angeles:20270303T090000")), { now: new Date("2027-02-28T00:00:00Z"), days: 60 });
    expect(b.length).toBe(5);
    expect(b[0].s).toBe("2027-03-01T17:00:00.000Z"); // PST
    expect(b.at(-1)!.s).toBe("2027-03-17T16:00:00.000Z"); // PDT after Mar 14, still 9 AM (EXDATE still counts toward COUNT)
  });
  it("daily with UNTIL; ignores events outside the window", () => {
    const b = busyBlocks(cal(ev("DTSTART:20261228T150000Z\r\nDTEND:20261228T153000Z\r\nRRULE:FREQ=DAILY;UNTIL=20261231T235959Z") + ev("DTSTART:20270601T150000Z\r\nDTEND:20270601T160000Z")), { now, days: 30 });
    expect(b.map((x) => x.s.slice(0, 10))).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]);
  });
  it("time zone math", () => {
    expect(zonedToUtc(2026, 7, 1, 9, 0, 0, "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(parseIcsDate("", "bad")).toBeNull();
  });
  it("builds a subscribable feed", () => {
    const f = feedIcs("Pat's meetings", [{ id: "a1", title: "Discovery, Smith", starts_at: "2026-12-29T17:00:00Z", ends_at: null, join_url: "https://zoom.us/j/1" }], now);
    expect(f).toContain("BEGIN:VEVENT\r\nUID:a1@calendar-feed");
    expect(f).toContain("SUMMARY:Discovery\\, Smith");
    expect(f).toContain("DTEND:20261229T180000Z");
    expect(f).toContain("URL:https://zoom.us/j/1");
  });
});
