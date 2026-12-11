// Disconnects a salesman's own Zoom: cancels the tokens at Zoom (best effort) and deletes the stored connection.
// A signed-in person disconnects themselves; an admin may pass user_id to disconnect someone else.

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { authJson, getCaller } from "../_shared/auth.ts";
import { deleteZoomConnection, loadZoomConnection, revokeZoomToken, zoomOAuthConfigured } from "../_shared/zoom.ts";

const Body = z.object({ user_id: z.string().uuid().optional() });
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const caller = await getCaller(req, sb);
  if (!caller.ok) return authJson(caller, corsHeaders);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const target = parsed.data.user_id ?? caller.userId;
  if (target !== caller.userId && !caller.isAdmin) return json({ error: "Forbidden" }, 403);

  try {
    const conn = await loadZoomConnection(target);
    if (!conn) return json({ ok: true, was_connected: false });
    let revoked = false;
    if (zoomOAuthConfigured()) revoked = await revokeZoomToken(conn.access_token);
    await deleteZoomConnection(target);
    return json({ ok: true, was_connected: true, revoked });
  } catch (e) {
    console.error("[zoom-disconnect] failed:", (e as Error).message);
    return json({ error: "Could not disconnect Zoom. Try again." }, 500);
  }
});
