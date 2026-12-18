// Public endpoint for the NewLight website tracker (public/nl-tracker.js).
// Records page views and form submissions for client websites into website_events.
// Lead forms (data-nl-lead) also create or update a CRM contact for the client, with
// lead_source "Website · <channel>" so Tracking & Attribution can follow web leads to booked and won.
// No auth by design (it is called from client websites); input is validated and size-limited,
// and only clients that have a client_websites row are accepted.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|monitor/i;

const known = new Map<string, number>(); // client_id -> expiry (ms); per warm instance
const leadHits = new Map<string, number[]>(); // visitor -> recent lead timestamps; per warm instance
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;

function cut(v: unknown, n: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s ? s.slice(0, n) : null;
}

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try { return new URL(url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return null; }
}

/** One readable channel per visit: paid > utm source > referrer > direct. */
function channelFor(us: string | null, um: string | null, refHost: string | null): string {
  const src = (us || "").toLowerCase();
  const med = (um || "").toLowerCase();
  const name = (s: string) =>
    /linkedin|lnkd/.test(s) ? "LinkedIn" :
    /google/.test(s) ? "Google" :
    /bing/.test(s) ? "Bing" :
    /facebook|fb|meta|instagram/.test(s) ? "Meta" :
    /youtube/.test(s) ? "YouTube" :
    /email|newsletter|mail/.test(s) ? "Email" :
    s ? s.charAt(0).toUpperCase() + s.slice(1, 40) : "";
  if (src) {
    const n = name(src);
    if (/cpc|ppc|paid|ads?$|display|sponsored/.test(med)) return `Paid · ${n}`;
    if (/email/.test(med)) return "Email";
    return n;
  }
  if (!refHost) return "Direct";
  if (/(^|\.)google\.|bing\.com|duckduckgo|yahoo\.|ecosia|brave\.com/.test(refHost)) return "Organic search";
  if (/chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google|copilot\.microsoft/.test(refHost)) return "AI assistants";
  if (/linkedin\.com|lnkd\.in/.test(refHost)) return "LinkedIn";
  if (/facebook\.com|instagram\.com|t\.co|twitter\.com|x\.com|youtube\.com/.test(refHost)) return "Social";
  return "Referral";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("method", { status: 405, headers: corsHeaders });
  const ok = () => new Response(null, { status: 204, headers: corsHeaders });

  try {
    if (BOT.test(req.headers.get("user-agent") || "")) return ok();
    const raw = await req.text();
    if (raw.length > 6000) return ok();
    let b: Record<string, unknown>;
    try { b = JSON.parse(raw); } catch { return ok(); }

    const clientId = cut(b.c, 40);
    const isLead = b.t === "lead";
    const type = b.t === "form_submit" || isLead ? "form_submit" : b.t === "pageview" ? "pageview" : null;
    if (!clientId || !UUID.test(clientId) || !type) return ok();

    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const now = Date.now();
    if (!((known.get(clientId) ?? 0) > now)) {
      const { data: sites } = await sb.from("client_websites").select("id, snippet_status").eq("client_id", clientId).limit(5);
      if (!sites || sites.length === 0) {
        // Dec 18 2026: sites hosted in the app (/site/<slug>) have a website_sites row instead.
        const { data: hosted } = await sb.from("website_sites").select("id").eq("client_id", clientId).limit(1);
        if (!hosted || hosted.length === 0) return ok();
      }
      known.set(clientId, now + 10 * 60_000);
      const pending = (sites || []).filter((s: { snippet_status: string | null }) => s.snippet_status !== "installed").map((s: { id: string }) => s.id);
      if (pending.length) {
        await sb.from("client_websites").update({ snippet_status: "installed", snippet_installed: true }).in("id", pending);
      }
    }

    const referrer = cut(b.r, 500);
    const refHost = hostOf(referrer);
    const us = cut(b.us, 100), um = cut(b.um, 100), uc = cut(b.uc, 150);

    const channel = channelFor(us, um, refHost);
    const path = cut(b.p, 300) || "/";
    const visitorId = cut(b.v, 64);

    await sb.from("website_events").insert({
      client_id: clientId,
      event_type: type,
      path,
      referrer_host: refHost,
      utm_source: us,
      utm_medium: um,
      utm_campaign: uc,
      channel,
      visitor_id: visitorId,
      session_id: cut(b.s, 64),
      form_name: type === "form_submit" ? cut(b.f, 80) : null,
      // H1 standard (page views only; absent when the tracker couldn't read it)
      h1_text: type === "pageview" && typeof b.h1 === "string" ? cut(b.h1, 200) : null,
      h1_bold: type === "pageview" && typeof b.hb === "boolean" ? b.hb : null,
      h1_count: type === "pageview" && typeof b.hc === "number" && Number.isFinite(b.hc) ? Math.max(0, Math.min(50, Math.round(b.hc))) : null,
    });

    if (isLead) await saveLead(sb, clientId, b, { channel, path, visitorId, form: cut(b.f, 80) });
    return ok();
  } catch (_e) {
    return ok(); // never break the client's website
  }
});

