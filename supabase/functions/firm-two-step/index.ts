// Two-step sign-in by email or text code (Dec 23 2026, Niko). { client_id, action: "send" } emails or texts a
// 6-digit code to the signed-in person (the firm picks email or text in its settings); { client_id, action: "verify",
// code } checks it and marks THIS login session as verified for 12 hours (firm_two_step_sessions, keyed on the
// token's session_id), which the database's "two-step sign-in" policies read. Rules in _shared/twoStepRules.ts.
import { brandForClient } from "../_shared/firmBrandLookup.ts";
import { brandedHtmlFromText } from "../_shared/emailBrand.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getCaller } from "../_shared/auth.ts";
import { deliverEmail, deliverSms } from "../_shared/sendLog.ts";
import { CODE_MINUTES, MAX_SENDS_PER_HOUR, SESSION_HOURS, codeUsable, jwtSessionId, makeCode, maskTo, sha256, twoStepApplies, type TwoStepMethod, signInLink } from "../_shared/twoStepRules.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// NewLight staff: email code to their login email, same 12-hour verified session (firm_two_step_sessions).
const STAFF_CLIENT = "00000000-0000-0000-0000-0000000000ff";
async function staffStep(sb: any, userId: string, sessionId: string, body: any): Promise<Response> {
  const { data: isStaff } = await sb.rpc("is_newlight_staff_user", { p_user: userId });
  if (isStaff !== true) return json({ ok: true, required: false });
  const { data: u } = await sb.auth.admin.getUserById(userId);
  const email = String(u?.user?.email || "");
  if (body?.action === "send") {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await sb.from("firm_two_step_codes").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
    if ((count || 0) >= MAX_SENDS_PER_HOUR) return json({ error: "Too many codes this hour. Wait a bit, then try again." }, 429);
    if (!email) return json({ error: "There's no email on your login." }, 400);
    const code = makeCode(crypto.getRandomValues(new Uint32Array(1)));
    const { error } = await sb.from("firm_two_step_codes").insert({
      user_id: userId, client_id: STAFF_CLIENT, session_id: sessionId, method: "email", sent_to: maskTo(email, "email"),
      code_hash: await sha256(`${sessionId}:${code}`), expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
    });
    if (error) return json({ error: error.message }, 500);
    const link = signInLink(body?.origin, body?.return_path, code);
    const text = `${code} is your NewLight sign-in code.${link ? `\n\nOr tap to sign in on this device: ${link}` : ""}\n\nIt expires in ${CODE_MINUTES} minutes. If you didn't try to sign in, change your password and tell Niko.`;
    const r2 = await deliverEmail({ to: email, subject: `Your NewLight sign-in code: ${code}`, text, template: "staff-two-step", meta: {} } as any);
    if (!r2?.ok) return json({ error: `Couldn't send the code (${r2?.detail || r2?.status || "send failed"})` }, 502);
    return json({ ok: true, required: true, sent_to: maskTo(email, "email"), method: "email" });
  }
  if (body?.action === "verify") return verifyCode(sb, { userId }, sessionId, body);
  return json({ error: "Unknown action" }, 400);
}
async function verifyCode(sb: any, c: { userId: string }, sessionId: string, body: any): Promise<Response> {
    const code = String(body?.code || "").replace(/\D/g, "").slice(0, 6);
    const { data: last } = await sb.from("firm_two_step_codes").select("id, code_hash, expires_at, attempts, used_at")
      .eq("user_id", c.userId).eq("session_id", sessionId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!last || !codeUsable(last)) return json({ error: "That code has expired. Send a new one." }, 400);
    if (code.length !== 6 || (await sha256(`${sessionId}:${code}`)) !== last.code_hash) {
      await sb.from("firm_two_step_codes").update({ attempts: last.attempts + 1 }).eq("id", last.id);
      return json({ error: "That code didn't match." }, 400);
    }
    await sb.from("firm_two_step_codes").update({ used_at: new Date().toISOString() }).eq("id", last.id);
    const { error } = await sb.from("firm_two_step_sessions").upsert({ session_id: sessionId, user_id: c.userId, verified_at: new Date().toISOString(), expires_at: new Date(Date.now() + SESSION_HOURS * 3600_000).toISOString() }, { onConflict: "session_id" });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, verified: true });
  }


