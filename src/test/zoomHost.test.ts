import { webcrypto } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  type HostConn, type HostDeps, ZoomApiError, hmacHex, matchWebhookSecret, runAsHost, safeReturnUrl, signState,
  tokenExpired, verifyState,
} from "../../supabase/functions/_shared/zoomHostLogic";

// The test browser has no signing support; the real runtime (Deno) does.
if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

const NOW = Date.parse("2026-12-11T00:00:00Z");
const fresh: HostConn = { user_id: "rep-1", access_token: "user-token", refresh_token: "r1", expires_at: new Date(NOW + 30 * 60_000).toISOString() };
const stale: HostConn = { ...fresh, access_token: "old-token", expires_at: new Date(NOW - 1000).toISOString() };

function deps(over: Partial<HostDeps> = {}): HostDeps {
  return {
    loadConnection: vi.fn(async () => fresh),
    refresh: vi.fn(async (c: HostConn) => ({ ok: true as const, conn: { ...c, access_token: "new-token", refresh_token: "r2", expires_at: new Date(NOW + 3600_000).toISOString() } })),
    dropConnection: vi.fn(async () => {}),
    now: () => NOW,
    ...over,
  };
}
const company = () => vi.fn(async () => "company-meeting");

describe("whose Zoom hosts a salesman's meeting", () => {
  it("uses the salesman's own Zoom when they are connected", async () => {
    const c = company();
    const r = await runAsHost("rep-1", deps(), async (t) => `meeting-with-${t}`, c);
    expect(r).toEqual({ value: "meeting-with-user-token", host: "user", reason: "own_zoom" });
    expect(c).not.toHaveBeenCalled();
  });

  it("uses the company Zoom when the salesman has not connected", async () => {
    const userOp = vi.fn();
    const r = await runAsHost("rep-1", deps({ loadConnection: async () => null }), userOp, company());
    expect(r).toMatchObject({ value: "company-meeting", host: "company", reason: "not_connected" });
    expect(userOp).not.toHaveBeenCalled();
  });

  it("uses the company Zoom when the meeting has no owner", async () => {
    const d = deps();
    expect(await runAsHost(null, d, vi.fn(), company())).toMatchObject({ host: "company", reason: "no_owner" });
    expect(d.loadConnection).not.toHaveBeenCalled();
  });

  it("refreshes an expired token first and then uses the new one", async () => {
    const d = deps({ loadConnection: async () => stale });
    const r = await runAsHost("rep-1", d, async (t) => t, company());
    expect(d.refresh).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ value: "new-token", host: "user" });
  });

  it("falls back to the company Zoom and forgets the connection when the token can't be refreshed", async () => {
    const d = deps({ loadConnection: async () => stale, refresh: async () => ({ ok: false, permanent: true, error: "invalid_grant" }) });
    const userOp = vi.fn();
    const r = await runAsHost("rep-1", d, userOp, company());
    expect(r).toMatchObject({ value: "company-meeting", host: "company", reason: "refresh_failed" });
    expect(userOp).not.toHaveBeenCalled();
    expect(d.dropConnection).toHaveBeenCalledWith("rep-1");
  });

  it("keeps the connection when the refresh failure is only temporary", async () => {
    const d = deps({ loadConnection: async () => stale, refresh: async () => { throw new Error("network"); } });
    expect(await runAsHost("rep-1", d, vi.fn(), company())).toMatchObject({ host: "company", reason: "refresh_failed" });
    expect(d.dropConnection).not.toHaveBeenCalled();
  });

  it("falls back to the company Zoom on any Zoom error, so a booking never fails", async () => {
    const r = await runAsHost("rep-1", deps(), async () => { throw new ZoomApiError(429, "rate limited"); }, company());
    expect(r).toMatchObject({ value: "company-meeting", host: "company", reason: "own_zoom_call_failed" });
  });

  it("retries once with a refreshed token when Zoom rejects the token, then falls back", async () => {
    const d = deps();
    const seen: string[] = [];
    const ok = await runAsHost("rep-1", d, async (t) => { seen.push(t); if (t === "user-token") throw new ZoomApiError(401, "expired"); return "made"; }, company());
    expect(seen).toEqual(["user-token", "new-token"]);
    expect(ok).toMatchObject({ value: "made", host: "user" });

    const d2 = deps();
    const bad = await runAsHost("rep-1", d2, async () => { throw new ZoomApiError(401, "expired"); }, company());
    expect(d2.refresh).toHaveBeenCalledTimes(1);
    expect(bad).toMatchObject({ value: "company-meeting", host: "company" });
  });

  it("falls back when the connection can't even be looked up", async () => {
    const r = await runAsHost("rep-1", deps({ loadConnection: async () => { throw new Error("db down"); } }), vi.fn(), company());
    expect(r).toMatchObject({ host: "company", reason: "lookup_failed" });
  });

  it("still fails when the company Zoom itself fails (unchanged behaviour)", async () => {
    await expect(runAsHost("rep-1", deps({ loadConnection: async () => null }), vi.fn(), async () => { throw new Error("company down"); }))
      .rejects.toThrow("company down");
  });

  it("treats a token as expired one minute early", () => {
    expect(tokenExpired(new Date(NOW + 30_000).toISOString(), NOW)).toBe(true);
    expect(tokenExpired(new Date(NOW + 120_000).toISOString(), NOW)).toBe(false);
    expect(tokenExpired("not a date", NOW)).toBe(true);
  });
});

