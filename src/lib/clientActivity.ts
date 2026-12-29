// Client Overview history (Dec 26 2026, Niko: everything that ever happens to a client account, live). Turns the
// permanent firm_change_log (every firm_* table plus website, content, ads, ad accounts, reports, branding, revenue
// matches and help requests · migrations 0091 / 0105), sign-ins, lead arrivals and sent messages into one plain-words
// timeline. Pure; tested in src/test/clientActivity.test.ts.
import type { ChangeRow } from "@/lib/firmTeamEdit";

export type Cat = "website" | "ads" | "content" | "sales" | "clients" | "compliance" | "team" | "billing" | "integrations" | "messages" | "account";
export const CAT_LABEL: Record<Cat, string> = { website: "Website", ads: "Ads", content: "Content & social", sales: "Sales", clients: "Their clients", compliance: "Compliance",
  team: "Team", billing: "Billing & revenue", integrations: "Integrations", messages: "Emails & texts", account: "Account" };
export interface ActivityItem { at: string; cat: Cat; text: string; who: string | null; table?: string; internal?: boolean }

const T: Record<string, { cat: Cat; label: string; name: string[] }> = {
  website_sites: { cat: "website", label: "Website settings", name: ["site_name"] },
  website_pages: { cat: "website", label: "Website page", name: ["page_name", "slug"] },
  ad_campaigns: { cat: "ads", label: "Ad campaign", name: ["campaign_name"] },
  ad_performance_records: { cat: "ads", label: "Ad numbers", name: ["metric_date"] },
  ad_account_connections: { cat: "integrations", label: "Ad account", name: ["platform"] },
  svc_records: { cat: "content", label: "Content", name: ["title", "kind"] },
  growth_campaigns: { cat: "content", label: "Campaign", name: ["name"] },
  client_reports: { cat: "account", label: "Report", name: ["report_type"] },
  client_branding: { cat: "account", label: "Branding", name: ["company_name"] },
  attribution_revenue_links: { cat: "billing", label: "Revenue match", name: ["matched_amount"] },
  support_requests: { cat: "account", label: "Help request", name: ["kind"] },
  firm_nl_bdr_leads: { cat: "sales", label: "Lead", name: ["business_name", "owner_name"] },
  firm_bdr_call_outcomes: { cat: "sales", label: "Call logged", name: ["outcome"] },
  firm_bdr_meeting_outcomes: { cat: "sales", label: "Meeting outcome", name: ["outcome"] },
  firm_bdr_calendar_events: { cat: "sales", label: "Meeting", name: ["title"] },
  firm_lead_pool: { cat: "sales", label: "Lead pool", name: ["business_name", "contact_name"] },
  firm_intake_sources: { cat: "integrations", label: "Lead source link", name: ["name"] },
  firm_households: { cat: "clients", label: "Client record", name: ["name", "display_name"] },
  firm_holdings: { cat: "clients", label: "Account / policy", name: ["name", "product", "provider"] },
  firm_monitor_items: { cat: "clients", label: "Client task", name: ["title"] },
  firm_marketing_approvals: { cat: "compliance", label: "Marketing approval", name: ["title"] },
  firm_compliance_settings: { cat: "compliance", label: "Compliance settings", name: [] },
  firm_form_submissions: { cat: "compliance", label: "Form filled", name: ["form_name"] },
  firm_dnc: { cat: "compliance", label: "Do Not Call list", name: ["phone"] },
  firm_team_members: { cat: "team", label: "Team member", name: ["full_name", "email"] },
  firm_positions: { cat: "team", label: "Position", name: ["name"] },
  nl_sales_teams: { cat: "team", label: "Sub-team", name: ["name"] },
  firm_crm_feeds: { cat: "integrations", label: "CRM feed", name: ["provider"] },
  firm_crm_connections: { cat: "integrations", label: "CRM connection", name: ["provider"] },
  svc_work_items: { cat: "content", label: "Outreach work", name: ["title"] },
  svc_assets: { cat: "content", label: "File", name: ["name"] },
  svc_client_services: { cat: "account", label: "Service", name: ["module"] },
  svc_client_plan: { cat: "account", label: "Plan", name: [] },
  svc_connections: { cat: "integrations", label: "Connection", name: ["provider", "kind"] },
  svc_metrics: { cat: "ads", label: "Numbers", name: ["metric", "module"] },
  social_posts: { cat: "content", label: "Social post", name: ["title", "content"] },
  social_accounts: { cat: "integrations", label: "Social account", name: ["platform"] },
  seo_keywords: { cat: "website", label: "SEO keyword", name: ["keyword"] },
  seo_issues: { cat: "website", label: "SEO issue", name: ["title"] },
  website_content_blocks: { cat: "website", label: "Website section", name: ["block_type"] },
  website_publish_snapshots: { cat: "website", label: "Website published", name: [] },
  website_issues: { cat: "website", label: "Website issue", name: ["title"] },
  website_page_reviews: { cat: "website", label: "Page review", name: [] },
  document_envelopes: { cat: "billing", label: "Agreement", name: ["title"] },
  client_agreements: { cat: "billing", label: "Agreement", name: ["title"] },
  nl_billing_schedule: { cat: "billing", label: "Charge", name: ["label"] },
  invoices: { cat: "billing", label: "Invoice", name: ["invoice_number"] },
  subscriptions: { cat: "billing", label: "Subscription", name: ["plan_name"] },
  client_setup_items: { cat: "account", label: "Setup item", name: ["title"] },
  testimonials: { cat: "content", label: "Testimonial", name: ["author_name"] },
  review_requests: { cat: "content", label: "Review request", name: [] },
  ai_citation_queries: { cat: "website", label: "AI search question", name: ["query"] },
  growth_actions: { cat: "account", label: "Growth action", name: ["title"] },
  growth_strategies: { cat: "account", label: "Strategy", name: ["title"] },
  growth_opportunities: { cat: "account", label: "Opportunity", name: ["title"] },
  ad_recommendations: { cat: "ads", label: "Ad recommendation", name: ["title"] },
  marketing_materials: { cat: "content", label: "Marketing piece", name: ["title"] },
  client_vault_items: { cat: "account", label: "Vault item", name: ["title", "name"] },
  bdr_calendar_events: { cat: "account", label: "Check-in", name: ["title"] },
  data_export: { cat: "account", label: "Full data export", name: [] },
};
const QUIET = new Set(["updated_at", "created_at", "last_activity_at", "synced_at", "last_synced_at", "attempts", "last_attempt_at", "position", "sort_order", "data"]);
const FIELD: Record<string, string> = { publish_status: "publishing", status: "status", pipeline_stage: "stage", firm_step: "step", budget: "budget", spend: "spend",
  spend_amount: "spend", seo_title: "SEO title", seo_description: "SEO description", custom_domain: "domain", compliance_verdict: "compliance check",
  scheduled_at: "schedule", assigned_to: "owner", user_id: "owner", matched_amount: "amount", page_url: "address", nav_items: "menu", footer_content: "footer" };