Deno.serve(withErrorLog("firm-two-step", async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const c = await getCaller(req, sb);
  if (!c.ok) return json({ error: c.error }, c.status);
  const sessionId = jwtSessionId((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  if (!sessionId) return json({ error: "Sign in again" }, 401);
  const body = await req.json().catch(() => ({}));
  // Dec 28 2026 (Niko): NewLight staff get the same email code before the admin or staff portal opens.
  if (body?.staff === true) return staffStep(sb, c.userId, sessionId, body);
  const clientId = String(body?.client_id || "");

  const [{ data: s }, { data: m }, { data: r }, { data: u }, { data: mgr }] = await Promise.all([
    sb.from("firm_compliance_settings").select("two_step_scope, two_step_method").eq("client_id", clientId).maybeSingle(),
    sb.from("firm_team_members").select("position, phone, email, status").eq("client_id", clientId).eq("user_id", c.userId).neq("status", "removed").maybeSingle(),
    sb.from("user_roles").select("role").eq("user_id", c.userId).eq("client_id", clientId).maybeSingle(),
    sb.auth.admin.getUserById(c.userId),
    sb.rpc("firm_user_manages", { p_user_id: c.userId, p_client_id: clientId }),
  ]);
  if (!m && !r) return json({ error: "You are not on this firm's team" }, 403);
  if (!twoStepApplies(s?.two_step_scope, { role: r?.role, position: m?.position, manager: mgr === true })) return json({ ok: true, required: false });
  const email = String(u?.user?.email || m?.email || "");
  const phone = String(m?.phone || u?.user?.phone || "");
  // Text codes need a phone number; someone without one gets the code by email instead of being locked out.
  const method: TwoStepMethod = s?.two_step_method === "sms" && phone.replace(/\D/g, "").length >= 10 ? "sms" : "email";

  if (body?.action === "send") {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await sb.from("firm_two_step_codes").select("id", { count: "exact", head: true }).eq("user_id", c.userId).gte("created_at", since);
    if ((count || 0) >= MAX_SENDS_PER_HOUR) return json({ error: "Too many codes this hour. Wait a bit, then try again." }, 429);
    const dest = method === "sms" ? phone : email;
    if (!dest) return json({ error: method === "sms" ? "There's no phone number on your profile. Ask your manager to add one." : "There's no email on your login." }, 400);
    const code = makeCode(crypto.getRandomValues(new Uint32Array(1)));
    const { error } = await sb.from("firm_two_step_codes").insert({
      user_id: c.userId, client_id: clientId, session_id: sessionId, method, sent_to: maskTo(dest, method),
      code_hash: await sha256(`${sessionId}:${code}`), expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
    });
    if (error) return json({ error: error.message }, 500);
    // Dec 26 2026 (white label): the code comes in the firm's name, logo and color; never NewLight's.
    const brand = await brandForClient(sb, clientId);
    const name = brand?.name || "your firm";
    const fromName = brand?.name || null;
    const r2 = method === "sms"
      ? await deliverSms({ to: dest, body: `${code} is your ${name} sign-in code. It expires in ${CODE_MINUTES} minutes. Don't share it.`, template: "firm-two-step", meta: { client_id: clientId } } as any)
      : await (async () => {
          const link = signInLink(body?.origin, body?.return_path, code);
          const text = `${code} is your sign-in code for ${name}.${link ? `\n\nOr tap to sign in on this device: ${link}` : ""}\n\nIt expires in ${CODE_MINUTES} minutes. If you didn't try to sign in, change your password.`;
          return deliverEmail({ to: dest, subject: `Your ${name} sign-in code: ${code}`, text, html: brand ? brandedHtmlFromText(text, brand) : undefined, fromName, template: "firm-two-step", meta: { client_id: clientId } });
        })();
    if (!r2?.ok) return json({ error: `Couldn't send the code (${r2?.detail || r2?.status || "send failed"})` }, 502);
    return json({ ok: true, required: true, sent_to: maskTo(dest, method), method });
  }

  if (body?.action === "verify") return verifyCode(sb, c, sessionId, body);
  return json({ error: "Unknown action" }, 400);
}));
