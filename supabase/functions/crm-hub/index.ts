// Universal CRM hub (Dec 23 2026, Niko). Adapters and mapping: _shared/crmHub.ts (tested).
//   Managers / NewLight staff:  { action: "connect", client_id, provider, token?, company_domain?, url? }
//                               { action: "disconnect" | "sync" | "settings", client_id, provider, push?, pull? }
//   Cron (x-cron-secret):       { action: "run" } → send queued changes (crm_sync_queue) to every connected CRM,
//                               then read new/changed records from CRMs that allow it (HubSpot, Pipedrive; Wealthbox
//                               keeps its own nightly read in firm-crm-feed-sync).
// Wealthbox stays connected through firm-crm-connect; this function adds sending to it. Redtail waits for the partner key.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getCaller, cronAuthorized } from "../_shared/auth.ts";
import { WB_API } from "../_shared/wealthboxRules.ts";
import {
  PROVIDER_INFO, fromHousehold, fromLead, toHubspot, toPipedrive, toWealthbox, toWebhook, hubspotRow, pipedriveRow,
  planPush, fingerprint, safeHttpsUrl, cleanDomain, type Canonical, type Provider,
} from "../_shared/crmHub.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac(secret: string, body: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)))).map((b) => b.toString(16).padStart(2, "0")).join("");
}
type Conn = { client_id: string; provider: Provider; token: string; config: any; push: boolean; pull: boolean; last_sync_at: string | null };

/* ── one remote call per adapter ── */
async function send(conn: Conn, c: Canonical, event: string, remoteId: string | null): Promise<{ ok: boolean; remote_id?: string | null; detail?: string }> {
  const J = { "Content-Type": "application/json" };
  try {
    if (conn.provider === "hubspot") {
      const H = { ...J, Authorization: `Bearer ${conn.token}` };
      const r = remoteId
        ? await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${encodeURIComponent(remoteId)}`, { method: "PATCH", headers: H, body: JSON.stringify(toHubspot(c)) })
        : await fetch("https://api.hubapi.com/crm/v3/objects/contacts", { method: "POST", headers: H, body: JSON.stringify(toHubspot(c)) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 409 && !remoteId) { const m = String(d?.message || "").match(/Existing ID:\s*(\d+)/); if (m) return send(conn, c, event, m[1]); }
      return r.ok ? { ok: true, remote_id: String(d?.id || remoteId) } : { ok: false, detail: d?.message || `HubSpot ${r.status}` };
    }
    if (conn.provider === "pipedrive") {
      const base = `https://${conn.config.company_domain}.pipedrive.com/api/v1/persons`;
      const r = await fetch(remoteId ? `${base}/${encodeURIComponent(remoteId)}?api_token=${conn.token}` : `${base}?api_token=${conn.token}`, { method: remoteId ? "PUT" : "POST", headers: J, body: JSON.stringify(toPipedrive(c)) });
      const d = await r.json().catch(() => ({}));
      return r.ok && d?.success !== false ? { ok: true, remote_id: String(d?.data?.id || remoteId) } : { ok: false, detail: d?.error || `Pipedrive ${r.status}` };
    }
    if (conn.provider === "wealthbox") {
      const H = { ...J, ACCESS_TOKEN: conn.token };
      const r = await fetch(remoteId ? `${WB_API}/contacts/${encodeURIComponent(remoteId)}` : `${WB_API}/contacts`, { method: remoteId ? "PUT" : "POST", headers: H, body: JSON.stringify(toWealthbox(c)) });
      const d = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, remote_id: String(d?.id || remoteId) } : { ok: false, detail: d?.message || d?.error || `Wealthbox ${r.status}` };
    }
    if (conn.provider === "webhook") {
      const body = JSON.stringify({ ...toWebhook(c, event), remote_id: remoteId, sent_at: new Date().toISOString() });
      const r = await fetch(conn.config.url, { method: "POST", headers: { ...J, "X-NewLight-Signature": `sha256=${await hmac(conn.token, body)}` }, body });
      return r.ok ? { ok: true, remote_id: remoteId || c.local_id } : { ok: false, detail: `Webhook answered ${r.status}` };
    }
    return { ok: false, detail: "No adapter" };
  } catch (e) { return { ok: false, detail: String((e as Error)?.message || e).slice(0, 200) }; }
}

/** A record that came FROM this CRM already has its remote id (no duplicate on the first send). */
function remoteFromOrigin(provider: Provider, row: any): string | null {
  const src = row?.external_source; const id = String(row?.external_id || "");
  if (src !== provider || !id) return null;
  if (provider === "hubspot" && id.startsWith("hs:")) return id.slice(3);
  if (provider === "pipedrive" && id.startsWith("pd:")) return id.slice(3);
  if (provider === "wealthbox" && id.startsWith("c:")) return id.slice(2);
  return null;
}

