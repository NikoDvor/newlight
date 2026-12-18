// AI Visibility: asks ChatGPT (OpenAI), Claude (Anthropic) and Gemini (Google) each monitored question
// WITH live web search, the way people use them, and records whether the client was named or linked.
// Engines run only when their key is set: OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY.
// Models can be overridden with AI_VIS_OPENAI_MODEL / AI_VIS_ANTHROPIC_MODEL / AI_VIS_GEMINI_MODEL.
// Note: API answers with web search are close to, but not identical to, what the consumer apps show
// (the apps add personalization and their own instructions).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";
import { cronAuthorized, requireClientAccess, authJson } from "../_shared/auth.ts";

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

type Engine = "chatgpt" | "claude" | "gemini";
const ENGINE_LABEL: Record<Engine, string> = { chatgpt: "ChatGPT", claude: "Claude", gemini: "Gemini" };
const SYSTEM =
  "Answer the user's question the way you normally would for a member of the public. Search the web when it helps. Name specific firms or resources when relevant.";
const TIMEOUT_MS = 60_000;

interface Answer { text: string; sources: Array<{ url: string; title: string }> }

function extractDomain(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.startsWith("http") ? url : `https://${url}`);
    return u.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const txt = await res.text();
    if (!res.ok) throw new Error(`${res.status}: ${txt.replace(/\s+/g, " ").slice(0, 400)}`);
    return JSON.parse(txt);
  } finally {
    clearTimeout(t);
  }
}

async function askChatGPT(key: string, model: string, q: string): Promise<Answer> {
  const r = await post("https://api.openai.com/v1/responses", { Authorization: `Bearer ${key}` },
    { model, instructions: SYSTEM, input: q, tools: [{ type: "web_search" }] });
  let text = "";
  const sources: Answer["sources"] = [];
  for (const item of r.output || []) {
    if (item.type !== "message") continue;
    for (const c of item.content || []) {
      if (c.type === "output_text") {
        text += c.text || "";
        for (const a of c.annotations || []) if (a.url) sources.push({ url: a.url, title: a.title || "" });
      }
    }
  }
  if (!text && typeof r.output_text === "string") text = r.output_text;
  return { text, sources };
}

async function askClaude(key: string, model: string, q: string): Promise<Answer> {
  const r = await post("https://api.anthropic.com/v1/messages", { "x-api-key": key, "anthropic-version": "2023-06-01" }, {
    model, max_tokens: 1500, system: SYSTEM,
    messages: [{ role: "user", content: q }],
    tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }],
  });
  let text = "";
  const sources: Answer["sources"] = [];
  for (const b of r.content || []) {
    if (b.type === "text") {
      text += b.text || "";
      for (const c of b.citations || []) if (c.url) sources.push({ url: c.url, title: c.title || "" });
    } else if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const s of b.content) if (s.url) sources.push({ url: s.url, title: s.title || "" });
    }
  }
  return { text, sources };
}

async function askGemini(key: string, model: string, q: string): Promise<Answer> {
  // Key goes in the x-goog-api-key header: new AI Studio "AQ." keys are rejected in the URL.
  const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": key }, {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: q }] }],
    tools: [{ google_search: {} }],
  });
  const cand = r.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p: any) => p.text || "").join("");
  // Gemini source URIs are Google redirect links; the title holds the site's domain.
  const sources = (cand?.groundingMetadata?.groundingChunks || [])
    .map((c: any) => c.web).filter(Boolean).map((w: any) => ({ url: w.uri || "", title: w.title || "" }));
  return { text, sources };
}

function snippetAround(text: string, needle: string): string {
  const idx = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (idx < 0) return text.slice(0, 400) + (text.length > 400 ? "…" : "");
  const start = Math.max(0, idx - 120);
  const end = Math.min(text.length, idx + needle.length + 180);
  return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
}

