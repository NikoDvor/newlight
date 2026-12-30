// CRM connections (Dec 23 2026, Niko). A firm manager (or NewLight staff) connects Wealthbox with a personal API
// access token they paste themselves; it is checked against Wealthbox, then kept in firm_crm_connections (no browser
// access, service role only). Actions: connect | disconnect | sync. The nightly run is in firm-crm-feed-sync.
// Redtail needs NewLight's partner key first (claude/crm-integration-applications.md).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getCaller } from "../_shared/auth.ts";
import { WB_API } from "../_shared/wealthboxRules.ts";
import { syncWealthbox } from "../_shared/wealthboxSync.ts";
import { loxoBase } from "../_shared/loxoRules.ts";
import { syncLoxoNames } from "../_shared/loxoSync.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const c = await getCaller(req, sb);
  if (!c.ok) return json({ error: c.error }, c.status);
  const body = await req.json().catch(() => ({}));
  const clientId = String(body?.client_id || "");
  if (!clientId) return json({ error: "client_id is required" }, 400);
  if (!(c.isAdmin || c.isOperator)) {
    const { data: mgr } = await sb.rpc("firm_user_manages", { p_user_id: c.userId, p_client_id: clientId });
    if (!mgr) return json({ error: "Managers only" }, 403);
  }
  // Dec 29 2026 (Niko): Loxo — agency slug + API key (typed into a write-only field; never saved anywhere else).
  if (body?.provider === "loxo") {
    if (body?.action === "connect") {
      const token = String(body?.token || "").trim(), slug = String(body?.agency_slug || "").trim(), domain = String(body?.domain || "app.loxo.co").trim();
      if (token.length < 10 || token.length > 400) return json({ error: "Paste the whole API key from Loxo → Settings → API Keys" }, 400);
      let base: string;
      try { base = loxoBase(domain, slug); } catch { return json({ error: "Check the agency slug (the part after loxo.co/ in your careers page link) and domain" }, 400); }
      const test = await fetch(`${base}/people?per_page=1`, { headers: { Authorization: `Bearer ${token}`, accept: "application/json" } });
      if (!test.ok) return json({ error: test.status === 401 || test.status === 403 ? "Loxo refused that key" : test.status === 404 ? "Loxo didn't find that agency slug" : `Loxo answered ${test.status}` }, 400);
      const config = { agency_slug: slug, domain };
      const { error } = await sb.from("firm_crm_connections").upsert({ client_id: clientId, provider: "loxo", token, config, account_label: `Loxo · ${slug}`, connected_by: c.userId, connected_at: new Date().toISOString(), push: false, pull: true }, { onConflict: "client_id,provider" });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true, first_sync: await syncLoxoNames(sb, { client_id: clientId, token, config }) });
    }
    if (body?.action === "disconnect") {
      await sb.from("firm_crm_connections").delete().eq("client_id", clientId).eq("provider", "loxo");
      await sb.from("firm_crm_names").delete().eq("client_id", clientId).eq("provider", "loxo");
      return json({ ok: true });
    }
    if (body?.action === "sync") {
      const { data: conn } = await sb.from("firm_crm_connections").select("client_id, token, config").eq("client_id", clientId).eq("provider", "loxo").maybeSingle();
      if (!conn) return json({ error: "Loxo isn't connected" }, 400);
      return json(await syncLoxoNames(sb, conn));
    }
    return json({ error: "Unknown action" }, 400);
  }
  if (body?.provider && body.provider !== "wealthbox") return json({ error: "Only Wealthbox and Loxo can be connected today" }, 400);

  if (body?.action === "connect") {
    const token = String(body?.token || "").trim();
    if (token.length < 10 || token.length > 200) return json({ error: "Paste the whole token from Wealthbox → Settings → API Access" }, 400);
    const me = await fetch(`${WB_API}/me`, { headers: { ACCESS_TOKEN: token } });
    if (!me.ok) return json({ error: me.status === 401 ? "Wealthbox refused that token" : `Wealthbox answered ${me.status}` }, 400);
    const who = await me.json().catch(() => ({}));
    const { error } = await sb.from("firm_crm_connections").upsert({ client_id: clientId, provider: "wealthbox", token, account_label: String(who?.current_user?.email || who?.email || who?.name || "Wealthbox").slice(0, 200), connected_by: c.userId, connected_at: new Date().toISOString() }, { onConflict: "client_id,provider" });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, first_sync: await syncWealthbox(sb, { client_id: clientId, token }) });
  }
  if (body?.action === "disconnect") {
    await sb.from("firm_crm_connections").delete().eq("client_id", clientId).eq("provider", "wealthbox");
    return json({ ok: true });
  }
  if (body?.action === "sync") {
    const { data: conn } = await sb.from("firm_crm_connections").select("client_id, token").eq("client_id", clientId).eq("provider", "wealthbox").maybeSingle();
    if (!conn) return json({ error: "Wealthbox isn't connected" }, 400);
    return json(await syncWealthbox(sb, conn));
  }
  return json({ error: "Unknown action" }, 400);
});
