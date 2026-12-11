// Starts "Connect your own Zoom" for a signed-in NewLight staff member (salesman, service staff, admin).
// Returns the Zoom authorize URL with a short-lived signed state tied to the caller's user id.
// When the Zoom OAuth app secrets are not set yet it answers { configured: false } instead of failing.

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { authJson, getCaller } from "../_shared/auth.ts";
import { zoomOAuthConfigured, zoomOAuthRedirectUri } from "../_shared/zoom.ts";
import { safeReturnUrl, signState, STATE_TTL_MS } from "../_shared/zoomHostLogic.ts";
import { allowedReturnHosts, fallbackReturnUrl, PROJECT_ID, STAFF_ROLES } from "../_shared/zoomConnectConfig.ts";

const Body = z.object({ return_to: z.string().url().max(500).optional() });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const caller = await getCaller(req, sb);
  if (!caller.ok) return authJson(caller, corsHeaders);
  if (!caller.roles.some((r) => STAFF_ROLES.includes(r))) return json({ error: "Only NewLight staff can connect Zoom" }, 403);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);

  const stateSecret = Deno.env.get("ZOOM_OAUTH_STATE_SECRET") || "";
  if (!zoomOAuthConfigured() || !stateSecret) return json({ configured: false });

  const returnTo = safeReturnUrl(parsed.data.return_to, allowedReturnHosts(), fallbackReturnUrl(), PROJECT_ID);
  const state = await signState(
    { u: caller.userId, r: returnTo, n: crypto.randomUUID(), exp: Date.now() + STATE_TTL_MS },
    stateSecret,
  );
  const url = new URL("https://zoom.us/oauth/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", Deno.env.get("ZOOM_OAUTH_CLIENT_ID")!);
  url.searchParams.set("redirect_uri", zoomOAuthRedirectUri());
  url.searchParams.set("state", state);
  return json({ configured: true, url: url.toString() });
});
