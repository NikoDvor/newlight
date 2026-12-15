import { describe, it, expect, vi } from "vitest";

describe("dbHealth", () => {
  it("marks the database down on 5xx/network errors and up on success, only for backend REST calls", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://x.supabase.co");
    vi.resetModules();
    const responses: (number | "throw")[] = [503, 200, "throw", 200];
    const calls: string[] = [];
    window.fetch = vi.fn(async (u: any) => { calls.push(String(u)); const r = responses.shift(); if (r === "throw") throw new TypeError("Failed to fetch"); return new Response("{}", { status: r as number }); }) as any;
    const mod = await import("@/lib/dbHealth");
    const seen: boolean[] = [];
    mod.installDbHealthWatch();
    const { renderHook, act } = await import("@testing-library/react");
    const h = renderHook(() => mod.useDbHealth());
    const step = async (url: string) => { await act(async () => { try { await window.fetch(url); } catch { /* expected */ } }); seen.push(h.result.current.down); };
    await step("https://x.supabase.co/rest/v1/clients");
    await step("https://x.supabase.co/rest/v1/clients");
    await step("https://x.supabase.co/rest/v1/rpc/f");
    await step("https://elsewhere.com/rest/v1/x");
    expect(seen).toEqual([true, false, true, true]);
    vi.unstubAllEnvs();
  });
});
