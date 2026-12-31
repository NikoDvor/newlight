import { useLocation, useNavigate, Link } from "react-router-dom";
import { Users, ListChecks, ChevronLeft, Zap, Activity, Shield, LogOut, Calendar, FileText, ChevronDown, Rocket, Brain, HeartPulse, TrendingUp, AlertTriangle, Sparkles, LayoutDashboard, GitBranch, MessageSquare, Target, ClipboardList, FileSignature, Star, Share2, Search, Megaphone, Globe, LineChart, Briefcase, Wallet, Plug, Settings as SettingsIcon, Mail, BookOpen, LifeBuoy, HelpCircle, GraduationCap, CalendarCog, Bell, Image as ImageIcon, Package, ClipboardCheck, Home, ShieldCheck, Mic, Eye, BarChart3, DollarSign, Upload, TrendingDown, Inbox, CalendarClock, Palette } from "lucide-react";

import { useSidebar } from "@/components/ui/sidebar";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarMenu, SidebarMenuItem, SidebarMenuButton,
  SidebarHeader, SidebarFooter
} from "@/components/ui/sidebar";
import { useEffect, useState } from "react";
import { navPagesFrom, setGuideNav } from "@/lib/guide/store";
import { Building2, Calculator, Film, Lock, Presentation } from "lucide-react";
import { OUTREACH_MODULES } from "@/lib/outreachModules";
import { groupIcon } from "@/lib/navGroupIcons";

const outreachItem = (m: (typeof OUTREACH_MODULES)[number]): NavItem => ({ title: m.title, description: m.description, url: `/admin/outreach/${m.slug}`, icon: m.icon });
// The two steps on newlightgen.com. Each module is where the team runs that service for every client.
const STEP_NAME = { "Step One": "Step One · Get Found", "Step Two": "Step Two · Fill the Calendar" } as const;
const outreachSections = (["Step One", "Step Two"] as const).map((step) => ({ label: STEP_NAME[step], items: OUTREACH_MODULES.filter((m) => m.step === step).map(outreachItem) }));

/** locked (Dec 18 2026): shown faded with a lock (a demo account viewed as a smaller package). */
export interface NavItem { title: string; description: string; url: string; icon: any; locked?: boolean }
export interface NavGroup {
  label: string;
  ungrouped?: boolean;
  workspace?: boolean;
  items: NavItem[];
  sections?: { label: string; items: NavItem[] }[];
}

