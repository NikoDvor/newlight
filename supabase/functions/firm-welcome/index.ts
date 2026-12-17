// Sends a firm owner the "you're live" email once Activation Meeting (4) has activated their account (Dec 16 2026).
// Admin/operator only. Once per firm: a second call is skipped unless resend is true.
// Wording lives in _shared/firmWelcome.ts; the send goes through deliverEmail (logged in email_send_log).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { requireStaff, authJson } from "../_shared/auth.ts";
import { deliverEmail } from "../_shared/sendLog.ts";
import { firmWelcome, repGoLive } from "../_shared/firmWelcome.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const APP = "https://newlight-app.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const staff = await requireStaff(req, sb);
  if (!staff.ok) return authJson(staff, corsHeaders);

  const body = await req.json().catch(() => ({}));
  const clientId = typeof body?.client_id === "string" ? body.client_id : null;
  if (!clientId) return json({ error: "client_id is required" }, 400);

  const { data: c } = await sb.from("clients").select("id, business_name, owner_name, owner_email, is_demo, status, service_package").eq("id", clientId).maybeSingle();
  if (!c) return json({ error: "Firm not found" }, 404);
  if (c.is_demo) return json({ sent: false, skipped: "demo firm" });

  // Dec 17 2026: tell the salesman who booked this firm that it's live (once per firm).
  const rep = await notifyRep(sb, clientId, c.business_name || "Your client", staff.userId).catch((e) => ({ status: "failed", detail: String(e?.message || e) }));
  const to = String(c.owner_email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ sent: false, skipped: "no owner email", rep });

  if (body?.resend !== true) {
    const { data: prior } = await sb.from("email_send_log").select("id").eq("template_name", "firm-welcome")
      .eq("status", "sent").eq("metadata->>client_id", clientId).limit(1);
    if ((prior || []).length) return json({ sent: false, skipped: "already sent", rep });
  }

  // The owner's booking link: their calendar in this firm, else the firm's first calendar.
  const { data: owner } = await sb.from("firm_team_members").select("user_id").eq("client_id", clientId)
    .ilike("email", to).neq("status", "removed").limit(1).maybeSingle();
  let slug: string | null = null;
  if (owner?.user_id) {
    const { data: cal } = await sb.from("firm_bdr_calendars").select("booking_slug").eq("client_id", clientId).eq("user_id", owner.user_id)
      .eq("is_template", false).order("created_at").limit(1).maybeSingle();
    slug = cal?.booking_slug || null;
  }
  if (!slug) {
    const { data: cal } = await sb.from("firm_bdr_calendars").select("booking_slug").eq("client_id", clientId)
      .eq("is_template", false).not("booking_slug", "is", null).order("created_at").limit(1).maybeSingle();
    slug = cal?.booking_slug || null;
  }

  const { data: items } = await sb.from("firm_monitor_items").select("title").eq("client_id", clientId)
    .eq("kind", "setup").eq("status", "open").order("created_at");

  const mail = firmWelcome({
    firmName: c.business_name || "Your firm",
    ownerName: c.owner_name,
    bookingUrl: slug ? `${APP}/meet/${slug}` : null,
    appUrl: APP,
    checklist: (items || []).map((x: any) => String(x.title || "")),
  });
  const r = await deliverEmail({ to, ...mail, template: "firm-welcome", meta: { client_id: clientId, sent_by: staff.userId } });
  await sb.from("audit_logs").insert({ user_id: staff.userId, client_id: clientId, action: "firm_welcome_email", module: "firm_workspaces", status: r.status, metadata: { to, detail: r.detail } });
  return json({ sent: r.ok, status: r.status, detail: r.detail, booking_url: slug ? `${APP}/meet/${slug}` : null, rep });
});

const PKG: Record<string, string> = { growth: "Growth", cc: "Command Center", command_center: "Command Center", ent: "Enterprise", enterprise: "Enterprise" };

// The booking salesman: the lead that this firm's account was built from (else the deal's owner).
async function notifyRep(sb: any, clientId: string, firmName: string, staffId: string): Promise<{ status: string; detail?: string }> {
  const { data: prior } = await sb.from("audit_logs").select("id").eq("action", "firm_live_rep_notice").eq("client_id", clientId).limit(1);
  if ((prior || []).length) return { status: "already" };
  const { data: lead } = await sb.from("nl_bdr_leads").select("user_id").eq("provisioned_client_id", clientId).not("user_id", "is", null).limit(1).maybeSingle();
  let repId: string | null = lead?.user_id || null;
  if (!repId) {
    const { data: deal } = await sb.from("crm_deals").select("assigned_user").eq("provisioned_client_id", clientId).not("assigned_user", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    repId = deal?.assigned_user || null;
  }
  if (!repId) return { status: "no salesman" };
  const { data: cl } = await sb.from("clients").select("service_package").eq("id", clientId).maybeSingle();
  const { data: prof } = await sb.from("employee_profiles").select("full_name").eq("user_id", repId).limit(1).maybeSingle();
  const { data: u } = await sb.auth.admin.getUserById(repId);
  await sb.from("notifications").insert({
    client_id: null, recipient_user_id: repId, type: "success", title: `${firmName} is live`,
    message: `Your client finished their activation meeting. The demo you showed them is now their real account.`,
    linked_type: "client", linked_id: clientId, is_read: false,
  });
  let status = "notified";
  const email = u?.user?.email || null;
  if (email) {
    const mail = repGoLive({ repName: prof?.full_name || null, firmName, packageLabel: PKG[String(cl?.service_package || "")] || null, appUrl: APP });
    const r = await deliverEmail({ to: email, ...mail, template: "firm-live-rep", meta: { client_id: clientId, rep_user_id: repId } });
    status = r.ok ? "notified + emailed" : `notified; email ${r.status}`;
  }
  await sb.from("audit_logs").insert({ user_id: staffId, client_id: clientId, action: "firm_live_rep_notice", module: "firm_workspaces", status: "done", metadata: { rep_user_id: repId, status } });
  return { status };
}
