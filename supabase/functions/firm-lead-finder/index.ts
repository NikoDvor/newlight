// Firm Lead Finder (Dec 14 2026): pulls leads from official public data into a firm's lead pool.
// Sources: CMS NPPES NPI Registry API (doctors/dentists/clinics) and state business registries on open-data
// portals (Colorado, Connecticut). Business leads only; no personal cell-phone lookups, no site scraping.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCaller, hasClientAccess } from "../_shared/auth.ts";

const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const digits = (p?: string) => { const d = (p || "").replace(/\D/g, ""); return d.length === 11 && d.startsWith("1") ? d.slice(1) : d; };
const pick = (o: any, keys: string[]) => { for (const k of keys) if (o?.[k] != null && String(o[k]).trim() !== "") return String(o[k]).trim(); return ""; };

interface Lead { external_id: string; business_name: string; contact_name: string; title: string; phone: string; address: string; city: string; state: string; zip: string; data: any }

async function npi(f: any): Promise<Lead[]> {
  const out: Lead[] = [];
  const zips: string[] = String(f.zips || "").split(",").map((z: string) => z.trim()).filter(Boolean);
  const searches = zips.length ? zips.map((z) => ({ postal_code: z })) : [{ city: f.city || "" }];
  for (const s of searches.slice(0, 20)) {
    for (let skip = 0; skip < Math.min(Number(f.max) || 200, 1200); skip += 200) {
      const q = new URLSearchParams({ version: "2.1", limit: "200", skip: String(skip), state: (f.state || "").toUpperCase(), ...(f.specialty ? { taxonomy_description: f.specialty } : {}), ...s });
      if (f.org_only) q.set("enumeration_type", "NPI-2");
      const r = await fetch(`https://npiregistry.cms.hhs.gov/api/?${q}`);
      if (!r.ok) break;
      const j = await r.json();
      const rows = j.results || [];
      for (const x of rows) {
        const loc = (x.addresses || []).find((a: any) => a.address_purpose === "LOCATION") || (x.addresses || [])[0] || {};
        const b = x.basic || {};
        const tax = (x.taxonomies || []).find((t: any) => t.primary) || (x.taxonomies || [])[0] || {};
        const person = [b.first_name, b.last_name].filter(Boolean).join(" ");
        out.push({
          external_id: String(x.number), business_name: b.organization_name || (person ? `${person}${b.credential ? ", " + b.credential : ""}` : ""),
          contact_name: b.authorized_official_first_name ? `${b.authorized_official_first_name} ${b.authorized_official_last_name || ""}`.trim() : person,
          title: tax.desc || "", phone: loc.telephone_number || "", address: [loc.address_1, loc.address_2].filter(Boolean).join(", "),
          city: loc.city || "", state: loc.state || "", zip: String(loc.postal_code || "").slice(0, 5), data: { npi: x.number, specialty: tax.desc, type: x.enumeration_type },
        });
      }
      if (rows.length < 200) break;
    }
  }
  return out;
}

const SOS: Record<string, { url: string; date: string[]; id: string[]; name: string[]; city: string[]; zip: string[]; addr: string[]; agent: string[] }> = {
  CO: { url: "https://data.colorado.gov/resource/4ykn-tg5h.json", date: ["entityformdate"], id: ["entityid"], name: ["entityname"], city: ["principalcity"], zip: ["principalzipcode"], addr: ["principaladdress1"], agent: ["agentfirstname", "agentorganizationname"] },
  CT: { url: "https://data.ct.gov/resource/n7gp-d28j.json", date: ["date_registration"], id: ["accountnumber", "id"], name: ["name"], city: ["billingcity", "mailing_city"], zip: ["billingpostalcode", "mailing_zip"], addr: ["billingstreet", "mailing_address"], agent: [] },
};
async function sos(f: any): Promise<Lead[]> {
  const st = String(f.sos_state || "").toUpperCase();
  const cfg = SOS[st];
  if (!cfg) throw new Error(`New business filings aren't available for ${st || "that state"} yet.`);
  const since = (f.since || new Date(Date.now() - 30 * 86400000).toISOString()).slice(0, 10);
  const q = new URLSearchParams({ $limit: String(Math.min(Number(f.max) || 200, 1000)), $order: `${cfg.date[0]} DESC`, $where: `${cfg.date[0]} >= '${since}'` });
  const r = await fetch(`${cfg.url}?${q}`);
  if (!r.ok) throw new Error(`${st} registry returned ${r.status}`);
  const rows: any[] = await r.json();
  const city = String(f.city || "").toLowerCase();
  return rows.filter((x) => !city || pick(x, cfg.city).toLowerCase() === city).map((x) => ({
    external_id: pick(x, cfg.id) || pick(x, cfg.name), business_name: pick(x, cfg.name), contact_name: pick(x, cfg.agent), title: "Registered agent",
    phone: "", address: pick(x, cfg.addr), city: pick(x, cfg.city), state: st, zip: pick(x, cfg.zip).slice(0, 5), data: { formed: pick(x, cfg.date), raw_type: x.entitytype || x.business_type || "" },
  }));
}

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
    const leads = source === "npi" ? await npi(body.filters || {}) : source === "sos" ? await sos(body.filters || {}) : null;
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