export const adminGroups: NavGroup[] = [
  {
    label: "Dashboard",
    ungrouped: true,
    items: [
      { title: "AI Insights", description: "Your day: the live pipeline belt, what's late and who's on it.", url: "/admin", icon: LayoutDashboard },
      { title: "AI Growth Advisor", description: "Every client's services, results, payments and contract, and activations · Activation Meeting (4). Do the work in Outreach; track it here.", url: "/admin/growth-advisor", icon: Rocket },
      { title: "Statistics", description: "Every sales number for any day, week, month, quarter or year, compared and trended: close rates, funnel, cold outreach, meetings, losses, objections and salesmen.", url: "/admin/statistics", icon: BarChart3 },
    ],
  },
  // Dec 9 2026: the dropdowns are broader — Lead Supply + Sales Tools → Sales; Won Clients → Clients;
  // Calendars + Sales Team → Team (Company Calendar is the Dashboard's Calendar tab); System stays.
  // Dec 9 2026 (later, Niko): Training Center, Calculator, Client Showcase, Notifications and Contacts & Inbound are
  // off the admin menu (their pages still open by link); Packages & Pricing and the pay/legal pages live under System.
  {
    label: "Sales",
    items: [
      { title: "Deals", description: "Every lead from Warm to Won, by salesman — flagged deals first.", url: "/admin/sales-pipeline", icon: Briefcase },
      { title: "Lead Organization", description: "Every lead, meeting and follow-up by salesman, plus reassigning, territories and imports.", url: "/admin/lead-organization", icon: Globe },
      { title: "Forms (1–4)", description: "The forms wizard for any lead: Discovery Meeting (1), Onboarding Prep (2), Pay & Sign (3) and Activation Meeting (4), one or several at once, with each lead's progress and skips.", url: "/admin/forms-wizard", icon: FileSignature },
      { title: "Meeting Vault", description: "Every sales meeting ever — cancelled, moved and no-shows too, removed salesmen and released leads included. Search, filter, open the full record, export.", url: "/admin/meeting-vault", icon: ShieldCheck },
      { title: "Salesmen Performance", description: "Dials, days and hours worked, quota hit, meetings booked, closes and training progress — any day, week, month, quarter, year or all time.", url: "/admin/salesmen-performance", icon: TrendingUp },
    ],
  },
  {
    label: "Clients",
    items: [
      { title: "Clients", description: "Every client's file: business, people, deal, payments with due-date timers, signed documents, meetings, contact history, app access.", url: "/admin/won-clients", icon: FileText },
      { title: "Billing", description: "Invoices, charges, subscriptions and contracts.", url: "/admin/billing", icon: Wallet },
      { title: "Client Accounts", description: "Client overview: every account with its numbers, ad spend and full live history. Plus workspaces, prospects and the archive.", url: "/admin/clients", icon: Users },
      // Dec 17 2026: Activation Meeting (4) (activation) lives in AI Insights → AI Growth Advisor.
    ],
  },
  {
    label: "Team",
    items: [
      { title: "Calendars", description: "Every real meeting, and each team member's calendar and booking links.", url: "/admin/staff-calendars", icon: Calendar },
      { title: "Salesmen", description: "One file per salesman: pay owed, paperwork and W-9, recordings, numbers, training.", url: "/admin/salesmen", icon: Users },
      { title: "Team & Access", description: "Positions, roles and invites: Head of Operations, Salesmen, Admin.", url: "/admin/team", icon: Users },
      { title: "Recordings", description: "Every salesman's recorded meetings — watch, listen, read the transcript. Coaching.", url: "/admin/recordings", icon: Film },
    ],
  },
  {
    label: "System",
    items: [
      { title: "Support & App Health", description: "Messages from firms (reply and close) and anything that broke in the app, by page and firm.", url: "/admin/app-health", icon: LifeBuoy },
      { title: "Branding", description: "NewLight's logo, colors and app name.", url: "/admin/branding", icon: Palette },
      { title: "Packages & Pricing", description: "Package prices, deals priced off the defaults, every charge and wire, the simulator and the rules.", url: "/admin/packages-pricing", icon: DollarSign },
      { title: "Contractor Paperwork", description: "Add a commission-only rep, see who has signed their agreement and sent their W-9.", url: "/admin/contractors", icon: FileSignature },
      { title: "Commissions & Payouts", description: "Who is owed what and by when, record the wires you send, match your bank statement, year-end 1099 totals.", url: "/admin/commissions", icon: Wallet },
      { title: "Legal Vault", description: "Every document a client signed: service agreements and anything else, who signed, when and the terms version.", url: "/admin/legal-vault", icon: ShieldCheck },
      { title: "Company Records", description: "NewLight's own company documents, rep agreements, W-9 checks and payouts, with legal hold and a change log.", url: "/admin/company-records", icon: FileText },
    ],
  },
  {
    label: "Outreach",
    items: outreachSections.flatMap((x) => x.items),
    sections: outreachSections,
  },
];

/** Optional overrides let a firm account reuse this sidebar (Dec 15 2026). With no props it is NewLight's admin. */
export interface AdminSidebarProps { groups?: NavGroup[]; root?: string; brandTitle?: string; brandSubtitle?: string; brandLogo?: string | null; brandColor?: string | null }

