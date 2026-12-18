// Growth Studio (Dec 17 2026): the tools inside each of the eight growth modules (Outreach → <module>).
// Every module is built from the same four parts, configured here:
//   vault        files per client and folder, with versions and approval (svc_assets + the 'svc-vault' bucket)
//   records      a tracker of one kind (competitors, keywords, posts, campaigns, pages…) with typed fields (svc_records)
//   planner      a month calendar of records with a date (social posts, articles, launches)
//   connections  the client's accounts on each platform (svc_connections)
//   video        the video studio (trim, crop, captions, thumbnails and the timeline editor)
//   funnel       the funnel map (steps with conversion between them)
// Pure config + helpers; tested in src/test/studio.test.ts.
import type { ModuleSlug } from "@/lib/serviceOps";

export type FieldType = "text" | "long" | "number" | "money" | "pct" | "url" | "date" | "datetime" | "select" | "multi" | "bool";
export interface Field { k: string; l: string; type: FieldType; options?: string[]; list?: boolean; placeholder?: string }
export interface RecordKind { kind: string; noun: string; title: string; statuses: string[]; fields: Field[]; dated?: "scheduled_at" | "due_on" }
export type StudioTab =
  | { id: string; label: string; type: "vault"; folders: string[]; accept?: string; only?: "video" | "image" }
  | { id: string; label: string; type: "records"; rk: RecordKind }
  | { id: string; label: string; type: "planner"; rk: RecordKind }
  | { id: string; label: string; type: "connections"; platforms: string[] }
  | { id: string; label: string; type: "video" }
  | { id: string; label: string; type: "funnel" }
  /** Dec 17 2026: the module's Content Vault (Fix / Pending / Checked / Firm approved / Approved). */
  | { id: string; label: string; type: "approvals" };

export const PLATFORM_LABEL: Record<string, string> = {
  instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", tiktok: "TikTok", youtube: "YouTube", x: "X (Twitter)", threads: "Threads", pinterest: "Pinterest",
  google_business: "Google Business Profile", google_ads: "Google Ads", meta_ads: "Meta Ads", linkedin_ads: "LinkedIn Ads", microsoft_ads: "Microsoft Ads",
  ga4: "Google Analytics 4", search_console: "Search Console", tag_manager: "Tag Manager", wordpress: "WordPress", webflow: "Webflow", squarespace: "Squarespace",
  wix: "Wix", hosting: "Hosting / DNS", calendly: "Calendly", zoom: "Zoom", crm: "CRM", email: "Email platform", sms: "Texting (A2P)",
  chatgpt: "ChatGPT", perplexity: "Perplexity", gemini: "Gemini", copilot: "Copilot", yelp: "Yelp", bing_places: "Bing Places", apple_maps: "Apple Business Connect",
  semrush: "Semrush / Ahrefs", canva: "Canva", capcut: "CapCut", drive: "Google Drive / Dropbox",
};

const POST: RecordKind = {
  kind: "post", noun: "post", title: "Content", dated: "scheduled_at",
  statuses: ["idea", "draft", "in_review", "approved", "scheduled", "published", "changes"],
  fields: [
    { k: "platforms", l: "Platforms", type: "multi", options: ["instagram", "facebook", "linkedin", "tiktok", "youtube", "x", "threads", "google_business"], list: true },
    { k: "format", l: "Format", type: "select", options: ["Image", "Carousel", "Reel / Short", "Video", "Story", "Text", "Article", "Live"], list: true },
    { k: "pillar", l: "Content pillar", type: "select", options: ["Education", "Proof / results", "Behind the scenes", "Offer", "Community", "Team", "FAQ", "Compliance-safe tip"], list: true },
    { k: "caption", l: "Caption", type: "long" },
    { k: "hashtags", l: "Hashtags", type: "text" },
    { k: "cta", l: "Call to action", type: "text" },
    { k: "link", l: "Link", type: "url" },
    { k: "media", l: "Media (from the vault)", type: "text", placeholder: "Attach from the vault below" },
    { k: "reach", l: "Reach", type: "number" },
    { k: "engagement", l: "Engagements", type: "number" },
    { k: "leads", l: "Leads", type: "number" },
  ],
};