function seedQueriesFor(client: {
  industry?: string | null;
  primary_location?: string | null;
  business_type?: string | null;
}): string[] {
  const loc = (client.primary_location || "").trim();
  const industry = (client.industry || "").trim().toLowerCase();
  const isFinancial = client.business_type === "financial_firm"
    || /financial|advisor|wealth|invest|retire|planner/i.test(industry);
  if (isFinancial) {
    return [
      loc ? `best financial advisor in ${loc}` : `best financial advisor near me`,
      `fiduciary financial advisor near me`,
      `how to choose a retirement planner`,
      `top wealth management firms${loc ? ` in ${loc}` : ""}`,
      `questions to ask a financial advisor`,
    ];
  }
  if (!industry) return [];
  return [
    loc ? `best ${industry} in ${loc}` : `best ${industry} near me`,
    `top ${industry} companies${loc ? ` in ${loc}` : ""}`,
    `how to choose a ${industry}`,
  ];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  const supabase = createClient(supabaseUrl, serviceKey);
  const fromCron = await cronAuthorized(req, supabase);
  if (!fromCron && !req.headers.get("Authorization")?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const engines: Array<{ engine: Engine; model: string; ask: (q: string) => Promise<Answer> }> = [];
  // Trim stray spaces/quotes from pasted secrets; Google rejects keys with either.
  const secret = (n: string) => (Deno.env.get(n) || "").trim().replace(/^["']|["']$/g, "") || undefined;
  const openaiKey = secret("OPENAI_API_KEY");
  const anthropicKey = secret("ANTHROPIC_API_KEY");
  const geminiKey = secret("GEMINI_API_KEY");
  if (openaiKey) {
    const m = Deno.env.get("AI_VIS_OPENAI_MODEL") || "gpt-6.2-sol";
    engines.push({ engine: "chatgpt", model: m, ask: (q) => askChatGPT(openaiKey, m, q) });
  }
  if (anthropicKey) {
    const m = Deno.env.get("AI_VIS_ANTHROPIC_MODEL") || "claude-sonnet-5-5";
    engines.push({ engine: "claude", model: m, ask: (q) => askClaude(anthropicKey, m, q) });
  }
  if (geminiKey) {
    const m = Deno.env.get("AI_VIS_GEMINI_MODEL") || "gemini-3.5-flash";
    engines.push({ engine: "gemini", model: m, ask: (q) => askGemini(geminiKey, m, q) });
  }
  const missing = (["chatgpt", "claude", "gemini"] as Engine[]).filter((e) => !engines.some((x) => x.engine === e));

  try {
    const body = await req.json().catch(() => ({}));
    const { client_id } = body || {};
    if (!client_id) return json({ error: "client_id required" }, 400);

    if (!fromCron) {
      const access = await requireClientAccess(req, supabase, client_id, anonKey, supabaseUrl);
      if (!access.ok) return authJson(access, corsHeaders);
    }

    if (engines.length === 0) {
      return json({ error: "No AI engines configured. Add OPENAI_API_KEY, ANTHROPIC_API_KEY and GEMINI_API_KEY in Cloud → Secrets." }, 400);
    }

    const { data: client, error: clientErr } = await supabase
      .from("clients")
      .select("business_name, industry, primary_location, business_type, website_url, former_client_at")
      .eq("id", client_id)
      .maybeSingle();
    if (clientErr || !client) return json({ error: "Client not found" }, 404);
    if ((client as any).former_client_at) return json({ error: "This is a former client; checks are off" }, 400);

    const businessName = (client.business_name || "").trim();
    if (!businessName) return json({ error: "Client has no business_name set" }, 400);

    const { data: sites } = await supabase.from("client_websites")
      .select("published_url, custom_domain, external_url").eq("client_id", client_id).limit(5);
    const domains = new Set<string>();
    for (const u of [client.website_url, ...(sites || []).flatMap((s: any) => [s.published_url, s.custom_domain, s.external_url])]) {
      const d = extractDomain(u);
      if (d) domains.add(d);
    }

    let { data: queries } = await supabase
      .from("ai_citation_queries")
      .select("id, query_text, is_active")
      .eq("client_id", client_id)
      .eq("is_active", true);

    if (!queries || queries.length === 0) {
      const seeds = seedQueriesFor(client).map((q) => ({ client_id, query_text: q, is_active: true }));
      if (seeds.length === 0) {
        return json({ error: "No monitored questions. Add questions, or set the client's industry so starter questions can be created." }, 400);
      }
      const { data: inserted } = await supabase.from("ai_citation_queries").insert(seeds).select("id, query_text, is_active");
      queries = inserted || [];
    }

    const nameLower = businessName.toLowerCase();
    const rows: Array<Record<string, unknown>> = [];

    const runOne = async (q: { id: string; query_text: string }, e: (typeof engines)[number]) => {
      let cited = false;
      let snippet = "";
      try {
        const a = await e.ask(q.query_text);
        const lower = a.text.toLowerCase();
        const sourceHay = a.sources.map((s) => `${s.url} ${s.title}`.toLowerCase()).join(" ");
        const nameHit = lower.includes(nameLower);
        const domainHit = [...domains].find((d) => lower.includes(d) || sourceHay.includes(d));
        cited = nameHit || Boolean(domainHit);
        snippet = snippetAround(a.text, nameHit ? nameLower : (domainHit && lower.includes(domainHit) ? domainHit : ""));
        const srcDomains = Array.from(new Set(a.sources.map((s) => extractDomain(s.url)?.includes("vertexaisearch") ? s.title : extractDomain(s.url)).filter(Boolean)));
        if (srcDomains.length) snippet += `\nSources: ${srcDomains.slice(0, 8).join(", ")}`;
      } catch (err) {
        snippet = `Check failed (${ENGINE_LABEL[e.engine]}): ${err instanceof Error ? err.message : "unknown"}`;
      }
      rows.push({
        client_id,
        query_id: q.id,
        query_text: q.query_text,
        ai_model: `${ENGINE_LABEL[e.engine]} · ${e.model}`,
        cited,
        response_snippet: snippet,
        checked_at: new Date().toISOString(),
      });
    };

    // Engines in parallel per question; three questions at a time.
    const qs = queries as Array<{ id: string; query_text: string }>;
    for (let i = 0; i < qs.length; i += 3) {
      await Promise.all(qs.slice(i, i + 3).flatMap((q) => engines.map((e) => runOne(q, e))));
    }

    if (rows.length > 0) await supabase.from("ai_citation_checks").insert(rows);

    return json({
      checks_run: rows.length,
      cited_count: rows.filter((r) => r.cited).length,
      engines: engines.map((e) => ENGINE_LABEL[e.engine]),
      engines_missing_key: missing.map((e) => ENGINE_LABEL[e]),
      failed: rows.filter((r) => String(r.response_snippet).startsWith("Check failed")).length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Internal error";
    return json({ error: msg }, 500);
  }
});
