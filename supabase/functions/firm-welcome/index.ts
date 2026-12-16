// Sends a firm owner the "you're live" email once Form 4 has activated their account (Dec 16 2026).
// Admin/operator only. Once per firm: a second call is skipped unless resend is true.
// Wording lives in _shared/firmWelcome.ts; the send goes through deliverEmail (logged in email_send_log).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { requireStaff, authJson } from "../_shared/auth.ts";
import { deliverEmail } from "../_shared/sendLog.ts";
import { firmWelcome } from "../_shared/firmWelcome.ts";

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

  const { data: c } = await sb.from("clients").select("id, business_name, owner_name, owner_email, is_demo, status").eq("id", clientId).maybeSingle();
  if (!c) return json({ error: "Firm not found" }, 404);
  if (c.is_demo) return json({ sent: false, skipped: "demo firm" });
  const to = String(c.owner_email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ sent: false, skipped: "no owner email" });

  if (body?.resend !== true) {
    const { data: prior } = await sb.from("email_send_log").select("id").eq("template_name", "firm-welcome")
      .eq("status", "sent").eq("metadata->>client_id", clientId).limit(1);
    if ((prior || []).length) return json({ sent: false, skipped: "already sent" });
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
  return json({ sent: r.ok, status: r.status, detail: r.detail, booking_url: slug ? `${APP}/meet/${slug}` : null });
});
