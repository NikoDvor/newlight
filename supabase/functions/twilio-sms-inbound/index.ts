import { twilioBase, twilioAuth, twilioKeys } from "../_shared/twilioGateway.ts";
// Incoming texts to the NewLight toll-free number (Twilio webhook). A STOP reply puts the number on the permanent
// text opt-out list (nl_sms_optouts), which every sales text checks before sending.
//
// SECURITY: this endpoint is public (Twilio calls it), so it trusts nothing in the request except a message id.
// The message itself — who sent it, to which number, what it says — is read back from Twilio.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { recordOptOut } from "../_shared/sendLog.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const OUR_NUMBER = "+18555066111";
const STOP_WORDS = new Set(["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT", "REVOKE", "OPTOUT"]);
const Sid = z.string().regex(/^(SM|MM)[0-9a-f]{32}$/i);
const twiml = (status = 200) => new Response("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Response></Response>", { status, headers: { ...corsHeaders, "Content-Type": "text/xml" } });

Deno.serve(withErrorLog("twilio-sms-inbound", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return twiml(405);
  try {
    const form = new URLSearchParams(await req.text());
    const sid = Sid.safeParse(form.get("MessageSid") || form.get("SmsSid") || "");
    if (!sid.success) return new Response(JSON.stringify({ error: { MessageSid: ["A Twilio message id is required"] } }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const LOVABLE_API_KEY = twilioKeys().gatewayKey, TWILIO_API_KEY = twilioKeys().connKey;
    if (!LOVABLE_API_KEY || !TWILIO_API_KEY) { console.error("[twilio-sms-inbound] text service key missing"); return twiml(); }
    const res = await fetch(`${twilioBase()}/Messages/${sid.data}.json`, {
      headers: { ...twilioAuth(LOVABLE_API_KEY, TWILIO_API_KEY) },
    });
    if (!res.ok) { console.warn(`[twilio-sms-inbound] message ${sid.data} not found at Twilio (${res.status}) — ignored`); return twiml(); }
    const msg = await res.json();
    const word = String(msg.body || "").trim().toUpperCase().replace(/[^A-Z]/g, "");
    if (msg.direction === "inbound" && msg.to === OUR_NUMBER && STOP_WORDS.has(word)) {
      await recordOptOut(String(msg.from || ""), "stop_reply", `Replied ${word}`);
      // Dec 28 2026: every firm that texted this number puts it on its do-not-contact list (calls and email too).
      const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (url && key) await fetch(`${url}/rest/v1/rpc/firm_optout_from_stop`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_phone: String(msg.from || "") }) }).catch(() => {});
      console.log(`[twilio-sms-inbound] opt-out recorded for a number ending ${String(msg.from || "").slice(-4)}`);
    }
    return twiml();
  } catch (e) {
    console.error("[twilio-sms-inbound]", (e as Error).message);
    return twiml();
  }
}));
