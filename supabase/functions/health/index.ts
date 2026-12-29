// Uptime check (Dec 28 2026, Niko · Day 1): Better Stack (or any monitor) calls GET /functions/v1/health every few
// minutes. 200 = the backend answers and the database replies within 5 seconds; 503 = something is down. Public,
// read-only, says nothing about any client.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

Deno.serve(async () => {
  const t0 = Date.now();
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { error } = await Promise.race([
      sb.from("clients").select("id", { head: true, count: "exact" }).limit(1),
      new Promise<{ error: Error }>((r) => setTimeout(() => r({ error: new Error("database timeout") }), 5000)),
    ]) as { error: unknown };
    const ok = !error;
    return new Response(JSON.stringify({ ok, db_ms: Date.now() - t0 }), { status: ok ? 200 : 503, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 503, headers: { "Content-Type": "application/json" } });
  }
});
