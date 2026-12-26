// AI call notes (Dec 26 2026, Niko · Dialer Wave 3). Called only by voice-twiml (service role) when a firm call's
// recording is ready. Runs only when the firm turned on dialer_settings.ai_recordings and the call lasted 30s+.
// Sends the recording to the AI (aiGateway), then: a timeline note on the lead (lead_notes ai_call, one per call),
// front-desk names and money mentioned onto the lead, objections for the library, and "asked not to be called" →
// the firm's Do Not Call list. Rules: _shared/callIntelRules.ts. Facts only from the call.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { aiUrl, aiKey, aiModel } from "../_shared/aiGateway.ts";
import { twilioBase, twilioAuth, twilioKeys } from "../_shared/twilioGateway.ts";
import { INTEL_PROMPT, readIntel, intelNote, worthProcessing } from "../_shared/callIntelRules.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const b64 = (buf: ArrayBuffer) => { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

Deno.serve(async (req) => {
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if ((req.headers.get("authorization") || "") !== `Bearer ${service}`) return json({ error: "Unauthorized" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, service);
  const { call_id } = await req.json().catch(() => ({}));
  const { data: c } = await sb.from("voice_calls").select("id, client_id, lead_id, user_id, recording_sid, recording_duration, duration_sec").eq("id", String(call_id || "")).maybeSingle();
  if (!c?.client_id || !c.lead_id || !c.recording_sid) return json({ skipped: "not a firm call with a recording" });
  if (!worthProcessing(c.recording_duration ?? c.duration_sec)) return json({ skipped: "under 30 seconds" });
  const { data: set } = await sb.from("firm_compliance_settings").select("dialer_settings").eq("client_id", c.client_id).maybeSingle();
  if (!set?.dialer_settings?.ai_recordings) return json({ skipped: "AI call notes are off for this firm" });
  const { data: done } = await sb.from("lead_notes").select("id").eq("source", "ai_call").eq("external_id", `call:${c.id}`).maybeSingle();
  if (done) return json({ skipped: "already done" });

  const k = twilioKeys();
  const rec = await fetch(`${twilioBase()}/Recordings/${encodeURIComponent(c.recording_sid)}.mp3`, { headers: twilioAuth(k.gatewayKey, k.connKey) });
  if (!rec.ok) return json({ error: `Twilio said ${rec.status}` }, 502);
  const audio = b64(await rec.arrayBuffer());
  const r = await fetch(aiUrl(), { method: "POST", headers: { Authorization: `Bearer ${aiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: aiModel("google/gemini-2.5-flash"), max_tokens: 16000, response_format: { type: "json_object" }, messages: [{ role: "user", content: [{ type: "text", text: INTEL_PROMPT }, { type: "input_audio", input_audio: { data: audio, format: "mp3" } }] }] }) });
  if (!r.ok) return json({ error: `AI said ${r.status}` }, 502);
  const intel = readIntel(String((await r.json())?.choices?.[0]?.message?.content || ""));
  if (!intel) return json({ error: "Couldn't read the AI answer" }, 502);

  await sb.from("lead_notes").insert({ client_id: c.client_id, lead_id: c.lead_id, source: "ai_call", category: "call", body: intelNote(intel), author_name: "AI call notes", external_id: `call:${c.id}`, occurred_at: new Date().toISOString() });
  const { data: lead } = await sb.from("firm_nl_bdr_leads").select("intake, phone, owner_direct_phone, front_desk_phone").eq("id", c.lead_id).maybeSingle();
  const intake = { ...(lead?.intake || {}) };
  if (intel.gatekeeper) intake.gatekeeper = { ...(intake.gatekeeper || {}), ...Object.fromEntries(Object.entries(intel.gatekeeper).filter(([, v]) => v)), updated_at: new Date().toISOString() };
  if (intel.money.length) intake.money_mentioned = [...intel.money.map((m) => ({ ...m, at: new Date().toISOString(), call_id: c.id })), ...(intake.money_mentioned || [])].slice(0, 10);
  if (intel.objections.length) intake.ai_objections = [...intel.objections.map((o) => ({ ...o, call_id: c.id, user_id: c.user_id })), ...(intake.ai_objections || [])].slice(0, 20);
  intake.ai_last_call = { summary: intel.summary, next_step: intel.next_step, outcome: intel.outcome, call_id: c.id, at: new Date().toISOString() };
  if (intel.opted_out) {
    intake.opted_out_at = new Date().toISOString();
    const phones = [lead?.phone, lead?.owner_direct_phone, lead?.front_desk_phone].map((p) => String(p || "").replace(/\D/g, "").slice(-10)).filter((p) => p.length === 10);
    for (const p of [...new Set(phones)]) await sb.from("firm_dnc").insert({ client_id: c.client_id, phone_normalized: p, reason: "Asked not to be called (heard by AI call notes)", added_by: c.user_id });
  }
  await sb.from("firm_nl_bdr_leads").update({ intake }).eq("id", c.lead_id);
  return json({ ok: true, outcome: intel.outcome, money: intel.money.length, opted_out: intel.opted_out });
});
