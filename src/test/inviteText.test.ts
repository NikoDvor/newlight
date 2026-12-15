import { describe, it, expect } from "vitest";
import { inviteSms, maskEmail } from "../../supabase/functions/_shared/inviteText";
import { suppressReason } from "../../supabase/functions/_shared/sendRules";

describe("invite text", () => {
  it("names the inviter, account and position, and never includes a link token", () => {
    const t = inviteSms({ name: "Sam Ortiz", inviter: "Niko", account: "Cedar Point Wealth", position: "Sales rep (licensed)", email: "sam@cedar.com", site: "https://newlight-app.com" });
    expect(t).toBe("Hi Sam, Niko invited you to Cedar Point Wealth's app as Sales rep (licensed). Your setup email went to sa***@cedar.com: open it to create your password, then sign in at newlight-app.com. Didn't expect this? Ignore it. Reply STOP to opt out.");
    expect(t).not.toMatch(/token|https?:\/\/\S*[?#]/);
  });
  it("masks emails", () => {
    expect(maskEmail("nikodvortcsak+firmrep@gmail.com")).toBe("ni***@gmail.com");
    expect(maskEmail("a@b.co")).toBe("a***@b.co");
    expect(maskEmail("bad")).toBe("your email");
  });
  it("is allowed to a real number", () => {
    expect(suppressReason("sms", "+18053408945", inviteSms({ email: "x@y.com" }))).toBeNull();
  });
});
