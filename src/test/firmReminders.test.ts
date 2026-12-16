import { describe, it, expect } from "vitest";
import { dueStep, fill, markFor, pickTemplate, textQuiet } from "../../supabase/functions/_shared/firmReminderRules";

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
});
