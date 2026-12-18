import { Search, Sparkles, Globe, Share2, Megaphone, GitBranch, LayoutTemplate, LineChart } from "lucide-react";

// Admin "Outreach" menu: the services NewLight runs for clients, in the two steps on newlightgen.com (Dec 17 2026):
//   Step One · Get Found: market research, website, SEO, AI visibility, content and social.
//   Step Two · Fill the Calendar: ads, landing pages, and funnels (booking forms, qualifying questions,
//   confirmations, reminders and follow-up). The work itself runs on src/lib/serviceOps.ts.
export interface OutreachModule {
  slug: string;
  step: "Step One" | "Step Two";
  title: string;
  description: string;
  tagline: string;
  icon: any;
  hue: number;
  kpis: string[];
  stages: { title: string; body: string }[];
  includes: string[];
}

export const OUTREACH_MODULES: OutreachModule[] = [
  {
    slug: "market-research", step: "Step Two", title: "Market Research", icon: LineChart, hue: 180,
    description: "Competitors, local demand and audience insight per client.",
    tagline: "Know the market before spending a dollar on it.",
    kpis: ["Competitors tracked", "Markets analyzed", "Reports delivered"],
    stages: [
      { title: "Market", body: "Size, demand and who's searching." },
      { title: "Competitors", body: "Who's winning, and with what offers." },
      { title: "Audience", body: "What prospects care about and ask." },
      { title: "Plan", body: "Where to focus first." },
    ],
    includes: ["Competitor scan", "Demand by city", "Audience profile", "Focus plan"],
  },
  {
    slug: "website", step: "Step One", title: "Website", icon: Globe, hue: 197,
    description: "Builds, updates, uptime and conversion for every client site.",
    tagline: "A fast, clear site that turns visitors into booked meetings.",
    kpis: ["Visitors", "Booking rate", "Load time"],
    stages: [
      { title: "Plan", body: "Pages, offers and the one action each page drives." },
      { title: "Build", body: "Design, copy and booking built in." },
      { title: "Launch", body: "Domain, tracking and compliance review." },
      { title: "Improve", body: "Test headlines, forms and calls to action." },
    ],
    includes: ["Design and build", "Hosting and uptime", "Booking integration", "Ongoing edits"],
  },
  {
    slug: "seo", step: "Step One", title: "SEO", icon: Search, hue: 211,
    description: "Rankings, local listings and search traffic for every client.",
    tagline: "Get found on Google by the people already searching for you.",
    kpis: ["Keywords in top 10", "Organic visits", "Map pack views"],
    stages: [
      { title: "Audit", body: "Site health, speed, indexing and current rankings." },
      { title: "Targets", body: "Service and city keywords ranked by intent." },
      { title: "Optimize", body: "Pages, listings, reviews and internal links." },
      { title: "Report", body: "Monthly rank and traffic movement." },
    ],
    includes: ["Google Business Profile", "Local citations", "On-page fixes", "Monthly rank report"],
  },
  {
    slug: "ai-visibility", step: "Step One", title: "AI Visibility", icon: Sparkles, hue: 265,
    description: "How often ChatGPT, Gemini and Perplexity mention each client.",
    tagline: "Be the firm AI assistants recommend when someone asks.",
    kpis: ["AI mentions", "Prompts tracked", "Share of answers"],
    stages: [
      { title: "Baseline", body: "Ask the assistants the questions prospects ask." },
      { title: "Gaps", body: "Where competitors are named and the client isn't." },
      { title: "Signals", body: "Structured data, citations and authority content." },
      { title: "Track", body: "Re-run the prompts and measure share of answers." },
    ],
    includes: ["Prompt tracking", "Schema markup", "Citation building", "Competitor comparison"],
  },
  {
    slug: "social-media", step: "Step One", title: "Social Media", icon: Share2, hue: 330,
    description: "Content calendar, posting and engagement across platforms.",
    tagline: "Stay in front of prospects every week, on every channel they use.",
    kpis: ["Posts published", "Engagement", "Profile visits"],
    stages: [
      { title: "Calendar", body: "Monthly themes and posting cadence." },
      { title: "Create", body: "Posts, graphics and short video." },
      { title: "Approve", body: "Client and compliance sign-off." },
      { title: "Publish", body: "Scheduled posting and response tracking." },
    ],
    includes: ["LinkedIn", "Facebook and Instagram", "Content calendar", "Approval workflow"],
  },
  {
    slug: "ads", step: "Step Two", title: "Ads", icon: Megaphone, hue: 25,
    description: "Paid campaigns, budgets and cost per booked meeting.",
    tagline: "Turn ad spend into a predictable flow of booked meetings.",
    kpis: ["Spend", "Cost per lead", "Cost per meeting"],
    stages: [
      { title: "Audience", body: "Who to reach, where and at what budget." },
      { title: "Creative", body: "Ad copy, images and video variations." },
      { title: "Launch", body: "Campaigns, tracking and spend caps." },
      { title: "Optimize", body: "Shift budget to what books meetings." },
    ],
    includes: ["Google Ads", "Meta Ads", "LinkedIn Ads", "Weekly spend review"],
  },
  {
    slug: "landing-pages", step: "Step Two", title: "Landing Pages", icon: LayoutTemplate, hue: 45,
    description: "Single-offer pages built for each campaign.",
    tagline: "One page, one offer, one button.",
    kpis: ["Pages live", "Visitors", "Conversion rate"],
    stages: [
      { title: "Offer", body: "The single promise the page makes." },
      { title: "Draft", body: "Headline, proof, form and call to action." },
      { title: "Review", body: "Client and compliance approval." },
      { title: "Test", body: "A/B headlines and forms." },
    ],
    includes: ["Campaign pages", "Form builder", "A/B testing", "Compliance review"],
  },
  {
    slug: "funnels", step: "Step Two", title: "Funnels", icon: GitBranch, hue: 152,
    description: "Booking forms, qualifying questions, confirmations, reminders and follow-up.",
    tagline: "Booked meetings worth taking, and people who show up.",
    kpis: ["Entries", "Step conversion", "Meetings booked"],
    stages: [
      { title: "Map", body: "Offer, landing page, form, follow-up, booking." },
      { title: "Build", body: "Pages, forms and automated follow-up." },
      { title: "Connect", body: "CRM, calendar and reminders wired in." },
      { title: "Measure", body: "Drop-off at every step." },
    ],
    includes: ["Lead magnets", "Follow-up sequences", "Booking step", "Drop-off report"],
  },
];

export const outreachModule = (slug?: string) => OUTREACH_MODULES.find((m) => m.slug === slug);
