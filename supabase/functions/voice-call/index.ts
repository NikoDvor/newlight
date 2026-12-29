// In-app calling (Dec 23 2026, Niko) — signed-in salespeople only.
//   { action: "token", client_id? }            → Twilio Voice access token (outgoing only, 1 hour)
//   { action: "prepare", lead_id, client_id? } → server-side check (DNC, opt-out, calling hours, 3 tries/24h, Medicare-cold)
//                                                 + one-time ticket the browser passes to Twilio; firm Dialers are blocked
//                                                 when the check says block, NewLight's own Dialer gets warnings only
//   { action: "recording", call_id }           → the call's recording (audio/mpeg), for people allowed to see the call
// client_id null = NewLight's own Dialer (nl_bdr_leads), else that firm's (firm_nl_bdr_leads). Rules: _shared/voiceRules.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getCaller, hasClientAccess, isAdminOrOperator } from "../_shared/auth.ts";
import { voiceAccessToken, e164 } from "../_shared/voiceToken.ts";
import { canContact } from "../_shared/voiceRules.ts";
import { consentNeed } from "../_shared/recordingConsent.ts";
import { twilioBase, twilioAuth, twilioKeys } from "../_shared/twilioGateway.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const SALES_ROLES = ["admin", "operator", "marketing_staff"];

