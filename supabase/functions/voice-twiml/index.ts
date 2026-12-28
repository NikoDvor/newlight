// In-app calling TwiML webhook (Dec 23 2026, Niko). Public: Twilio calls it, set as the Voice URL of the TwiML app
// that voice-setup creates. It trusts only a one-time ticket made by voice-call "prepare" (sha256 kept, 2-minute life,
// used once) and, for callbacks, the call's own status_key. Steps:
//   (no step)      Twilio asks what to do with the browser's call → dial the lead (or refuse)
//   step=notice    whispered to the lead when they answer, before connecting (recording notice)
//   step=done      Dial ended → status and duration
//   step=rec       recording finished → recording sid and length
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dialTwiml, sayTwiml, emptyTwiml, RECORDING_NOTICE } from "../_shared/voiceToken.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const xml = (s: string) => new Response(s, { headers: { "Content-Type": "text/xml" } });
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(withErrorLog("voice-twiml", async (req) => {
  if (req.method !== "POST") return xml(emptyTwiml());
  const url = new URL(req.url);
  const step = url.searchParams.get("step") || "";
  const form = await req.formData().catch(() => null);
  const f = (k: string) => String(form?.get(k) ?? "");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const self = `${Deno.env.get("SUPABASE_URL")}/functions/v1/voice-twiml`;

  if (step === "notice") return xml(sayTwiml(RECORDING_NOTICE, false));

  if (step === "done" || step === "rec") {
    const id = url.searchParams.get("id") || ""; const k = url.searchParams.get("k") || "";
    const { data: c } = await sb.from("voice_calls").select("id, status_key").eq("id", id).maybeSingle();
    if (!c || c.status_key !== k) return xml(emptyTwiml());
    if (step === "done") {
      const st = f("DialCallStatus") || "completed";
      await sb.from("voice_calls").update({ status: st === "answered" ? "completed" : st, duration_sec: Number(f("DialCallDuration")) || 0, ended_at: new Date().toISOString() }).eq("id", id);
    } else {
      await sb.from("voice_calls").update({ recording_sid: f("RecordingSid") || null, recording_duration: Number(f("RecordingDuration")) || null }).eq("id", id);
      // Dec 26 2026: AI call notes (call-intel decides whether the firm turned them on and the call was 30s+).
      if (Number(f("RecordingDuration")) >= 30) {
        const p = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/call-intel`, { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ call_id: id }) }).catch(() => {});
        (globalThis as any).EdgeRuntime?.waitUntil?.(p);
      }
    }
    return xml(emptyTwiml());
  }

  // First request: the browser's call, with the ticket as a custom parameter.
  const ticket = f("ticket");
  if (!/^vt_[0-9a-f]{40}$/.test(ticket)) return xml(sayTwiml("This call can't be placed."));
  const hash = await sha256(ticket);
  const { data: c } = await sb.from("voice_calls").update({ used_at: new Date().toISOString(), call_sid: f("CallSid") || null, status: "dialing" })
    .eq("ticket_hash", hash).is("used_at", null).gt("ticket_expires_at", new Date().toISOString())
    .select("id, to_number, from_number, record, consent_need, status_key").maybeSingle();
  if (!c) return xml(sayTwiml("This call has expired. Please try again from the Dialer."));
  const q = `id=${c.id}&k=${c.status_key}`;
  return xml(dialTwiml({
    to: c.to_number, from: c.from_number, record: c.record,
    actionUrl: `${self}?step=done&${q}`, recordingUrl: `${self}?step=rec&${q}`,
    noticeUrl: c.record ? `${self}?step=notice` : null,
  }));
}));
