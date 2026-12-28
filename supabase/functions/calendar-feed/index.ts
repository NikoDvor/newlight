// Private calendar feed (Dec 28 2026, Niko · Day 3): GET ?t=nlcal_… → the person's NewLight and firm meetings as an
// .ics file that Google, Outlook or Apple Calendar subscribe to. Only the token's sha256 is stored (calendar_links).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { feedIcs } from "../_shared/icsBusy.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const sha = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(withErrorLog("calendar-feed", async (req) => {
  const t = new URL(req.url).searchParams.get("t") || "";
  if (!/^nlcal_[0-9a-f]{48}$/.test(t)) return new Response("Not found", { status: 404 });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("calendar_feed_events", { p_token_hash: await sha(t) });
  if (error) throw new Error(`calendar_feed_events: ${error.message}`);
  const { data: link } = await sb.from("calendar_links").select("user_id").eq("feed_token_hash", await sha(t)).maybeSingle();
  if (!link) return new Response("Not found", { status: 404 });
  return new Response(feedIcs("My meetings", (data || []) as any), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="meetings.ics"', "Cache-Control": "private, max-age=900" },
  });
}));
