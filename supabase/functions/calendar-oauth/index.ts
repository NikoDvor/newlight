// Connect Calendar sign-in (Dec 28 2026, Niko).
//   POST { action: "start", provider, return_to } (signed in) → { url } to send the browser to Google / Microsoft.
//   POST { action: "status" } (signed in) → which providers are set up on our side.
//   GET  ?code&state (the provider sends the person back here) → tokens saved, first sync, back to the app.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { authUrl, tokenBody, idTokenEmail, safeReturn, TOKEN_URL, PROVIDERS, type Provider } from "../_shared/calendarOAuth.ts";
import { creds, configured, REDIRECT, syncConnection } from "../_shared/calendarSync.ts";
import { getCaller } from "../_shared/auth.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sha = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const APP = Deno.env.get("APP_URL") || "https://newlight-app.com";

Deno.serve(withErrorLog("calendar-oauth", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  if (req.method === "GET") {
    const u = new URL(req.url);
    const state = u.searchParams.get("state") || "", code = u.searchParams.get("code") || "";
    const back = (path: string, msg: string) => Response.redirect(`${APP}${path}${path.includes("?") ? "&" : "?"}calendar=${encodeURIComponent(msg)}`, 302);
    const { data: st } = await sb.from("calendar_oauth_states").select("*").eq("state_hash", await sha(state)).maybeSingle();
    if (!st || Date.now() - Date.parse(st.created_at) > 15 * 60_000) return back("/", "expired");
    await sb.from("calendar_oauth_states").delete().eq("state_hash", st.state_hash);
    const ret = safeReturn(st.return_to);
    if (!code) return back(ret, "cancelled");
    const p = st.provider as Provider; const k = creds(p);
    if (!k) return back(ret, "not-set-up");
    const res = await fetch(TOKEN_URL[p], { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: tokenBody(p, { ...k, redirectUri: REDIRECT, code }) });
    const t = await res.json().catch(() => ({}));
    if (!res.ok || !t.refresh_token) return back(ret, "failed");
    const row = { user_id: st.user_id, provider: p, account_email: idTokenEmail(t.id_token), refresh_token: t.refresh_token, access_token: t.access_token,
      access_expires_at: new Date(Date.now() + (Number(t.expires_in) || 3600) * 1000).toISOString(), status: "active", last_error: null };
    const { data: saved, error } = await sb.from("calendar_connections").upsert(row, { onConflict: "user_id,provider" }).select("*").single();
    if (error) return back(ret, "failed");
    try { await syncConnection(sb, saved); } catch { /* the 15-minute job retries */ }
    return back(ret, "connected");
  }

  const caller = await getCaller(req, sb);
  if (!caller.ok) return json({ error: "Sign in first" }, 401);
  const body = await req.json().catch(() => ({}));
  if (body?.action === "status") return json({ ok: true, available: configured() });
  if (body?.action === "sync") {
    const { data: rows } = await sb.from("calendar_connections").select("*").eq("user_id", caller.userId);
    let n = 0; for (const c of rows || []) { try { await syncConnection(sb, c); n++; } catch { /* shown as status */ } }
    return json({ ok: true, synced: n });
  }
  if (body?.action === "start") {
    const p = String(body.provider) as Provider;
    if (!PROVIDERS.includes(p)) return json({ error: "Pick Google or Microsoft" }, 400);
    const k = creds(p); if (!k) return json({ error: "This calendar connection isn't switched on yet." }, 503);
    const state = crypto.randomUUID() + crypto.randomUUID();
    await sb.from("calendar_oauth_states").insert({ state_hash: await sha(state), user_id: caller.userId, provider: p, return_to: safeReturn(body.return_to) });
    return json({ ok: true, url: authUrl(p, k.clientId, REDIRECT, state) });
  }
  return json({ error: "Unknown action" }, 400);
}));