async function pull(sb: any, conn: Conn) {
  const rows: any[] = [];
  if (conn.provider === "hubspot") {
    const since = conn.last_sync_at ? Date.parse(conn.last_sync_at) - 3600_000 : 0;
    let after: string | undefined; let pages = 0;
    do {
      const r = await fetch("https://api.hubapi.com/crm/v3/objects/contacts/search", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${conn.token}` },
        body: JSON.stringify({ limit: 100, after, properties: ["firstname", "lastname", "email", "phone", "company", "city", "state", "lifecyclestage"], filterGroups: since ? [{ filters: [{ propertyName: "lastmodifieddate", operator: "GTE", value: String(since) }] }] : [] }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.message || `HubSpot ${r.status}`);
      for (const x of d.results || []) { const row = hubspotRow(x); if (row) rows.push(row); }
      after = d?.paging?.next?.after; pages++;
    } while (after && pages < 50);
  } else if (conn.provider === "pipedrive") {
    let start = 0; let more = true; let pages = 0;
    while (more && pages < 50) {
      const r = await fetch(`https://${conn.config.company_domain}.pipedrive.com/api/v1/persons?start=${start}&limit=500&api_token=${conn.token}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.success === false) throw new Error(d?.error || `Pipedrive ${r.status}`);
      for (const x of d.data || []) { const row = pipedriveRow(x); if (row) rows.push(row); }
      more = !!d?.additional_data?.pagination?.more_items_in_collection; start = d?.additional_data?.pagination?.next_start || 0; pages++;
    }
  } else return null;
  if (!rows.length) return { added: 0, updated: 0 };
  const { data, error } = await sb.rpc("firm_crm_feed_apply", { p_client_id: conn.client_id, p_source: conn.provider, p_rows: rows, p_kind: null });
  if (error) throw new Error(error.message);
  return data;
}

async function runQueue(sb: any, clientId?: string) {
  let q = sb.from("crm_sync_queue").select("id, client_id, local_kind, local_id, event, tries").is("done_at", null).lt("tries", 5).order("queued_at").limit(200);
  if (clientId) q = q.eq("client_id", clientId);
  const { data: items } = await q;
  let sent = 0, failed = 0;
  const conns = new Map<string, Conn[]>();
  for (const it of items || []) {
    if (!conns.has(it.client_id)) { const { data } = await sb.from("firm_crm_connections").select("*").eq("client_id", it.client_id).eq("push", true).neq("provider", "redtail"); conns.set(it.client_id, (data || []) as Conn[]); }
    const table = it.local_kind === "household" ? "firm_households" : "firm_nl_bdr_leads";
    const { data: row } = await sb.from(table).select("*").eq("id", it.local_id).maybeSingle();
    if (!row) { await sb.from("crm_sync_queue").update({ done_at: new Date().toISOString() }).eq("id", it.id); continue; }
    const c = it.local_kind === "household" ? fromHousehold(row) : fromLead(row);
    const hash = fingerprint(c);
    let allOk = true;
    for (const conn of conns.get(it.client_id) || []) {
      if (conn.provider === "wealthbox" && String(row.external_id || "").startsWith("hh:")) continue; // Wealthbox households aren't contacts
      const { data: link } = await sb.from("crm_sync_links").select("remote_id, hash").eq("client_id", it.client_id).eq("provider", conn.provider).eq("local_kind", it.local_kind).eq("local_id", it.local_id).maybeSingle();
      const origin = remoteFromOrigin(conn.provider, row);
      const plan = planPush(link || (origin ? { remote_id: origin, hash: null } : null), hash);
      if (plan === "skip") continue;
      const res = await send(conn, c, it.event, link?.remote_id || origin);
      await sb.from("crm_sync_log").insert({ client_id: it.client_id, provider: conn.provider, direction: "out", action: `${plan} ${it.event}`, local_id: it.local_id, remote_id: res.remote_id || null, ok: res.ok, detail: res.detail || null });
      if (res.ok) { await sb.from("crm_sync_links").upsert({ client_id: it.client_id, provider: conn.provider, local_kind: it.local_kind, local_id: it.local_id, remote_id: res.remote_id, hash, last_pushed_at: new Date().toISOString() }); sent++; }
      else { allOk = false; failed++; }
    }
    await sb.from("crm_sync_queue").update(allOk ? { done_at: new Date().toISOString() } : { tries: (it.tries || 0) + 1 }).eq("id", it.id);
  }
  return { sent, failed, items: (items || []).length };
}

Deno.serve(withErrorLog("crm-hub", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));

  if (body?.action === "run") {
    if (!(await cronAuthorized(req, sb))) return json({ error: "Unauthorized" }, 401);
    const out = await runQueue(sb);
    const { data: pulls } = await sb.from("firm_crm_connections").select("*").in("provider", ["hubspot", "pipedrive"]).eq("pull", true);
    const res: any[] = [];
    for (const conn of (pulls || []) as Conn[]) {
      // Read at most hourly per connection.
      if (conn.last_sync_at && Date.now() - Date.parse(conn.last_sync_at) < 55 * 60_000) continue;
      let status = "ok", counts: any = {};
      try { counts = (await pull(sb, conn)) || {}; } catch (e) { status = String((e as Error).message).slice(0, 300); }
      await sb.from("firm_crm_connections").update({ last_sync_at: new Date().toISOString(), last_status: status, last_counts: counts }).eq("client_id", conn.client_id).eq("provider", conn.provider);
      await sb.from("crm_sync_log").insert({ client_id: conn.client_id, provider: conn.provider, direction: "in", action: "read", ok: status === "ok", detail: status === "ok" ? JSON.stringify(counts) : status });
      res.push({ client: conn.client_id, provider: conn.provider, status });
    }
    return json({ ok: true, queue: out, pulls: res });
  }

  // Signed-in managers / staff.
  const c = await getCaller(req, sb);
  if (!c.ok) return json({ error: c.error }, c.status);
  const clientId = String(body?.client_id || "");
  if (!clientId) return json({ error: "client_id is required" }, 400);
  if (!(c.isAdmin || c.isOperator)) {
    const { data: mgr } = await sb.rpc("firm_user_manages", { p_user_id: c.userId, p_client_id: clientId });
    if (!mgr) return json({ error: "Managers only" }, 403);
  }
  const provider = String(body?.provider || "") as Provider;
  if (!PROVIDER_INFO[provider]) return json({ error: "Unknown CRM" }, 400);

  if (body?.action === "connect") {
    let token = String(body?.token || "").trim(); const config: Record<string, unknown> = {}; let label = "";
    if (provider === "webhook") {
      const url = safeHttpsUrl(body?.url);
      if (!url) return json({ error: "Paste a public https webhook URL" }, 400);
      config.url = url; token = `nlwh_${hex(24)}`; label = new URL(url).hostname;
    } else {
      if (token.length < 10 || token.length > 300) return json({ error: `Paste the whole token. ${PROVIDER_INFO[provider].tokenHelp}` }, 400);
      if (provider === "pipedrive") { const d = cleanDomain(body?.company_domain); if (!d) return json({ error: "Enter your Pipedrive company name (the part before .pipedrive.com)" }, 400); config.company_domain = d; }
      // Check the token with one harmless read.
      const test = provider === "hubspot" ? await fetch("https://api.hubapi.com/crm/v3/objects/contacts?limit=1", { headers: { Authorization: `Bearer ${token}` } })
        : provider === "pipedrive" ? await fetch(`https://${config.company_domain}.pipedrive.com/api/v1/users/me?api_token=${token}`)
        : await fetch(`${WB_API}/me`, { headers: { ACCESS_TOKEN: token } });
      if (!test.ok) return json({ error: `${PROVIDER_INFO[provider].label} refused that token (${test.status})` }, 400);
      const me = await test.json().catch(() => ({}));
      label = String(me?.data?.email || me?.current_user?.email || me?.email || PROVIDER_INFO[provider].label).slice(0, 120);
    }
    const { error } = await sb.from("firm_crm_connections").upsert({ client_id: clientId, provider, token, config, account_label: label, connected_by: c.userId, connected_at: new Date().toISOString(), push: true, pull: PROVIDER_INFO[provider].pull }, { onConflict: "client_id,provider" });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, signing_secret: provider === "webhook" ? token : undefined });
  }
  if (body?.action === "settings") {
    const patch: Record<string, boolean> = {};
    if (typeof body?.push === "boolean") patch.push = body.push;
    if (typeof body?.pull === "boolean") patch.pull = body.pull && PROVIDER_INFO[provider].pull;
    await sb.from("firm_crm_connections").update(patch).eq("client_id", clientId).eq("provider", provider);
    return json({ ok: true });
  }
  if (body?.action === "disconnect") {
    await sb.from("firm_crm_connections").delete().eq("client_id", clientId).eq("provider", provider);
    await sb.from("crm_sync_links").delete().eq("client_id", clientId).eq("provider", provider);
    return json({ ok: true });
  }
  if (body?.action === "sync") {
    // Send everything once: queue the firm's whole book, then run.
    if (body?.full) {
      await sb.rpc("crm_hub_queue_all", { p_client_id: clientId });
    }
    const out = await runQueue(sb, clientId);
    const { data: conn } = await sb.from("firm_crm_connections").select("*").eq("client_id", clientId).eq("provider", provider).maybeSingle();
    let read: any = null;
    if (conn?.pull && ["hubspot", "pipedrive"].includes(provider)) {
      try { read = await pull(sb, conn as Conn); await sb.from("firm_crm_connections").update({ last_sync_at: new Date().toISOString(), last_status: "ok", last_counts: read }).eq("client_id", clientId).eq("provider", provider); }
      catch (e) { read = { error: String((e as Error).message) }; }
    }
    return json({ ok: true, sent: out, read });
  }
  return json({ error: "Unknown action" }, 400);
}));