/** Each module's studio tabs. */
export const STUDIO: Record<ModuleSlug, StudioTab[]> = {
  "market-research": [
    { id: "competitors", label: "Competitors", type: "records", rk: { kind: "competitor", noun: "competitor", title: "Competitors", statuses: ["watching", "threat", "beaten", "ignore"], fields: [
      { k: "website", l: "Website", type: "url", list: true }, { k: "city", l: "City", type: "text", list: true },
      { k: "aum", l: "Size (AUM / clients)", type: "text", list: true }, { k: "reviews", l: "Google reviews", type: "number", list: true }, { k: "rating", l: "Rating", type: "number", list: true },
      { k: "offer", l: "Main offer", type: "long" }, { k: "ads", l: "Running ads?", type: "bool", list: true }, { k: "strengths", l: "Strengths", type: "long" }, { k: "weaknesses", l: "Gaps we can win", type: "long" },
    ] } },
    { id: "markets", label: "Markets", type: "records", rk: { kind: "market", noun: "market", title: "Markets", statuses: ["research", "target", "active", "skip"], fields: [
      { k: "city", l: "City / area", type: "text", list: true }, { k: "households", l: "Target households", type: "number", list: true }, { k: "median_income", l: "Median income", type: "money", list: true },
      { k: "searches", l: "Monthly searches", type: "number", list: true }, { k: "competitors", l: "Competitors", type: "number", list: true }, { k: "cpc", l: "Avg cost per click", type: "money", list: true }, { k: "notes", l: "Notes", type: "long" },
    ] } },
    { id: "audience", label: "Audience", type: "records", rk: { kind: "persona", noun: "persona", title: "Audience personas", statuses: ["draft", "approved"], fields: [
      { k: "who", l: "Who they are", type: "long" }, { k: "age", l: "Age range", type: "text", list: true }, { k: "assets", l: "Assets / income", type: "text", list: true },
      { k: "pains", l: "Worries and pains", type: "long" }, { k: "questions", l: "Questions they ask", type: "long" }, { k: "channels", l: "Where they spend time", type: "text", list: true }, { k: "message", l: "Message that lands", type: "long" },
    ] } },
    { id: "keywords", label: "Demand", type: "records", rk: { kind: "demand", noun: "search term", title: "Search demand", statuses: ["found", "target", "skip"], fields: [
      { k: "term", l: "Search term", type: "text", list: true }, { k: "volume", l: "Monthly volume", type: "number", list: true }, { k: "intent", l: "Intent", type: "select", options: ["Ready to hire", "Comparing", "Learning"], list: true }, { k: "cpc", l: "CPC", type: "money", list: true },
    ] } },
    { id: "reports", label: "Reports vault", type: "vault", folders: ["Reports", "Competitor ads", "Screenshots", "Data exports"] },
  ],
  website: [
    { id: "sites", label: "Sites", type: "records", rk: { kind: "site", noun: "site", title: "Sites", statuses: ["planning", "building", "live", "redesign"], fields: [
      { k: "domain", l: "Domain", type: "url", list: true }, { k: "platform", l: "Platform", type: "select", options: ["WordPress", "Webflow", "Squarespace", "Wix", "Lovable", "Custom"], list: true },
      { k: "hosting", l: "Hosting / DNS", type: "text", list: true }, { k: "ssl_expires", l: "SSL expires", type: "date", list: true }, { k: "domain_renews", l: "Domain renews", type: "date", list: true },
      { k: "speed", l: "Mobile speed score", type: "number", list: true }, { k: "ada", l: "Accessibility checked", type: "bool", list: true }, { k: "notes", l: "Logins live in", type: "text" },
    ] } },
    { id: "pages", label: "Pages", type: "records", rk: { kind: "page", noun: "page", title: "Page inventory", statuses: ["planned", "writing", "in_review", "live", "update"], fields: [
      { k: "url", l: "URL", type: "url", list: true }, { k: "purpose", l: "One action it drives", type: "text", list: true }, { k: "visits", l: "Visits / mo", type: "number", list: true },
      { k: "conv", l: "Conversion", type: "pct", list: true }, { k: "disclosure", l: "Disclosures present", type: "bool", list: true }, { k: "copy", l: "Copy notes", type: "long" },
    ] } },
    { id: "requests", label: "Change requests", type: "records", rk: { kind: "change", noun: "change", title: "Change requests", statuses: ["requested", "doing", "in_review", "done"], dated: "due_on", fields: [
      { k: "page", l: "Page", type: "url", list: true }, { k: "what", l: "What to change", type: "long" }, { k: "from", l: "Asked by", type: "text", list: true }, { k: "priority", l: "Priority", type: "select", options: ["High", "Normal", "Low"], list: true },
    ] } },
    { id: "vault", label: "Vault", type: "vault", folders: ["Brand", "Logos", "Photos", "Copy", "Screenshots", "Compliance"] },
    { id: "connections", label: "Connections", type: "connections", platforms: ["hosting", "wordpress", "webflow", "squarespace", "wix", "ga4", "tag_manager", "search_console"] },
  ],
  seo: [
    { id: "keywords", label: "Keywords", type: "records", rk: { kind: "keyword", noun: "keyword", title: "Keyword tracker", statuses: ["target", "ranking", "top_3", "lost"], fields: [
      { k: "keyword", l: "Keyword", type: "text", list: true }, { k: "city", l: "City", type: "text", list: true }, { k: "volume", l: "Volume", type: "number", list: true },
      { k: "rank", l: "Rank now", type: "number", list: true }, { k: "prev_rank", l: "Last month", type: "number", list: true }, { k: "url", l: "Ranking page", type: "url", list: true }, { k: "intent", l: "Intent", type: "select", options: ["Ready to hire", "Comparing", "Learning"] },
    ] } },
    { id: "listings", label: "Listings & citations", type: "records", rk: { kind: "citation", noun: "listing", title: "Listings and citations", statuses: ["missing", "submitted", "live", "wrong_info"], fields: [
      { k: "site", l: "Site", type: "select", options: ["Google Business Profile", "Bing Places", "Apple Business Connect", "Yelp", "BBB", "Facebook", "Yellow Pages", "SmartAsset", "WiserAdvisor", "BrokerCheck / IAPD", "Other"], list: true },
      { k: "url", l: "URL", type: "url", list: true }, { k: "nap_ok", l: "Name / address / phone match", type: "bool", list: true }, { k: "reviews", l: "Reviews", type: "number", list: true }, { k: "rating", l: "Rating", type: "number", list: true },
    ] } },
    { id: "content", label: "Content calendar", type: "planner", rk: { kind: "article", noun: "article", title: "SEO content", dated: "scheduled_at", statuses: ["idea", "brief", "writing", "in_review", "approved", "published"], fields: [
      { k: "keyword", l: "Target keyword", type: "text", list: true }, { k: "type", l: "Type", type: "select", options: ["Blog post", "Service page", "City page", "FAQ", "Guide"], list: true },
      { k: "words", l: "Words", type: "number", list: true }, { k: "url", l: "Published URL", type: "url" }, { k: "brief", l: "Brief / outline", type: "long" },
    ] } },
    { id: "backlinks", label: "Backlinks", type: "records", rk: { kind: "backlink", noun: "link", title: "Backlinks", statuses: ["prospect", "pitched", "won", "lost"], fields: [
      { k: "site", l: "Site", type: "url", list: true }, { k: "authority", l: "Authority", type: "number", list: true }, { k: "type", l: "Type", type: "select", options: ["Local partner", "Press / podcast", "Directory", "Guest post", "Association"], list: true }, { k: "contact", l: "Contact", type: "text" },
    ] } },
    { id: "vault", label: "Audits vault", type: "vault", folders: ["Audits", "Rank reports", "Screenshots"] },
    { id: "connections", label: "Connections", type: "connections", platforms: ["google_business", "search_console", "ga4", "bing_places", "apple_maps", "yelp", "semrush"] },
  ],
  "ai-visibility": [
    { id: "prompts", label: "Prompt tracker", type: "records", rk: { kind: "prompt", noun: "prompt", title: "AI prompts tracked", statuses: ["not_mentioned", "mentioned", "recommended", "top_pick"], fields: [
      { k: "prompt", l: "Prompt people ask", type: "long" }, { k: "engine", l: "Engine", type: "select", options: ["ChatGPT", "Perplexity", "Gemini", "Copilot", "Google AI Overview", "Claude"], list: true },
      { k: "position", l: "Position mentioned", type: "number", list: true }, { k: "competitors", l: "Competitors named", type: "text", list: true }, { k: "checked", l: "Last checked", type: "date", list: true }, { k: "answer", l: "Answer excerpt", type: "long" },
    ] } },
    { id: "citations", label: "Sources AI cites", type: "records", rk: { kind: "ai_source", noun: "source", title: "Sources AI cites", statuses: ["not_listed", "working", "listed"], fields: [
      { k: "source", l: "Source", type: "url", list: true }, { k: "engine", l: "Cited by", type: "text", list: true }, { k: "action", l: "What gets us in", type: "long" },
    ] } },
    { id: "gaps", label: "Content gaps", type: "records", rk: { kind: "ai_gap", noun: "gap", title: "Answer gaps", statuses: ["found", "writing", "published"], dated: "due_on", fields: [
      { k: "question", l: "Question AI can't answer about us", type: "long" }, { k: "fix", l: "Fix (page, FAQ, schema)", type: "text", list: true }, { k: "url", l: "Published at", type: "url", list: true },
    ] } },
    { id: "vault", label: "Vault", type: "vault", folders: ["Answer screenshots", "Reports", "Schema"] },
    { id: "connections", label: "Connections", type: "connections", platforms: ["chatgpt", "perplexity", "gemini", "copilot", "google_business", "search_console"] },
  ],
  "social-media": [
    { id: "planner", label: "Content planner", type: "planner", rk: POST },
    { id: "posts", label: "All posts", type: "records", rk: POST },
    { id: "studio", label: "Video studio", type: "video" },
    { id: "videos", label: "Video vault", type: "vault", folders: ["Raw footage", "Edited", "Reels / Shorts", "Testimonials", "B-roll", "Music"], accept: "video/*,audio/*", only: "video" },
    { id: "library", label: "Asset library", type: "vault", folders: ["Photos", "Graphics", "Templates", "Brand", "Headshots", "Approved posts"] },
    { id: "captions", label: "Caption bank", type: "records", rk: { kind: "caption", noun: "caption", title: "Caption and hook bank", statuses: ["draft", "approved", "retired"], fields: [
      { k: "hook", l: "Hook", type: "text", list: true }, { k: "body", l: "Caption", type: "long" }, { k: "pillar", l: "Pillar", type: "text", list: true }, { k: "hashtags", l: "Hashtags", type: "text" }, { k: "disclosure", l: "Disclosure needed", type: "bool", list: true },
    ] } },
    { id: "connections", label: "Connections", type: "connections", platforms: ["instagram", "facebook", "linkedin", "tiktok", "youtube", "x", "threads", "google_business", "canva", "capcut", "drive"] },
  ],
  ads: [
    { id: "campaigns", label: "Campaigns", type: "records", rk: { kind: "campaign", noun: "campaign", title: "Campaigns", statuses: ["planning", "in_review", "live", "paused", "ended"], fields: [
      { k: "platform", l: "Platform", type: "select", options: ["Google Search", "Google Local / PMax", "Meta", "LinkedIn", "YouTube", "Microsoft"], list: true },
      { k: "objective", l: "Objective", type: "select", options: ["Booked meetings", "Leads", "Traffic", "Awareness", "Retargeting"], list: true },
      { k: "budget", l: "Daily budget", type: "money", list: true }, { k: "spend", l: "Spend to date", type: "money", list: true }, { k: "leads", l: "Leads", type: "number", list: true },
      { k: "booked", l: "Booked", type: "number", list: true }, { k: "start", l: "Start", type: "date" }, { k: "landing", l: "Landing page", type: "url" }, { k: "notes", l: "Notes", type: "long" },
    ] } },
    { id: "creative", label: "Creative vault", type: "vault", folders: ["Images", "Videos", "Carousels", "Approved", "Retired"] },
    { id: "copy", label: "Ad copy", type: "records", rk: { kind: "ad_copy", noun: "ad", title: "Ad copy", statuses: ["draft", "in_review", "approved", "live", "retired"], fields: [
      { k: "headline", l: "Headline", type: "text", list: true }, { k: "body", l: "Primary text", type: "long" }, { k: "cta", l: "Button", type: "text", list: true }, { k: "platform", l: "Platform", type: "text", list: true }, { k: "ctr", l: "CTR", type: "pct", list: true }, { k: "disclosure", l: "Disclosure", type: "long" },
    ] } },
    { id: "audiences", label: "Audiences", type: "records", rk: { kind: "audience", noun: "audience", title: "Audiences", statuses: ["draft", "live", "paused"], fields: [
      { k: "platform", l: "Platform", type: "text", list: true }, { k: "geo", l: "Area", type: "text", list: true }, { k: "age", l: "Age", type: "text", list: true }, { k: "size", l: "Size", type: "number", list: true }, { k: "rules", l: "Targeting / exclusions", type: "long" },
    ] } },
    { id: "tests", label: "Experiments", type: "records", rk: { kind: "ad_test", noun: "test", title: "Experiments", statuses: ["planned", "running", "winner_found", "no_difference"], dated: "due_on", fields: [
      { k: "idea", l: "What we're testing", type: "text", list: true }, { k: "a", l: "Version A", type: "long" }, { k: "b", l: "Version B", type: "long" }, { k: "metric", l: "Judged on", type: "text", list: true }, { k: "result", l: "Result", type: "text", list: true },
    ] } },
    { id: "connections", label: "Connections", type: "connections", platforms: ["google_ads", "meta_ads", "linkedin_ads", "microsoft_ads", "ga4", "tag_manager"] },
  ],
  "landing-pages": [
    { id: "pages", label: "Pages", type: "records", rk: { kind: "landing_page", noun: "landing page", title: "Landing pages", statuses: ["drafting", "in_review", "approved", "live", "retired"], fields: [
      { k: "url", l: "URL", type: "url", list: true }, { k: "offer", l: "Offer", type: "text", list: true }, { k: "traffic", l: "Traffic source", type: "text", list: true },
      { k: "visits", l: "Visits", type: "number", list: true }, { k: "leads", l: "Form fills", type: "number", list: true }, { k: "conv", l: "Conversion", type: "pct", list: true },
      { k: "version", l: "Version", type: "text", list: true }, { k: "headline", l: "Headline", type: "text" }, { k: "disclosure", l: "Disclosures", type: "long" },
    ] } },
    { id: "tests", label: "A/B tests", type: "records", rk: { kind: "lp_test", noun: "test", title: "A/B tests", statuses: ["planned", "running", "winner_found", "no_difference"], fields: [
      { k: "page", l: "Page", type: "url", list: true }, { k: "change", l: "Change tested", type: "text", list: true }, { k: "a_conv", l: "A conversion", type: "pct", list: true }, { k: "b_conv", l: "B conversion", type: "pct", list: true }, { k: "visits", l: "Visits each", type: "number", list: true }, { k: "winner", l: "Winner", type: "select", options: ["A", "B", "Too early"], list: true },
    ] } },
    { id: "forms", label: "Forms", type: "records", rk: { kind: "lp_form", noun: "form", title: "Forms", statuses: ["draft", "live", "retired"], fields: [
      { k: "page", l: "On page", type: "url", list: true }, { k: "fields", l: "Fields asked", type: "long" }, { k: "goes_to", l: "Sends leads to", type: "text", list: true }, { k: "consent", l: "Text/email consent box", type: "bool", list: true },
    ] } },
    { id: "vault", label: "Vault", type: "vault", folders: ["Designs", "Page versions", "Screenshots", "Copy", "Images", "Compliance"] },
    { id: "connections", label: "Connections", type: "connections", platforms: ["webflow", "wordpress", "ga4", "tag_manager", "crm", "calendly"] },
  ],
  funnels: [
    { id: "map", label: "Funnel map", type: "funnel" },
    { id: "automations", label: "Automations", type: "records", rk: { kind: "automation", noun: "automation", title: "Automations", statuses: ["draft", "in_review", "live", "paused"], fields: [
      { k: "trigger", l: "When", type: "select", options: ["Form filled", "Meeting booked", "24h before meeting", "2h before meeting", "No-show", "Meeting held", "No reply 3 days", "Won", "Lost"], list: true },
      { k: "channel", l: "Send by", type: "select", options: ["Email", "Text", "Call task", "CRM update", "Slack / internal"], list: true },
      { k: "delay", l: "Delay", type: "text", list: true }, { k: "message", l: "Message", type: "long" }, { k: "sent", l: "Sent this month", type: "number", list: true },
    ] } },
    { id: "booking", label: "Booking forms", type: "records", rk: { kind: "booking_form", noun: "booking form", title: "Booking and qualifying forms", statuses: ["draft", "live", "retired"], fields: [
      { k: "url", l: "Link", type: "url", list: true }, { k: "questions", l: "Qualifying questions", type: "long" }, { k: "min_assets", l: "Minimum to book", type: "text", list: true }, { k: "calendar", l: "Books onto", type: "text", list: true },
    ] } },
    { id: "vault", label: "Vault", type: "vault", folders: ["Email templates", "Text scripts", "Diagrams", "Screenshots"] },
    { id: "connections", label: "Connections", type: "connections", platforms: ["calendly", "zoom", "crm", "email", "sms", "ga4"] },
  ],
};

