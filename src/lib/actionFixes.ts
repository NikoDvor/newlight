import type { ServiceKey } from "@/lib/clientServices";

/**
 * Where each automatic priority action is fixed, and how (Service dashboard → "Fix" link).
 * Keys match src/lib/growthRules.ts and the site-speed-check function.
 */
export interface Fix { tab: ServiceKey | "results"; sub?: string; where: string; how: string }

export const ACTION_FIXES: Record<string, Fix> = {
  website_setup: { tab: "website", where: "Website → Site", how: "Add the client's site URL under Website Tracking setup, then paste the NewLight snippet into the site's <head>." },
  website_tracker_silent: { tab: "website", where: "Website → Traffic & Speed", how: "The site is live but sent no visits in 7 days. Check the snippet is still in the <head> and that data-client matches this client." },
  website_speed_mobile: { tab: "website", where: "Website → Traffic & Speed", how: "Mobile PageSpeed is under 70. Compress large images, remove unused scripts, then press Run check." },
  website_h1_standard: { tab: "website", where: "Website → Traffic & Speed → Website standards", how: "Each page needs exactly one bold H1 that says who the firm is and what it does. Fix the pages listed." },
  website_copy_unreviewed: { tab: "website", where: "Website → Traffic & Speed → Website standards", how: "Read every word on each listed page, then press Log review." },
  seo_no_active_campaign: { tab: "seo_ai", sub: "seo", where: "SEO → Campaigns", how: "Start an SEO campaign: goal, target keywords, plan and dates." },
  seo_campaign_past_end: { tab: "seo_ai", sub: "seo", where: "SEO → Campaigns", how: "Record the result and mark the campaign Done, or move its end date." },
  seo_campaign_keywords_untracked: { tab: "seo_ai", sub: "seo", where: "SEO → Rankings", how: "Add the campaign's keywords to Rankings so their positions are tracked." },
  ai_visibility_no_active_campaign: { tab: "seo_ai", sub: "ai", where: "AI Visibility → Campaigns", how: "Start an AI Visibility campaign with the questions the firm should be named for." },
  ai_campaign_past_end: { tab: "seo_ai", sub: "ai", where: "AI Visibility → Campaigns", how: "Record the result and mark the campaign Done, or move its end date." },
  ai_no_active_campaign: { tab: "seo_ai", sub: "ai", where: "AI Visibility → Campaigns", how: "Start an AI Visibility campaign with the questions the firm should be named for." },
  ai_campaign_no_recent_checks: { tab: "seo_ai", sub: "ai", where: "AI Visibility", how: "Press Run check. Needs the ChatGPT / Claude / Gemini API keys." },
  ads_campaign_needs_research: { tab: "ads", where: "Ads → Research", how: "Write and approve a research brief, then link it to the draft campaign." },
  ads_research_to_approve: { tab: "ads", where: "Ads → Research", how: "Review the draft brief and press Approve." },
  ads_compliance_pending: { tab: "ads", where: "Ads → Creative Vault", how: "Get the client's compliance approval and record the approver's name." },
  ads_tests_without_results: { tab: "ads", where: "Ads → Creative Vault / Landing Pages", how: "Enter CTR, leads and cost per lead for tests running 7+ days." },
  social_needs_compliance: { tab: "linkedin", where: "LinkedIn → Posts", how: "Get compliance approval for the waiting posts (Details & results → approver)." },
  social_missing_results: { tab: "linkedin", where: "LinkedIn → Posts", how: "Open Details & results on posts older than 7 days and log impressions, engagement, DMs and bookings." },
  social_missing_strategy: { tab: "linkedin", where: "LinkedIn → Posts", how: "Pick one strategy for each listed post." },
  social_quiet: { tab: "linkedin", where: "LinkedIn → Posts", how: "No post in 7+ days. Schedule the next post from the Content Planner." },
  tracking_channel_no_forms: { tab: "results", where: "Results", how: "A channel brings 50+ visits but no form submissions. Check the landing page and its lead form (data-nl-lead)." },
};

export function fixFor(ruleKey: string | null | undefined, module: string): Fix {
  if (ruleKey && ACTION_FIXES[ruleKey]) return ACTION_FIXES[ruleKey];
  const tab: Fix["tab"] = module === "website" ? "website" : module === "ads" ? "ads" : module === "social" ? "linkedin"
    : module === "tracking" ? "results" : "seo_ai";
  return { tab, sub: module === "ai_visibility" ? "ai" : module === "seo" ? "seo" : undefined, where: "Open the module", how: "See the action's note." };
}
