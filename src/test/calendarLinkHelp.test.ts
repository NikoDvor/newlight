import { describe, it, expect } from "vitest";
import { cleanCalendarLink, CALENDAR_LINK_STEPS } from "@/lib/calendarLinkHelp";
describe("calendar link box (Dec 28 2026)", () => {
  it("takes https and webcal links, refuses the rest", () => {
    expect(cleanCalendarLink(" webcal://p01-caldav.icloud.com/published/2/abc ")).toBe("https://p01-caldav.icloud.com/published/2/abc");
    expect(cleanCalendarLink("https://calendar.google.com/calendar/ical/x/private-y/basic.ics")).toMatch(/^https:\/\/calendar\.google\.com/);
    expect(cleanCalendarLink("http://x.com/a.ics")).toBeNull();
    expect(cleanCalendarLink("not a link")).toBeNull();
    expect(cleanCalendarLink("")).toBeNull();
    expect(CALENDAR_LINK_STEPS.map((s) => s.app)).toContain("Outlook / Microsoft 365");
  });
});
