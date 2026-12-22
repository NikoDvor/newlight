// Dec 22 2026: one place that decides how texts reach Twilio, so the app can leave Lovable.
// - TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN set → straight to api.twilio.com with Basic auth.
// - Otherwise → Lovable's Twilio connector gateway with LOVABLE_API_KEY + TWILIO_API_KEY (how it works today).
const GATEWAY = "https://connector-gateway.lovable.dev/twilio";

function direct(): { sid: string; token: string } | null {
  const sid = (Deno.env.get("TWILIO_ACCOUNT_SID") || "").trim();
  const token = (Deno.env.get("TWILIO_AUTH_TOKEN") || "").trim();
  return sid && token ? { sid, token } : null;
}

/** Base URL; callers append "/Messages.json", "/IncomingPhoneNumbers.json", etc. */
export function twilioBase(): string {
  const d = direct();
  return d ? `https://api.twilio.com/2010-04-01/Accounts/${d.sid}` : GATEWAY;
}

/** The two keys the old code checked. In direct mode both are a non-empty marker so existing "key missing" checks pass. */
export function twilioKeys(): { gatewayKey: string; connKey: string } {
  if (direct()) return { gatewayKey: "direct", connKey: "direct" };
  return { gatewayKey: Deno.env.get("LOVABLE_API_KEY") || "", connKey: Deno.env.get("TWILIO_API_KEY") || "" };
}

/** Auth headers for a Twilio call (spread into the headers object). */
export function twilioAuth(gatewayKey?: string, connKey?: string): Record<string, string> {
  const d = direct();
  if (d) return { Authorization: `Basic ${btoa(`${d.sid}:${d.token}`)}` };
  return { Authorization: `Bearer ${gatewayKey || ""}`, "X-Connection-Api-Key": connKey || "" };
}
