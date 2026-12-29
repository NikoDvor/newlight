// Practice prospect (Dec 26 2026, Niko · Dialer Wave 3). Signed-in firm team members only, and only when the firm
// turned it on in Form 4 (dialer_settings.practice_bot). Actions:
//   { action: "turn",  client_id, scenario, turns }            → the AI prospect's next line
//   { action: "score", client_id, scenario, turns, audio?, duration_sec? } → score + tip, saved to firm_practice_sessions
//                                                                (audio = base64 webm, kept in the private "practice" bucket)
//   { action: "audio", client_id, session_id }                 → the round's audio, for the rep or the firm's managers
// Daily cap per rep (dialer_settings.practice_daily_cap, default 20). Rules: _shared/practiceRules.ts. Fictional people only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getCaller, hasClientAccess } from "../_shared/auth.ts";
import { aiUrl, aiKey, aiModel } from "../_shared/aiGateway.ts";
import { scenarioByKey, personaPrompt, scorePrompt, readScore, capLeft, type Turn } from "../_shared/practiceRules.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MANAGER = /owner|operations|lead|senior|manager|principal|cco|compliance/i;

async function ai(messages: unknown[], max = 300, json = false): Promise<string> {
  const r = await fetch(aiUrl(), { method: "POST", headers: { Authorization: `Bearer ${aiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: aiModel("google/gemini-2.5-flash"), messages, max_tokens: max, ...(json ? { response_format: { type: "json_object" } } : {}) }) });
  if (!r.ok) throw new Error(`AI said ${r.status}`);
  const j = await r.json();
  return String(j?.choices?.[0]?.message?.content || "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const me = await getCaller(req, sb);
  if (!me.ok) return json({ error: me.error }, me.status);
  const body = await req.json().catch(() => ({}));
  const clientId = String(body?.client_id || "");
  if (!clientId || !(await hasClientAccess(sb, me.userId, clientId))) return json({ error: "No access to this account" }, 403);
  const { data: set } = await sb.from("firm_compliance_settings").select("dialer_settings").eq("client_id", clientId).maybeSingle();
  const ds = set?.dialer_settings || {};
  if (!ds.practice_bot) return json({ error: "Practice is off for this firm (Form 4 → Dialer)" }, 409);
  const { data: member } = await sb.from("firm_team_members").select("full_name, position").eq("client_id", clientId).eq("user_id", me.userId).maybeSingle();

  if (body?.action === "audio") {
    const { data: s } = await sb.from("firm_practice_sessions").select("user_id, client_id, audio_path, is_example").eq("id", String(body?.session_id || "")).maybeSingle();
    if (!s?.audio_path || s.client_id !== clientId) return json({ error: "No audio" }, 404);
    if (s.user_id !== me.userId && !s.is_example && !MANAGER.test(String(member?.position || "")) && !me.isAdmin) return json({ error: "Not allowed" }, 403);
    const { data: f, error } = await sb.storage.from("practice").download(s.audio_path);
    if (error || !f) return json({ error: "Audio missing" }, 404);
    return new Response(f, { headers: { ...cors, "Content-Type": "audio/webm", "Cache-Control": "private, max-age=300" } });
  }

  const sc = scenarioByKey(String(body?.scenario || ""));
  if (!sc) return json({ error: "Unknown scenario" }, 400);
  const turns: Turn[] = (Array.isArray(body?.turns) ? body.turns : []).slice(-40).map((t: any) => ({ role: t?.role === "rep" ? "rep" : "prospect", text: String(t?.text || "").slice(0, 1200) }));

  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const { count } = await sb.from("firm_practice_sessions").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("user_id", me.userId).gte("created_at", start.toISOString());
  const left = capLeft(count || 0, Number(ds.practice_daily_cap) || 20);
  if (left <= 0) return json({ error: "That's today's practice limit. More tomorrow!" }, 429);

  try {
    if (body?.action === "turn") {
      const msgs = [{ role: "system", content: personaPrompt(sc) }, ...turns.map((t) => ({ role: t.role === "rep" ? "user" : "assistant", content: t.text }))];
      if (!turns.length) return json({ reply: sc.opener, left });
      return json({ reply: (await ai(msgs, 1200)).trim().slice(0, 600), left });
    }
    if (body?.action === "score") {
      if (turns.filter((t) => t.role === "rep").length < 2) return json({ error: "Say a bit more before scoring" }, 400);
      let raw = await ai([{ role: "user", content: scorePrompt(sc, turns) }], 4000, true);
      let score = readScore(raw);
      if (!score) { raw = await ai([{ role: "user", content: scorePrompt(sc, turns) + "\nReply with the JSON object only, no other text." }], 4000, true); score = readScore(raw); }
      if (!score) { console.error("practice score unreadable", raw.slice(0, 400)); return json({ error: "Couldn't score that round. Try again." }, 502); }
      const { data: row, error } = await sb.from("firm_practice_sessions").insert({
        client_id: clientId, user_id: me.userId, rep_name: member?.full_name || null, scenario: sc.key, niche: sc.niche.join(","),
        transcript: turns, score, total: score.total, tip: score.tip, duration_sec: Number(body?.duration_sec) || null,
      }).select("id").single();
      if (error) return json({ error: "Couldn't save the round" }, 500);
      const audio = typeof body?.audio === "string" ? body.audio : "";
      if (audio && audio.length < 12_000_000) {
        const bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
        const path = `${clientId}/${me.userId}/${row.id}.webm`;
        const up = await sb.storage.from("practice").upload(path, bytes, { contentType: "audio/webm", upsert: true });
        if (!up.error) await sb.from("firm_practice_sessions").update({ audio_path: path }).eq("id", row.id);
      }
      return json({ id: row.id, score, left: left - 1 });
    }
  } catch (e) { return json({ error: (e as Error).message || "Practice failed" }, 502); }
  return json({ error: "Unknown action" }, 400);
});
