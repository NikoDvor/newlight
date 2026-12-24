// In-app calling setup (Dec 23 2026, Niko) — NewLight admins only.
//   { action: "status" }                         → configured?, numbers
//   { action: "setup" }                          → creates the Twilio API key + TwiML app once (stored server-side only)
//   { action: "search", area_code }              → local numbers you could buy
//   { action: "buy", phone, client_id?, confirm: true } → buys the number (~$1.15/month) for NewLight (client_id null) or a firm
//   { action: "use_existing", phone, client_id? } → uses a number NewLight's Twilio account already owns
//   { action: "remove", id }                     → stops using a number for calling (does not release it at Twilio)
// Twilio is reached only through _shared/twilioGateway.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { requireStaff, authJson } from "../_shared/auth.ts";
import { twilioBase, twilioAuth, twilioKeys } from "../_shared/twilioGateway.ts";
import { e164 } from "../_shared/voiceToken.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const staff = await requireStaff(req, sb, { adminOnly: true });
  if (!staff.ok) return authJson(staff, cors);
  const k = twilioKeys();
  if (!k.gatewayKey || !k.connKey) return json({ error: "Twilio isn't connected" }, 500);
  const H = { ...twilioAuth(k.gatewayKey, k.connKey), "Content-Type": "application/x-www-form-urlencoded" };
  const T = (path: string, init?: RequestInit) => fetch(`${twilioBase()}${path}`, { ...init, headers: { ...H, ...(init?.headers || {}) } }).then(async (r) => ({ ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) }));
  const body = await req.json().catch(() => ({}));
  const clientId: string | null = typeof body?.client_id === "string" ? body.client_id : null;

  if (body?.action === "status") {
    const { data: c0 } = await sb.from("nl_voice_config").select("twiml_app_sid, set_at, api_key_secret").eq("id", 1).maybeSingle();
    const cfg = c0 ? { ...c0, has_key: !!c0.api_key_secret } : null;
    const { data: nums } = await sb.from("voice_numbers").select("id, phone, client_id, label, created_at").order("created_at");
    return json({ configured: !!cfg?.twiml_app_sid && !!cfg?.has_key, app: !!cfg?.twiml_app_sid, set_at: cfg?.set_at || null, numbers: nums || [] });
  }

  if (body?.action === "setup") {
    const { data: cfg } = await sb.from("nl_voice_config").select("*").eq("id", 1).maybeSingle();
    if (cfg?.twiml_app_sid && cfg?.api_key_secret) return json({ ok: true, already: true });
    const voiceUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/voice-twiml`;
    const app = await T("/Applications.json", { method: "POST", body: new URLSearchParams({ FriendlyName: "NewLight in-app calling", VoiceUrl: voiceUrl, VoiceMethod: "POST" }) });
    if (!app.ok) return json({ error: app.d?.message || `Twilio said ${app.status} creating the calling app` }, 502);
    const key = await T("/Keys.json", { method: "POST", body: new URLSearchParams({ FriendlyName: "NewLight in-app calling" }) });
    if (!key.ok || !key.d?.secret) {
      // Some Twilio connections may not create keys. Keep the app and ask for a key made in the Twilio console instead.
      await sb.from("nl_voice_config").upsert({ id: 1, account_sid: app.d.account_sid, twiml_app_sid: app.d.sid, set_by: staff.userId, set_at: new Date().toISOString() });
      return json({ ok: false, need_key: true, error: `Twilio didn't let this connection make a key (${key.d?.message || key.status}). In the Twilio console make a Standard API key and paste its SID and secret here.` }, 200);
    }
    const { error } = await sb.from("nl_voice_config").upsert({ id: 1, account_sid: app.d.account_sid, api_key_sid: key.d.sid, api_key_secret: key.d.secret, twiml_app_sid: app.d.sid, set_by: staff.userId, set_at: new Date().toISOString() });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  if (body?.action === "save_key") {
    // Fallback: an admin pastes a Standard API key from the Twilio console. Stored only in nl_voice_config (no browser access).
    const sid = String(body?.api_key_sid || "").trim(); const secret = String(body?.api_key_secret || "").trim();
    if (!/^SK[0-9a-f]{32}$/i.test(sid) || secret.length < 20) return json({ error: "That doesn't look like a Twilio API key SID (SK…) and secret" }, 400);
    const { data: cfg } = await sb.from("nl_voice_config").select("twiml_app_sid, account_sid").eq("id", 1).maybeSingle();
    if (!cfg?.twiml_app_sid) return json({ error: "Run setup first" }, 400);
    const { error } = await sb.from("nl_voice_config").update({ api_key_sid: sid, api_key_secret: secret, set_by: staff.userId, set_at: new Date().toISOString() }).eq("id", 1);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  if (body?.action === "search") {
    const ac = String(body?.area_code || "").replace(/\D/g, "").slice(0, 3);
    if (ac.length !== 3) return json({ error: "Enter a 3-digit area code" }, 400);
    const r = await T(`/AvailablePhoneNumbers/US/Local.json?AreaCode=${ac}&VoiceEnabled=true&SmsEnabled=true&PageSize=10`);
    if (!r.ok) return json({ error: r.d?.message || `Twilio said ${r.status}` }, 502);
    return json({ numbers: (r.d?.available_phone_numbers || []).map((n: any) => ({ phone: n.phone_number, locality: n.locality, region: n.region })) });
  }

  if (body?.action === "buy" || body?.action === "use_existing") {
    const phone = e164(body?.phone);
    if (!phone) return json({ error: "Pick a valid US number" }, 400);
    let sid: string | null = null;
    if (body.action === "buy") {
      if (body?.confirm !== true) return json({ error: "Confirm the monthly cost first" }, 400);
      const r = await T("/IncomingPhoneNumbers.json", { method: "POST", body: new URLSearchParams({ PhoneNumber: phone, FriendlyName: clientId ? `Firm ${clientId.slice(0, 8)} calling` : "NewLight calling" }) });
      if (!r.ok) return json({ error: r.d?.message || `Twilio said ${r.status}` }, 502);
      sid = r.d?.sid || null;
    } else {
      const r = await T(`/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(phone)}`);
      const hit = (r.d?.incoming_phone_numbers || [])[0];
      if (!hit) return json({ error: "That number isn't on NewLight's Twilio account" }, 400);
      sid = hit.sid;
    }
    const { error } = await sb.from("voice_numbers").upsert({ phone, twilio_sid: sid, client_id: clientId, label: body?.label || null, created_by: staff.userId }, { onConflict: "phone" });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, phone });
  }

  if (body?.action === "remove") {
    const { error } = await sb.from("voice_numbers").delete().eq("id", String(body?.id || ""));
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }
  return json({ error: "Unknown action" }, 400);
});
