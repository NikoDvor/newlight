// Zoom sends the salesman's browser here after they approve (or refuse) the connection.
// PUBLIC endpoint (no sign-in): trust comes only from the signed, short-lived `state` made by zoom-connect-start.
// Exchanges the code for tokens, reads the Zoom user, stores the connection (service role only) and sends the
// browser back to the page they started from with ?zoom=connected or ?zoom=error&reason=...

import { exchangeZoomCode, saveZoomConnection, zoomMe, zoomOAuthConfigured } from "../_shared/zoom.ts";
import { safeReturnUrl, verifyState, withParams } from "../_shared/zoomHostLogic.ts";
import { allowedReturnHosts, fallbackReturnUrl, PROJECT_ID } from "../_shared/zoomConnectConfig.ts";

const back = (url: string, params: Record<string, string>) =>
  new Response(null, { status: 302, headers: { Location: withParams(url, params), "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const q = new URL(req.url).searchParams;
  const fallback = fallbackReturnUrl();

  const state = await verifyState(q.get("state") || "", Deno.env.get("ZOOM_OAUTH_STATE_SECRET") || "", Date.now());
  if (!state) return back(fallback, { zoom: "error", reason: "link_expired" });
  // Re-check the return address even though it was signed.
  const returnTo = safeReturnUrl(state.r, allowedReturnHosts(), fallback, PROJECT_ID);
  const fail = (reason: string) => back(returnTo, { zoom: "error", reason });

  if (q.get("error")) return fail(q.get("error") === "access_denied" ? "declined" : "zoom_refused");
  const code = q.get("code") || "";
  if (!code || code.length > 512) return fail("missing_code");
  if (!zoomOAuthConfigured()) return fail("not_set_up");

  try {
    const tok = await exchangeZoomCode(code);
    if (!tok.ok) {
      console.error(`[zoom-connect-callback] code exchange failed ${tok.status}: ${tok.error}`);
      return fail("code_exchange_failed");
    }
    const me = await zoomMe(tok.tokens.access_token);
    if (!me?.id) return fail("zoom_profile_failed");
    await saveZoomConnection({ user_id: state.u, zoom_user_id: String(me.id), zoom_email: me.email ? String(me.email) : null, tokens: tok.tokens });
    console.log(`[zoom-connect-callback] connected user=${state.u} zoom_user=${me.id}`);
    return back(returnTo, { zoom: "connected" });
  } catch (e) {
    console.error("[zoom-connect-callback] failed:", (e as Error).message);
    return fail("save_failed");
  }
});
