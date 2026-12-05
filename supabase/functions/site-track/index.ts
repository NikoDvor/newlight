// Public endpoint for the NewLight website tracker (public/nl-tracker.js).
// Records page views and form submissions for client websites into website_events.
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
    if (raw.length > 4000) return ok();
    let b: Record<string, unknown>;
    try { b = JSON.parse(raw); } catch { return ok(); }

    const clientId = cut(b.c, 40);
    const type = b.t === "form_submit" ? "form_submit" : b.t === "pageview" ? "pageview" : null;
    if (!clientId || !UUID.test(clientId) || !type) return ok();

    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const now = Date.now();
    if (!((known.get(clientId) ?? 0) > now)) {
      const { data: sites } = await sb.from("client_websites").select("id, snippet_status").eq("client_id", clientId).limit(5);
      if (!sites || sites.length === 0) return ok();
      known.set(clientId, now + 10 * 60_000);
      const pending = sites.filter((s: { snippet_status: string | null }) => s.snippet_status !== "installed").map((s: { id: string }) => s.id);
      if (pending.length) {
        await sb.from("client_websites").update({ snippet_status: "installed", snippet_installed: true }).in("id", pending);
      }
    }

    const referrer = cut(b.r, 500);
    const refHost = hostOf(referrer);
    const us = cut(b.us, 100), um = cut(b.um, 100), uc = cut(b.uc, 150);

    await sb.from("website_events").insert({
      client_id: clientId,
      event_type: type,
      path: cut(b.p, 300) || "/",
      referrer_host: refHost,
      utm_source: us,
      utm_medium: um,
      utm_campaign: uc,
      channel: channelFor(us, um, refHost),
      visitor_id: cut(b.v, 64),
      session_id: cut(b.s, 64),
      form_name: type === "form_submit" ? cut(b.f, 80) : null,
      // H1 standard (page views only; absent when the tracker couldn't read it)
      h1_text: type === "pageview" && typeof b.h1 === "string" ? cut(b.h1, 200) : null,
      h1_bold: type === "pageview" && typeof b.hb === "boolean" ? b.hb : null,
      h1_count: type === "pageview" && typeof b.hc === "number" && Number.isFinite(b.hc) ? Math.max(0, Math.min(50, Math.round(b.hc))) : null,
    });
    return ok();
  } catch (_e) {
    return ok(); // never break the client's website
  }
});