Deno.serve(withErrorLog("voice-call", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const me = await getCaller(req, sb);
  if (!me.ok) return json({ error: me.error }, me.status);
  const body = await req.json().catch(() => ({}));
  const clientId: string | null = typeof body?.client_id === "string" ? body.client_id : null;

  // Who may call for this account.
  if (clientId) { if (!(await hasClientAccess(sb, me.userId, clientId))) return json({ error: "No access to this account" }, 403); }
  else if (!me.roles.some((r) => SALES_ROLES.includes(r))) return json({ error: "Calling is for NewLight's sales team" }, 403);

  const { data: cfg } = await sb.from("nl_voice_config").select("account_sid, api_key_sid, api_key_secret, twiml_app_sid").eq("id", 1).maybeSingle();
  if (!cfg?.api_key_secret || !cfg?.twiml_app_sid) return json({ error: "In-app calling isn't set up yet" }, 409);

  if (body?.action === "token") {
    const token = await voiceAccessToken({ accountSid: cfg.account_sid, keySid: cfg.api_key_sid, keySecret: cfg.api_key_secret, appSid: cfg.twiml_app_sid, identity: me.userId });
    return json({ token, ttl: 3600 });
  }

  if (body?.action === "prepare") {
    const leadId = typeof body?.lead_id === "string" ? body.lead_id : null;
    if (!leadId) return json({ error: "lead_id is required" }, 400);
    const table = clientId ? "firm_nl_bdr_leads" : "nl_bdr_leads";
    let q = sb.from(table).select("*").eq("id", leadId);
    if (clientId) q = q.eq("client_id", clientId);
    const { data: lead } = await q.maybeSingle();
    if (!lead || lead.released_at) return json({ error: "Lead not found" }, 404);
    const staff = await isAdminOrOperator(sb, me.userId);
    if (lead.user_id !== me.userId && !staff) {
      const { data: mgr } = clientId ? await sb.rpc("voice_can_manage", { p_user: me.userId, p_client: clientId }) : { data: false };
      if (!mgr) return json({ error: "This lead belongs to someone else" }, 403);
    }
    // Which number: the lead's own, or (NewLight's Dialer) one of the firm's listed numbers the rep clicked.
    const asked = e164(body?.to);
    const own = [lead.phone, lead.phone_normalized, lead.front_desk_phone, lead.owner_direct_phone].map(e164).filter(Boolean) as string[];
    let to = own[0] || null;
    if (asked && asked !== to) {
      if (own.includes(asked)) to = asked;
      else if (!clientId) {
        const n = asked.slice(-10); const l4 = n.slice(-4);
        const same = (v: unknown) => String(v || "").replace(/\D/g, "").slice(-10) === n;
        const { data: cs } = await sb.from("nl_lead_pool_contacts").select("mobile_phone, landline_phone, phone").or(`mobile_phone.ilike.*${l4},landline_phone.ilike.*${l4},phone.ilike.*${l4}`).limit(500);
        let ok = (cs || []).some((c: any) => same(c.mobile_phone) || same(c.landline_phone) || same(c.phone));
        if (!ok) { const { data: fs } = await sb.from("nl_lead_pool_firms").select("main_phone").ilike("main_phone", `%${l4}`).limit(500); ok = (fs || []).some((f: any) => same(f.main_phone)); }
        if (!ok) return json({ error: "That number isn't on this lead" }, 400);
        to = asked;
      } else return json({ error: "That number isn't on this lead" }, 400);
    }
    if (!to) return json({ error: "This lead has no valid US phone number" }, 400);
    const n10 = to.slice(-10);
    const { data: num } = await sb.from("voice_numbers").select("phone").filter("client_id", clientId ? "eq" : "is", clientId ?? null).order("is_default", { ascending: false }).limit(1).maybeSingle();
    if (!num?.phone) return json({ error: "No calling number for this account yet" }, 409);

    // Server-side facts.
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const [dnc, opt, recent, fcs] = await Promise.all([
      clientId ? sb.from("firm_dnc").select("phone_normalized").eq("client_id", clientId).eq("phone_normalized", n10).limit(1) : sb.from("nl_dnc_numbers").select("phone_normalized").eq("phone_normalized", n10).limit(1),
      sb.from("nl_sms_optouts").select("phone_normalized, client_id").eq("phone_normalized", n10).limit(5),
      sb.from("voice_calls").select("id", { count: "exact", head: true }).eq("to_number", to).neq("status", "prepared").gte("created_at", since),
      clientId ? sb.from("firm_compliance_settings").select("calling_start, calling_end, dialer_settings").eq("client_id", clientId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const { data: acct } = clientId ? await sb.from("clients").select("firm_type").eq("id", clientId).maybeSingle() : { data: null };
    const ds = (fcs as any).data?.dialer_settings || {};
    if (clientId && !ds.in_app_calling) return json({ error: "In-app calling is off for this account" }, 409);
    const medicare = clientId && (lead.close_product === "medicare" || /medicare/i.test(String(lead.intake?.product_line || "")));
    const check = canContact({
      channel: "call", state: lead.state, attempts24h: (recent as any).count || 0,
      dnc: ((dnc as any).data || []).length > 0,
      medicareCold: !!medicare && !["inquiry", "consented", "firm_customer"].includes(String(lead.contact_basis || "")),
      firmStart: (fcs as any).data?.calling_start, firmEnd: (fcs as any).data?.calling_end,
      mode: clientId ? (ds.out_of_state === "warn" ? "warn" : "enforce") : "warn",
      recruiter: (acct as any)?.firm_type === "recruiter",
    });
    // A text opt-out isn't a call opt-out; it's shown as a warning so the rep knows.
    const warnings = [...check.reasons];
    if (((opt as any).data || []).some((o: any) => !o.client_id || o.client_id === clientId)) warnings.push("They opted out of texts");
    if (check.level === "block") return json({ error: "Not callable right now", reasons: check.reasons, next_open: check.nextOpen }, 409);

    const record = !!clientId && !!ds.record_calls;
    const need = record ? consentNeed(lead.state, null, !!medicare) : null;
    const ticket = `vt_${hex(20)}`;
    const { data: row, error } = await sb.from("voice_calls").insert({
      client_id: clientId, user_id: me.userId, lead_id: lead.id, to_number: to, from_number: num.phone,
      ticket_hash: await sha256(ticket), status_key: hex(16), ticket_expires_at: new Date(Date.now() + 120_000).toISOString(),
      record, consent_need: need, warnings,
    }).select("id").single();
    if (error) return json({ error: "Couldn't start the call" }, 500);
    return json({ ticket, call_id: row.id, from: num.phone, warnings, record, consent_need: need, local_time: check.localLabel });
  }

  if (body?.action === "recording") {
    const callId = typeof body?.call_id === "string" ? body.call_id : null;
    const { data: c } = await sb.from("voice_calls").select("user_id, client_id, recording_sid").eq("id", callId).maybeSingle();
    if (!c?.recording_sid) return json({ error: "No recording" }, 404);
    const staff = await isAdminOrOperator(sb, me.userId);
    if (c.user_id !== me.userId && !staff && !(c.client_id && (await hasClientAccess(sb, me.userId, c.client_id)))) return json({ error: "Not allowed" }, 403);
    const k = twilioKeys();
    const r = await fetch(`${twilioBase()}/Recordings/${encodeURIComponent(c.recording_sid)}.mp3`, { headers: twilioAuth(k.gatewayKey, k.connKey) });
    if (!r.ok) return json({ error: `Twilio said ${r.status}` }, 502);
    return new Response(r.body, { headers: { ...cors, "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=300" } });
  }

  return json({ error: "Unknown action" }, 400);
}));
