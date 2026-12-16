// ops-alerts (Dec 16 2026): every 15 minutes (x-cron-secret), emails NewLight's team about new support messages
// from firms and new app errors, once each (alerted_at). Sent through deliverEmail so every send is logged.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { cronAuthorized, requireStaff } from "../_shared/auth.ts";
import { deliverEmail } from "../_shared/sendLog.ts";

const OPS = "team@newlightgen.com";
const APP = "https://newlight-app.com/admin/app-health";
const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const esc = (s: string) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    if (!(await cronAuthorized(req, sb))) {
      const c = await requireStaff(req, sb);
      if (!c.ok) return json({ error: c.error }, c.status);
    }
    const [{ data: reqs }, { data: errs }] = await Promise.all([
      sb.from("support_requests").select("id, client_id, name, email, kind, message, page_url, created_at").is("alerted_at", null).order("created_at").limit(50),
      sb.from("app_errors").select("id, client_id, message, url, count, first_seen").is("alerted_at", null).is("resolved_at", null).order("first_seen").limit(50),
    ]);
    if (!(reqs || []).length && !(errs || []).length) return json({ ok: true, sent: false });
    const ids = [...new Set([...(reqs || []), ...(errs || [])].map((x: any) => x.client_id).filter(Boolean))];
    const { data: firms } = ids.length ? await sb.from("clients").select("id, business_name, is_demo").in("id", ids) : { data: [] };
    const F = new Map((firms || []).map((f: any) => [f.id, `${f.business_name}${f.is_demo ? " (demo)" : ""}`]));
    const firmOf = (id: string | null) => (id ? F.get(id) || "a firm" : "NewLight");

    const lines: string[] = [];
    const html: string[] = [];
    if ((reqs || []).length) {
      lines.push(`${reqs!.length} new support message${reqs!.length > 1 ? "s" : ""}:`);
      html.push(`<h3 style="margin:0 0 8px">${reqs!.length} new support message${reqs!.length > 1 ? "s" : ""}</h3>`);
      for (const r of reqs!) {
        lines.push(`- [${r.kind}] ${r.name || r.email} at ${firmOf(r.client_id)}: ${String(r.message).slice(0, 300)}`);
        html.push(`<p style="margin:0 0 10px"><b>${esc(r.kind)}</b> · ${esc(r.name || r.email || "")} at ${esc(firmOf(r.client_id))}${r.page_url ? ` · ${esc(r.page_url)}` : ""}<br>${esc(String(r.message).slice(0, 600))}</p>`);
      }
    }
    if ((errs || []).length) {
      lines.push("", `${errs!.length} new app error${errs!.length > 1 ? "s" : ""}:`);
      html.push(`<h3 style="margin:16px 0 8px">${errs!.length} new app error${errs!.length > 1 ? "s" : ""}</h3>`);
      for (const e of errs!) {
        lines.push(`- ${String(e.message).slice(0, 200)} (${e.url || "?"}, ${firmOf(e.client_id)}, ${e.count}x)`);
        html.push(`<p style="margin:0 0 8px;font-family:monospace;font-size:12px">${esc(String(e.message).slice(0, 300))}<br><span style="color:#888">${esc(e.url || "?")} · ${esc(firmOf(e.client_id))} · ${e.count}×</span></p>`);
      }
    }
    lines.push("", `Open: ${APP}`);
    html.push(`<p style="margin-top:16px"><a href="${APP}">Open Support &amp; App Health</a></p>`);
    const subject = [(reqs || []).length ? `${reqs!.length} support` : "", (errs || []).length ? `${errs!.length} error${errs!.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" + ");
    const r = await deliverEmail({ to: OPS, subject: `NewLight app: ${subject}`, text: lines.join("\n"), html: `<div style="font-family:Arial,sans-serif;font-size:14px">${html.join("")}</div>`, template: "ops-alerts" });
    // Mark them either way: a failed send is in email_send_log, and the page still lists them.
    const now = new Date().toISOString();
    if ((reqs || []).length) await sb.from("support_requests").update({ alerted_at: now }).in("id", reqs!.map((x: any) => x.id));
    if ((errs || []).length) await sb.from("app_errors").update({ alerted_at: now }).in("id", errs!.map((x: any) => x.id));
    return json({ ok: true, sent: r.ok, status: r.status, support: (reqs || []).length, errors: (errs || []).length });
  } catch (err: any) {
    return json({ error: err?.message || "Failed" }, 500);
  }
});
