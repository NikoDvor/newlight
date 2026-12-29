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
