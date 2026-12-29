// DOL Form 5500 sponsor feed (Dec 23 2026, Niko · pool autopilot). The monthly GitHub Action (scripts/load-dol-5500.ts)
// posts batches of plan sponsors here with header x-loader-key (made by an admin in Get Leads → Pool autopilot → NewLight feed;
// only its sha256 is kept in nl_ingest_keys). Body: { rows: Sponsor[] } (≤ 1000) or { done: true, note }.
// Rows are upserted by nl_plan_sponsors_upsert; firms receive them through the daily firm_pool_autopilot_run job.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-loader-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const key = (req.headers.get("x-loader-key") || "").trim();
  if (!/^nlld_[0-9a-f]{48}$/.test(key)) return json({ error: "Missing or invalid loader key" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: k } = await sb.from("nl_ingest_keys").select("name").eq("name", "dol5500").eq("key_hash", await sha256(key)).maybeSingle();
  if (!k) return json({ error: "Unknown loader key" }, 401);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Send JSON" }, 400);
  if (body.done) {
    await sb.from("nl_ingest_keys").update({ last_used_at: new Date().toISOString(), last_note: String(body.note || "").slice(0, 300) }).eq("name", "dol5500");
    return json({ ok: true });
  }
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 1000) : [];
  if (!rows.length) return json({ error: "No rows" }, 400);
  const { data, error } = await sb.rpc("nl_plan_sponsors_upsert", { p_rows: rows });
  if (error) { console.error("[dol5500-ingest]", error.message); return json({ error: "Couldn't save. Try again." }, 500); }
  return json({ ok: true, ...data });
});
