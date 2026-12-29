import { describe, it, expect } from "vitest";
import { unsubSig, sameSig, unsubLink, unsubFooter } from "../../supabase/functions/_shared/unsubscribe";
import { isProspectSend } from "../../supabase/functions/_shared/sendRules";

const C = "d0000000-0000-4000-8001-000000000002";
describe("firm unsubscribe links (Dec 28 2026)", () => {
  it("signs firm + address, case-insensitive on the address, different per firm", async () => {
    const a = await unsubSig("k", C, "Pat@Example.com");
    expect(a).toBe(await unsubSig("k", C, "pat@example.com"));
    expect(a).not.toBe(await unsubSig("k", "d0000000-0000-4000-8001-000000000003", "pat@example.com"));
    expect(a).not.toBe(await unsubSig("other", C, "pat@example.com"));
    expect(sameSig(a, a)).toBe(true);
    expect(sameSig(a, a.slice(0, -1) + "x")).toBe(false);
  });
  it("builds the link and footer only for a real firm and address", async () => {
    const l = await unsubLink("https://x.supabase.co/", C, "pat@example.com", "k");
    expect(l).toMatch(/^https:\/\/x\.supabase\.co\/functions\/v1\/firm-unsubscribe\?c=/);
    expect(await unsubLink("https://x", "nope", "pat@example.com", "k")).toBeNull();
    expect(unsubFooter(l!).text).toContain(l!);
  });
  it("only firm messages to prospects are opt-out checked", () => {
    expect(isProspectSend("firm-meeting-confirm", { client_id: C })).toBe(true);
    expect(isProspectSend("firm-two-step", { client_id: C })).toBe(false);
    expect(isProspectSend("firm-meeting-confirm", {})).toBe(false);
    expect(isProspectSend("meeting-booked", { client_id: C })).toBe(false);
  });
});