describe("the signed link used to connect Zoom", () => {
  const secret = "s".repeat(64);
  const state = { u: "rep-1", r: "https://newlight-app.com/employee/profile", n: "nonce", exp: NOW + 600_000 };

  it("round-trips for the same user", async () => {
    expect(await verifyState(await signState(state, secret), secret, NOW)).toEqual(state);
  });

  it("is rejected once it has expired", async () => {
    expect(await verifyState(await signState(state, secret), secret, NOW + 600_001)).toBeNull();
  });

  it("is rejected when anyone changes the user id or signs with another key", async () => {
    const token = await signState(state, secret);
    const forged = btoa(JSON.stringify({ ...state, u: "someone-else" })).replace(/=+$/, "") + "." + token.split(".")[1];
    expect(await verifyState(forged, secret, NOW)).toBeNull();
    expect(await verifyState(token, "other-secret", NOW)).toBeNull();
    expect(await verifyState("garbage", secret, NOW)).toBeNull();
    expect(await verifyState(token, "", NOW)).toBeNull();
  });
});

describe("where the browser goes after Zoom", () => {
  const hosts = ["newlight-app.com", "www.newlight-app.com"];
  const fb = "https://newlight-app.com/employee/profile";
  const pid = "96ff665d-d849-49da-a122-9a12a10d83d9";

  it("goes back to the page the salesman started from, without extras", () => {
    expect(safeReturnUrl("https://newlight-app.com/employee/generic?zoom=error#x", hosts, fb, pid)).toBe("https://newlight-app.com/employee/generic");
    expect(safeReturnUrl(`https://id-preview--${pid}.lovable.app/employee/profile`, hosts, fb, pid)).toBe(`https://id-preview--${pid}.lovable.app/employee/profile`);
  });

  it("never sends the browser to another site", () => {
    expect(safeReturnUrl("https://evil.example/employee/profile", hosts, fb, pid)).toBe(fb);
    expect(safeReturnUrl("https://newlight-app.com.evil.example/x", hosts, fb, pid)).toBe(fb);
    expect(safeReturnUrl("https://other-project.lovable.app/x", hosts, fb, pid)).toBe(fb);
    expect(safeReturnUrl("javascript:alert(1)", hosts, fb, pid)).toBe(fb);
    expect(safeReturnUrl("http://newlight-app.com/x", hosts, fb, pid)).toBe(fb);
    expect(safeReturnUrl(undefined, hosts, fb, pid)).toBe(fb);
  });
});

describe("recording events from either Zoom app", () => {
  const body = JSON.stringify({ event: "recording.completed" });
  const ts = "1765411200";
  const sign = async (secret: string) => `v0=${await hmacHex(secret, `v0:${ts}:${body}`)}`;

  it("accepts an event signed with the company app's secret or the salesman app's secret", async () => {
    expect(await matchWebhookSecret(["company", "general"], ts, body, await sign("company"))).toBe("company");
    expect(await matchWebhookSecret(["company", "general"], ts, body, await sign("general"))).toBe("general");
    expect(await matchWebhookSecret(["company", undefined], ts, body, await sign("company"))).toBe("company");
  });

  it("rejects anything else", async () => {
    expect(await matchWebhookSecret(["company", "general"], ts, body, await sign("attacker"))).toBeNull();
    expect(await matchWebhookSecret(["company", "general"], ts, body + " ", await sign("company"))).toBeNull();
    expect(await matchWebhookSecret(["company", "general"], ts, body, "")).toBeNull();
    expect(await matchWebhookSecret([], ts, body, await sign("company"))).toBeNull();
  });
});
