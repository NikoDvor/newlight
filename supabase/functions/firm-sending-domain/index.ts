// A firm's own sending domain (Dec 23 2026, Niko). NewLight staff only.
// { client_id, action: "add", domain, local? } registers the domain with Resend and stores the DNS records to add;
// { client_id, action: "check" } asks Resend to verify and stores the status. Rules in _shared/sendingDomain.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { requireStaff, authJson } from "../_shared/auth.ts";
import { cleanDomain, cleanLocal } from "../_shared/sendingDomain.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const RESEND = "https://api.resend.com/domains";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const staff = await requireStaff(req, sb);
  if (!staff.ok) return authJson(staff, corsHeaders);
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ error: "Email sending isn't set up (RESEND_API_KEY missing)" }, 500);
  const H = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  const body = await req.json().catch(() => ({}));
  const clientId = typeof body?.client_id === "string" ? body.client_id : null;
  if (!clientId) return json({ error: "client_id is required" }, 400);
  const { data: s } = await sb.from("firm_compliance_settings").select("sending_domain, sending_domain_id").eq("client_id", clientId).maybeSingle();

  const save = async (patch: Record<string, unknown>) => {
    const { error } = await sb.from("firm_compliance_settings").upsert({ client_id: clientId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) throw new Error(error.message);
  };

  try {
    if (body?.action === "add") {
      const domain = cleanDomain(body?.domain);
      if (!domain) return json({ error: "Enter the firm's own domain, like cedarwealth.com" }, 400);
      let res = await fetch(RESEND, { method: "POST", headers: H, body: JSON.stringify({ name: domain }) });
      let d = await res.json().catch(() => ({}));
      if (!res.ok && res.status === 403) return json({ error: "The email key can only send, not add domains. Use a full-access Resend key." }, 400);
      if (!res.ok && /already|exists/i.test(String(d?.message || ""))) {
        // Already registered with our Resend team: find it.
        const list = await fetch(RESEND, { headers: H }).then((r) => r.json()).catch(() => ({}));
        const hit = (list?.data || []).find((x: any) => x.name === domain);
        if (!hit) return json({ error: d?.message || "Domain already in use" }, 400);
        res = await fetch(`${RESEND}/${hit.id}`, { headers: H }); d = await res.json().catch(() => ({}));
      }
      if (!res.ok) return json({ error: d?.message || `Resend said ${res.status}` }, 400);
      await save({ sending_domain: domain, sending_domain_id: d.id, sending_domain_status: d.status || "pending", sending_domain_records: d.records || [], sending_local: cleanLocal(body?.local) });
      return json({ ok: true, status: d.status || "pending", records: d.records || [] });
    }
    if (body?.action === "check") {
      if (!s?.sending_domain_id) return json({ error: "No domain added yet" }, 400);
      await fetch(`${RESEND}/${s.sending_domain_id}/verify`, { method: "POST", headers: H }).catch(() => null);
      const r = await fetch(`${RESEND}/${s.sending_domain_id}`, { headers: H });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return json({ error: d?.message || `Resend said ${r.status}` }, 400);
      await save({ sending_domain_status: d.status || "pending", sending_domain_records: d.records || [] });
      return json({ ok: true, status: d.status, records: d.records || [] });
    }
    if (body?.action === "remove") {
      await save({ sending_domain_status: null, sending_domain: null, sending_domain_id: null, sending_domain_records: null });
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
