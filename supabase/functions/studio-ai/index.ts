import { aiUrl, aiKey, aiModel } from "../_shared/aiGateway.ts";
// studio-ai (Dec 17 2026): AI help inside the Growth Studio trackers. Two jobs, both compliance-aware for
// financial firms (no promised returns, no "best", no guarantees, testimonials only with the SEC Marketing Rule
// disclosures, plain-English):
//   fill   fill in the empty fields of one record (a post, an ad, a keyword, a landing page…) from its title
//   ideas  draft N new records of a kind (post ideas, AI prompts people ask, ad copy variants, keywords, personas…)
// Callers: NewLight staff, or a firm member when the module is set to collaborate. Drafts are returned, never saved
// here; the person reviews them in the app.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCaller } from "../_shared/auth.ts";

const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MODULES = ["market-research", "website", "seo", "ai-visibility", "social-media", "ads", "landing-pages", "funnels"];
const TYPE: Record<string, string> = { ria: "registered investment adviser (RIA)", advisor: "financial advisor (broker-dealer affiliated)", hybrid: "hybrid RIA / broker-dealer advisory firm", insurance: "insurance agency", recruiter: "recruiting / staffing agency", agency: "marketing agency for financial firms" };

/** Pulls the first JSON value out of a model reply (tolerates ```json fences and prose around it). */
export function parseJson(text: string): any {
  const t = text.replace(/```(?:json)?/gi, "").trim();
  for (const [o, c] of [["[", "]"], ["{", "}"]]) {
    const a = t.indexOf(o), b = t.lastIndexOf(c);
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* try next */ } }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const c = await getCaller(req, sb);
    if (!c.ok) return json({ error: c.error }, c.status);
    const b = await req.json().catch(() => ({}));
    const { client_id, module, job, kind, noun, title, data, fields, count, topic } = b || {};
    if (!client_id || !MODULES.includes(module) || !["fill", "ideas"].includes(job) || !Array.isArray(fields)) return json({ error: "Bad request" }, 400);
    if (!(c.isAdmin || c.isOperator)) {
      const { data: role } = await sb.from("user_roles").select("id").eq("user_id", c.userId).eq("client_id", client_id).limit(1).maybeSingle();
      const { data: svc } = await sb.from("svc_client_services").select("client_access").eq("client_id", client_id).eq("module", module).maybeSingle();
      if (!role || svc?.client_access !== "collaborate" || c.roles.includes("salesman")) return json({ error: "Not allowed" }, 403);
    }
    const KEY = aiKey();
    if (!KEY) return json({ error: "AI isn't set up" }, 500);

    const { data: cl } = await sb.from("clients").select("business_name, firm_type, primary_location, website_url, industry").eq("id", client_id).maybeSingle();
    const { data: plan } = await sb.from("svc_client_plan").select("goal, notes").eq("client_id", client_id).maybeSingle();
    const firm = `${cl?.business_name || "the firm"}, a ${TYPE[cl?.firm_type || ""] || cl?.industry || "financial services firm"}${cl?.primary_location ? ` in ${cl.primary_location}` : ""}${cl?.website_url ? ` (${cl.website_url})` : ""}`;
    const fieldList = (fields as any[]).slice(0, 20).map((f) => `- "${f.k}" (${f.l}; ${f.type}${f.options ? `; one of: ${f.options.join(", ")}` : ""})`).join("\n");
    const system = `You write marketing work for ${firm}. Module: ${module}. ${plan?.goal ? `Client goal: ${plan.goal}. ` : ""}
${cl?.firm_type === "recruiter" ? `Rules for recruiting marketing: describe jobs by skills, never by age, sex, religion, national origin, disability or family status (no "young", "digital native", "native English speaker"); include a pay range in job posts; candidates never pay fees; never promise a job, interview or placement; no "best", "#1" or earnings claims ("earn up to", "unlimited income") without proof; texts end with "Reply STOP to opt out"; when recruiting financial advisors, never promise clients will follow or describe transition money as a bonus. Keep it ready for the agency to approve with light edits.
` : ""}Rules for financial-services marketing (when the firm is a financial firm): never promise or imply returns or guaranteed results; no "best", "#1", "guaranteed", "risk-free"; no specific performance numbers; no testimonials or endorsements unless marked "needs Marketing Rule disclosure"; educational, plain English, warm and specific to the firm's area; insurance content must not promise coverage or rates. Keep it compliant enough for a compliance officer to approve with light edits.
Reply with JSON only, no prose.`;
    const user = job === "fill"
      ? `Fill in this ${noun || kind}. Title: "${String(title || "").slice(0, 300)}". Current values: ${JSON.stringify(data || {}).slice(0, 2000)}.
Return one JSON object whose keys are these field keys (only fields you can reasonably fill; numbers as numbers; booleans as true/false; multi fields as arrays of the listed options):
${fieldList}`
      : `Draft ${Math.min(20, Math.max(1, Number(count) || 8))} new ${noun || kind} records${topic ? ` about: ${String(topic).slice(0, 300)}` : ""}. Make them varied and specific to the firm.
Return a JSON array of objects: { "title": short name, "data": { field values } } using these field keys:
${fieldList}`;

    const r = await fetch(aiUrl(), {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ model: aiModel("google/gemini-2.5-flash"), max_tokens: 3500, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (r.status === 429) return json({ error: "AI is busy, try again in a minute" }, 429);
    if (r.status === 402) return json({ error: "AI credits are used up for this workspace" }, 402);
    const out = await r.json().catch(() => null);
    const parsed = parseJson(out?.choices?.[0]?.message?.content || "");
    if (!parsed) return json({ error: "The AI reply couldn't be read; try again" }, 502);
    return json(job === "fill" ? { data: Array.isArray(parsed) ? parsed[0] : parsed } : { items: Array.isArray(parsed) ? parsed.slice(0, 20) : [parsed] });
  } catch (e: any) {
    return json({ error: e?.message || "Failed" }, 500);
  }
});