export function AdminSidebar({ groups = adminGroups, root = "/admin", brandTitle = "NewLight", brandSubtitle = "Admin Portal", brandLogo = null, brandColor = null }: AdminSidebarProps = {}) {
  // Glow color for the see-through part of the sidebar: the firm's brand color, else NewLight blue (hex only).
  const glow = brandColor && /^#[0-9a-f]{6}$/i.test(brandColor) ? brandColor : "#3b9cff";
  const location = useLocation();
  const navigate = useNavigate();
  const { state, toggleSidebar } = useSidebar();
  const collapsed = state === "collapsed";
  // The app tour and the header search read the pages this person's sidebar shows (src/lib/guide).
  useEffect(() => { setGuideNav(root === "/firm" ? "firm" : "admin", navPagesFrom(groups), brandTitle); }, [groups, root, brandTitle]);


  const isActive = (path: string) => {
    // Dec 31 2026: items that open a tab ("…?tab=followups") are active only on that tab.
    if (path.includes("?")) { const [pp, q] = path.split("?"); return location.pathname === pp && new URLSearchParams(location.search).get("tab") === new URLSearchParams(q).get("tab"); }
    // The Dashboard has its own tabs (Pipeline, Service, Calendar), so all of them keep "Dashboard" lit.
    if (path === root) return location.pathname === root || location.pathname.startsWith(root + "/pipeline");
    // Exact page or its sub-pages ("/admin/salesmen" must not light up for "/admin/salesmen-performance").
    // A salesperson's Dashboard ("/firm/my") lights only on itself, not on every "/firm/my/…" page.
    if (path.endsWith("/my")) return location.pathname === path;
    if (location.pathname === path && path.endsWith("lead-organization") && ["followups", "meetings"].includes(new URLSearchParams(location.search).get("tab") || "")) return false;
    return location.pathname === path || location.pathname.startsWith(path + "/");
  };

  const allGroups = groups;
  const openGroupsInit = (g: NavGroup) => (g.workspace ? true : g.items.some((i) => isActive(i.url)));
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    allGroups.forEach((g) => {
      init[g.label] = openGroupsInit(g);
    });
    return init;
  });

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const renderItem = (item: NavItem) => {
    const active = isActive(item.url);
    return (
      <SidebarMenuItem key={item.title + item.url}>
        <SidebarMenuButton
          asChild
          isActive={active}
          tooltip={collapsed ? item.title : undefined}
          className={`h-auto min-h-[52px] px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 group ${
            active
              ? "text-white font-semibold"
              : "text-white/60 hover:text-white hover:bg-white/[0.08]"
          }`}
          style={active ? {
            background: "hsla(211,96%,60%,.18)",
            boxShadow: "0 0 18px -4px hsla(211,96%,60%,.25), inset 0 0 0 1px hsla(211,96%,60%,.15)",
          } : undefined}
        >
          <Link to={item.url} className={`items-start ${item.locked ? "opacity-45" : ""}`}>
            <item.icon className={`mt-0.5 h-4 w-4 shrink-0 transition-all duration-200 ${
              active
                ? "drop-shadow-[0_0_6px_hsla(211,96%,60%,.7)]"
                : "group-hover:drop-shadow-[0_0_5px_hsla(211,96%,60%,.4)] group-hover:scale-110"
            }`} />
            {!collapsed && (
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-[13px] font-semibold leading-5">{item.title}{item.locked && <Lock className="h-3 w-3 text-amber-300" />}</span>
                <span className="mt-0.5 block whitespace-normal text-[11px] font-normal leading-[15px] text-white/45">{item.description}</span>
              </span>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const renderGroup = (group: NavGroup) => {
    if (group.ungrouped) {
      return (
        <SidebarGroup key={group.label} className="py-1">
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">{group.items.map(renderItem)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      );
    }
    const isOpen = openGroups[group.label] ?? false;
    const GIcon = groupIcon(group.label, group.items[0]?.icon || group.sections?.[0]?.items[0]?.icon);
    return (
      <SidebarGroup key={group.label} className="py-1">
        {!collapsed && (
          <button
            onClick={() => toggleGroup(group.label)}
            className={`group/gh flex items-center gap-2 w-full rounded-xl px-3 py-2.5 min-h-[44px] text-[13px] font-semibold transition-all duration-200 ${isOpen ? "text-white" : "text-white/60 hover:text-white hover:bg-white/[0.08]"}`}
          >
            <GIcon className="h-4 w-4 shrink-0 transition-all duration-200 group-hover/gh:drop-shadow-[0_0_5px_hsla(211,96%,60%,.4)] group-hover/gh:scale-110" />
            <span className="flex-1 text-left">{group.label}</span>
            <ChevronDown className={`h-3.5 w-3.5 text-white/40 transition-transform duration-200 ${isOpen ? "" : "-rotate-90"}`} />
          </button>
        )}
        {(collapsed || isOpen) && (
          <SidebarGroupContent>
            {group.sections ? group.sections.map((sec) => (
              <div key={sec.label} className="mb-1">
                {!collapsed && <p className="px-3 pb-1 pt-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/70">{sec.label}</p>}
                <SidebarMenu>{sec.items.map(renderItem)}</SidebarMenu>
              </div>
            )) : <SidebarMenu className="gap-1">{group.items.map(renderItem)}</SidebarMenu>}
          </SidebarGroupContent>
        )}
      </SidebarGroup>
    );
  };

  return (
    <Sidebar collapsible="icon" className="nl-glass-sidebar border-r-0 overflow-hidden">
      {/* Mobile drawer keeps the solid look; on desktop the 3D background shows through (index.css .nl-glass-sidebar). */}
      <div className="absolute inset-0 pointer-events-none md:hidden" style={{
        background: "linear-gradient(170deg, hsl(218 30% 14%) 0%, hsl(220 35% 10%) 50%, hsl(222 40% 8%) 100%)"
      }} />
      <div className="absolute inset-x-0 bottom-0 h-1/2 pointer-events-none hidden md:block" style={{
        background: `radial-gradient(ellipse 120% 70% at 50% 100%, ${glow}26, transparent 70%)`
      }} />

      <SidebarHeader className="nl-sidebar-solid p-3 relative z-10">
        <div className="flex items-center justify-between px-2 py-1">
          {brandLogo ? (
            // Dec 26 2026: a firm's own logo replaces the NewLight mark (white label).
            <div className={`flex items-center gap-2.5 ${collapsed ? "justify-center" : ""}`}>
              <img src={brandLogo} alt={brandTitle} className={collapsed ? "h-8 w-8 rounded-lg object-contain bg-white/5" : "h-8 max-w-[3.5rem] rounded-lg object-contain"} />
              {!collapsed && <div className="min-w-0">
                <span className="block max-w-[9rem] truncate font-bold text-[13px] tracking-tight text-white">{brandTitle}</span>
                <span className="block text-[10px] text-white/40 font-medium">{brandSubtitle}</span>
              </div>}
            </div>
          ) : !collapsed ? (
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl flex items-center justify-center" style={{
                background: "hsla(211,96%,60%,.2)",
                boxShadow: "0 0 20px -4px hsla(211,96%,60%,.35), inset 0 0 0 1px hsla(211,96%,60%,.15)"
              }}>
                <Zap className="h-4 w-4 text-[hsl(var(--nl-neon))] drop-shadow-[0_0_6px_hsla(211,96%,60%,.6)]" />
              </div>
              <div>
                <span className="block max-w-[11rem] truncate font-bold text-[13px] tracking-tight text-white drop-shadow-[0_1px_2px_hsla(0,0%,0%,.15)]">{brandTitle}</span>
                <span className="block text-[10px] text-white/40 font-medium">{brandSubtitle}</span>
              </div>
            </div>
          ) : (
            <div className="h-8 w-8 rounded-xl flex items-center justify-center mx-auto" style={{
              background: "hsla(211,96%,60%,.2)",
              boxShadow: "0 0 20px -4px hsla(211,96%,60%,.35), inset 0 0 0 1px hsla(211,96%,60%,.15)"
            }}>
              <Zap className="h-4 w-4 text-[hsl(var(--nl-neon))] drop-shadow-[0_0_6px_hsla(211,96%,60%,.6)]" />
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2 relative z-10 overflow-y-auto max-h-screen overscroll-contain">
        <div className="nl-sidebar-tint">{groups.map(renderGroup)}</div>
      </SidebarContent>

      {/* Footer (Dec 10 2026, Jordan): Settings gear bottom-left, collapse arrow bottom-right — icons only.
          Sign out is in the NL account menu at the top right. */}
      <SidebarFooter className="px-3 pb-3 relative z-10">
        <div className={`flex items-center border-t border-white/10 pt-2 ${collapsed ? "flex-col gap-1" : "justify-between"}`}>
          <Link to={`${root}/settings`} title="Settings" aria-label="Settings"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 ${location.pathname.startsWith(`${root}/settings`) ? "bg-[hsla(211,96%,60%,.18)] text-white shadow-[inset_0_0_0_1px_hsla(211,96%,60%,.25)]" : "text-white/60 hover:text-white hover:bg-white/[0.08]"}`}>
            <SettingsIcon className="h-4 w-4" />
          </Link>
          <button type="button" onClick={toggleSidebar} title={collapsed ? "Expand" : "Collapse"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white/60 hover:text-white hover:bg-white/[0.08] transition-all duration-200">
            <ChevronLeft className={`h-4 w-4 transition-transform duration-300 ${collapsed ? "rotate-180" : ""}`} />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
