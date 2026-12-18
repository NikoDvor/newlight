// Dec 18 2026: with { report_id } it emails the final report FILE Jordan uploaded (weekly or monthly, AI Growth Advisor →
// Reports) as an attachment and marks that client_reports row sent. Without it, the older text-only monthly path below.
// Monthly client report: Jordan reviews it in AI Growth Advisor → Reports and presses Send (Dec 18 2026, Niko).
// Staff only. The recipient is always the client's owner email on file (never taken from the request), the email
// goes out from NewLight <team@newlightgen.com> through deliverEmail (logged in email_send_log), and the send is
// recorded in client_reports (report_type 'monthly', status 'sent') so the app shows "Sent" and doesn't nag again.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { deliverEmail } from "../_shared/sendLog.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await asUser.auth.getUser();
    if (!u.user) return json({ error: "Sign in first." }, 401);
    const sb = createClient(url, service);
    const { data: roles } = await sb.from("user_roles").select("role").eq("user_id", u.user.id);
    if (!(roles || []).some((r: any) => ["admin", "operator"].includes(r.role))) return json({ error: "Only NewLight staff can send reports." }, 403);

    const b = await req.json().catch(() => ({}));
    if (b.report_id) {
      const id = String(b.report_id);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Missing report." }, 400);
      const { data: row } = await sb.from("client_reports").select("id, client_id, report_type, report_data").eq("id", id).maybeSingle();
      const path = String((row as any)?.report_data?.file_path || "");
      if (!row || !path) return json({ error: "Upload the final report first." }, 404);
      const { data: c } = await sb.from("clients").select("business_name, owner_name, owner_email, former_client_at").eq("id", row.client_id).maybeSingle();
      if (!c) return json({ error: "Client not found." }, 404);
      if (c.former_client_at) return json({ error: "This is a former client." }, 409);
      const to = String(c.owner_email || "").trim();
      if (!to) return json({ error: "No owner email on file for this client." }, 409);
      const { data: file, error: fe } = await sb.storage.from("client-reports").download(path);
      if (fe || !file) return json({ error: "Couldn't read the uploaded file." }, 500);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length > 25 * 1024 * 1024) return json({ error: "The file is too large to email (25 MB max)." }, 413);
      let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const name = String((row as any).report_data.file_name || "report.pdf");
      const label = String((row as any).report_data.label || (row.report_type === "weekly" ? "weekly" : "monthly"));
      const note = String(b.note || "").slice(0, 2000).trim();
      const first = String(c.owner_name || "").split(" ")[0] || "there";
      const kindWord = row.report_type === "weekly" ? "weekly" : "monthly";
      const body = `Hi ${first},\n\n${note ? `${note}\n\n` : ""}Your ${kindWord} results report (${label}) is attached.\n\nAny questions, just reply.\n\nThe NewLight service team`;
      const html = `<!DOCTYPE html><html><body style="margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111;"><div style="max-width:600px;margin:0 auto;padding:28px 22px;"><h1 style="font-size:20px;margin:0 0 14px;">${esc(c.business_name || "Your")} · ${esc(label)}</h1><div style="font-size:14px;line-height:1.6;white-space:pre-wrap;">${esc(body)}</div></div></body></html>`;
      const r = await deliverEmail({ to, subject: `Your ${kindWord} results from NewLight · ${label}`, text: body, html, template: `client-${kindWord}-report`,
        attachments: [{ filename: name, content: btoa(bin), content_type: file.type || undefined }], meta: { client_id: row.client_id, report_id: id }, testContext: String(c.business_name || "") });
      if (!r.ok) return json({ error: `Not sent (${r.status}${r.detail ? `: ${r.detail}` : ""}).` }, 502);
      await sb.from("client_reports").update({ status: "sent", report_data: { ...(row as any).report_data, to, sent_at: new Date().toISOString(), sent_by: u.user.id, note } }).eq("id", id);
      return json({ ok: true, to });
    }
    const clientId = String(b.client_id || ""), month = String(b.month || "");
    const text = String(b.text || "").slice(0, 20000), note = String(b.note || "").slice(0, 2000).trim();
    if (!/^[0-9a-f-]{36}$/i.test(clientId) || !/^\d{4}-\d{2}$/.test(month) || !text.trim()) return json({ error: "Missing report." }, 400);
    const { data: c } = await sb.from("clients").select("business_name, owner_name, owner_email, former_client_at").eq("id", clientId).maybeSingle();
    if (!c) return json({ error: "Client not found." }, 404);
    if (c.former_client_at) return json({ error: "This is a former client." }, 409);
    const to = String(c.owner_email || "").trim();
    if (!to) return json({ error: "No owner email on file for this client." }, 409);

    const [y, m] = month.split("-").map(Number);
    const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    const first = String(c.owner_name || "").split(" ")[0] || "there";
    const body = `Hi ${first},\n\n${note ? `${note}\n\n` : ""}${text}\n\nAny questions, just reply.\n\nThe NewLight service team`;
    const html = `<!DOCTYPE html><html><body style="margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111;"><div style="max-width:600px;margin:0 auto;padding:28px 22px;">
      <h1 style="font-size:20px;margin:0 0 14px;">${esc(c.business_name || "Your")} · ${esc(label)} results</h1>
      <div style="font-size:14px;line-height:1.6;white-space:pre-wrap;">${esc(body)}</div>
      <p style="font-size:12px;color:#9ca3af;margin-top:28px;">Full report any time: AI Growth Advisor → Reports in your NewLight account.</p></div></body></html>`;
    const r = await deliverEmail({ to, subject: `Your ${label} results from NewLight`, text: body, html, template: "client-monthly-report", meta: { client_id: clientId, month }, testContext: String(c.business_name || "") });
    if (!r.ok) return json({ error: `Not sent (${r.status}${r.detail ? `: ${r.detail}` : ""}).` }, 502);

    const periodStart = new Date(Date.UTC(y, m - 1, 1)).toISOString(), periodEnd = new Date(Date.UTC(y, m, 1)).toISOString();
    await sb.from("client_reports").insert({ client_id: clientId, report_type: "monthly", period_start: periodStart, period_end: periodEnd, status: "sent",
      report_data: { month, to, sent_at: new Date().toISOString(), sent_by: u.user.id, text: body } });
    return json({ ok: true, to });
  } catch (e) {
    console.error("[client-report-send]", (e as Error).message);
    return json({ error: "Something went wrong." }, 500);
  }
});
