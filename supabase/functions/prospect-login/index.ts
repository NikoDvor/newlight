// Prospect login (Admin → Clients → Prospects). Discovery Meeting (1) creates the prospect's app + login but sends them
// nothing; this lets an admin see the login email and send the client a link to set their OWN password.
//   action "get"   → { email, has_logged_in, invite_status, app_url }
//   action "link"  → same + a one-time set-password link (admin copies it and sends it themselves)
//   action "email" → emails the client the set-password link (standard reset email) and marks login sent
// SECURITY: admin/operator only. Never sets or reveals a password.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireStaff, authJson } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const APP = "https://newlight-app.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const auth = await requireStaff(req, admin);
  if (!auth.ok) return authJson(auth, corsHeaders);

  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  const clientId = typeof body.client_id === "string" ? body.client_id : "";
  const action = body.action === "link" || body.action === "email" ? body.action : "get";
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return json({ error: "client_id required" }, 400);

  const { data: client } = await admin.from("clients")
    .select("id, business_name, workspace_slug, owner_email, invite_status").eq("id", clientId).maybeSingle();
  if (!client) return json({ error: "Client not found" }, 404);

  // The client's own login = the client_owner on this sub-account.
  const { data: owners } = await admin.from("user_roles").select("user_id, created_at")
    .eq("client_id", clientId).eq("role", "client_owner").order("created_at", { ascending: true }).limit(1);
  const ownerId = owners?.[0]?.user_id as string | undefined;
  if (!ownerId) return json({ error: "This sub-account has no client login yet" }, 404);
  const { data: u, error: uErr } = await admin.auth.admin.getUserById(ownerId);
  if (uErr || !u?.user?.email) return json({ error: "Client login not found" }, 404);
  const email = u.user.email;

  const base = {
    email,
    has_logged_in: Boolean((u.user as any).last_sign_in_at),
    invite_status: client.invite_status,
    app_url: `${APP}/w/${client.workspace_slug}`,
  };
  if (action === "get") return json(base);

  const redirectTo = `${APP}/reset-password`;
  if (action === "link") {
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo } });
    if (error) return json({ error: error.message }, 400);
    await admin.from("clients").update({ invite_status: "login_sent" }).eq("id", clientId);
    await admin.from("audit_logs").insert({ action: "prospect_login_link_created", client_id: clientId, module: "clients", user_id: auth.userId });
    return json({ ...base, invite_status: "login_sent", link: (data as any)?.properties?.action_link || null });
  }

  // action === "email": Supabase sends its standard "reset password" email to the client's own address.
  const { error } = await admin.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return json({ error: error.message }, 400);
  await admin.from("clients").update({ invite_status: "login_sent" }).eq("id", clientId);
  await admin.from("audit_logs").insert({ action: "prospect_login_emailed", client_id: clientId, module: "clients", user_id: auth.userId });
  return json({ ...base, invite_status: "login_sent", emailed: true });
});
