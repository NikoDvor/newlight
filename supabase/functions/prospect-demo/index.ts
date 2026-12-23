// Builds a booked prospect's Enterprise demo account (Dec 17 2026).
// Discovery Meeting (1) (booking-confirmation-sms) and a Onboarding Prep (2) that skipped Discovery Meeting (1) (close-prep-submit) call this for the lead.
// The account is a firm account with the prospect's name, firm type and Activation Meeting (4)'s starting templates, playbook and
// forms, filled with fictional sample clients. It stays unactivated (is_demo, onboarding_stage 'prospect_demo')
// until the prospect pays and Activation Meeting (4) activates the same record (sample data cleared then).
// The lead's own salesman may view it (database rules, prospect_demos migration); nobody else outside admin.
// Callers: internal (service-role key or cron secret), an admin/operator, or the salesman who owns the lead.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { cronAuthorized, getCaller } from "../_shared/auth.ts";
import { demoRows, demoChildRows, DEMO_DOCS, DEMO_INSURANCE_DOCS, DEMO_RECRUITER_DOCS } from "../_shared/firmDemoSeed.ts";
import CONTENT from "../_shared/firmDemoContent.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

type FirmType = "ria" | "advisor" | "hybrid" | "insurance" | "recruiter";
const NICHE: [string, FirmType][] = [["recruit", "recruiter"], ["staffing", "recruiter"], ["search firm", "recruiter"], ["insurance", "insurance"], ["hybrid", "hybrid"], ["registered investment", "ria"], ["ria", "ria"], ["wealth", "ria"], ["broker", "advisor"], ["financial advisor", "advisor"], ["advisor", "advisor"]];
/** Same rule as firmTypeFromNiche in src/lib/firmActivation.ts, defaulting to RIA. */
export const firmTypeFor = (niche?: string | null): FirmType => {
  const n = (niche || "").toLowerCase();
  return NICHE.find(([k]) => n.includes(k))?.[1] || "ria";
};
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "firm";
const formSlug = (firm: string, kind: string) => `${slugify(firm).slice(0, 30)}-${kind}-${Math.random().toString(36).slice(2, 7)}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const leadId = typeof body?.lead_id === "string" ? body.lead_id : null;
  if (!leadId) return json({ error: "lead_id is required" }, 400);

  const { data: lead } = await sb.from("nl_bdr_leads")
    .select("id, user_id, business_name, owner_name, email, phone, owner_direct_phone, website, city, state, niche, provisioned_client_id, released_at")
    .eq("id", leadId).maybeSingle();
  if (!lead) return json({ error: "Lead not found" }, 404);

  // Who may ask: internal callers, admins/operators, or the lead's own salesman.
  const sk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  let by: string | null = null;
  if (!(sk && tok === sk) && !(await cronAuthorized(req, sb))) {
    const caller = await getCaller(req, sb);
    if (!caller.ok) return json({ error: "Unauthorized" }, 401);
    if (!(caller.isAdmin || caller.isOperator || (caller.userId === lead.user_id && !lead.released_at))) return json({ error: "Forbidden" }, 403);
    by = caller.userId;
  }

  // Already has one: a prospect demo or a real (activated) firm account is never rebuilt.
  if (lead.provisioned_client_id) {
    const { data: c } = await sb.from("clients").select("id, firm_type, is_demo, onboarding_stage, status").eq("id", lead.provisioned_client_id).maybeSingle();
    if (c?.firm_type && c.status !== "archived") return json({ client_id: c.id, created: false });
  }

  const name = String(lead.business_name || lead.owner_name || "New firm").trim();
  const type = firmTypeFor(lead.niche);
  const content = (CONTENT as any)[type];
  let slug = slugify(name);
  for (let n = 2; n < 60; n++) {
    const { data } = await sb.from("clients").select("id").eq("workspace_slug", slug).maybeSingle();
    if (!data) break;
    slug = `${slugify(name)}-${n}`;
  }

  const { data: client, error: ce } = await sb.from("clients").insert({
    business_name: name, workspace_slug: slug, timezone: "America/Los_Angeles", industry: type === "recruiter" ? "Recruiting and staffing" : "Financial services",
    service_package: "enterprise", active_steps: [1, 2, 3], firm_type: type, is_demo: true, status: "provisioning",
    onboarding_stage: "prospect_demo", owner_name: lead.owner_name || null, owner_email: lead.email || null,
    owner_phone: lead.owner_direct_phone || lead.phone || null, website_url: lead.website || null,
    primary_location: [lead.city, lead.state].filter(Boolean).join(", ") || null,
  }).select("id").single();
  if (ce || !client) return json({ error: ce?.message || "Couldn't create the demo account" }, 500);
  const id = client.id as string;
  const failed: string[] = [];
  const step = async (label: string, p: PromiseLike<{ error: any }>) => { const { error } = await p; if (error) { failed.push(`${label}: ${error.message}`); console.error("[prospect-demo]", label, error.message); } };

  await step("lead link", sb.from("nl_bdr_leads").update({ provisioned_client_id: id }).eq("id", lead.id));
  // Booked before demos existed: a deal already pointing at the old-style workspace moves to the demo, so Activation Meeting (4) opens it.
  if (lead.provisioned_client_id && lead.provisioned_client_id !== id) {
    await step("deal link", sb.from("crm_deals").update({ provisioned_client_id: id }).eq("provisioned_client_id", lead.provisioned_client_id));
  }

  // Activation Meeting (4)'s starting templates, playbook and forms for this firm type (snapshot of src/lib, kept in step by a test).
  const now = new Date().toISOString();
  const playbook = { ...content.playbook, profile: { ...content.playbook.profile, "Firm name": name }, updated_at: now };
  await step("templates", sb.from("firm_templates").insert([
    ...Object.entries(content.templates).map(([kind, items]) => ({ client_id: id, kind, content: items, updated_by: by, updated_at: now })),
  ].filter((r) => r.kind !== "objections").concat([
    { client_id: id, kind: "playbook", content: playbook, updated_by: by, updated_at: now },
    { client_id: id, kind: "objections", content: playbook.objections.map((o: any) => o.objection).filter((x: string) => x.trim()), updated_by: by, updated_at: now },
  ])));
  await step("forms", sb.from("firm_forms").insert(Object.entries(content.forms).map(([kind, f]: [string, any]) => ({
    client_id: id, kind, title: f.title, intro: f.intro, fields: f.fields, slug: formSlug(name, kind), updated_by: by, updated_at: now,
  }))));

  // Fictional sample clients, as Activation Meeting (4) seeds a demo firm.
  const stages: string[] = content.templates.pipeline_stages || [];
  const { households } = demoRows(id, type, stages);
  const { data: hh, error: he } = await sb.from("firm_households").insert(households).select("id, name, status");
  if (he || !hh) failed.push(`households: ${he?.message || "none"}`);
  else {
    const { members, holdings, monitor } = demoChildRows(id, type, hh);
    await step("members", sb.from("firm_household_members").insert(members));
    if (holdings.length) await step("holdings", sb.from("firm_holdings").insert(holdings));
    await step("monitor", sb.from("firm_monitor_items").insert(monitor.filter((m: any) => m.household_id)));
    const docs = type === "insurance" ? DEMO_INSURANCE_DOCS : type === "recruiter" ? DEMO_RECRUITER_DOCS : DEMO_DOCS;
    for (const [i, d] of docs.entries()) {
      const target = hh[i % 3];
      const path = `${id}/${target.id}/${Date.now()}-${i}.txt`;
      const up = await sb.storage.from("firm-vault").upload(path, new Blob([d.body], { type: "text/plain" }));
      if (up.error) { failed.push(`vault: ${up.error.message}`); continue; }
      await step("vault item", sb.from("firm_vault_items").insert({ client_id: id, household_id: target.id, title: d.title, category: d.category, storage_path: path, mime_type: "text/plain", size_bytes: d.body.length }));
    }
    const { data: booking } = await sb.from("firm_forms").select("id").eq("client_id", id).eq("kind", "booking").maybeSingle();
    if (booking) {
      const pros = hh.filter((h: any) => h.status === "prospect").slice(0, 2);
      await step("form answers", sb.from("firm_form_submissions").insert(pros.map((h: any) => ({
        client_id: id, form_id: booking.id, household_id: h.id, contact_name: String(h.name).replace(/^The | Family$/g, ""), email: "sample@example.com",
        answers: type === "recruiter"
          ? { a: { q: "I am…", a: "A firm hiring advisors" }, b: { q: "Role you're hiring for, or the role you want", a: "Lead advisor with a book" } }
          : { a: { q: "What would you like help with?", a: ["Retirement planning"] }, b: { q: "Best days and times for you", a: "Weekday mornings" } },
      }))));
    }
  }

  await sb.from("audit_logs").insert({ user_id: by, client_id: id, action: "prospect_demo_created", module: "firm_workspaces", status: failed.length ? "partial" : "done", metadata: { lead_id: lead.id, firm_type: type, failed } });
  return json({ client_id: id, created: true, firm_type: type, failed });
});
