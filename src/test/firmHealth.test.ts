import { describe, it, expect } from "vitest";
import { firmHealth, trend, type FirmOverview } from "@/lib/firmHealth";

const now = new Date("2026-12-20T18:00:00Z");
const ago = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
const base = (p: Partial<FirmOverview> = {}): FirmOverview => ({
  id: "f", name: "Cedar", firm_type: "ria", package: "enterprise", is_demo: false, created_at: ago(60),
  sales: { dials: 400, dials_prev: 380, last_call_at: ago(0.2), booked: 8, booked_prev: 9, held: 7, no_shows: 1, won: 1, won_value: 30000, won_prev: 1, won_all: 5, with_meeting: 40, clients: 5 },
  team: { total: 4, salespeople: 2, active: 4, pending: 0, pending_old: 0, quiet_7d: 0, last_login: ago(0.1) },
  money: { next: { due_date: "2027-01-15", amount: 2500, label: "Monthly", status: "scheduled", method: "card" }, late_count: 0, late_amount: 0, failed: 0, paid_total: 7500 },
  compliance: { waiting: 0, oldest_waiting_at: null, changes_requested: 0, a2p_status: "approved" },
  ...p,
});

describe("firm health", () => {
  it("is green when paid, active and caught up", () => {
    expect(firmHealth(base(), true, now)).toEqual({ flag: "green", reasons: [] });
  });
  it("goes red on late or failed payments", () => {
    const h = firmHealth(base({ money: { next: null, late_count: 1, late_amount: 2500, failed: 0, paid_total: 0 } }), true, now);
    expect(h.flag).toBe("red");
    expect(h.reasons[0].text).toBe("1 payment late · $2,500");
  });
  it("warns a week before a payment is due", () => {
    const h = firmHealth(base({ money: { next: { due_date: "2026-12-24", amount: 2500, label: "Monthly", status: "scheduled", method: "card" }, late_count: 0, late_amount: 0, failed: 0, paid_total: 0 } }), true, now);
    expect(h).toEqual({ flag: "yellow", reasons: [{ flag: "yellow", text: "Payment due 12/24" }] });
  });
  it("goes red when nobody calls or logs in for a week", () => {
    const h = firmHealth(base({ sales: { ...base().sales, last_call_at: ago(9) }, team: { ...base().team, last_login: ago(8) } }), true, now);
    expect(h.flag).toBe("red");
  });
  it("only expects logins from Growth-only firms", () => {
    const f = base({ sales: { ...base().sales, last_call_at: null }, team: { ...base().team, salespeople: 0 } });
    expect(firmHealth(f, false, now).flag).toBe("green");
    expect(firmHealth(f, true, now).reasons.map((r) => r.text)).toEqual([]);
  });
  it("flags stale invites, quiet teams, slow approvals and falling bookings", () => {
    const h = firmHealth(base({
      team: { ...base().team, pending_old: 2, quiet_7d: 3, active: 4 },
      compliance: { waiting: 2, oldest_waiting_at: ago(4), changes_requested: 0, a2p_status: null },
      sales: { ...base().sales, booked: 2, booked_prev: 9 },
    }), true, now);
    expect(h.flag).toBe("yellow");
    expect(h.reasons.map((r) => r.text)).toEqual([
      "2 invites not set up after 3 days", "3 of 4 people quiet for 7+ days", "Meetings booked down: 2 vs 9 last month", "2 approvals waiting 3+ days",
    ]);
    expect(firmHealth(base({ compliance: { waiting: 1, oldest_waiting_at: ago(9), changes_requested: 0, a2p_status: null } }), true, now).flag).toBe("red");
  });
  it("gives new firms a week before activity counts", () => {
    expect(firmHealth(base({ created_at: ago(2), team: { ...base().team, last_login: null }, sales: { ...base().sales, last_call_at: null } }), true, now).flag).toBe("green");
  });
  it("shows the trend", () => {
    expect([trend(10, 8), trend(4, 8), trend(3, 0), trend(0, 0), trend(5, 5)]).toEqual(["+25%", "−50%", "new", "", "same"]);
  });
  it("judges demo firms on calls only", () => {
    const f = base({ is_demo: true, team: { total: 8, salespeople: 5, active: 0, pending: 8, pending_old: 8, quiet_7d: 0, last_login: null } });
    expect(firmHealth(f, true, now)).toEqual({ flag: "green", reasons: [] });
    expect(firmHealth(base({ team: { ...base().team, last_login: null }, sales: { ...base().sales, last_call_at: ago(1) } }), true, now).reasons.map((r) => r.text)).toEqual(["No one has logged in yet"]);
  });
});

import { firmHealth as fh2 } from "@/lib/firmHealth";
describe("grace week counts from activation", () => {
  it("no idle red flag for a firm built 7+ days ago but activated today", () => {
    const now = new Date("2026-12-30T20:00:00Z");
    const f: any = { id: "x", name: "X", firm_type: "recruiter", package: null, is_demo: false, created_at: "2026-12-20T00:00:00Z",
      sales: { dials: 0, dials_prev: 0, last_call_at: null, booked: 0, booked_prev: 0, held: 0, no_shows: 0, won: 0, won_value: 0, won_prev: 0, won_all: 0, with_meeting: 0, clients: 0 },
      team: { total: 1, salespeople: 1, active: 1, pending: 0, pending_old: 0, quiet_7d: 0, last_login: null },
      money: { next: null, late_count: 0, late_amount: 0, failed: 0, paid_total: 0 }, compliance: { waiting: 0, oldest_waiting_at: null, changes_requested: 0, a2p_status: null } };
    expect(fh2(f, true, now).reasons.some((r) => /7\+ days/.test(r.text))).toBe(true);
    expect(fh2(f, true, now, "2026-12-30T18:00:00Z").reasons.some((r) => /7\+ days/.test(r.text))).toBe(false);
  });
});
