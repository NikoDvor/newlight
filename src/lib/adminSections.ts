import {
  LayoutDashboard, CalendarCog, Calendar, BarChart3, DollarSign, TrendingUp, MessageSquare, Film, LineChart,
  Globe, Calculator, Presentation, Rocket, FileText, Building2, Users, FileSignature, Wallet, ShieldCheck,
  Settings as SettingsIcon,
} from "lucide-react";

/**
 * Admin navigation (Jordan + Niko, Dec 8 2026): the sidebar is 4 pages — Dashboard · Statistics ·
 * Lead Organization · Growth Systems — plus Settings at the bottom. No drop-downs: each page's
 * sub-pages are tabs along the top of the page (SectionTabs in AdminLayout).
 */
export interface AdminPage { title: string; description: string; url: string; icon: any }
export interface AdminSection { title: string; description: string; icon: any; pages: AdminPage[] }

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    title: "Dashboard", description: "What needs doing today: pipeline, service, board, meetings and calendars.", icon: LayoutDashboard,
    pages: [
      { title: "Dashboard", description: "What needs doing today and this week: leads by stage, meetings, salesmen and tasks. Pipeline, Board and Meetings tabs at the top.", url: "/admin", icon: LayoutDashboard },
      { title: "Company Calendar", description: "Every booked meeting across every client and your own team, in one view.", url: "/admin/company-calendar", icon: CalendarCog },
      { title: "Staff Calendars", description: "See every employee's individual calendar across every client.", url: "/admin/staff-calendars", icon: Calendar },
    ],
  },
  {
    title: "Statistics", description: "Every number: close rates, results, revenue, dialer, outreach, recordings and reports.", icon: BarChart3,
    pages: [
      { title: "Statistics", description: "Close-rate model, First / Second / Final close rates, show-up rate, salesman capacity, win-backs and revenue by period.", url: "/admin/statistics", icon: BarChart3 },
      { title: "Results", description: "Every sales number in pages: close rates, the calls-to-clients funnel, cold outreach outcomes, meetings, losses and the rep scorecard. Filter by salesman, date, stage and outcome.", url: "/admin/results", icon: BarChart3 },
      { title: "Revenue & Cash", description: "MRR, cash collected, overdue, open pipeline and rep payments.", url: "/admin/revenue-cash", icon: DollarSign },
      { title: "Dialer Activity", description: "Dialer log: call volume and connects. For outcome percentages see Results, Cold Outreach.", url: "/admin/bdr-performance", icon: TrendingUp },
      { title: "Text & LinkedIn", description: "Texts and LinkedIn messages sent, response rates by rep and template, and the message templates.", url: "/admin/outreach-stats", icon: MessageSquare },
      { title: "Recordings", description: "Every salesman's recorded meetings — watch, listen, read the transcript.", url: "/admin/recordings", icon: Film },
      { title: "Reports", description: "Review sales, billing, bookings, and reviews agency-wide.", url: "/admin/reports", icon: LineChart },
      { title: "Client Revenue", description: "Trace attributed revenue across client accounts.", url: "/admin/client-revenue", icon: DollarSign },
    ],
  },
  {
    title: "Lead Organization", description: "Leads by salesman and stage, the calculator, showcase and pricing.", icon: Globe,
    pages: [
      { title: "Lead Organization", description: "Every lead by rep and stage, move leads between reps, territories and imports.", url: "/admin/lead-organization", icon: Globe },
      { title: "Calculator", description: "The discovery script and calculator — practice, or open any lead's numbers.", url: "/admin/calculator", icon: Calculator },
      { title: "Client Showcase", description: "Screen-share in meetings: the three steps, the client pipeline and the packages, by type of firm.", url: "/admin/showcase", icon: Presentation },
      { title: "Packages & Pricing", description: "Package prices, custom-price approvals, every charge and wire, the simulator and the rules.", url: "/admin/packages-pricing", icon: DollarSign },
    ],
  },
  {
    title: "Growth Systems", description: "Each client's services by step, plus client records and accounts.", icon: Rocket,
    pages: [
      { title: "Growth Systems", description: "Each client's Website, SEO / AI Visibility, Ads, LinkedIn and Results — pick a company, do the work.", url: "/admin/growth", icon: Rocket },
      { title: "Client Records", description: "Current and former clients — agreement, terms, everything paid, lifetime value.", url: "/admin/client-records", icon: FileText },
      { title: "Clients Overview", description: "Client workspaces, sub-accounts, client revenue and system health.", url: "/admin/clients-overview", icon: Building2 },
      { title: "Client Accounts", description: "Manage every client workspace and account status.", url: "/admin/clients", icon: Users },
    ],
  },
];

export const SETTINGS_SECTION: AdminSection = {
  title: "Settings", description: "System settings, billing, contractors, commissions and the legal vault.", icon: SettingsIcon,
  pages: [
      { title: "System Settings", description: "Configure platform-wide administrative settings.", url: "/admin/settings", icon: SettingsIcon },
      { title: "Billing", description: "Manage client accounts, invoices, subscriptions, and payments.", url: "/admin/billing", icon: Wallet },
      { title: "Contractor Paperwork", description: "Add a commission-only rep, see who has signed their agreement and sent their W-9.", url: "/admin/contractors", icon: FileSignature },
      { title: "Commissions & Payouts", description: "Who is owed what and by when, record the wires you send, match your bank statement, year-end 1099 totals.", url: "/admin/commissions", icon: Wallet },
      { title: "Legal Vault", description: "Every signed agreement, payout, state filing and company document in one place, with legal hold and a change log.", url: "/admin/legal-vault", icon: ShieldCheck },
  ],
};

const ALL = [...ADMIN_SECTIONS, SETTINGS_SECTION];

/** Is this page the current one? /admin also covers the Dashboard tabs (/admin/pipeline/...). */
export function pageMatches(url: string, path: string) {
  if (url === "/admin") return path === "/admin" || path.startsWith("/admin/pipeline");
  return path === url || path.startsWith(url + "/");
}

/** The section (and page) the current path belongs to. */
export function sectionFor(path: string): { section: AdminSection; page: AdminPage } | null {
  for (const section of ALL) for (const page of section.pages) if (pageMatches(page.url, path)) return { section, page };
  return null;
}
