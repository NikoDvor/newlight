// Where to find a calendar's private link (Dec 28 2026, Niko): shown under every "Calendar link" box (Form 4 team
// table, Team & Access, My calendar). Pure; tested in src/test/calendarLinkHelp.test.ts.

export const CALENDAR_LINK_STEPS: { app: string; steps: string }[] = [
  { app: "Google Calendar", steps: "On a computer: calendar.google.com → ⚙ Settings → under \"Settings for my calendars\" click their calendar → Integrate calendar → copy \"Secret address in iCal format\"." },
  { app: "Outlook / Microsoft 365", steps: "outlook.office.com → ⚙ Settings → Calendar → Shared calendars → Publish a calendar → pick the calendar and \"Can view all details\" (or \"Can view when I'm busy\") → Publish → copy the ICS link." },
  { app: "Apple iCloud", steps: "icloud.com/calendar → the share icon next to the calendar → turn on Public Calendar → copy the link (webcal:// links work)." },
  { app: "Other (Zoho, Fastmail, Yahoo…)", steps: "Look for \"Publish\", \"Share\" or \"Export\" → \"iCal / ICS link\" and copy it." },
];

/** Accepts https:// and webcal:// calendar links; returns the https form, or null. */
export function cleanCalendarLink(raw: string | null | undefined): string | null {
  const v = String(raw || "").trim().replace(/^webcal:\/\//i, "https://");
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || !/\.[a-z]{2,}$/i.test(u.hostname) || v.length > 2000) return null;
    return u.toString();
  } catch { return null; }
}
