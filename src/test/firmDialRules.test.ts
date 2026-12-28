import { describe, it, expect } from "vitest";
import { canDial, normalizePhone, scoreboard, objectionCounts } from "@/lib/firmDialRules";

// 2026-12-14 19:30 UTC = 2:30 PM Eastern, 11:30 AM Pacific
const noon = new Date("2026-12-14T19:30:00Z");
// 2026-12-15 01:30 UTC = 8:30 PM Eastern
const evening = new Date("2026-12-15T01:30:00Z");
const base = { phone: "(512) 555-0101", isBusiness: true, medicare: false, onFirmDnc: false, callsLast24h: 0 };

describe("firm dial rules", () => {
  it("allows a business call in hours", () => {
    expect(canDial({ ...base, state: "TX", now: noon }).ok).toBe(true);
  });
  it("blocks Florida after 8 PM but not New York", () => {
    expect(canDial({ ...base, state: "FL", now: evening }).ok).toBe(false);
    expect(canDial({ ...base, state: "NY", now: evening }).ok).toBe(true);
  });
  it("blocks consumers without a fresh registry check unless they consented", () => {
    const c = { ...base, isBusiness: false, state: "TX", now: noon };
    expect(canDial(c).ok).toBe(false);
    expect(canDial({ ...c, dncCheckedAt: "2026-12-01" }).ok).toBe(true);
    expect(canDial({ ...c, dncCheckedAt: "2026-10-01" }).ok).toBe(false);
    expect(canDial({ ...c, consentSource: "booking form" }).ok).toBe(true);
  });
  it("blocks Medicare cold calls, firm DNC, and the 3-call cap", () => {
    expect(canDial({ ...base, state: "TX", medicare: true, now: noon }).reasons.join()).toMatch(/Medicare/);
    expect(canDial({ ...base, state: "TX", onFirmDnc: true, now: noon }).ok).toBe(false);
    expect(canDial({ ...base, state: "NJ", callsLast24h: 3, now: noon }).ok).toBe(false);
    expect(canDial({ ...base, state: "TX", callsLast24h: 3, now: noon }).ok).toBe(false); // 3 per 24h everywhere (Dec 28 2026)
    expect(canDial({ ...base, state: "TX", callsLast24h: 2, now: noon }).ok).toBe(true);
  });
  it("normalizes phones", () => { expect(normalizePhone("+1 (512) 555-0101")).toBe("5125550101"); });
  it("scores reps", () => {
    const since = new Date("2026-12-01");
    const calls = [{ rep_id: "a", outcome: "talked", called_at: "2026-12-10" }, { rep_id: "a", outcome: "booked", called_at: "2026-12-10", objection: "Fees" }, { rep_id: "a", outcome: "no_answer", called_at: "2026-11-10" }];
    const meetings = [{ rep_id: "a", starts_at: "2026-12-11", outcome: "attended", next_stage: "Won" }, { rep_id: "a", starts_at: "2026-12-12", outcome: "no_show" }];
    const s = scoreboard(calls, meetings, "Won", since);
    expect(s).toMatchObject({ dials: 2, conversations: 2, booked: 1, held: 1, won: 1, showRate: 50, closeRate: 100 });
    expect(objectionCounts(calls, [["Fees", "Timing"]])[0]).toEqual(["Fees", 2]);
  });
});
