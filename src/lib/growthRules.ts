import { supabase } from "@/integrations/supabase/client";

/**
 * Rule-generated priority actions for Growth Systems modules.
 * Runs when NewLight staff open a module (clients can't write growth_actions).
 * Each rule has a stable rule_key per client: when the condition is true the action is
 * opened/refreshed (a dismissed one stays dismissed); when it clears, the open action is marked done.
 * Rules use facts in the data; the only threshold is a 50-visit minimum before calling a channel non-converting.
 */

type Module = "website" | "seo" | "ads" | "social" | "ai_visibility" | "tracking";
interface RuleResult { rule_key: string; active: boolean; title: string; why: string; priority: "high" | "medium" | "low" }

const DAY = 86_400_000;
const sb = supabase as any;

async function socialRules(clientId: string): Promise<RuleResult[]> {
  const { data } = await sb.from("social_posts")
    .select("id, status, published_at, compliance_approved_by, impressions, reach, strategy_id")
    .eq("client_id", clientId).limit(500);
  const posts: any[] = data || [];
  const now = Date.now();
  const unapproved = posts.filter((p) => !p.published_at && p.status !== "draft" && !p.compliance_approved_by);
  const noResults = posts.filter((p) => p.published_at && now - new Date(p.published_at).getTime() > 7 * DAY && !p.impressions && !p.reach);
  const noStrategy = posts.filter((p) => !p.strategy_id && p.status !== "draft");
  const lastPost = posts.filter((p) => p.published_at).map((p) => new Date(p.published_at).getTime()).sort((a, b) => b - a)[0];
  const quietDays = lastPost ? Math.floor((now - lastPost) / DAY) : null;
  return [
    { rule_key: "social_needs_compliance", active: unapproved.length > 0, priority: "high",
      title: `Get client compliance approval on ${unapproved.length} post${unapproved.length === 1 ? "" : "s"}`,
      why: "Scheduled or pending posts can't go out until the client's compliance approver is recorded." },
    { rule_key: "social_missing_results", active: noResults.length > 0, priority: "medium",
      title: `Log results for ${noResults.length} post${noResults.length === 1 ? "" : "s"} older than a week`,
      why: "Strategy and best-time results only work when every post has its numbers." },
    { rule_key: "social_missing_strategy", active: noStrategy.length > 0, priority: "low",
      title: `Tag ${noStrategy.length} post${noStrategy.length === 1 ? "" : "s"} with a strategy`,
      why: "Every post should use one strategy so we can see which one works." },
    { rule_key: "social_quiet", active: quietDays !== null && quietDays >= 7, priority: "medium",
      title: `No LinkedIn post in ${quietDays ?? 0} days`,
      why: "Consistent posting is what keeps the account in front of the right people." },
  ];
}

async function adsRules(clientId: string): Promise<RuleResult[]> {
  const [c, r, v] = await Promise.all([
    sb.from("ad_campaigns").select("id, status, research_id").eq("client_id", clientId),
    sb.from("growth_research").select("id, status").eq("client_id", clientId),
    sb.from("growth_vault_items").select("id, kind, status, compliance_status, impressions, visits, updated_at").eq("client_id", clientId),
  ]);
  const campaigns: any[] = c.data || [];
  const approved = new Set(((r.data as any[]) || []).filter((x) => x.status === "approved").map((x) => x.id));
  const draftResearch = ((r.data as any[]) || []).filter((x) => x.status === "draft");
  const vault: any[] = v.data || [];
  const now = Date.now();
  const needResearch = campaigns.filter((x) => x.status === "draft" && !approved.has(x.research_id));
  const pendingCompliance = vault.filter((x) => x.compliance_status === "pending" || x.compliance_status === "changes_requested");
  const staleTests = vault.filter((x) => x.status === "testing" && now - new Date(x.updated_at).getTime() > 7 * DAY
    && (x.kind === "ad_creative" ? !x.impressions : !x.visits));
  return [
    { rule_key: "ads_campaign_needs_research", active: needResearch.length > 0, priority: "high",
      title: `${needResearch.length} draft campaign${needResearch.length === 1 ? "" : "s"} need approved market research`,
      why: "A campaign can't go live until its research brief is approved." },
    { rule_key: "ads_research_to_approve", active: draftResearch.length > 0, priority: "medium",
      title: `Review and approve ${draftResearch.length} research brief${draftResearch.length === 1 ? "" : "s"}`,
      why: "Draft research is blocking campaigns." },
    { rule_key: "ads_compliance_pending", active: pendingCompliance.length > 0, priority: "high",
      title: `${pendingCompliance.length} creative${pendingCompliance.length === 1 ? "" : "s"} waiting on client compliance`,
      why: "Follow up with the client's compliance approver." },
    { rule_key: "ads_tests_without_results", active: staleTests.length > 0, priority: "medium",
      title: `Log results for ${staleTests.length} test${staleTests.length === 1 ? "" : "s"} running over a week`,
      why: "Winners can only be picked from logged results." },
  ];
}

