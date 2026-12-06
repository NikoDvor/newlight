import { supabase } from "@/integrations/supabase/client";

/**
 * Speed (Dec 6 2026): `supabase.auth.getUser()` makes a network round trip to the auth server every call,
 * and pages call it just to learn "who is logged in" — 40+ places, often several per page.
 * Answer those from the saved session instead (same user object, no network) while the token is
 * still valid. The database still checks the token on every query, so nothing about security changes.
 * Calls with an explicit token, or with no valid saved session, go to the server exactly as before.
 */
let installed = false;
export function installFastAuth() {
  if (installed) return;
  installed = true;
  const auth = supabase.auth as any;
  const original = auth.getUser.bind(supabase.auth);
  auth.getUser = async (jwt?: string) => {
    if (jwt) return original(jwt);
    try {
      const { data } = await supabase.auth.getSession();
      const s = data?.session;
      if (s?.user && s.expires_at && s.expires_at * 1000 > Date.now() + 30_000) {
        return { data: { user: s.user }, error: null };
      }
    } catch { /* fall through to the server */ }
    return original();
  };
}
