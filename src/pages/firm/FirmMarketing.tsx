import { useState } from "react";
import { motion } from "framer-motion";
import { MapPin, Star, Phone, Navigation, Globe, Search, Sparkles, Linkedin, Share2, Megaphone, GitBranch, LayoutTemplate, LineChart, Link2, CheckCircle2, Circle, Clock } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { PageHeader, card } from "./firmUi";

// Display only for now (Dec 14 2026): the channels NewLight runs for this firm. No data, no backend.
interface Channel {
  k: string; step: 1 | 2; l: string; icon: any; hue: number; access: string; tagline: string;
  kpis: string[]; table: { title: string; cols: string[]; rows: string[][] }; checklist: string[];
}
const D = "—";
const CHANNELS: Channel[] = [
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

export default function FirmMarketing() {
  const { steps, firm } = useFirm();
  const list = CHANNELS.filter((c) => steps.includes(c.step));
  const [k, setK] = useState(list[0]?.k);
  const c = list.find((x) => x.k === k) || list[0];
  if (!c) return <PageHeader title="Growth channels" sub="Not part of this package." />;
  const a = (o: number) => `hsla(${c.hue},85%,62%,${o})`;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Growth channels" sub="The marketing NewLight runs for you, channel by channel." />
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {list.map((x) => (
          <button key={x.k} onClick={() => setK(x.k)} className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${x.k === c.k ? "text-white" : "border-white/10 text-white/55 hover:text-white"}`}
            style={x.k === c.k ? { borderColor: `hsla(${x.hue},85%,62%,.5)`, background: `hsla(${x.hue},85%,62%,.14)` } : undefined}>
            <x.icon className="h-3.5 w-3.5" /> {x.l}
          </button>
        ))}
      </div>

      <div className={`${card} relative overflow-hidden p-5 mb-4`}>
        <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl" style={{ background: a(0.22) }} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-xl flex items-center justify-center" style={{ background: a(0.16), boxShadow: `inset 0 0 0 1px ${a(0.35)}` }}><c.icon className="h-5 w-5" style={{ color: a(1) }} /></div>
            <div><p className="text-lg font-bold text-white">{c.l}</p><p className="text-sm text-white/55">{c.tagline}</p></div>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-300"><Clock className="h-3 w-3" /> Setting up</span>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-white/45"><Link2 className="h-3 w-3" /> Needs: {c.access}</p>
      </div>

      {c.k === "gbp" && (
        <div className={`${card} p-5 mb-4 grid gap-4 md:grid-cols-[1fr_1.2fr]`}>
          <div className="rounded-xl border border-white/10 bg-white p-4 text-slate-900">
            <p className="text-lg font-semibold">{firm.business_name}</p>
            <div className="mt-1 flex items-center gap-1 text-sm text-slate-600">{D} <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> <span>({D} reviews)</span> · Financial planner</div>
            <div className="mt-3 flex gap-2">
              {[{ i: Globe, l: "Website" }, { i: Navigation, l: "Directions" }, { i: Phone, l: "Call" }].map((b) => (
                <span key={b.l} className="flex flex-col items-center gap-1 rounded-full border border-slate-200 px-3 py-2 text-[11px] text-sky-700"><b.i className="h-4 w-4" />{b.l}</span>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">Address · Hours · Phone</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-2">How customers find you</p>
            {["Searched your name", "Searched a category (e.g. \"financial advisor\")", "Found you on Maps"].map((x) => (
              <div key={x} className="mb-2"><div className="flex justify-between text-xs text-white/70"><span>{x}</span><span>{D}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><div className="h-full w-1/4 rounded-full" style={{ background: a(0.7) }} /></div></div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-6 mb-4">
        {c.kpis.map((x, i) => (
          <motion.div key={x} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i }} className={`${card} p-3`}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">{x}</p>
            <p className="mt-1 text-xl font-bold text-white">{D}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} p-5 lg:col-span-2`}>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3">{c.table.title}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>{c.table.cols.map((h) => <th key={h} className="pb-2 text-left text-[11px] font-semibold text-white/45">{h}</th>)}</tr></thead>
              <tbody>{c.table.rows.map((r, i) => <tr key={i} className="border-t border-white/5">{r.map((v, j) => <td key={j} className="py-2.5 text-white/75">{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="mt-5 h-28 rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="text-[10px] uppercase tracking-wider text-white/40">Last 90 days</p>
            <svg viewBox="0 0 300 60" className="mt-2 h-16 w-full" preserveAspectRatio="none">
              <path d="M0 50 L300 50" stroke="rgba(255,255,255,.12)" strokeDasharray="4 4" fill="none" />
            </svg>
          </div>
        </div>
        <div className={`${card} p-5`}>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3">Setup</p>
          <ul className="space-y-2">
            {c.checklist.map((x, i) => (
              <li key={x} className="flex items-center gap-2 text-sm text-white/75">
                {i === 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <Circle className="h-4 w-4 text-white/25" />} {x}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
