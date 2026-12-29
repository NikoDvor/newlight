// Firm lead intake webhook (Dec 23 2026, Niko). One URL per lead source per firm, made in Get Leads → Lead sources:
//   POST https://<project>.functions.supabase.co/firm-lead-intake?t=<token>
// The token is the source's secret (only its sha256 is stored in firm_intake_sources.token_hash). Accepts JSON
// (Google Ads lead forms, Zapier, Calendly, Typeform, vendor posts) or form fields. Normalized by _shared/intakeRules.ts,
// then firm_intake_add dedupes, checks the firm's Do Not Call list, assigns a salesperson and adds the Dialer row.
// Errors: 4xx = don't retry (bad token / bad body), 5xx = retry (Google's webhook spec).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { normalizeIntake, formToObject } from "../_shared/intakeRules.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-intake-token" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(withErrorLog("firm-lead-intake", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const url = new URL(req.url);
  const token = (req.headers.get("x-intake-token") || url.searchParams.get("t") || "").trim();
  if (!/^nlin_[0-9a-f]{40}$/.test(token)) return json({ error: "Missing or invalid intake token" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: src } = await sb.from("firm_intake_sources").select("id, client_id, name, vendor, active, mapping").eq("token_hash", await sha256(token)).maybeSingle();
  if (!src || !src.active) return json({ error: "Unknown or paused lead source" }, 401);

  const type = req.headers.get("content-type") || "";
  const text = await req.text();
  if (text.length > 200_000) return json({ error: "Too large" }, 413);
  let body: unknown = null;
  try { body = type.includes("json") || text.trim().startsWith("{") ? JSON.parse(text) : formToObject(text); } catch { return json({ error: "Body isn't valid JSON" }, 400); }

  const n = normalizeIntake(body, { vendor: src.vendor || src.name });
  // Google Ads sends the key you set on the form; when the source stores one, it must match.
  const wantKey = (src.mapping as any)?.google_key;
  if (wantKey && n.googleKey !== wantKey) return json({ error: "google_key doesn't match" }, 401);
  if (n.reject) return json({ error: n.reject }, 400);

  const { data, error } = await sb.rpc("firm_intake_add", { p_client_id: src.client_id, p_source_id: src.id, p_pipe: "webhook", p_lead: n.lead, p_raw: body, p_is_test: n.isTest });
  if (error) { console.error("[firm-lead-intake]", error.message); return json({ error: "Couldn't save the lead. Try again." }, 500); }
  return json({ ok: true, ...data });
}));
