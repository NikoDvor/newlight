// AI call notes (Dec 26 2026, Niko · Dialer Wave 3). Called only by voice-twiml (service role) when a firm call's
// recording is ready. Runs only when the firm turned on dialer_settings.ai_recordings and the call lasted 30s+.
// Path: Twilio mp3 → speech-to-text (aiGateway transcription, the supported route) → AI reads the transcript and returns
// the notes JSON. If transcription fails, the audio is sent to the chat model directly (input_audio) as a fallback.
// Then: a timeline note on the lead (lead_notes ai_call, one per call), front-desk names and money mentioned onto the
// lead, objections for the library, and "asked not to be called" → the firm's Do Not Call list.
// { probe_audio } (admins only): runs both paths on a sample recording and saves nothing — to check the AI service.
// Rules: _shared/callIntelRules.ts. Facts only from the call.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { aiUrl, aiKey, aiModel, aiTranscribeUrl, aiTranscribeModel } from "../_shared/aiGateway.ts";
import { twilioBase, twilioAuth, twilioKeys } from "../_shared/twilioGateway.ts";
import { getCaller } from "../_shared/auth.ts";
import { INTEL_PROMPT, intelPromptFromTranscript, readIntel, intelNote, worthProcessing, type CallIntel } from "../_shared/callIntelRules.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

