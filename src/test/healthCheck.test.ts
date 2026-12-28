import { describe, it, expect } from "vitest";
import { readAlert, readHeartbeat, todaysRunTime, checkState } from "@/lib/healthCheck";

describe("daily app check", () => {
  it("finds 7 AM Eastern in winter and summer", () => {
    expect(todaysRunTime(new Date("2026-12-28T15:00:00Z")).toISOString()).toBe("2026-12-28T12:00:00.000Z");
    expect(todaysRunTime(new Date("2027-07-01T15:00:00Z")).toISOString()).toBe("2027-07-01T11:00:00.000Z");
  });
  it("says missed after 7:45 ET with no run today", () => {
    const hb = readHeartbeat(JSON.stringify({ last_run_at: "2026-12-27T11:40:00Z", ok: true }));
    expect(checkState(new Date("2026-12-28T12:30:00Z"), hb)).toBe("waiting");
    expect(checkState(new Date("2026-12-28T12:50:00Z"), hb)).toBe("missed");
  });
  it("is ok when it ran this morning, failed when it couldn't finish", () => {
    expect(checkState(new Date("2026-12-28T15:00:00Z"), readHeartbeat(JSON.stringify({ last_run_at: "2026-12-28T11:40:00Z", ok: true })))).toBe("ok");
    expect(checkState(new Date("2026-12-28T15:00:00Z"), readHeartbeat(JSON.stringify({ last_run_at: "2026-12-28T11:40:00Z", ok: false })))).toBe("failed");
    expect(checkState(new Date("2026-12-28T15:00:00Z"), readHeartbeat(null))).toBe("missed");
  });
  it("reads an alert row", () => {
    const a = readAlert({ id: "1", message: "Website is down", stack: JSON.stringify({ severity: "critical", what: "Better Stack says newlight-app.com stopped answering at 6:10 AM.", steps: ["Open Lovable", "Press Publish"], ask: "Find out why newlight-app.com is down" }), url: null, last_seen: "x" });
    expect(a.severity).toBe("critical");
    expect(a.steps).toHaveLength(2);
    expect(readAlert({ id: "2", message: "m", stack: "not json", url: null, last_seen: "x" }).ask).toMatch(/m$/);
  });
});