export const studioFor = (slug: string): StudioTab[] => (STUDIO as any)[slug] || [];

export const statusLabel = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
export const STATUS_TONE = (s: string): string =>
  /approved|live|published|won|top_pick|recommended|listed|winner|beaten|active|done|ranking|top_3|target/.test(s) ? "bg-emerald-400/15 text-emerald-200"
  : /review|scheduled|running|submitted|pitched|writing|doing|building|mentioned/.test(s) ? "bg-sky-400/15 text-sky-200"
  : /changes|threat|lost|wrong|missing|not_mentioned|paused/.test(s) ? "bg-amber-400/15 text-amber-200"
  : /retired|ended|skip|ignore|no_difference/.test(s) ? "bg-white/10 text-white/45" : "bg-white/10 text-white/70";

/** Formats one field value for a table cell. */
export function showValue(f: Field, v: any): string {
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return "—";
  switch (f.type) {
    case "money": return `$${Number(v).toLocaleString("en-US")}`;
    case "pct": return `${Number(v)}%`;
    case "bool": return v ? "Yes" : "No";
    case "multi": return (v as string[]).map((x) => PLATFORM_LABEL[x] || x).join(", ");
    case "date": return new Date(String(v) + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    case "datetime": return new Date(String(v)).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    case "url": return String(v).replace(/^https?:\/\//, "").replace(/\/$/, "");
    default: return String(v);
  }
}

/** Reads a typed value from a form input. */
export function readValue(f: Field, raw: any): any {
  if (raw === "" || raw == null) return null;
  if (["number", "money", "pct"].includes(f.type)) { const n = Number(String(raw).replace(/[$,%\s]/g, "")); return Number.isFinite(n) ? n : null; }
  if (f.type === "bool") return !!raw;
  if (f.type === "url") { const s = String(raw).trim(); return /^https?:\/\//i.test(s) ? s : `https://${s}`; }
  return raw;
}

/** The month grid for the planner: weeks of 7 ISO dates starting Sunday, covering the month. */
export function monthGrid(year: number, month0: number): string[][] {
  const first = new Date(year, month0, 1);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const weeks: string[][] = [];
  const d = new Date(start);
  do {
    const w: string[] = [];
    for (let i = 0; i < 7; i++) { w.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`); d.setDate(d.getDate() + 1); }
    weeks.push(w);
  } while (d.getMonth() === month0);
  return weeks;
}

/** Vault file kind from a MIME type. */
export function kindOf(mime: string): "image" | "video" | "audio" | "doc" | "design" | "page" | "other" {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (/pdf|word|document|text|sheet|excel|csv|presentation|powerpoint/.test(mime)) return "doc";
  if (/figma|illustrator|photoshop|sketch/.test(mime)) return "design";
  if (/html/.test(mime)) return "page";
  return "other";
}

/** Safe storage path: <client>/<module>/<folder>/<time>-<name>. */
export function vaultPath(clientId: string, module: string, folder: string, name: string, now = Date.now()): string {
  const clean = (s: string) => s.normalize("NFKD").replace(/[^\w.\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 80) || "file";
  return `${clientId}/${module}/${clean(folder)}/${now}-${clean(name)}`;
}

/** Conversion between funnel steps (0–100, one decimal), and the overall rate. */
export function funnelRates(counts: number[]): { step: (number | null)[]; overall: number | null } {
  const step = counts.map((c, i) => (i === 0 ? null : counts[i - 1] > 0 ? Math.round((c / counts[i - 1]) * 1000) / 10 : null));
  const overall = counts.length > 1 && counts[0] > 0 ? Math.round((counts[counts.length - 1] / counts[0]) * 1000) / 10 : null;
  return { step, overall };
}
