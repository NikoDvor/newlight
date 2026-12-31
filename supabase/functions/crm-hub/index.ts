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
import { loxoBase, nameKey, phone10 } from "../_shared/loxoRules.ts";
import { companyForm, eventNote, isCandidate, matchCompany, matchPerson, personForm, pickActivityTypes, toForm, type LoxoName } from "../_shared/loxoPush.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac(secret: string, body: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)))).map((b) => b.toString(16).padStart(2, "0")).join("");
}
type Conn = { client_id: string; provider: Provider | "loxo"; token: string; config: any; push: boolean; pull: boolean; last_sync_at: string | null };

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

/* ── Loxo (Dec 31 2026): add-only. Find or create the person/company, then log the app event as a Loxo activity. ── */
async function loxoApi(conn: Conn, path: string, method = "GET", form?: [string, string][]) {
  const base = loxoBase(conn.config?.domain, conn.config?.agency_slug);
  const r = await fetch(`${base}${path}`, { method, headers: { accept: "application/json", authorization: `Bearer ${conn.token}`, ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, body: form ? toForm(form) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Loxo ${r.status}${d?.error ? `: ${String(d.error).slice(0, 120)}` : d?.errors ? `: ${JSON.stringify(d.errors).slice(0, 160)}` : ""}`);
  return d;
}
async function loxoTypes(sb: any, conn: Conn): Promise<{ call: string | null; note: string | null }> {
  if (conn.config?.activity_types?.note || conn.config?.activity_types?.call) return conn.config.activity_types;
  const d = await loxoApi(conn, "/activity_types");
  const list = Array.isArray(d) ? d : d?.activity_types || d?.results || [];
  const picked = pickActivityTypes(list);
  conn.config = { ...(conn.config || {}), activity_types: picked };
  await sb.from("firm_crm_connections").update({ config: conn.config }).eq("client_id", conn.client_id).eq("provider", "loxo");
  return picked;
}
const idOf = (d: any, k: "person" | "company") => String(d?.id ?? d?.[k]?.id ?? "") || null;
async function loxoNames(sb: any, clientId: string, lead: any): Promise<LoxoName[]> {
  const ors = [lead.email ? `email.eq.${String(lead.email).toLowerCase().replace(/[(),]/g, "")}` : "", ...[lead.owner_direct_phone, lead.phone].map(phone10).filter(Boolean).map((d) => `phone10.eq.${d}`),
    ...[lead.owner_name, lead.business_name].map(nameKey).filter(Boolean).map((k) => `name_key.eq.${k}`)].filter(Boolean);
  if (!ors.length) return [];
  const { data } = await sb.from("firm_crm_names").select("kind, external_id, name_key, email, phone10").eq("client_id", clientId).eq("provider", "loxo").or(ors.join(",")).limit(50);
  return (data || []) as LoxoName[];
}
async function loxoPushLead(sb: any, conn: Conn, ev: string, lead: any, remoteId: string | null): Promise<{ ok: boolean; remote_id?: string | null; detail?: string }> {
  try {
    let pid = remoteId?.startsWith("p:") ? remoteId.slice(2) : null;
    let cid = remoteId?.startsWith("c:") ? remoteId.slice(2) : null;
    const names = pid ? [] : await loxoNames(sb, conn.client_id, lead);
    if (!pid) pid = matchPerson(names, lead);
    if (!pid && !cid) cid = matchCompany(names, lead);
    const now = new Date().toISOString();
    if (!isCandidate(lead) && !cid) {
      const cf = companyForm(lead);
      if (cf && !pid) { const d = await loxoApi(conn, "/companies", "POST", cf); cid = idOf(d, "company");
        if (cid) await sb.from("firm_crm_names").upsert({ client_id: conn.client_id, provider: "loxo", kind: "company", external_id: cid, name: lead.business_name, name_key: nameKey(lead.business_name), synced_at: now }); }
    }
    if (!pid) {
      const pf = personForm(lead);
      if (pf) { const d = await loxoApi(conn, "/people", "POST", pf); pid = idOf(d, "person");
        if (pid) await sb.from("firm_crm_names").upsert({ client_id: conn.client_id, provider: "loxo", kind: "person", external_id: pid, name: pf[0][1], name_key: nameKey(pf[0][1]), email: lead.email ? String(lead.email).toLowerCase() : null, phone10: phone10(lead.owner_direct_phone || lead.phone), synced_at: now }); }
    }
    if (!pid && !cid) return { ok: false, detail: "No name to file it under in Loxo" };
    let when: string | null = null;
    if (ev === "lead.booked") {
      const { data: m } = await sb.from("firm_bdr_calendar_events").select("starts_at").eq("lead_id", lead.id).gte("starts_at", now).order("starts_at").limit(1);
      if (m?.[0]) when = new Date(m[0].starts_at).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " PT";
    }
    const types = await loxoTypes(sb, conn);
    if (types.note) {
      const f: [string, string][] = [["person_event[activity_type_id]", types.note], ["person_event[notes]", eventNote(ev, lead, { when })]];
      if (pid) f.push(["person_event[person_id]", pid]); if (cid) f.push(["person_event[company_id]", cid]);
      await loxoApi(conn, "/person_events", "POST", f);
    }
    return { ok: true, remote_id: pid ? `p:${pid}` : `c:${cid}` };
  } catch (e) { return { ok: false, detail: String((e as Error)?.message || e).slice(0, 200) }; }
}
async function loxoPushCall(sb: any, conn: Conn, outcome: any, lead: any, remoteId: string): Promise<{ ok: boolean; detail?: string }> {
  try {
    const types = await loxoTypes(sb, conn);
    const type = types.call || types.note;
    if (!type) return { ok: true };
    const f: [string, string][] = [["person_event[activity_type_id]", type], ["person_event[notes]", eventNote("call.logged", lead, { outcome: outcome.outcome })]];
    if (remoteId.startsWith("p:")) f.push(["person_event[person_id]", remoteId.slice(2)]); else f.push(["person_event[company_id]", remoteId.slice(2)]);
    await loxoApi(conn, "/person_events", "POST", f);
    return { ok: true };
  } catch (e) { return { ok: false, detail: String((e as Error)?.message || e).slice(0, 200) }; }
}

/** A record that came FROM this CRM already has its remote id (no duplicate on the first send). */
function remoteFromOrigin(provider: string, row: any): string | null {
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
    // Dec 31 2026: a logged call goes to Loxo as an activity, only on a lead already filed there.
    if (it.local_kind === "call") {
      const { data: oc } = await sb.from("firm_bdr_call_outcomes").select("id, lead_id, outcome").eq("id", it.local_id).maybeSingle();
      let ok = true;
      for (const conn of (conns.get(it.client_id) || []).filter((x) => x.provider === "loxo")) {
        const { data: link } = oc?.lead_id ? await sb.from("crm_sync_links").select("remote_id").eq("client_id", it.client_id).eq("provider", "loxo").eq("local_kind", "lead").eq("local_id", oc.lead_id).maybeSingle() : { data: null };
        if (!link?.remote_id) continue;
        const { data: lead } = await sb.from("firm_nl_bdr_leads").select("*").eq("id", oc.lead_id).maybeSingle();
        const res = await loxoPushCall(sb, conn, oc, lead || {}, link.remote_id);
        await sb.from("crm_sync_log").insert({ client_id: it.client_id, provider: "loxo", direction: "out", action: "call.logged", local_id: oc.lead_id, remote_id: link.remote_id, ok: res.ok, detail: res.detail || null });
        if (res.ok) sent++; else { ok = false; failed++; }
      }
      await sb.from("crm_sync_queue").update(ok ? { done_at: new Date().toISOString() } : { tries: (it.tries || 0) + 1 }).eq("id", it.id);
      continue;
    }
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
      if (conn.provider === "loxo" && it.local_kind !== "lead") continue; // Loxo gets leads (and their calls) only
      const res = conn.provider === "loxo" ? await loxoPushLead(sb, conn, it.event, row, link?.remote_id || null) : await send(conn, c, it.event, link?.remote_id || origin);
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
  // Dec 31 2026: Loxo connects through firm-crm-connect; here it can only switch sending on/off or send now.
  if ((provider as string) === "loxo") {
    if (body?.action === "settings") {
      const { error } = await sb.from("firm_crm_connections").update({ push: !!body?.push }).eq("client_id", clientId).eq("provider", "loxo");
      return error ? json({ error: error.message }, 500) : json({ ok: true });
    }
    if (body?.action === "sync") return json({ ok: true, sent: await runQueue(sb, clientId) });
    // Removes a test record the app itself filed in Loxo — only leads named "NewLight Test…", only what the app created.
    if (body?.action === "remove_test" && (c.isAdmin || c.isOperator)) {
      const { data: lead } = await sb.from("firm_nl_bdr_leads").select("id, owner_name, business_name").eq("client_id", clientId).eq("id", String(body?.local_id || "")).maybeSingle();
      if (!lead || !/^newlight test/i.test(String(lead.owner_name || lead.business_name || ""))) return json({ error: "Only NewLight test leads can be removed here" }, 400);
      const { data: cn } = await sb.from("firm_crm_connections").select("*").eq("client_id", clientId).eq("provider", "loxo").maybeSingle();
      const { data: link } = await sb.from("crm_sync_links").select("remote_id").eq("client_id", clientId).eq("provider", "loxo").eq("local_kind", "lead").eq("local_id", lead.id).maybeSingle();
      const out: string[] = [];
      for (const k of ["person", "company"] as const) {
        const { data: rows } = await sb.from("firm_crm_names").select("external_id").eq("client_id", clientId).eq("provider", "loxo").eq("kind", k).eq("name_key", nameKey(k === "person" ? lead.owner_name : lead.business_name) || "-");
        for (const r of rows || []) {
          try { await loxoApi(cn as Conn, `/${k === "person" ? "people" : "companies"}/${encodeURIComponent(r.external_id)}`, "DELETE"); out.push(`${k} ${r.external_id} deleted`); } catch (e) { out.push(`${k} ${r.external_id}: ${(e as Error).message}`); }
          await sb.from("firm_crm_names").delete().eq("client_id", clientId).eq("provider", "loxo").eq("kind", k).eq("external_id", r.external_id);
        }
      }
      if (link) await sb.from("crm_sync_links").delete().eq("client_id", clientId).eq("provider", "loxo").eq("local_kind", "lead").eq("local_id", lead.id);
      return json({ ok: true, removed: out });
    }
    if (body?.action === "status") {
      const [{ data: cn }, { data: logs }, { count: waiting }] = await Promise.all([
        sb.from("firm_crm_connections").select("push").eq("client_id", clientId).eq("provider", "loxo").maybeSingle(),
        sb.from("crm_sync_log").select("action, ok, detail, created_at").eq("client_id", clientId).eq("provider", "loxo").eq("direction", "out").order("created_at", { ascending: false }).limit(5),
        sb.from("crm_sync_queue").select("id", { count: "exact", head: true }).eq("client_id", clientId).is("done_at", null),
      ]);
      return json({ ok: true, push: !!cn?.push, recent: logs || [], waiting: waiting || 0 });
    }
    return json({ error: "Connect Loxo in Bring your CRM → Loxo" }, 400);
  }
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
