import { describe, it, expect } from "vitest";
import { dueStep, fill, markFor, meetingLink, pickTemplate, subjectFor, textQuiet } from "../../supabase/functions/_shared/firmReminderRules";

const now = new Date("2026-12-16T18:00:00Z");
const ev = (hoursAway: number, p: Record<string, unknown> = {}) => ({ id: "e", starts_at: new Date(now.getTime() + hoursAway * 3600_000).toISOString(), created_at: now.toISOString(), ...p });

describe("firm meeting messages", () => {
  it("confirms a new booking, then reminds a day and two hours before", () => {
    expect(dueStep(ev(72), now)).toBe("confirm");
    expect(dueStep(ev(72, { metadata: { confirm_sent_at: "x" } }), now)).toBeNull();
    expect(dueStep(ev(20), now)).toBe("24h");
    expect(dueStep(ev(20, { reminder_24h_sent_at: "x" }), now)).toBeNull();
    expect(dueStep(ev(1.5), now)).toBe("2h");
    expect(dueStep(ev(1.5, { reminder_3h_sent_at: "x" }), now)).toBeNull();
  });
  it("never messages past, cancelled or moved meetings", () => {
    expect(dueStep(ev(-1), now)).toBeNull();
    expect(dueStep(ev(5, { attendance: "cancelled" }), now)).toBeNull();
    // A confirmed prospect hears about a cancellation once.
    expect(dueStep(ev(5, { attendance: "cancelled", metadata: { confirm_sent_at: "x" } }), now)).toBe("cancelled");
    expect(dueStep(ev(5, { attendance: "cancelled", metadata: { confirm_sent_at: "x", cancel_sent_at: "y" } }), now)).toBeNull();
    expect(dueStep(ev(5, { attendance: "rescheduled" }), now)).toBeNull();
  });
  it("uses only approved, unexpired library wording for the step and channel", () => {
    const lib = [
      { title: "Meeting confirmation text", kind: "text", content: "Hi {first_name}, confirmed", status: "approved", in_library: true },
      { title: "Reminder text (24h)", kind: "text", content: "Tomorrow", status: "approved", in_library: true },
      { title: "Reminder text (2 hours)", kind: "text", content: "Soon", status: "approved", in_library: true },
      { title: "Reminder email", kind: "email", content: "Email", status: "in_review", in_library: true },
      { title: "Old reminder", kind: "text", content: "Old", status: "approved", in_library: true, expires_at: "2026-01-01" },
    ];
    expect(pickTemplate(lib, "confirm", "text", now)?.content).toBe("Hi {first_name}, confirmed");
    expect(pickTemplate(lib, "24h", "text", now)?.content).toBe("Tomorrow");
    expect(pickTemplate(lib, "2h", "text", now)?.content).toBe("Soon");
    expect(pickTemplate(lib, "24h", "email", now)).toBeNull();
  });
  it("fills placeholders and leaves unknown ones visible", () => {
    expect(fill("Hi {first_name}, {firm} at {time} {zzz}", { first_name: "Pat", firm: "Cedar", time: "3 PM" })).toBe("Hi Pat, Cedar at 3 PM {zzz}");
  });
  it("respects texting hours", () => {
    expect(textQuiet(7.5, "TX")).toBe(true);
    expect(textQuiet(12, "TX")).toBe(false);
    expect(textQuiet(20.5, "FL")).toBe(true);
    expect(textQuiet(null, "TX")).toBe(true);
  });
  it("marks what went out", () => {
    expect(markFor("24h", "t", null)).toEqual({ reminder_24h_sent_at: "t" });
    expect(markFor("confirm", "t", { a: 1 })).toEqual({ metadata: { a: 1, confirm_sent_at: "t" } });
  });
  it("uses the moved wording for a rescheduled meeting, falling back to the confirmation", () => {
    expect(dueStep(ev(72, { reschedule_count: 1 }), now)).toBe("moved");
    const lib = [{ title: "Meeting confirmation email", kind: "email", content: "C", status: "approved", in_library: true }];
    expect(pickTemplate(lib, "moved", "email", now)?.content).toBe("C");
    expect(pickTemplate([...lib, { title: "Meeting moved email", kind: "email", content: "M", status: "approved", in_library: true }], "moved", "email", now)?.content).toBe("M");
    expect(subjectFor("moved", "Cedar")).toContain("new time");
    expect(markFor("cancelled", "t", null)).toEqual({ metadata: { cancel_sent_at: "t" } });
  });
  it("puts a video link on every meeting message", () => {
    expect(meetingLink({ zoom_join_url: "https://zoom.us/j/1" }, "https://meet.google.com/x")).toBe("https://zoom.us/j/1");
    expect(meetingLink({}, "https://teams.microsoft.com/l/x")).toBe("https://teams.microsoft.com/l/x");
    expect(meetingLink({})).toBe("");
  });
});

import { pickTemplate as pickT } from "../../supabase/functions/_shared/firmReminderRules";
describe("reminder titles (Dec 31 2026)", () => {
  it("a '2 hours, today' title is never taken as the day-before reminder", () => {
    const lib = [
      { title: "Reminder text (2 hours, today)", kind: "text", content: "Today", status: "approved", in_library: true },
      { title: "Reminder text (24 hours, tomorrow)", kind: "text", content: "Tomorrow", status: "approved", in_library: true },
    ] as any;
    expect(pickT(lib, "24h", "text")?.content).toBe("Tomorrow");
    expect(pickT(lib, "2h", "text")?.content).toBe("Today");
  });
});