async function transcribe(mp3: Uint8Array): Promise<{ text?: string; error?: string }> {
  const fd = new FormData();
  fd.append("file", new Blob([mp3 as BlobPart], { type: "audio/mpeg" }), "call.mp3");
  fd.append("model", aiTranscribeModel());
  fd.append("response_format", "json");
  const r = await fetch(aiTranscribeUrl(), { method: "POST", headers: { Authorization: `Bearer ${aiKey()}` }, body: fd }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }) as any);
  const body = await r.text();
  if (!r.ok) return { error: `transcription ${r.status}: ${body.slice(0, 200)}` };
  try { const j = JSON.parse(body); return j.text ? { text: String(j.text) } : { error: "transcription returned no text" }; } catch { return body.trim() ? { text: body.trim() } : { error: "transcription unreadable" }; }
}
async function chat(content: unknown): Promise<{ raw?: string; error?: string }> {
  const r = await fetch(aiUrl(), { method: "POST", headers: { Authorization: `Bearer ${aiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: aiModel("google/gemini-2.5-flash"), max_tokens: 16000, response_format: { type: "json_object" }, messages: [{ role: "user", content }] }) });
  const body = await r.text();
  if (!r.ok) return { error: `chat ${r.status}: ${body.slice(0, 200)}` };
  try { return { raw: String(JSON.parse(body)?.choices?.[0]?.message?.content || "") }; } catch { return { error: "chat unreadable" }; }
}
/** Transcribe-then-read first; audio-to-chat as the fallback. */
async function analyse(mp3: Uint8Array): Promise<{ intel: CallIntel | null; path: string; errors: string[] }> {
  const errors: string[] = [];
  const t = await transcribe(mp3);
  if (t.text) {
    const c = await chat(intelPromptFromTranscript(t.text));
    const intel = c.raw ? readIntel(c.raw) : null;
    if (intel) return { intel: { ...intel, transcript: intel.transcript || t.text }, path: "transcribe", errors };
    errors.push(c.error || "notes unreadable after transcription");
  } else errors.push(t.error || "transcription failed");
  const c = await chat([{ type: "text", text: INTEL_PROMPT }, { type: "input_audio", input_audio: { data: b64(mp3), format: "mp3" } }]);
  const intel = c.raw ? readIntel(c.raw) : null;
  if (!intel) errors.push(c.error || "audio notes unreadable");
  return { intel, path: intel ? "audio" : "none", errors };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, service);
  const body = await req.json().catch(() => ({}));

  if (body?.probe_audio) {
    const me = await getCaller(req, sb);
    if (!me.ok || !me.isAdmin) return json({ error: "Admins only" }, 403);
    const mp3 = Uint8Array.from(atob(String(body.probe_audio)), (c) => c.charCodeAt(0));
    const t = await transcribe(mp3);
    const a = await analyse(mp3);
    return json({ transcription: t, path: a.path, errors: a.errors, notes: a.intel ? intelNote(a.intel) : null, intel: a.intel });
  }

  if ((req.headers.get("authorization") || "") !== `Bearer ${service}`) return json({ error: "Unauthorized" }, 401);
  const { data: c } = await sb.from("voice_calls").select("id, client_id, lead_id, user_id, recording_sid, recording_duration, duration_sec").eq("id", String(body?.call_id || "")).maybeSingle();
  if (!c?.client_id || !c.lead_id || !c.recording_sid) return json({ skipped: "not a firm call with a recording" });
  if (!worthProcessing(c.recording_duration ?? c.duration_sec)) return json({ skipped: "under 30 seconds" });
  const { data: set } = await sb.from("firm_compliance_settings").select("dialer_settings").eq("client_id", c.client_id).maybeSingle();
  if (!set?.dialer_settings?.ai_recordings) return json({ skipped: "AI call notes are off for this firm" });
  const { data: done } = await sb.from("lead_notes").select("id").eq("source", "ai_call").eq("external_id", `call:${c.id}`).maybeSingle();
  if (done) return json({ skipped: "already done" });

  const k = twilioKeys();
  const rec = await fetch(`${twilioBase()}/Recordings/${encodeURIComponent(c.recording_sid)}.mp3`, { headers: twilioAuth(k.gatewayKey, k.connKey) });
  if (!rec.ok) return json({ error: `Twilio said ${rec.status}` }, 502);
  const { intel, path, errors } = await analyse(new Uint8Array(await rec.arrayBuffer()));
  if (!intel) { console.error("call-intel failed", c.id, errors); return json({ error: "Couldn't make call notes", errors }, 502); }

  await sb.from("lead_notes").insert({ client_id: c.client_id, lead_id: c.lead_id, source: "ai_call", category: "call", body: intelNote(intel), author_name: "AI call notes", external_id: `call:${c.id}`, occurred_at: new Date().toISOString() });
  const { data: lead } = await sb.from("firm_nl_bdr_leads").select("intake, phone, owner_direct_phone, front_desk_phone").eq("id", c.lead_id).maybeSingle();
  const intake = { ...(lead?.intake || {}) };
  const now = new Date().toISOString();
  if (intel.gatekeeper) intake.gatekeeper = { ...(intake.gatekeeper || {}), ...Object.fromEntries(Object.entries(intel.gatekeeper).filter(([, v]) => v)), updated_at: now };
  if (intel.money.length) intake.money_mentioned = [...intel.money.map((m) => ({ ...m, at: now, call_id: c.id })), ...(intake.money_mentioned || [])].slice(0, 10);
  if (intel.objections.length) intake.ai_objections = [...intel.objections.map((o) => ({ ...o, call_id: c.id, user_id: c.user_id })), ...(intake.ai_objections || [])].slice(0, 20);
  intake.ai_last_call = { summary: intel.summary, next_step: intel.next_step, outcome: intel.outcome, call_id: c.id, at: now, via: path };
  if (intel.opted_out) {
    intake.opted_out_at = now;
    const phones = [lead?.phone, lead?.owner_direct_phone, lead?.front_desk_phone].map((p) => String(p || "").replace(/\D/g, "").slice(-10)).filter((p) => p.length === 10);
    for (const p of [...new Set(phones)]) await sb.from("firm_dnc").insert({ client_id: c.client_id, phone_normalized: p, reason: "Asked not to be called (heard by AI call notes)", added_by: c.user_id });
  }
  await sb.from("firm_nl_bdr_leads").update({ intake }).eq("id", c.lead_id);
  return json({ ok: true, path, outcome: intel.outcome, money: intel.money.length, opted_out: intel.opted_out });
});
