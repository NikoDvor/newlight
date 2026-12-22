import { aiUrl, aiKey, aiModel } from "../_shared/aiGateway.ts";
// compliance-ai-review (Dec 17 2026): the AI second pass behind "Run compliance check". The keyword rules
// (src/lib/compliance) run first in the browser; this reads the content in context and returns extra issues the
// word lists can miss (implied promises, misleading framing, missing balance, testimonial-like stories, etc.).
// It never approves anything and never calls content "compliant". Callers: any signed-in user (NewLight staff,
// firm members); nothing is saved here. The browser logs the combined result to compliance_scan_log.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCaller } from "../_shared/auth.ts";

const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const REGIME: Record<string, string> = {
  ria: "an SEC- or state-registered investment adviser (SEC Marketing Rule 206(4)-1 applies)",
  bd: "a broker-dealer registered representative (FINRA Rule 2210 and Reg BI apply; may not use 'advisor' unless dually registered)",
  hybrid: "a hybrid RIA / broker-dealer (both the SEC Marketing Rule and FINRA 2210 apply)",
  insurance: "an insurance agency (NAIC Model 570 advertising rules, state insurance rules, CMS rules for Medicare)",
  recruiter: "a recruiting / staffing agency (EEO rules on job ads: Title VII, ADEA, ADA; state pay-transparency laws; state employment-agency fee rules; FTC Act on job, placement and earnings claims; FTC review rule; TCPA for texts; AI-in-hiring notice and bias-audit laws such as NYC Local Law 144 and Illinois; and, when it recruits financial advisors, FINRA rules such as 2273 and registration requirements). Do not apply investment-adviser performance rules to recruiting content",
};

function parseJson(text: string): any {
  const t = String(text || "").replace(/```(?:json)?/gi, "").trim();
  for (const [o, c] of [["{", "}"], ["[", "]"]]) {
    const a = t.indexOf(o), b = t.lastIndexOf(c);
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* next */ } }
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
    const content = String(b?.content || "").slice(0, 12000);
    if (content.trim().length < 3) return json({ error: "Nothing to check" }, 400);
    const channel = String(b?.channel || "other").slice(0, 40);
    const regime = REGIME[String(b?.regime || "ria")] || REGIME.ria;
    const already = Array.isArray(b?.already) ? b.already.slice(0, 60).map((x: any) => `- ${String(x).slice(0, 160)}`).join("\n") : "";
    const KEY = aiKey();
    if (!KEY) return json({ error: "AI isn't set up" }, 500);

    const system = `You are a strict financial-services marketing compliance reviewer in the United States. The author is ${regime}. Channel: ${channel}.
Review the content against: SEC Marketing Rule 206(4)-1 (7 general prohibitions; testimonials/endorsements need client status, compensation and conflicts disclosed in the same place; third-party ratings need date, period, rater and fees; performance rules; hypothetical performance; cherry-picking), SEC staff FAQs and risk alerts through Dec 2025, FINRA Rule 2210 (fair and balanced; no promissory, exaggerated, unwarranted or misleading claims; no predictions or projections; testimonial disclosures; BrokerCheck), Reg BI titles, Advisers Act §208, CFP Board mark rules, NASAA senior designations, NAIC Model 570, FTC Consumer Review Rule 16 CFR 465 (no review gating, paid or fake reviews), FDIC Part 328, 42 U.S.C. 1320b-10, Reg S-P privacy, and AI-washing enforcement.
Find problems the keyword checker may have missed: implied promises or guarantees, implied superiority or rankings, unbalanced benefits without risks, misleading framing, testimonial-like stories, implied government or regulator approval, unsubstantiated factual claims (numbers, "first", AUM, client counts, credentials), privacy problems, missing required disclosures for this firm type and channel.
Do not repeat issues already found:
${already || "(none)"}
Severity: "block" = prohibited or indefensible as written; "fix" = needs a disclosure or substantiation; "review" = a compliance officer should look.
Never say the content is compliant or approved. Reply with JSON only:
{"issues":[{"quote":"exact words from the content, or empty if it's about something missing","severity":"block|fix|review","label":"short name","why":"one or two sentences citing the rule","fix":"compliant alternative wording or the disclosure to add","cite":"rule citation"}],"summary":"one sentence"}`;

    const r = await fetch(aiUrl(), {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ model: aiModel("google/gemini-2.5-flash"), max_tokens: 3000, messages: [{ role: "system", content: system }, { role: "user", content: `CONTENT TO REVIEW:\n"""\n${content}\n"""` }] }),
    });
    if (r.status === 429) return json({ error: "AI is busy, try again in a minute" }, 429);
    if (r.status === 402) return json({ error: "AI credits are used up for this workspace" }, 402);
    const out = await r.json().catch(() => null);
    const parsed = parseJson(out?.choices?.[0]?.message?.content || "");
    if (!parsed) return json({ error: "The AI reply couldn't be read; try again" }, 502);
    const sev = new Set(["block", "fix", "review"]);
    const issues = (Array.isArray(parsed.issues) ? parsed.issues : []).slice(0, 25).map((i: any) => ({
      quote: String(i?.quote || "").slice(0, 300),
      severity: sev.has(i?.severity) ? i.severity : "review",
      label: String(i?.label || "AI finding").slice(0, 120),
      why: String(i?.why || "").slice(0, 600),
      fix: String(i?.fix || "").slice(0, 600),
      cite: String(i?.cite || "").slice(0, 200),
    }));
    return json({ issues, summary: String(parsed.summary || "").slice(0, 300) });
  } catch (e: any) {
    return json({ error: e?.message || "Failed" }, 500);
  }
});
