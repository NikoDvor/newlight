import { describe, expect, it } from "vitest";
import { brandHtml, brandText, brandedHtmlFromText } from "../../supabase/functions/_shared/emailBrand";

const b = { name: "Cedar Wealth", logo: "https://x.com/l.png", color: "#0a7d4f" };
describe("white-label emails", () => {
  it("replaces every NewLight mention in text", () => {
    expect(brandText("Reset your NewLight password", b)).toBe("Reset your Cedar Wealth password");
    expect(brandText("123456 is your sign-in code for Cedar Wealth on NewLight.", b)).toBe("123456 is your sign-in code for Cedar Wealth.");
    expect(brandText("added you to the NewLight Command Center as Owner", b)).toBe("added you to Cedar Wealth's app as Owner");
    expect(brandText("NewLight", null)).toBe("NewLight");
  });
  it("puts the firm's logo and color on the auth email", () => {
    const html = '<p style="font-size:22px">NewLight</p><a style="background-color:#4fb0f5;color:#060b18;padding:1px" href="u">Set password</a><p>NewLight Marketing · newlight-app.com</p>';
    const out = brandHtml(html, b);
    expect(out).toContain('<img src="https://x.com/l.png"');
    expect(out).toContain("background-color:#0a7d4f");
    expect(out).not.toMatch(/newlight/i);
  });
  it("wraps plain text in a branded email", () => {
    const out = brandedHtmlFromText("Hi <Sam>\nJoin: https://zoom.us/j/1", b);
    expect(out).toContain("&lt;Sam&gt;");
    expect(out).toContain('href="https://zoom.us/j/1"');
    expect(out).not.toMatch(/newlight/i);
  });
});

import { firmProspectInvite } from "../../supabase/functions/_shared/meetingIcs";
describe("firm prospect invite", () => {
  it("is organized by the rep under the firm's name", () => {
    const a = firmProspectInvite({ eventId: "e1", step: "confirm", startsAt: "2027-01-05T17:00:00Z", firm: "Cedar Wealth", repName: "Ann Lee", repEmail: "ann@cedar.com", prospectEmail: "p@x.com", joinUrl: "https://zoom.us/j/1" })!;
    const ics = new TextDecoder().decode(Uint8Array.from(atob(a.content), (c) => c.charCodeAt(0))).replace(/\r\n /g, "");
    expect(ics).toContain("ORGANIZER;CN=Ann Lee · Cedar Wealth:mailto:ann@cedar.com");
    expect(ics).not.toMatch(/newlight/i);
    expect(firmProspectInvite({ eventId: "e1", step: "24h", startsAt: "2027-01-05T17:00:00Z", firm: "C", repEmail: "a@b.c", prospectEmail: "p@x.com" })).toBeNull();
  });
});

import { firmInviteEmail, invitePositionName, textOn } from "../../supabase/functions/_shared/emailBrand";
describe("firm invite email (Dec 29 2026)", () => {
  const brand = { name: "Squarely Financial", logo: null, color: "#212B45" };
  const base = { brand, confirmationUrl: "https://x.supabase.co/auth/v1/verify?token=abc&type=invite", invitedAt: "Dec 30, 9:00 AM PT", signInUrl: "https://newlight-app.com/login/squarely-financial" };
  it("names positions the way the app shows them", () => {
    expect(invitePositionName("Agency owner / principal")).toBe("Owner");
    expect(invitePositionName("Compliance / supervising principal")).toBe("Compliance");
    expect(invitePositionName("Business development (sales rep)")).toBe("Recruiter");
    expect(invitePositionName("Writing agent (producer)")).toBe("Agent");
    expect(invitePositionName("")).toBe("Team member");
  });
  it("button text contrasts with the firm color", () => {
    expect(textOn("#212B45")).toBe("#ffffff");
    expect(textOn("#F8F8F8")).toBe("#111827");
  });
  it("owner invite: first name, no NewLight, no staff name, link fallback and sign-in page", () => {
    const e = firmInviteEmail({ ...base, fullName: "Michael Gardia", roleLabel: "Agency owner / principal", role: "client_owner" });
    expect(e.subject).toBe("Michael, your Squarely Financial app is ready");
    expect(e.html).not.toMatch(/NewLight/);
    expect(e.html).toContain("color:#ffffff;text-decoration:none");
    expect(e.html).toContain("squarely-financial");
    expect(e.html).toContain("token=abc&amp;type=invite");
    expect(e.text).toContain("Set your password: https://x.supabase.co/auth/v1/verify?token=abc&type=invite");
  });
  it("team invite names the position", () => {
    const e = firmInviteEmail({ ...base, fullName: "Ann Lee (temp)", roleLabel: "Business development (sales rep)", role: "client_team" });
    expect(e.subject).toBe("You're invited to Squarely Financial");
    expect(e.html).toContain("as Recruiter");
    expect(e.html).toContain("Welcome to Squarely Financial, Ann");
  });
  it("escapes the firm name", () => {
    expect(firmInviteEmail({ ...base, brand: { name: "A<b>", color: "#000" } }).html).not.toContain("A<b>");
  });
});
