// Runs Google PageSpeed Insights (mobile + desktop) on client websites and stores the results
// in website_speed_checks. Also keeps one rule-generated priority action per client
// (growth_actions rule_key 'website_speed_mobile') open while the mobile score is under target.
//
// Called by: staff/client users from the Website page (body { client_id }), or the weekly cron
// (x-cron-secret header, no client_id = every published site). Needs secret PAGESPEED_API_KEY.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";
import { cronAuthorized, requireClientAccess, authJson } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MOBILE_TARGET = 70;

function siteUrl(w: { custom_domain: string | null; domain_status: string | null; published_url: string | null; external_url: string | null }): string | null {
  const raw = (w.custom_domain && w.domain_status === "connected") ? w.custom_domain : (w.published_url || w.external_url);
  if (!raw) return null;
  return raw.startsWith("http") ? raw : `https://${raw}`;
}

async function runPsi(url: string, strategy: "mobile" | "desktop", key: string) {
  const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&category=performance&key=${key}`;
  const res = await fetch(api);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Keep Google's reason (e.g. SERVICE_DISABLED, API_KEY_SERVICE_BLOCKED) so key problems are diagnosable.
    const reasons = (body?.error?.details || []).map((d: any) => d?.reason).filter(Boolean).join(", ");
    throw new Error(`${body?.error?.message || `PageSpeed ${res.status}`}${reasons ? ` [${reasons}]` : ""}`);
  }
  const lh = body.lighthouseResult || {};
  const a = lh.audits || {};
  const num = (k: string) => (typeof a[k]?.numericValue === "number" ? a[k].numericValue : null);
  const score = lh.categories?.performance?.score;
  return {
    performance_score: typeof score === "number" ? Math.round(score * 100) : null,
    lcp_ms: num("largest-contentful-paint") !== null ? Math.round(num("largest-contentful-paint")!) : null,
    fcp_ms: num("first-contentful-paint") !== null ? Math.round(num("first-contentful-paint")!) : null,
    tbt_ms: num("total-blocking-time") !== null ? Math.round(num("total-blocking-time")!) : null,
    cls: num("cumulative-layout-shift"),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const sb = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const body = await req.json().catch(() => ({}));
    const clientId: string | null = body?.client_id || null;
    const fromCron = await cronAuthorized(req, sb);
    if (!fromCron) {
      if (!clientId) return json({ error: "client_id required" }, 400);
      const access = await requireClientAccess(req, sb, clientId, anonKey, supabaseUrl);
      if (!access.ok) return authJson(access, corsHeaders);
    }

    const key = Deno.env.get("PAGESPEED_API_KEY");
    if (!key) return json({ error: "PAGESPEED_API_KEY is not set" }, 500);

    let q = sb.from("client_websites").select("client_id, custom_domain, domain_status, published_url, external_url");
    if (clientId) q = q.eq("client_id", clientId);
    const { data: sites, error } = await q;
    if (error) return json({ error: error.message }, 500);

    // Dec 17 2026: skip former and archived clients.
    const ids = Array.from(new Set((sites || []).map((w: any) => w.client_id)));
    const { data: gone } = ids.length ? await sb.from("clients").select("id").in("id", ids).or("former_client_at.not.is.null,status.eq.archived") : { data: [] };
    const skip = new Set(((gone || []) as any[]).map((c) => c.id));
    const results: unknown[] = [];
    for (const w of (sites || []).filter((x: any) => !skip.has(x.client_id))) {
      const url = siteUrl(w);
      if (!url) { results.push({ client_id: w.client_id, skipped: "no published URL" }); continue; }
      let mobileScore: number | null = null;
      for (const strategy of ["mobile", "desktop"] as const) {
        try {
          const r = await runPsi(url, strategy, key);
          await sb.from("website_speed_checks").insert({ client_id: w.client_id, url, strategy, ...r });
          if (strategy === "mobile") mobileScore = r.performance_score;
          results.push({ client_id: w.client_id, url, strategy, ...r });
        } catch (e) {
          await sb.from("website_speed_checks").insert({ client_id: w.client_id, url, strategy, error: String((e as Error).message).slice(0, 300) });
          results.push({ client_id: w.client_id, url, strategy, error: String((e as Error).message) });
        }
      }

      // Rule-generated priority action
      if (mobileScore !== null) {
        if (mobileScore < MOBILE_TARGET) {
          const row = {
            title: `Speed up the website (mobile score ${mobileScore})`,
            why: `Mobile speed is ${mobileScore}/100; target is ${MOBILE_TARGET}+. Slow pages lose visitors before they read anything.`,
            priority: mobileScore < 50 ? "high" : "medium",
          };
          // partial unique index (client_id, rule_key) can't be used by upsert, so look up first
          const { data: existing } = await sb.from("growth_actions").select("id, status")
            .eq("client_id", w.client_id).eq("rule_key", "website_speed_mobile").maybeSingle();
          if (existing) {
            // keep a dismissed action dismissed; otherwise refresh and reopen
            await sb.from("growth_actions").update(existing.status === "dismissed" ? row : { ...row, status: "open", done_at: null }).eq("id", existing.id);
          } else {
            await sb.from("growth_actions").insert({
              client_id: w.client_id, module: "website", source: "rule", rule_key: "website_speed_mobile",
              status: "open", is_private: false, ...row,
            });
          }
        } else {
          await sb.from("growth_actions").update({ status: "done", done_at: new Date().toISOString() })
            .eq("client_id", w.client_id).eq("rule_key", "website_speed_mobile").eq("status", "open");
        }
      }
    }
    return json({ ok: true, results });
  } catch (e) {
    return json({ error: String((e as Error).message) }, 500);
  }
});