const word = (v: any) => (v == null || v === "" ? "—" : typeof v === "object" ? "…" : String(v).replace(/_/g, " "));

export function describe(c: ChangeRow, names: Record<string, string> = {}): ActivityItem {
  const meta = T[c.table_name] || { cat: "account" as Cat, label: c.table_name.replace(/^firm_/, "").replace(/_/g, " "), name: ["name", "title"] };
  const row = c.after || c.before || {};
  const nm = meta.name.map((k) => row?.[k]).find((v) => v != null && v !== "");
  const label = nm ? `${meta.label} "${String(nm).slice(0, 80)}"` : meta.label;
  const who = c.changed_by ? names[c.changed_by] || "NewLight staff" : null;
  let text: string;
  if (c.action === "export") text = `Downloaded all their data (${row.tables ?? "?"} tables, ${Number(row.rows ?? 0).toLocaleString()} rows)`;
  else if (c.action === "insert") text = c.table_name === "svc_records" ? `${label} proposed${row.status ? ` (${word(row.status)})` : ""}` : `${label} added`;
  else if (c.action === "delete") text = `${label} deleted`;
  else {
    const changed = Object.keys({ ...(c.before || {}), ...(c.after || {}) }).filter((k) => !QUIET.has(k) && JSON.stringify(c.before?.[k] ?? null) !== JSON.stringify(c.after?.[k] ?? null));
    const key = ["status", "publish_status", "pipeline_stage", "firm_step", "compliance_verdict"].find((k) => changed.includes(k));
    if (key) text = `${label}: ${FIELD[key] || key} ${word(c.before?.[key])} → ${word(c.after?.[key])}`;
    else if (changed.some((k) => ["budget", "spend", "spend_amount", "matched_amount"].includes(k))) {
      const k = changed.find((x) => ["budget", "spend", "spend_amount", "matched_amount"].includes(x))!;
      text = `${label}: ${FIELD[k]} ${word(c.before?.[k])} → ${word(c.after?.[k])}`;
    } else text = changed.length ? `${label} edited (${changed.slice(0, 4).map((k) => FIELD[k] || k.replace(/_/g, " ")).join(", ")}${changed.length > 4 ? "…" : ""})` : `${label} saved`;
  }
  return { at: c.changed_at, cat: meta.cat, text, who, table: c.table_name, internal: !!(c as any).internal };
}

export interface ExtraEvents {
  logins?: { signed_in_at: string; user_id: string }[];
  intake?: { received_at: string; vendor?: string | null; status?: string | null; pipe?: string | null }[];
  messages?: { created_at: string; channel: string; subject?: string | null; to?: string | null; status?: string | null }[];
  /** NewLight staff user ids: their visits read "opened the account (support access)". */
  staff?: Set<string>;
}
export function timeline(changes: ChangeRow[], extra: ExtraEvents, names: Record<string, string> = {}): ActivityItem[] {
  const out = changes.map((c) => describe(c, names));
  for (const l of extra.logins || []) {
    const staff = extra.staff?.has(l.user_id);
    out.push({ at: l.signed_in_at, cat: staff ? "account" : "team", text: staff ? `${names[l.user_id] || "NewLight staff"} opened the account (support access)` : `${names[l.user_id] || "Someone"} signed in`, who: names[l.user_id] || null });
  }
  for (const i of extra.intake || []) out.push({ at: i.received_at, cat: "sales", text: `New lead arrived${i.vendor ? ` from ${i.vendor}` : i.pipe ? ` (${i.pipe})` : ""}${i.status && i.status !== "added" ? ` · ${word(i.status)}` : ""}`, who: null });
  for (const m of extra.messages || []) out.push({ at: m.created_at, cat: "messages", text: `${m.channel === "sms" ? "Text" : "Email"} sent${m.subject ? `: ${m.subject}` : ""}${m.status && m.status !== "sent" ? ` (${m.status})` : ""}`, who: null });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const timelineCsv = (items: ActivityItem[]) => ["When,Area,What,Who", ...items.map((i) => [i.at, CAT_LABEL[i.cat], i.text, i.who || ""].map(cell).join(","))].join("\n");
