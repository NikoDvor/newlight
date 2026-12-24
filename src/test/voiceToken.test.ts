import { describe, it, expect } from "vitest";
import { voiceAccessToken, e164, dialTwiml, sayTwiml } from "../../supabase/functions/_shared/voiceToken";

const dec = (s: string) => JSON.parse(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());

describe("voice token and TwiML", () => {
  it("builds a Twilio access token with an outgoing-only voice grant", async () => {
    const t = await voiceAccessToken({ accountSid: "AC1", keySid: "SK1", keySecret: "secret", appSid: "AP1", identity: "u-1", now: 1_700_000_000_000 });
    const [h, p, sig] = t.split(".");
    expect(dec(h)).toEqual({ typ: "JWT", alg: "HS256", cty: "twilio-fpa;v=1" });
    const pl = dec(p);
    expect(pl.iss).toBe("SK1");
    expect(pl.sub).toBe("AC1");
    expect(pl.exp - pl.iat).toBe(3600);
    expect(pl.grants).toEqual({ identity: "u-1", voice: { incoming: { allow: false }, outgoing: { application_sid: "AP1" } } });
    expect(sig.length).toBeGreaterThan(20);
  });
  it("normalizes US numbers", () => {
    expect(e164("(512) 555-0100")).toBe("+15125550100");
    expect(e164("1-512-555-0100")).toBe("+15125550100");
    expect(e164("555-0100")).toBeNull();
  });
  it("writes dial TwiML with recording and a whispered notice", () => {
    const x = dialTwiml({ to: "+15125550100", from: "+18555066111", record: true, actionUrl: "https://a/x?step=done&id=1", recordingUrl: "https://a/x?step=rec", noticeUrl: "https://a/x?step=notice" });
    expect(x).toContain('callerId="+18555066111"');
    expect(x).toContain('record="record-from-answer-dual"');
    expect(x).toContain('<Number url="https://a/x?step=notice">+15125550100</Number>');
    expect(x).toContain("step=done&amp;id=1");
    expect(dialTwiml({ to: "+1", from: "+2", record: false, actionUrl: "a", recordingUrl: "b" })).not.toContain("record=");
    expect(sayTwiml("No <call>")).toContain("No &lt;call&gt;");
  });
});