/** Lead form → CRM contact (deduped by email, then phone), note with the message, activity log. */
async function saveLead(
  sb: any,
  clientId: string,
  b: Record<string, unknown>,
  ctx: { channel: string; path: string; visitorId: string | null; form: string | null },
) {
  const email = (cut(b.le, 200) || "").toLowerCase();
  const phone = cut(b.lp, 40);
  const validEmail = email && EMAIL.test(email) ? email : null;
  const digits = (phone || "").replace(/\D/g, "");
  const validPhone = digits.length >= 7 && digits.length <= 15 ? phone : null;
  if (!validEmail && !validPhone) return; // nothing to follow up on

  // Simple flood guard: at most 3 leads per visitor per hour (per warm instance).
  if (ctx.visitorId) {
    const now = Date.now();
    const hits = (leadHits.get(ctx.visitorId) || []).filter((t) => now - t < 3_600_000);
    if (hits.length >= 3) return;
    hits.push(now);
    leadHits.set(ctx.visitorId, hits);
  }

  const name = cut(b.ln, 120);
  const message = cut(b.lm, 2000);
  const source = `Website · ${ctx.channel}`;

  let contactId: string | null = null;
  if (validEmail) {
    const { data } = await sb.from("crm_contacts").select("id").eq("client_id", clientId).ilike("email", validEmail.replace(/[%_\\]/g, "\\$&")).limit(1);
    contactId = data?.[0]?.id ?? null;
  }
  if (!contactId && validPhone) {
    const { data } = await sb.from("crm_contacts").select("id").eq("client_id", clientId).eq("phone", validPhone).limit(1);
    contactId = data?.[0]?.id ?? null;
  }

  const isNew = !contactId;
  if (isNew) {
    const { data, error } = await sb.from("crm_contacts").insert({
      client_id: clientId,
      full_name: name || validEmail || validPhone,
      email: validEmail,
      phone: validPhone,
      lead_source: source, // first touch; never overwritten for existing contacts
      first_contact_date: new Date().toISOString(),
      last_interaction_date: new Date().toISOString(),
      tags: ["website-lead"],
    }).select("id").single();
    if (error || !data) return;
    contactId = data.id;
  } else {
    await sb.from("crm_contacts").update({ last_interaction_date: new Date().toISOString() }).eq("id", contactId);
  }

  if (message) {
    await sb.from("crm_notes").insert({ client_id: clientId, contact_id: contactId, content: `Website form (${ctx.path}): ${message}` });
  }
  await sb.from("crm_activities").insert({
    client_id: clientId,
    contact_id: contactId,
    related_type: "contact",
    related_id: contactId,
    activity_type: "website_form",
    activity_note: `${isNew ? "New lead from" : "Returning contact submitted"} ${ctx.form ? `"${ctx.form}" ` : ""}form on ${ctx.path} · ${ctx.channel}`,
  });
  // Dec 17 2026: a website lead alerts someone (it used to stop at the CRM). In-app alert to NewLight's admins and
  // the firm's own team. No contact details in the alert text beyond the name.
  if (isNew) {
    try {
      const { data: cl } = await sb.from("clients").select("business_name").eq("id", clientId).maybeSingle();
      const firm = (cl as any)?.business_name || "A client";
      const who = (name || "").trim() || "Someone";
      const title = `New website lead · ${firm}`;
      const message = `${who} filled in ${ctx.form ? `"${ctx.form}"` : "a form"} on ${ctx.path} (${ctx.channel}). Follow up today.`;
      const [{ data: admins }, { data: team }] = await Promise.all([
        sb.from("user_roles").select("user_id").eq("role", "admin"),
        sb.from("workspace_users").select("user_id").eq("client_id", clientId),
      ]);
      const rows = [
        ...((admins || []) as any[]).map((a) => ({ recipient_user_id: a.user_id, client_id: null })),
        ...((team || []) as any[]).map((t) => ({ recipient_user_id: t.user_id, client_id: clientId })),
      ].filter((r, i, a) => a.findIndex((x) => x.recipient_user_id === r.recipient_user_id) === i)
        .map((r) => ({ ...r, title, message, type: "website_lead", linked_type: "crm_contact", linked_id: String(contactId), is_read: false }));
      if (rows.length) await sb.from("notifications").insert(rows);
    } catch { /* alerts never block the lead */ }
  }
}
