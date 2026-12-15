// Growth channels NewLight runs for a firm (display only, Dec 14 2026). Shared by Growth Systems and the firm sidebar.
import { MapPin, Globe, Search, Sparkles, Linkedin, Share2, Megaphone, GitBranch, LayoutTemplate, LineChart } from "lucide-react";

// Display only for now (Dec 14 2026): the channels NewLight runs for this firm. No data, no backend.
export interface Channel {
  k: string; step: 1 | 2; l: string; icon: any; hue: number; access: string; tagline: string;
  kpis: string[]; table: { title: string; cols: string[]; rows: string[][] }; checklist: string[];
}
const D = "—";
export const CHANNELS: Channel[] = [
  { k: "gbp", step: 1, l: "Google Business Profile", icon: MapPin, hue: 140, access: "Manager access to your Business Profile",
    tagline: "How you show up on Google Maps and local search.",
    kpis: ["Profile views", "Calls", "Direction requests", "Website clicks", "Average rating", "New reviews"],
    table: { title: "Latest reviews", cols: ["Reviewer", "Rating", "Review", "Reply"], rows: [[D, D, D, D], [D, D, D, D], [D, D, D, D]] },
    checklist: ["Verify the listing", "Categories and services", "Hours and service area", "Photos and logo", "Weekly posts", "Review request link (compliance-approved)"] },
  { k: "search", step: 1, l: "Search Console & SEO", icon: Search, hue: 211, access: "User access to Google Search Console",
    tagline: "What people search before they find you.",
    kpis: ["Clicks", "Impressions", "Avg. position", "Pages indexed", "Keywords top 10", "Site health"],
    table: { title: "Top searches", cols: ["Search term", "Clicks", "Impressions", "Position"], rows: [[D, D, D, D], [D, D, D, D], [D, D, D, D], [D, D, D, D]] },
    checklist: ["Connect Search Console", "Fix indexing issues", "City + service pages", "Page titles and descriptions", "Internal links", "Monthly ranking report"] },
  { k: "ai", step: 1, l: "AI Visibility", icon: Sparkles, hue: 265, access: "Nothing needed from you",
    tagline: "Whether ChatGPT, Gemini and Perplexity recommend you.",
    kpis: ["Prompts tracked", "Times mentioned", "Share of answers", "Competitors named", "Sources citing you", "Change this month"],
    table: { title: "Tracked questions", cols: ["Question people ask", "ChatGPT", "Gemini", "Perplexity"], rows: [["\"Best financial advisor near me\"", D, D, D], ["\"Fee-only advisor for retirees\"", D, D, D], ["\"Who helps with 401(k) rollovers\"", D, D, D]] },
    checklist: ["Baseline prompts", "Structured data on site", "Directory and citation profiles", "FAQ content", "Monthly re-check"] },
  { k: "website", step: 1, l: "Website", icon: Globe, hue: 197, access: "Domain and hosting access",
    tagline: "A fast site that turns visitors into booked meetings.",
    kpis: ["Visitors", "Booking rate", "Load time", "Mobile score", "Form submissions", "Uptime"],
    table: { title: "Pages", cols: ["Page", "Visitors", "Bookings", "Status"], rows: [["Home", D, D, D], ["About / How we work", D, D, D], ["Services", D, D, D], ["Book a meeting", D, D, D]] },
    checklist: ["Pages planned", "Copy approved by compliance", "Booking form connected", "Disclosures in footer", "Analytics connected", "Launch"] },
  { k: "linkedin", step: 1, l: "LinkedIn", icon: Linkedin, hue: 205, access: "Admin access to your company page",
    tagline: "Your company page and advisors' profiles, kept active every week.",
    kpis: ["Followers", "Posts this month", "Impressions", "Engagement", "Profile visits", "Inbound messages"],
    table: { title: "Content calendar", cols: ["Date", "Post", "Approval", "Status"], rows: [[D, D, D, D], [D, D, D, D], [D, D, D, D]] },
    checklist: ["Company page admin access", "Advisor profiles refreshed", "Monthly themes", "Compliance approval flow", "Posting schedule"] },
  { k: "social", step: 1, l: "Social Media", icon: Share2, hue: 330, access: "Facebook / Instagram business access",
    tagline: "Stay in front of your community.",
    kpis: ["Posts", "Reach", "Engagement", "Followers", "Messages", "Link clicks"],
    table: { title: "Upcoming posts", cols: ["Date", "Channel", "Post", "Status"], rows: [[D, D, D, D], [D, D, D, D]] },
    checklist: ["Accounts connected", "Brand kit", "Content calendar", "Approval flow", "Archiving on"] },
  { k: "ads", step: 2, l: "Ads", icon: Megaphone, hue: 25, access: "Google Ads + Meta Business partner access",
    tagline: "Ad spend turned into booked meetings.",
    kpis: ["Spend", "Leads", "Cost per lead", "Meetings booked", "Cost per meeting", "Show rate"],
    table: { title: "Campaigns", cols: ["Campaign", "Spend", "Leads", "Cost / meeting"], rows: [[D, D, D, D], [D, D, D, D], [D, D, D, D]] },
    checklist: ["Accounts linked", "Budget set", "Approved offers and claims", "Tracking installed", "Campaigns live", "Weekly optimization"] },
  { k: "funnels", step: 2, l: "Funnels", icon: GitBranch, hue: 152, access: "Nothing needed from you",
    tagline: "Every click has a next step, and every step is measured.",
    kpis: ["Entries", "Form starts", "Form completes", "Meetings booked", "Showed", "Became clients"],
    table: { title: "Steps", cols: ["Step", "People", "Drop-off", "Conversion"], rows: [["Ad / post click", D, D, D], ["Landing page", D, D, D], ["Booking form", D, D, D], ["Meeting held", D, D, D]] },
    checklist: ["Offer chosen", "Pages built", "Follow-up emails", "Reminders", "Drop-off report"] },
  { k: "landing", step: 2, l: "Landing Pages", icon: LayoutTemplate, hue: 45, access: "Subdomain for campaign pages",
    tagline: "One page, one offer, one button.",
    kpis: ["Pages live", "Visitors", "Conversion rate", "Bookings", "Tests running", "Best page"],
    table: { title: "Pages", cols: ["Page", "Visitors", "Conversion", "Status"], rows: [[D, D, D, D], [D, D, D, D]] },
    checklist: ["Offer", "Draft", "Compliance review", "Live", "A/B test"] },
  { k: "research", step: 2, l: "Market Research", icon: LineChart, hue: 180, access: "Nothing needed from you",
    tagline: "Know your market before spending on it.",
    kpis: ["Competitors tracked", "Cities analyzed", "Search demand", "Avg. competitor rating", "Ad competitors", "Reports"],
    table: { title: "Competitors", cols: ["Firm", "Rating", "Reviews", "Running ads"], rows: [[D, D, D, D], [D, D, D, D], [D, D, D, D]] },
    checklist: ["Competitor scan", "Demand by city", "Audience profile", "Focus plan"] },
];


