// Firm Lead Finder (Dec 14 2026): pulls leads from official public data into a firm's lead pool.
// Sources: CMS NPPES NPI Registry API (doctors/dentists/clinics) and state business registries on open-data
// portals (Colorado, Connecticut). Business leads only; no personal cell-phone lookups, no site scraping.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCaller, hasClientAccess } from "../_shared/auth.ts";
import { npi, sos, formD, digits } from "../_shared/firmLeadSources.ts";

const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const caller = await getCaller(req, sb);
    if (!caller.ok) return json({ error: caller.error }, caller.status);
    const body = await req.json().catch(() => ({}));
    const clientId = String(body.client_id || "");
    const isSalesman = caller.roles.includes("marketing_staff") && !caller.isAdmin;
    // A firm salesman (active seat in firm_reps) may pull too; their pulls land in their own list.
    const { data: seat } = await sb.from("firm_reps").select("id").eq("client_id", clientId).eq("user_id", caller.userId).eq("active", true).maybeSingle();
    const isRep = !!seat;
    if (!isRep && (isSalesman || !(await hasClientAccess(sb, caller.userId, clientId)))) return json({ error: "No access to this firm" }, 403);
    const source = String(body.source || "");
    const leads = source === "npi" ? await npi(body.filters || {}) : source === "sos" ? await sos(body.filters || {}) : source === "formd" ? await formD(body.filters || {}) : null;
    if (!leads) return json({ error: "Unknown source" }, 400);
    const srcKey = source === "sos" ? `sos_${String(body.filters?.sos_state || "").toLowerCase()}` : source;
    let clean = leads.filter((l) => l.external_id && l.business_name);
    if (isRep) clean = clean.slice(0, 500); // a salesman's pull is capped per run
    if (body.preview) return json({ count: clean.length, preview: clean.slice(0, 10) });

    const { data: existing } = await sb.from("firm_lead_pool").select("external_id").eq("client_id", clientId).eq("source", srcKey).in("external_id", clean.map((l) => l.external_id).slice(0, 1000));
    const have = new Set((existing || []).map((e: any) => e.external_id));
    const fresh = clean.filter((l) => !have.has(l.external_id));
    for (let i = 0; i < fresh.length; i += 500) {
      const { error } = await sb.from("firm_lead_pool").insert(fresh.slice(i, i + 500).map((l) => ({
        client_id: clientId, source: srcKey, ...l, phone_normalized: digits(l.phone) || null, phone: l.phone || null, is_business: true, created_by: caller.userId,
        ...(isRep ? { assigned_to: caller.userId } : {}),
      })));
      if (error) return json({ error: error.message }, 500);
    }
    return json({ found: clean.length, added: fresh.length, skipped: clean.length - fresh.length });
  } catch (e: any) {
    return json({ error: e?.message || "Lead search failed" }, 500);
  }
});
