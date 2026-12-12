import { describe, expect, it } from "vitest";
import {
  dueSteps, e164, isQuiet, outcomeKind, outcomeText, planSchedule, quietAdjust, repAlertText, stepText, tzFor, withStop,
} from "../../supabase/functions/_shared/meetingMessageRules";
import { suppressReason, TEST_MARKER } from "../../supabase/functions/_shared/sendRules";

const H = 3600_000;
const PT = "America/Los_Angeles";
const at = (iso: string) => new Date(iso).getTime();
// Dec 2026: Pacific = UTC-8, Eastern = UTC-5.
const start = at("2026-12-18T22:00:00Z"); // Fri 2:00 PM PT

describe("meeting message schedule", () => {
  it("booked far ahead: confirmation, 48h, 24h, 5h, 2h and 15 min", () => {
    const plan = planSchedule(start, start - 72 * H, PT);
    expect(plan.map((p) => p.step)).toEqual(["booked", "h48", "h24", "h5", "h2", "m15"]);
    expect(plan.find((p) => p.step === "h2")!.emailAt).toBe(start - 2 * H);
  });
  it("48h reminder only if booked more than 48h out", () => {
    expect(planSchedule(start, start - 30 * H, PT).map((p) => p.step)).toEqual(["booked", "h24", "h5", "h2", "m15"]);
    expect(planSchedule(start, start - 1 * H, PT).map((p) => p.step)).toEqual(["booked", "m15"]);
  });
  it("a step is due at its time and never sent late", () => {
    const plan = planSchedule(start, start - 72 * H, PT);
    expect(dueSteps(plan, start - 2 * H + 60_000).map((d) => d.step)).toEqual(["h2"]);
    expect(dueSteps(plan, start - 2 * H - 60_000)).toEqual([]);
    expect(dueSteps(plan, start - 90 * 60_000)).toEqual([]); // 30 min after the 2h mark: missed, not sent late
  });
  it("moving a meeting starts the schedule over from the move", () => {
    const moved = planSchedule(start, start - 6 * H, PT);
    expect(moved.map((p) => p.step)).toEqual(["booked", "h5", "h2", "m15"]);
  });
});

describe("quiet hours (11 PM to 4 AM in the prospect's time)", () => {
  it("knows quiet hours in the prospect's own time zone", () => {
    expect(isQuiet(at("2026-12-18T07:30:00Z"), PT)).toBe(true); // 11:30 PM PT
    expect(isQuiet(at("2026-12-18T12:00:00Z"), PT)).toBe(false); // 4:00 AM PT
    expect(isQuiet(at("2026-12-18T07:30:00Z"), "America/New_York")).toBe(true); // 2:30 AM ET
    expect(isQuiet(at("2026-12-18T04:30:00Z"), PT)).toBe(false); // 8:30 PM PT
  });
  it("holds a text until 4 AM local", () => {
    expect(quietAdjust(at("2026-12-18T09:15:00Z"), PT, start)).toBe(at("2026-12-18T12:00:00Z")); // 1:15 AM → 4:00 AM PT
    expect(quietAdjust(at("2026-12-18T20:00:00Z"), PT, start)).toBe(at("2026-12-18T20:00:00Z"));
  });
  it("drops the text when 4 AM is after the meeting; the email still goes", () => {
    const early = at("2026-12-18T11:00:00Z"); // 3:00 AM PT meeting
    const plan = planSchedule(early, early - 72 * H, PT);
    const m15 = plan.find((p) => p.step === "m15")!;
    expect(m15.smsAt).toBeNull();
    expect(m15.emailAt).toBe(early - 15 * 60_000);
  });
  it("a text pushed to 4 AM is dropped when a later text goes at the same time", () => {
    const six = at("2026-12-18T14:00:00Z"); // 6:00 AM PT meeting: 5h mark = 1 AM, 2h mark = 4 AM
    const plan = planSchedule(six, six - 72 * H, PT);
    expect(plan.find((p) => p.step === "h5")!.smsAt).toBeNull();
    expect(plan.find((p) => p.step === "h2")!.smsAt).toBe(six - 2 * H);
  });
  it("uses the lead's state, else the meeting calendar's zone", () => {
    expect(tzFor("NY", PT)).toBe("America/New_York");
    expect(tzFor("tx", PT)).toBe("America/Chicago");
    expect(tzFor(null, "America/Denver")).toBe("America/Denver");
    expect(tzFor("", null)).toBe(PT);
  });
});

