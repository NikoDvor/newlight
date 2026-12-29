import { describe, expect, it } from "vitest";
import { meetingFromAddresses, replyAddress, replyText, svixValid } from "../../supabase/functions/_shared/inboundRules";

const ID = "3f1c2b9e-1111-4222-8333-944455556666";
describe("replies saved on the record", () => {
  it("builds and reads the reply address", () => {
    expect(replyAddress(ID, "abc.resend.app")).toBe(`reply+${ID}@abc.resend.app`);
    expect(replyAddress(ID, null)).toBeNull();
    expect(meetingFromAddresses(["someone@x.com", `Cedar <REPLY+${ID.toUpperCase()}@abc.resend.app>`])).toBe(ID);
    expect(meetingFromAddresses(["reply+nope@x.com"])).toBeNull();
  });
  it("keeps only the new part of a reply", () => {
    expect(replyText("Tuesday works.\nThanks\n\nOn Mon, Dec 22, 2026 Cedar wrote:\n> Your meeting is confirmed")).toBe("Tuesday works.\nThanks");
    expect(replyText("Yes\n> quoted")).toBe("Yes");
  });
  it("checks Resend's webhook signature", async () => {
    const secret = "whsec_" + btoa("supersecretkey123");
    const body = '{"type":"email.received"}';
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("supersecretkey123"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`msg_1.1000.${body}`)));
    const sig = "v1," + btoa(String.fromCharCode(...mac));
    expect(await svixValid(secret, "msg_1", "1000", body, sig, 1100)).toBe(true);
    expect(await svixValid(secret, "msg_1", "1000", body + " ", sig, 1100)).toBe(false);
    expect(await svixValid(secret, "msg_1", "1000", body, sig, 2000)).toBe(false);
  });
});
