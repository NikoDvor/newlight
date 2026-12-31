import { describe, expect, it } from "vitest";
import { newSignToken, parseAmount, sendProblems, sha256Hex, signEmail, signLink, signStatusLabel } from "@/lib/firmSign";

describe("fee agreement e-signing (Dec 31 2026)", () => {
  it("makes long URL-safe tokens and hashes them like the database", async () => {
    const t = newSignToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(signLink("https://newlight-app.com/", t)).toBe(`https://newlight-app.com/sign/${t}`);
  });
  it("says where each request stands", () => {
    const base = { status: "sent" as const, viewed_at: null, signed_at: null, paid_at: null, amount_due: 10000, due_on: "2027-01-10" };
    expect(signStatusLabel(base).label).toBe("Sent, not opened yet");
    expect(signStatusLabel({ ...base, status: "viewed", viewed_at: "x" }).label).toBe("Opened, not signed yet");
    expect(signStatusLabel({ ...base, status: "signed", signed_at: "x" }, "2027-01-05").label).toBe("Signed · waiting on the wire");
    expect(signStatusLabel({ ...base, status: "signed", signed_at: "x" }, "2027-01-11").label).toBe("Signed · wire overdue");
    expect(signStatusLabel({ ...base, status: "paid", signed_at: "x", paid_at: "y" }).label).toBe("Signed · wire received");
    expect(signStatusLabel({ ...base, amount_due: null, status: "signed", signed_at: "x" }).label).toBe("Signed");
  });
  it("checks the send form and reads amounts", () => {
    expect(sendProblems({ title: "", docPath: null, signerName: "", signerEmail: "bad", amount: "abc" })).toHaveLength(5);
    expect(sendProblems({ title: "Fee agreement", docPath: "x", signerName: "Ann Lee", signerEmail: "ann@firm.com", amount: "$10,000" })).toEqual([]);
    expect(parseAmount("$10,000.50")).toBe(10000.5);
    expect(parseAmount("")).toBeNull();
  });
  it("drafts the email in the firm's words, never NewLight's", () => {
    const m = decodeURIComponent(signEmail({ to: "ann@firm.com", signer: "Ann Lee", firm: "Squarely Financial", sender: "Michael Gardia", title: "Fee agreement", link: "https://x/sign/t", amount: 10000, due: "2027-01-10" }));
    expect(m).toContain("mailto:ann@firm.com");
    expect(m).toContain("Hi Ann,");
    expect(m).toContain("$10,000");
    expect(m).toContain("Jan 10, 2027");
    expect(m).not.toMatch(/NewLight/);
  });
});