async function websiteRules(clientId: string): Promise<RuleResult[]> {
  const [w, e] = await Promise.all([
    sb.from("client_websites").select("id, snippet_status, published_url, custom_domain, external_url").eq("client_id", clientId),
    sb.from("website_events").select("id", { count: "exact", head: true }).eq("client_id", clientId)
      .gte("created_at", new Date(Date.now() - 7 * DAY).toISOString()),
  ]);
  const sites: any[] = w.data || [];
  if (sites.length === 0) return [{ rule_key: "website_setup", active: true, priority: "medium",
    title: "Set up website tracking", why: "Add the site under Website Tracking so speed and traffic can be measured." }];
  const live = sites.some((s) => s.published_url || s.custom_domain || s.external_url);
  const events = e.count ?? 0;
  const [pg, rv] = await Promise.all([
    sb.rpc("growth_site_pages", { _client_id: clientId, _days: 30 }),
    sb.from("website_page_reviews").select("path").eq("client_id", clientId).limit(1000),
  ]);
  const pages: any[] = pg.data || [];
  const reviewed = new Set(((rv.data as any[]) || []).map((r) => r.path));
  const h1Bad = pages.filter((p) => p.h1_count !== null && (p.h1_count !== 1 || p.h1_bold === false));
  const unreviewed = pages.filter((p) => !reviewed.has(p.path));
  return [
    { rule_key: "website_h1_standard", active: h1Bad.length > 0, priority: "high",
      title: `Fix the H1 on ${h1Bad.length} page${h1Bad.length === 1 ? "" : "s"}: ${h1Bad.slice(0, 3).map((p) => p.path).join(", ")}${h1Bad.length > 3 ? "…" : ""}`,
      why: "Every page needs exactly one bold H1 that says who the business is and what it does." },
    { rule_key: "website_copy_unreviewed", active: unreviewed.length > 0, priority: "medium",
      title: `Review the copy on ${unreviewed.length} page${unreviewed.length === 1 ? "" : "s"}`,
      why: "Every word on the site should be intentional. Log a copy review per page under Website → Traffic & Speed." },
    { rule_key: "website_setup", active: false, priority: "medium", title: "Set up website tracking", why: "" },
    { rule_key: "website_tracker_silent", active: live && events === 0, priority: "high",
      title: "Tracker isn't receiving visits",
      why: "No visits recorded in 7 days. Check the NewLight snippet is in the site's <head> and the site is live." },
  ];
}

async function trackingRules(clientId: string): Promise<RuleResult[]> {
  const { data } = await sb.rpc("growth_site_traffic", { _client_id: clientId, _days: 30 });
  const rows: any[] = data || [];
  const visitsNoForms = rows.filter((r) => Number(r.sessions) >= 50 && Number(r.form_submits) === 0);
  return [
    { rule_key: "tracking_channel_no_forms", active: visitsNoForms.length > 0, priority: "medium",
      title: `${visitsNoForms.map((r) => r.channel).join(", ")}: visits but no form submissions (30 days)`,
      why: "50+ visits in 30 days and no form submitted. Check the landing page and call to action for these channels." },
  ];
}

