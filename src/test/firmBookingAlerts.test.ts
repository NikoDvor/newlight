import { describe, expect, it } from "vitest";
import { bookerConfirmation, ownerAlert } from "../../supabase/functions/_shared/firmBookingAlerts";

const b = { firm: "Squarely Financial", owner: "Michael Gardia", when: "Mon, Jan 4 · 10:00 AM PST", kind: "regular meeting" as const, name: "Pat Lee", phone: "(201) 555-0188", email: "pat@example.com", notes: "About a seat", link: "https://zoom.us/j/1" };
describe("firm booking alerts (Dec 30 2026)", () => {
  it("tells the owner who booked, when, and how to reach them", () => {
    const a = ownerAlert(b);
    expect(a.subject).toContain("Pat Lee");
    expect(a.text).toContain("(201) 555-0188");
    expect(a.text).toContain("pat@example.com");
    expect(a.text).toContain("https://zoom.us/j/1");
    expect(a.sms.length).toBeLessThanOrEqual(300);
  });
  it("confirms to the booker with the meeting link, and never names NewLight", () => {
    const c = bookerConfirmation(b);
    expect(c.text).toContain("Join here: https://zoom.us/j/1");
    expect(c.sms).toContain("Reply STOP");
    expect(JSON.stringify(c) + JSON.stringify(ownerAlert(b))).not.toMatch(/NewLight/i);
  });
  it("without a meeting link, says so to the owner", () => {
    expect(ownerAlert({ ...b, link: null }).text).toMatch(/No meeting link/);
  });
});
