import { describe, it, expect } from "vitest";
import { teamDay, teamTotals, dayBounds } from "@/lib/teamDay";

const start = new Date("2026-12-28T08:00:00Z"), end = new Date("2026-12-29T08:00:00Z");
const now = new Date("2026-12-28T22:00:00Z"); // 2 PM Pacific
describe("team daily board (Dec 28 2026)", () => {
  const members = [
    { user_id: "a", full_name: "Ana", status: "active", sells: true },
    { user_id: "b", full_name: "Ben", status: "active", sells: true },
    { user_id: "c", full_name: "Cy", status: "paused" },
  ];
  const rows = teamDay({
    members, now, start, end,
    outcomes: [{ bdr_user_id: "a", outcome: "Talked", logged_at: "2026-12-28T17:00:00Z" }, { bdr_user_id: "a", outcome: "No answer", logged_at: "2026-12-28T17:05:00Z" }, { bdr_user_id: "a", outcome: "Talked", logged_at: "2026-12-27T17:00:00Z" }],
    meetings: [{ user_id: "a", starts_at: "2026-12-28T19:00:00Z", created_at: "2026-12-28T17:01:00Z", attendance: "attended" }, { user_id: "a", starts_at: "2026-12-28T20:00:00Z", created_at: "2026-12-20T00:00:00Z", attendance: "no_show" }],
    leads: [{ user_id: "b", callback_at: "2026-12-28T18:00:00Z", created_at: "2026-12-20T00:00:00Z", called: true }, { user_id: "b", created_at: "2026-12-28T16:00:00Z", called: false }, { user_id: "a", created_at: "2026-12-28T16:00:00Z", called: false, released_at: "2026-12-28T17:00:00Z" }],
    logins: [{ user_id: "a", signed_in_at: "2026-12-28T16:30:00Z" }],
  });
  it("counts today only, skips paused people, puts flagged people first", () => {
    expect(rows.map((r) => r.name)).toEqual(["Ben", "Ana"]);
    const ana = rows.find((r) => r.userId === "a")!;
    expect([ana.dials, ana.contacts, ana.booked, ana.held, ana.noShows, ana.newUntouched]).toEqual([2, 1, 1, 1, 1, 0]);
    const ben = rows.find((r) => r.userId === "b")!;
    expect(ben.flags).toEqual(["Not signed in yet", "1 callback overdue", "1 new lead not called"]);
    expect(teamTotals(rows)).toEqual({ dials: 2, contacts: 1, booked: 1, held: 1, noShows: 1, missed: 1 });
  });
  it("day bounds follow the time zone", () => {
    const b = dayBounds("America/Los_Angeles", now);
    expect(b.start.toISOString()).toBe("2026-12-28T08:00:00.000Z");
    expect(b.end.toISOString()).toBe("2026-12-29T08:00:00.000Z");
  });
});
