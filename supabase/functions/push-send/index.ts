// Phone push notifications (Dec 28 2026, Niko · Day 4).
//   { action: "key" }  signed-in → the app's public push key (made once, kept in nl_push_config).
//   { action: "subscribe" | "unsubscribe" } signed-in → save / remove this device for the caller.
//   { action: "test" } signed-in → a test push to the caller's own devices.
//   { action: "send", notification_id } (x-cron-secret, from the notifications trigger) → push it to its people.
// Encryption and signing: _shared/webPush.ts (tested). Dead subscriptions (404/410) are removed.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { newVapidKeys, vapidAuth, encryptPayload, pushBody } from "../_shared/webPush.ts";
import { getCaller, cronAuthorized } from "../_shared/auth.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function keys(sb: any): Promise<{ public_key: string; private_jwk: JsonWebKey }> {
  const { data } = await sb.from("nl_push_config").select("public_key, private_jwk").eq("id", 1).maybeSingle();
  if (data) return data;
  const k = await newVapidKeys();
  await sb.from("nl_push_config").upsert({ id: 1, public_key: k.publicKey, private_jwk: k.privateJwk }, { onConflict: "id", ignoreDuplicates: true });
  const { data: again } = await sb.from("nl_push_config").select("public_key, private_jwk").eq("id", 1).single();
  return again;
}

async function pushOne(sb: any, k: { public_key: string; private_jwk: JsonWebKey }, s: { endpoint: string; p256dh: string; auth: string }, body: string) {
  try {
    const res = await fetch(s.endpoint, {
      method: "POST",
      headers: { Authorization: await vapidAuth(s.endpoint, k.public_key, k.private_jwk), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
      body: (await encryptPayload(body, s.p256dh, s.auth)) as BodyInit,
    });
    if (res.status === 404 || res.status === 410) await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    else if (res.ok) await sb.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq("endpoint", s.endpoint);
    else await sb.rpc("push_subscription_failed", { p_endpoint: s.endpoint }).then(() => {}, () => {});
    return res.ok;
  } catch { return false; }
}

Deno.serve(withErrorLog("push-send", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({}));
  if (body?.action === "send") {
    if (!(await cronAuthorized(req, sb))) return json({ error: "Not allowed" }, 401);
    if (!/^[0-9a-f-]{36}$/i.test(String(body.notification_id || ""))) return json({ error: "notification_id" }, 400);
    const { data: rows, error } = await sb.rpc("push_targets", { p_notification: body.notification_id });
    if (error) throw new Error(`push_targets: ${error.message}`);
    if (!rows?.length) return json({ ok: true, sent: 0 });
    const k = await keys(sb);
    let sent = 0;
    for (const r of rows) if (await pushOne(sb, k, r, pushBody({ title: r.title, message: r.message, url: r.url, id: body.notification_id }))) sent++;
    return json({ ok: true, sent });
  }
  const caller = await getCaller(req, sb);
  if (!caller.ok) return json({ error: "Sign in first" }, 401);
  const k = await keys(sb);
  if (body?.action === "key") return json({ publicKey: k.public_key });
  if (body?.action === "subscribe") {
    const ep = String(body.endpoint || "");
    if (!/^https:\/\/[^/\s]+\//.test(ep) || ep.length > 1000 || !/^[\w-]{80,100}$/.test(String(body.p256dh || "")) || !/^[\w-]{16,40}$/.test(String(body.auth || ""))) return json({ error: "Bad subscription" }, 400);
    const { error } = await sb.from("push_subscriptions").upsert({ user_id: caller.userId, endpoint: ep, p256dh: body.p256dh, auth: body.auth, user_agent: String(body.user_agent || "").slice(0, 200), failures: 0 }, { onConflict: "endpoint" });
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }
  if (body?.action === "unsubscribe") {
    await sb.from("push_subscriptions").delete().eq("endpoint", String(body.endpoint || "")).eq("user_id", caller.userId);
    return json({ ok: true });
  }
  if (body?.action === "test") {
    const { data: subs } = await sb.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", caller.userId);
    let sent = 0;
    for (const s of subs || []) if (await pushOne(sb, k, s, pushBody({ title: "Alerts are on", message: "You'll get a notification here when something needs you.", url: "/" }))) sent++;
    return json({ ok: sent > 0, sent });
  }
  return json({ error: "Unknown action" }, 400);
}));