describe("wording", () => {
  const v = { first: "Dana", rep: "Niko Dvortcsak", startMs: start, nowMs: start - 72 * H, tz: PT, zoom: "https://zoom.us/j/123", rebook: "https://newlight-app.com/sales/meet/niko" };
  it("the confirmation has the rep, day, time + zone and no Zoom link", () => {
    const t = stepText("booked", v);
    expect(t).toContain("Niko Dvortcsak");
    expect(t).toContain("Fri, Dec 18 at 2:00 PM PST");
    expect(t).toContain("Zoom link comes 2 hours before");
    expect(t).not.toContain("zoom.us");
    expect(t.endsWith("– NewLight")).toBe(true);
  });
  it("only the 2h and 15 min texts carry the Zoom link", () => {
    for (const s of ["booked", "h48", "h24", "h5"] as const) expect(stepText(s, v)).not.toContain("zoom.us");
    expect(stepText("h2", { ...v, nowMs: start - 2 * H })).toContain("https://zoom.us/j/123");
    expect(stepText("m15", { ...v, nowMs: start - 15 * 60_000 })).toContain("https://zoom.us/j/123");
  });
  it("the 24h text has the reschedule link", () => {
    const t = stepText("h24", { ...v, nowMs: start - 24 * H });
    expect(t).toContain("tomorrow at 2:00 PM PST");
    expect(t).toContain("https://newlight-app.com/sales/meet/niko");
  });
  it("reminder texts stay short", () => {
    for (const s of ["booked", "h48", "h5"] as const) expect(stepText(s, v).length).toBeLessThanOrEqual(160);
  });
  it("STOP line only on the first text to a number", () => {
    expect(withStop("Hi – NewLight", true)).toBe("Hi – NewLight Reply STOP to opt out.");
    expect(withStop("Hi – NewLight", false)).toBe("Hi – NewLight");
  });
  it("outcome texts use the owner's wording", () => {
    expect(outcomeText("no_show", v)).toBe("Hi Dana, sorry we missed you today. Pick a new time that works: https://newlight-app.com/sales/meet/niko. Or reach us at (805) 836-3557 or team@newlightgen.com. – NewLight");
    expect(outcomeText("lost", v)).toBe("Hi Dana, thanks for taking the time to meet with Niko Dvortcsak. Totally understand if now isn't the right time. If anything changes or you have questions, we're here: (805) 836-3557 or team@newlightgen.com. Wishing you a strong year. – NewLight");
    expect(outcomeText("thanks", { ...v, nowMs: start, nextStartMs: start + 96 * H })).toBe("Thanks for your time today, Dana! Hope it was helpful. Your next meeting with Niko Dvortcsak is Tue, Dec 22 at 2:00 PM PST. Questions? (805) 836-3557 or team@newlightgen.com. – NewLight");
  });
});

describe("which outcome sends which message", () => {
  it("no-show without a new time: sorry we missed you", () => {
    expect(outcomeKind({ attendance: "no_show", result: "rescheduled" }, false)).toBe("no_show");
    expect(outcomeKind({ attendance: "no_show", result: "rescheduled", next_event_id: "x" }, true)).toBeNull();
  });
  it("lost: the goodbye (not after a no-show)", () => {
    expect(outcomeKind({ attendance: "attended", result: "lost" }, false)).toBe("lost");
    expect(outcomeKind({ attendance: "no_show", result: "lost" }, false)).toBeNull();
  });
  it("attended with a next meeting booked: thank you", () => {
    expect(outcomeKind({ attendance: "attended", result: "another_meeting" }, true)).toBe("thanks");
    expect(outcomeKind({ attendance: "attended", result: "won" }, false)).toBeNull();
  });
});

describe("phones and the salesman text", () => {
  it("only valid 10-digit numbers are texted", () => {
    expect(e164("(805) 836-3557")).toBe("+18058363557");
    expect(e164("1-805-836-3557")).toBe("+18058363557");
    expect(e164("836-3557")).toBeNull();
    expect(e164("")).toBeNull();
  });
  it("the salesman's 15-minute text carries the Zoom host link", () => {
    expect(repAlertText("Dana · Acme", 15, "https://zoom.us/s/1?zak=abc", "https://zoom.us/j/1")).toBe("NewLight: Dana · Acme starts in 15 min. Start Zoom: https://zoom.us/s/1?zak=abc");
  });
  it("test data may text only the owner's phone, and only from meeting messages", () => {
    const body = `Hi ${TEST_MARKER}, you're booked`;
    expect(suppressReason("sms", "+18058363557", body, { allowTestSms: true })).toBeNull();
    expect(suppressReason("sms", "+18058363557", body)).toMatch(/not sent/);
    expect(suppressReason("sms", "+18053408945", body, { allowTestSms: true })).toMatch(/not sent/);
    expect(suppressReason("sms", "+18055550112", body, { allowTestSms: true })).toMatch(/555/);
  });
});