async function campaignRules(clientId: string, module: "seo" | "ai_visibility"): Promise<RuleResult[]> {
  const { data } = await sb.from("growth_campaigns").select("id, name, status, end_date, targets")
    .eq("client_id", clientId).eq("module", module);
  const camps: any[] = data || [];
  const today = new Date(new Date().toDateString()).getTime();
  const active = camps.filter((c) => c.status === "active");
  const pastEnd = active.filter((c) => c.end_date && new Date(c.end_date + "T00:00").getTime() < today);
  const p = module === "seo" ? "seo" : "ai";
  const out: RuleResult[] = [
    { rule_key: `${p}_no_active_campaign`, active: active.length === 0, priority: "medium",
      title: module === "seo" ? "No active SEO campaign" : "No active AI Visibility campaign",
      why: "Every Growth module should be working toward a goal. Set up a campaign with targets and a plan." },
    { rule_key: `${p}_campaign_past_end`, active: pastEnd.length > 0, priority: "medium",
      title: `Wrap up ${pastEnd.length} campaign${pastEnd.length === 1 ? "" : "s"} past the end date: ${pastEnd.map((c) => c.name).slice(0, 3).join(", ")}`,
      why: "Record the result and mark it done, or move the end date." },
  ];
  const targets = new Set<string>(active.flatMap((c) => (c.targets || []).map((t: string) => t.trim().toLowerCase())));
  if (module === "seo") {
    const { data: kws } = await sb.from("seo_keywords").select("keyword").eq("client_id", clientId);
    const tracked = new Set(((kws as any[]) || []).map((k) => (k.keyword || "").trim().toLowerCase()));
    const missing = [...targets].filter((t) => !tracked.has(t));
    out.push({ rule_key: "seo_campaign_keywords_untracked", active: missing.length > 0, priority: "low",
      title: `Add ${missing.length} campaign keyword${missing.length === 1 ? "" : "s"} to Rankings`,
      why: "Campaign results come from Rankings; untracked keywords show no position." });
  } else {
    const since = new Date(Date.now() - 14 * DAY).toISOString();
    const { count } = await sb.from("ai_citation_checks").select("id", { count: "exact", head: true })
      .eq("client_id", clientId).gte("checked_at", since);
    out.push({ rule_key: "ai_campaign_no_recent_checks", active: active.length > 0 && (count ?? 0) === 0, priority: "medium",
      title: "Run a citation check: none in 14 days during an active campaign",
      why: "Campaign results are measured from citation checks." });
  }
  return out;
}

const RULES: Partial<Record<Module, (clientId: string) => Promise<RuleResult[]>>> = {
  social: socialRules, ads: adsRules, website: websiteRules, tracking: trackingRules,
  seo: (id) => campaignRules(id, "seo"), ai_visibility: (id) => campaignRules(id, "ai_visibility"),
};

export async function syncGrowthRules(clientId: string, module: Module): Promise<boolean> {
  const fn = RULES[module];
  if (!fn) return false;
  let results: RuleResult[];
  try { results = await fn(clientId); } catch { return false; }
  const keys = results.map((r) => r.rule_key);
  const { data: existing } = await sb.from("growth_actions").select("id, rule_key, status, title, why, priority")
    .eq("client_id", clientId).in("rule_key", keys);
  const byKey = new Map<string, any>(((existing as any[]) || []).map((x) => [x.rule_key, x]));
  let changed = false;
  for (const r of results) {
    const ex = byKey.get(r.rule_key);
    if (r.active) {
      if (!ex) {
        await sb.from("growth_actions").insert({ client_id: clientId, module, source: "rule", rule_key: r.rule_key,
          title: r.title, why: r.why, priority: r.priority, status: "open", is_private: false });
        changed = true;
      } else if (ex.status === "done") {
        await sb.from("growth_actions").update({ status: "open", done_at: null, title: r.title, why: r.why, priority: r.priority }).eq("id", ex.id);
        changed = true;
      } else if (ex.title !== r.title || ex.why !== r.why || ex.priority !== r.priority) {
        // refresh wording/counts; a dismissed action stays dismissed
        await sb.from("growth_actions").update({ title: r.title, why: r.why, priority: r.priority }).eq("id", ex.id);
        changed = true;
      }
    } else if (ex && ex.status === "open") {
      await sb.from("growth_actions").update({ status: "done", done_at: new Date().toISOString() }).eq("id", ex.id);
      changed = true;
    }
  }
  return changed;
}
