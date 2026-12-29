// In-app calling (Dec 23 2026, Niko): Twilio Voice access tokens and TwiML, built by hand (no Twilio SDK in Deno).
// Pure except crypto.subtle — tested in src/test/voiceToken.test.ts.

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

/** Access token for the Twilio Voice JS SDK: outgoing calls through our TwiML app only, no incoming. */
export async function voiceAccessToken(o: { accountSid: string; keySid: string; keySecret: string; appSid: string; identity: string; ttlSec?: number; now?: number }): Promise<string> {
  const now = Math.floor((o.now ?? Date.now()) / 1000);
  const header = { typ: "JWT", alg: "HS256", cty: "twilio-fpa;v=1" };
  const payload = {
    jti: `${o.keySid}-${now}`, iss: o.keySid, sub: o.accountSid, iat: now, nbf: now, exp: now + (o.ttlSec ?? 3600),
    grants: { identity: o.identity, voice: { incoming: { allow: false }, outgoing: { application_sid: o.appSid } } },
  };
  const data = `${enc(header)}.${enc(payload)}`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(o.keySecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  return `${data}.${b64url(sig)}`;
}

/** +1XXXXXXXXXX from any US number text, or null. */
export function e164(s: string | null | undefined): string | null {
  const d = String(s || "").replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return null;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** TwiML that connects the salesperson's browser to the lead. A recording notice is whispered to the lead first when needed. */
export function dialTwiml(o: { to: string; from: string; record: boolean; actionUrl: string; recordingUrl: string; noticeUrl?: string | null; timeLimitSec?: number }): string {
  const rec = o.record ? ` record="record-from-answer-dual" recordingStatusCallback="${esc(o.recordingUrl)}" recordingStatusCallbackEvent="completed"` : "";
  const num = o.noticeUrl ? `<Number url="${esc(o.noticeUrl)}">${esc(o.to)}</Number>` : `<Number>${esc(o.to)}</Number>`;
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Dial callerId="${esc(o.from)}" answerOnBridge="true" timeLimit="${o.timeLimitSec ?? 7200}" action="${esc(o.actionUrl)}" method="POST"${rec}>${num}</Dial></Response>`;
}
export const sayTwiml = (text: string, hangup = true) => `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">${esc(text)}</Say>${hangup ? "<Hangup/>" : ""}</Response>`;
export const emptyTwiml = () => `<?xml version="1.0" encoding="UTF-8"?><Response/>`;
export const RECORDING_NOTICE = "This call may be recorded for quality and compliance.";
