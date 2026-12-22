import { aiUrl, aiKey, aiModel } from "../_shared/aiGateway.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";
import { cronAuthorized, requireStaff, requireClientAccess, authJson } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeUrl(u: string): string {
  const t = u.trim();
  if (!/^https?:\/\//i.test(t)) return "https://" + t;
  return t;
}

function volumeFromTier(tier: string): number {
  const t = (tier || "").toLowerCase();
  if (t === "high") return 1000;
  if (t === "low") return 50;
  return 300;
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response | null> {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, redirect: "follow" });
  } catch {
    return null;
  } finally {
    clearTimeout(tid);
  }
}

function stripFences(s: string): string {
  let t = s.trim();
  if (t.startsWith("```")) {
    t = t.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  }
  return t;
}

type GenResult = {
  issues_created: number;
  keywords_created: number;
  content_created: number;
  locations_created: number;
  // Set when keyword/content generation was skipped because the client's firm type is unknown.
  skipped_reason?: string;
};

async function runPageSpeedAudit(
  supabase: SupabaseClient,
  clientId: string,
  siteUrl: string,
): Promise<{ issues: Array<Record<string, unknown>>; scoreRow: Record<string, unknown> | null }> {
  const encoded = encodeURIComponent(siteUrl);
  const [desktopRes, mobileRes] = await Promise.all([
    fetchWithTimeout(
      `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encoded}&strategy=desktop&category=performance`,
      20000,
    ),
    fetchWithTimeout(
      `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encoded}&strategy=mobile&category=performance`,
      20000,
    ),
  ]);
  if (!desktopRes?.ok || !mobileRes?.ok) return { issues: [], scoreRow: null };
  const [desktop, mobile] = await Promise.all([desktopRes.json(), mobileRes.json()]);
  const perfScore = Math.round((desktop?.lighthouseResult?.categories?.performance?.score ?? 0) * 100);
  const mobileScore = Math.round((mobile?.lighthouseResult?.categories?.performance?.score ?? 0) * 100);
  const audits = desktop?.lighthouseResult?.audits ?? {};
  const lcpMs = Math.round((audits["largest-contentful-paint"]?.numericValue ?? 0));
  const tbtMs = Math.round((audits["total-blocking-time"]?.numericValue ?? 0));
  const cls = parseFloat((audits["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(3));
  const scoreRow: Record<string, unknown> = {
    client_id: clientId,
    performance_score: perfScore,
    mobile_score: mobileScore,
    lcp_ms: lcpMs,
    tbt_ms: tbtMs,
    cls,
  };
  const performanceIssueTitles = [
    "Slow Largest Contentful Paint (LCP)",
    "High Cumulative Layout Shift (CLS)",
    "High Total Blocking Time (TBT)",
    "Low overall performance score",
  ];
  await supabase
    .from("seo_issues")
    .delete()
    .eq("client_id", clientId)
    .eq("category", "performance")
    .in("issue_title", performanceIssueTitles);
  const issues: Array<Record<string, unknown>> = [];
  if (lcpMs > 2500) {
    issues.push({
      client_id: clientId,
      issue_title: "Slow Largest Contentful Paint (LCP)",
      category: "performance",
      severity: lcpMs > 4000 ? "high" : "medium",
      status: "open",
      recommendation: `LCP is ${(lcpMs / 1000).toFixed(1)}s, exceeding the 2.5s target. Optimize hero images, use a CDN, and eliminate render-blocking resources.`,
    });
  }
  if (cls > 0.1) {
    issues.push({
      client_id: clientId,
      issue_title: "High Cumulative Layout Shift (CLS)",
      category: "performance",
      severity: cls > 0.25 ? "high" : "medium",
      status: "open",
      recommendation: `CLS is ${cls.toFixed(3)}, exceeding the 0.1 target. Add explicit width and height attributes to images and embeds to prevent layout shifts.`,
    });
  }
  if (tbtMs > 200) {
    issues.push({
      client_id: clientId,
      issue_title: "High Total Blocking Time (TBT)",
      category: "performance",
      severity: tbtMs > 600 ? "high" : "medium",
      status: "open",
      recommendation: `TBT is ${tbtMs}ms, exceeding the 200ms target. Reduce JavaScript execution time and break up long tasks.`,
    });
  }
  if (perfScore < 90) {
    issues.push({
      client_id: clientId,
      issue_title: "Low overall performance score",
      category: "performance",
      severity: perfScore < 50 ? "high" : "medium",
      status: "open",
      recommendation: `Performance score is ${perfScore}/100. Review the full PageSpeed Insights report at https://pagespeed.web.dev/ for a detailed breakdown.`,
    });
  }
  return { issues, scoreRow };
}

async function generateForClient(
  supabase: SupabaseClient,
  clientId: string,
  lovableKey: string | undefined,
): Promise<GenResult> {
  // 1. Client
  const { data: client, error: clientErr } = await supabase
    .from("clients")
    .select("business_name, industry, primary_location, website_url, business_type")
    .eq("id", clientId)
    .maybeSingle();
  if (clientErr || !client) throw new Error("Client not found");

  // 2. Service areas
  let serviceAreas: string = client.primary_location || "";
  const { data: draft } = await supabase
    .from("activation_drafts")
    .select("form_data")
    .eq("client_id", clientId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const fd = (draft?.form_data as Record<string, unknown> | undefined) || {};
  const ops = (fd.intake_operations as Record<string, unknown> | undefined) || {};
  if (typeof ops.service_areas === "string" && ops.service_areas.trim()) {
    serviceAreas = ops.service_areas as string;
  }

  let issuesCreated = 0;
  let keywordsCreated = 0;
  let contentCreated = 0;
  let locationsCreated = 0;

  // 3. Website audit
  // Firm type comes only from the client record — never guessed from the business name
  // (a name like "NewLight Internal" once produced "internal medicine" keywords).
  const industryText = (client.industry || "").trim();
  const isFinancial = client.business_type === "financial_firm"
    || /financ|advis|wealth|invest|retire|planner|\bria\b|fiduciar/i.test(industryText);
  const firmTypeKnown = isFinancial || industryText.length > 0;
  if (client.website_url && client.website_url.trim()) {
    const auditTitles = [
      "Missing or poor <title> tag",
      "Missing or poor meta description",
      "H1 tag issue",
      "Images missing alt text",
      "Site not served over HTTPS",
      "sitemap.xml not found",
      "robots.txt not found",
    ];
    await supabase
      .from("seo_issues")
      .delete()
      .eq("client_id", clientId)
      .eq("category", "technical")
      .in("issue_title", auditTitles);
    if (isFinancial) {
      await supabase
        .from("seo_issues")
        .delete()
        .eq("client_id", clientId)
        .eq("category", "eeat");
    }


    const siteUrl = normalizeUrl(client.website_url);
    const issuesToInsert: Array<Record<string, unknown>> = [];

    const homeRes = await fetchWithTimeout(siteUrl, 10000);
    if (homeRes && homeRes.ok) {
      const finalUrl = homeRes.url || siteUrl;
      const html = await homeRes.text();

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : "";
      if (!title || title.length < 10 || title.length > 60) {
        issuesToInsert.push({
          client_id: clientId,
          issue_title: "Missing or poor <title> tag",
          category: "technical",
          severity: "high",
          status: "open",
          recommendation: "Add a unique <title> tag between 10 and 60 characters that describes the page and includes a primary keyword.",
        });
      }

      const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)
        || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i);
      const desc = descMatch ? descMatch[1].trim() : "";
      if (!desc || desc.length < 50 || desc.length > 160) {
        issuesToInsert.push({
          client_id: clientId,
          issue_title: "Missing or poor meta description",
          category: "technical",
          severity: "medium",
          status: "open",
          recommendation: "Add a meta description between 50 and 160 characters summarising the page.",
        });
      }

      const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
      if (h1Count !== 1) {
        issuesToInsert.push({
          client_id: clientId,
          issue_title: "H1 tag issue",
          category: "technical",
          severity: "high",
          status: "open",
          recommendation: h1Count === 0
            ? "Add exactly one <h1> tag to the homepage describing the page topic."
            : `Page has ${h1Count} <h1> tags. Use exactly one <h1> per page.`,
        });
      }

      const imgs = html.match(/<img\b[^>]*>/gi) || [];
      const missingAlt = imgs.filter(t => !/\salt\s*=/i.test(t)).length;
      if (missingAlt > 0) {
        issuesToInsert.push({
          client_id: clientId,
          issue_title: "Images missing alt text",
          category: "technical",
          severity: "low",
          status: "open",
          recommendation: `${missingAlt} image(s) on the homepage are missing alt attributes. Add descriptive alt text for accessibility and SEO.`,
        });
      }

      if (!/^https:/i.test(finalUrl)) {
        issuesToInsert.push({
          client_id: clientId,
          issue_title: "Site not served over HTTPS",
          category: "technical",
          severity: "high",
          status: "open",
          recommendation: "Configure an SSL certificate and redirect all HTTP traffic to HTTPS.",
        });
      }

      if (isFinancial) {
        // Isolate footer-ish region (last 25% of body) to reduce false matches
        const bodyMatch = html.match(/<body[\s\S]*?<\/body>/i);
        const bodyHtml = bodyMatch ? bodyMatch[0] : html;
        const footerMatch = bodyHtml.match(/<footer[\s\S]*?<\/footer>/i);
        const footerHtml = footerMatch ? footerMatch[0] : bodyHtml.slice(Math.floor(bodyHtml.length * 0.75));

        // ADV Part 2 link check: an <a> whose href OR text contains ADV / Part 2 / ADV-marked pdf
        const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        let advFound = false;
        let m: RegExpExecArray | null;
        while ((m = anchorRegex.exec(footerHtml)) !== null) {
          const href = m[1].toLowerCase();
          const txt = m[2].replace(/<[^>]+>/g, "").toLowerCase();
          if (/adv[-_ ]?part[-_ ]?2|part[-_ ]?2|form[-_ ]?adv/.test(href)) { advFound = true; break; }
          if (/adv/.test(href) && /\.pdf/.test(href)) { advFound = true; break; }
          if (/(adv part 2|form adv|adv brochure|part 2 brochure)/.test(txt)) { advFound = true; break; }
        }
        issuesToInsert.push({
          client_id: clientId,
          issue_title: advFound ? "ADV Part 2 link present in footer" : "Missing ADV Part 2 link in footer",
          category: "eeat",
          severity: advFound ? "low" : "high",
          status: advFound ? "resolved" : "open",
          recommendation: advFound
            ? "Detected an ADV Part 2 disclosure link in the site footer."
            : "Add a footer link to your ADV Part 2 brochure — a required SEC disclosure for registered investment advisors.",
        });

        // Disclaimer check: regulatory disclaimer phrases in footer text, OR a footer link to a disclaimer/disclosures page.
        const footerText = footerHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();
        const disclaimerPatterns = [
          /investment advisory services/,
          /registered investment adviser/,
          /investment adviser/,
          /past performance is not/,
          /not a guarantee of future results/,
          /for informational purposes only/,
          /securities offered through/,
          /member finra/,
          /sipc/,
        ];
        let disclaimerFound = disclaimerPatterns.some((r) => r.test(footerText));
        if (!disclaimerFound) {
          const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
          let lm: RegExpExecArray | null;
          while ((lm = linkRegex.exec(footerHtml)) !== null) {
            const href = lm[1].toLowerCase();
            const txt = lm[2].replace(/<[^>]+>/g, "").trim().toLowerCase();
            if (/(^|\/)(disclaimer|disclosures?|legal)(\.|\/|$)/.test(href) || /^(disclaimer|disclosures?|important disclosures?)$/.test(txt)) {
              disclaimerFound = true; break;
            }
          }
        }

        issuesToInsert.push({
          client_id: clientId,
          issue_title: disclaimerFound ? "Regulatory disclaimer present in footer" : "Missing regulatory disclaimer in footer",
          category: "eeat",
          severity: disclaimerFound ? "low" : "high",
          status: disclaimerFound ? "resolved" : "open",
          recommendation: disclaimerFound
            ? "Detected regulatory disclaimer language in the site footer."
            : "Add a site-wide regulatory disclaimer to the footer (e.g. adviser registration status, informational-purposes language, past-performance disclosure).",
        });
      }
    }


    const base = siteUrl.replace(/\/+$/, "");
    const sitemapRes = await fetchWithTimeout(`${base}/sitemap.xml`, 10000);
    if (!sitemapRes || sitemapRes.status !== 200) {
      issuesToInsert.push({
        client_id: clientId,
        issue_title: "sitemap.xml not found",
        category: "technical",
        severity: "medium",
        status: "open",
        recommendation: "Publish a sitemap.xml at the site root to help search engines discover your pages.",
      });
    }
    const robotsRes = await fetchWithTimeout(`${base}/robots.txt`, 10000);
    if (!robotsRes || robotsRes.status !== 200) {
      issuesToInsert.push({
        client_id: clientId,
        issue_title: "robots.txt not found",
        category: "technical",
        severity: "low",
        status: "open",
        recommendation: "Publish a robots.txt at the site root to control crawler behavior.",
      });
    }

    if (issuesToInsert.length > 0) {
      const { error: insErr } = await supabase.from("seo_issues").insert(issuesToInsert);
      if (!insErr) issuesCreated = issuesToInsert.length;
    }

    const { issues: perfIssues, scoreRow } = await runPageSpeedAudit(supabase, clientId, siteUrl);
    if (perfIssues.length > 0) {
      const { error: perfErr } = await supabase.from("seo_issues").insert(perfIssues);
      if (!perfErr) issuesCreated += perfIssues.length;
    }
    if (scoreRow) {
      await supabase.from("seo_performance_scores").insert(scoreRow);
    }
  }

  // 4. AI generation
  const KW_CEILING = 15;
  const CONTENT_CEILING = 8;

  const { count: existingKwCount } = await supabase
    .from("seo_keywords")
    .select("*", { count: "exact", head: true })
    .eq("client_id", clientId);

  const { count: existingOpenContentCount } = await supabase
    .from("seo_content_opportunities")
    .select("*", { count: "exact", head: true })
    .eq("client_id", clientId)
    .eq("status", "open");

  const kwCount = existingKwCount || 0;
  const openContentCount = existingOpenContentCount || 0;
  const skipAi = !firmTypeKnown || (kwCount >= KW_CEILING && openContentCount >= CONTENT_CEILING);



  if (lovableKey && !skipAi) {

    const locations = [serviceAreas, client.primary_location].filter(Boolean).join("; ");

    const prompt = isFinancial

      ? `You are an SEO strategist specialising in financial services. Generate a national SEO plan for this regulated financial firm. All content must be built to SEC and FINRA standards — balanced, educational, no performance guarantees.

Business name: ${client.business_name || "Unknown"}

Industry: ${client.industry || "Unknown"}

Business type: financial firm

Geographic scope: national/regional

Return STRICT JSON ONLY (no prose, no markdown fences) with this exact shape:

{

  "keywords": [ { "keyword": "string", "volume_tier": "high"|"medium"|"low" } ],

  "content_opportunities": [ { "topic_title": "string", "target_keyword": "string", "opportunity_type": "blog_post"|"new_page"|"location_page"|"faq"|"optimization", "priority": "low"|"medium"|"high" } ]

}

Requirements:

- Use only the industry and business type given above. Never infer what the business does from its name.

- keywords: 12 to 15 entries targeting national/regional financial services search intent. Focus on: credential-based terms (fiduciary, CFP, CFA, RIA, fee-only), problem-aware terms (retirement planning, estate planning, wealth management, tax strategies), trust-signal terms (independent advisor, fiduciary duty, transparent fees). Do not include city-based local keywords. Mix high/medium/low volume.

- content_opportunities: 6 to 8 entries focused on thought leadership, educational guides, regulatory explainers, and credential spotlights that build E-E-A-T and drive national organic traffic. Content types should be blog_post, new_page, or faq. No location_page entries.`

      : `You are an SEO strategist. Generate a localized SEO plan for this business:

Business name: ${client.business_name || "Unknown"}

Industry: ${client.industry || "Unknown"}

Business type: ${client.business_type || "Unknown"}

Locations / service areas: ${locations || "Unknown"}

Return STRICT JSON ONLY (no prose, no markdown fences) with this exact shape:

{

  "keywords": [ { "keyword": "string", "volume_tier": "high"|"medium"|"low" } ],

  "content_opportunities": [ { "topic_title": "string", "target_keyword": "string", "opportunity_type": "blog_post"|"new_page"|"location_page"|"faq"|"optimization", "priority": "low"|"medium"|"high" } ]

}

Requirements:

- Use only the industry and business type given above. Never infer what the business does from its name.

- keywords: 12 to 15 entries, localized to the cities listed and the industry. Mix high/medium/low volume.

- content_opportunities: 6 to 8 entries focused on driving local organic traffic.`;

    const aiRes = await fetch(aiUrl(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: aiModel("google/gemini-2.5-flash"),
        messages: [
          { role: "system", content: "You output strict JSON only." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (aiRes.ok) {
      const aiJson = await aiRes.json();
      const content = aiJson?.choices?.[0]?.message?.content || "";
      let parsed: { keywords?: Array<{ keyword: string; volume_tier: string }>; content_opportunities?: Array<{ topic_title: string; target_keyword: string; opportunity_type: string; priority: string }> } = {};
      try {
        parsed = JSON.parse(stripFences(content));
      } catch {
        parsed = {};
      }

      const maxNewKeywords = Math.max(0, KW_CEILING - kwCount);
      const maxNewContent = Math.max(0, CONTENT_CEILING - openContentCount);

      if (Array.isArray(parsed.keywords) && parsed.keywords.length > 0 && maxNewKeywords > 0) {
        const { data: existingKw } = await supabase
          .from("seo_keywords")
          .select("keyword")
          .eq("client_id", clientId);
        const have = new Set((existingKw || []).map(r => (r.keyword || "").toLowerCase()));
        const rows: Array<Record<string, unknown>> = [];
        for (const k of parsed.keywords.slice(0, maxNewKeywords)) {
          if (!k?.keyword) continue;
          const kw = String(k.keyword).trim();
          if (!kw) continue;
          if (have.has(kw.toLowerCase())) continue;
          have.add(kw.toLowerCase());
          rows.push({
            client_id: clientId,
            keyword: kw,
            position: null,
            search_volume: volumeFromTier(k.volume_tier),
          });
        }
        if (rows.length > 0) {
          const { error: kErr } = await supabase.from("seo_keywords").insert(rows);
          if (!kErr) keywordsCreated = rows.length;
        }
      }

      if (Array.isArray(parsed.content_opportunities) && parsed.content_opportunities.length > 0 && maxNewContent > 0) {
        const { data: existingCo } = await supabase
          .from("seo_content_opportunities")
          .select("topic_title")
          .eq("client_id", clientId);
        const haveCo = new Set((existingCo || []).map(r => (r.topic_title || "").toLowerCase()));
        const allowedType = new Set(["blog_post", "new_page", "location_page", "faq", "optimization"]);
        const allowedPriority = new Set(["low", "medium", "high"]);
        const rows: Array<Record<string, unknown>> = [];
        for (const c of parsed.content_opportunities.slice(0, maxNewContent)) {
          const title = String(c?.topic_title || "").trim();
          if (!title) continue;
          if (haveCo.has(title.toLowerCase())) continue;
          haveCo.add(title.toLowerCase());
          const type = allowedType.has(c.opportunity_type) ? c.opportunity_type : "blog_post";
          const prio = allowedPriority.has(c.priority) ? c.priority : "medium";
          rows.push({
            client_id: clientId,
            topic_title: title,
            target_keyword: c.target_keyword || null,
            opportunity_type: type,
            priority: prio,
            status: "open",
          });
        }
        if (rows.length > 0) {
          const { error: cErr } = await supabase.from("seo_content_opportunities").insert(rows);
          if (!cErr) contentCreated = rows.length;
        }
      }
    }
  }

  // 5. Local seeding (skip for financial firms)
  if (!isFinancial && serviceAreas && serviceAreas.trim()) {
    const cities = serviceAreas.split(",").map(s => s.trim()).filter(Boolean);
    if (cities.length > 0) {
      const { data: existingLoc } = await supabase
        .from("seo_local_visibility")
        .select("location_name")
        .eq("client_id", clientId);
      const haveLoc = new Set((existingLoc || []).map(r => (r.location_name || "").toLowerCase()));
      const rows: Array<Record<string, unknown>> = [];
      for (const city of cities) {
        if (haveLoc.has(city.toLowerCase())) continue;
        haveLoc.add(city.toLowerCase());
        rows.push({
          client_id: clientId,
          location_name: city,
          visibility_status: "unknown",
          notes: "Auto-seeded from intake",
        });
      }
      if (rows.length > 0) {
        const { error: lErr } = await supabase.from("seo_local_visibility").insert(rows);
        if (!lErr) locationsCreated = rows.length;
      }
    }
  }

  return {
    issues_created: issuesCreated,
    keywords_created: keywordsCreated,
    content_created: contentCreated,
    locations_created: locationsCreated,
    ...(firmTypeKnown ? {} : { skipped_reason: "Set the client's industry or firm type first; keywords are not generated from the business name." }),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const lovableKey = aiKey();

  // AUTH: cron secret header OR a signed-in user (checked per request type below)
  const supabase = createClient(supabaseUrl, serviceKey);
  const fromCron = (await cronAuthorized(req, supabase));
  if (!fromCron && !req.headers.get("Authorization")?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  try {
    const body = await req.json().catch(() => ({}));

    if (body?.refresh_all === true) {
      if (!fromCron) {
        const staff = await requireStaff(req, supabase);
        if (!staff.ok) return authJson(staff, corsHeaders);
      }
      const { data: clientsList, error: listErr } = await supabase
        .from("clients")
        .select("id")
        .not("status", "in", "(churned,cancelled,archived)")
        .is("former_client_at", null); // Dec 17 2026: former clients get no more work
      if (listErr) return json({ error: listErr.message }, 500);

      let totalIssues = 0;
      let totalKeywords = 0;
      let totalContent = 0;
      let totalLocations = 0;
      const failures: Array<{ client_id: string; error: string }> = [];
      let processed = 0;

      for (const c of clientsList || []) {
        try {
          const r = await generateForClient(supabase, c.id, lovableKey);
          totalIssues += r.issues_created;
          totalKeywords += r.keywords_created;
          totalContent += r.content_created;
          totalLocations += r.locations_created;
          processed += 1;
        } catch (err) {
          failures.push({
            client_id: c.id,
            error: err instanceof Error ? err.message : "Unknown error",
          });
        }
      }

      await supabase.from("seo_run_log").insert({
        triggered_by: fromCron ? "cron" : "manual",
        clients_processed: processed,
        total_keywords: totalKeywords,
        total_content: totalContent,
        total_issues: totalIssues,
        total_locations: totalLocations,
        failures,
      });

      return json({
        clients_processed: processed,
        total_issues: totalIssues,
        total_keywords: totalKeywords,
        total_content: totalContent,
        total_locations: totalLocations,
        failures,
      });
    }

    const clientId = body.client_id;
    if (!clientId) return json({ error: "client_id required" }, 400);

    if (!fromCron) {
      const access = await requireClientAccess(req, supabase, clientId, anonKey, supabaseUrl);
      if (!access.ok) return authJson(access, corsHeaders);
    }

    const result = await generateForClient(supabase, clientId, lovableKey);

    await supabase.from("seo_run_log").insert({
      triggered_by: "manual",
      clients_processed: 1,
      total_keywords: result.keywords_created,
      total_content: result.content_created,
      total_issues: result.issues_created,
      total_locations: result.locations_created,
      failures: [],
    });

    return json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Internal error";
    return json({ error: msg }, 500);
  }
});