// Live setup status per channel (Dec 15 2026): read from the firm's Form 4 access rows (Get Found + Ads stages).
const ACCESS_FOR: Record<string, string[]> = {
  gbp: ["Google Business Profile"], search: ["Google Search Console", "Google Analytics (GA4)"], ai: [],
  website: ["Domain registrar", "Website hosting / builder"], linkedin: ["LinkedIn company page"], social: ["Facebook / Instagram"],
  ads: ["Google Ads", "Meta Business (ads)"], funnels: ["Call tracking"], landing: ["Domain registrar", "Website hosting / builder"], research: [],
};
export type ChannelStatus = { label: string; tone: "good" | "warn" | "idle" | "info"; detail: string };
export function channelStatus(k: string, access: Record<string, { status?: string }> | null | undefined): ChannelStatus | null {
  if (!access) return null; // not readable (firm users) or no activation yet
  const keys = ACCESS_FOR[k] || [];
  if (!keys.length) return { label: "No access needed", tone: "info", detail: "NewLight runs this without logins from you." };
  const st = keys.map((x) => access[x]?.status || "");
  const done = st.filter((s) => s === "granted" || s === "na").length;
  if (done === keys.length) return { label: "Access granted", tone: "good", detail: `${keys.join(", ")}: granted.` };
  if (st.some((s) => s === "requested" || s === "granted")) return { label: "Access requested", tone: "warn", detail: `${done} of ${keys.length} granted: ${keys.filter((_, i) => st[i] !== "granted" && st[i] !== "na").join(", ")} still open.` };
  return { label: "Waiting on access", tone: "idle", detail: `Needs ${keys.join(", ")}.` };
}
export const STATUS_CLS: Record<ChannelStatus["tone"], string> = {
  good: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300", warn: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  idle: "border-white/15 bg-white/[0.04] text-white/55", info: "border-sky-500/35 bg-sky-500/10 text-sky-300",
};
