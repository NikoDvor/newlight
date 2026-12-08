import { useLocation, useNavigate, Link } from "react-router-dom";
import { Users, ListChecks, ChevronLeft, Zap, Activity, Shield, LogOut, Calendar, FileText, ChevronDown, Rocket, Brain, HeartPulse, TrendingUp, AlertTriangle, Sparkles, LayoutDashboard, GitBranch, MessageSquare, Target, ClipboardList, FileSignature, Star, Share2, Search, Megaphone, Globe, LineChart, Briefcase, Wallet, Plug, Settings as SettingsIcon, Mail, BookOpen, LifeBuoy, HelpCircle, GraduationCap, CalendarCog, Bell, Image as ImageIcon, Package, ClipboardCheck, Home, ShieldCheck, Mic, Eye, BarChart3, DollarSign, Upload, TrendingDown, Inbox, CalendarClock, Palette } from "lucide-react";

import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarMenu, SidebarMenuItem, SidebarMenuButton,
  SidebarHeader, SidebarFooter
} from "@/components/ui/sidebar";
import { useState } from "react";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";
import { Building2, Calculator, Film, Presentation } from "lucide-react";

interface NavItem { title: string; description: string; url: string; icon: any }
interface NavGroup {
  label: string;
  ungrouped?: boolean;
  workspace?: boolean;
  items: NavItem[];
}

const adminGroups: NavGroup[] = [
  {
    label: "Dashboard",
    ungrouped: true,
    items: [
      { title: "Dashboard", description: "What needs doing today and this week: leads by stage, meetings, salesmen and tasks. Pipeline, Board and Meetings tabs at the top.", url: "/admin", icon: LayoutDashboard },
      { title: "Growth Systems", description: "Each client's Website, SEO / AI Visibility, Ads, LinkedIn and Results — pick a company, do the work.", url: "/admin/growth", icon: Rocket },
      { title: "Statistics", description: "Close-rate model, First / Second / Final close rates, show-up rate, salesman capacity, win-backs and revenue by period.", url: "/admin/statistics", icon: BarChart3 },
      { title: "Results", description: "Every sales number in pages: close rates, the calls-to-clients funnel, cold outreach outcomes, meetings, losses and the rep scorecard. Filter by salesman, date, stage and outcome.", url: "/admin/results", icon: BarChart3 },
      { title: "Revenue & Cash", description: "MRR, cash collected, overdue, open pipeline and rep payments.", url: "/admin/revenue-cash", icon: DollarSign },
      { title: "Recordings", description: "Every salesman's recorded meetings — watch, listen, read the transcript.", url: "/admin/recordings", icon: Film },
      { title: "Agency View", description: "NewLight's business health, revenue opportunities, priority actions and live feed.", url: "/admin/agency-view", icon: Activity },
      { title: "Lost Deals", description: "Why we're losing deals, by reason.", url: "/admin/lost-deals", icon: TrendingDown },
    ],
  },
  {
    label: "Lead Supply",
    items: [
      { title: "Lead Organization", description: "Every lead by rep and stage, move leads between reps, territories and imports.", url: "/admin/lead-organization", icon: Globe },
      { title: "Dialer Activity", description: "Dialer log: call volume and connects. For outcome percentages see Results, Cold Outreach.", url: "/admin/bdr-performance", icon: TrendingUp },
      { title: "Text & LinkedIn", description: "Texts and LinkedIn messages sent, response rates by rep and template, and the message templates.", url: "/admin/outreach-stats", icon: MessageSquare },
      { title: "Contacts & Inbound", description: "NewLight's companies, contacts and website leads (read-only).", url: "/admin/inbound", icon: Inbox },
    ],
  },
  {
    label: "Sales Tools",
    items: [
      { title: "Calculator", description: "The discovery script and calculator — practice, or open any lead's numbers.", url: "/admin/calculator", icon: Calculator },
      { title: "Client Showcase", description: "Screen-share in meetings: the three steps, the client pipeline and the packages, by type of firm.", url: "/admin/showcase", icon: Presentation },
      { title: "Packages & Pricing", description: "Package prices, custom-price approvals, every charge and wire, the simulator and the rules.", url: "/admin/packages-pricing", icon: DollarSign },
      { title: "Sales Forms", description: "The questions on Form 1 (booking), Form 2 and Form 3.", url: "/admin/sales-forms", icon: ClipboardList },
      // Retired from the menu Nov 12, 2026: Sales Control Center and Proposal Templates used the old quote engine
      // and the old offer_packages. Their old URLs now redirect to Packages & Pricing (Dec 4, 2026).
    ],
  },
  {
    label: "Won Clients",
    items: [
      { title: "Client Records", description: "Current and former clients — agreement, terms, everything paid, lifetime value.", url: "/admin/client-records", icon: FileText },
      { title: "Clients Overview", description: "Client workspaces, sub-accounts, client revenue and system health.", url: "/admin/clients-overview", icon: Building2 },
      { title: "Client Accounts", description: "Manage every client workspace and account status.", url: "/admin/clients", icon: Users },
      // Hidden until there are paying clients (pages still work by URL, all empty Oct 28, 2026):
      // Fix Now /admin/fix-now · Acquisition Analytics /admin/clients/acquisition-analytics ·
      // Onboarding Ops /admin/onboarding-command-center · Provision Queue /admin/provision ·
      // Client Monitoring /admin/monitoring · Client Success /admin/client-success · Website Portfolio /admin/websites

    ],
  },
  {
    label: "Calendars",
    items: [
      { title: "Company Calendar", description: "Every booked meeting across every client and your own team, in one view.", url: "/admin/company-calendar", icon: CalendarCog },
      { title: "Staff Calendars", description: "See every employee's individual calendar across every client.", url: "/admin/staff-calendars", icon: Calendar },
      { title: "Onboarding Calendars", description: "Service check-in calendars used by Pay & Sign — set their hours.", url: "/admin/onboarding-calendars", icon: CalendarClock },
    ],
  },
  {
    label: "Sales Team",
    items: [
      { title: "Contractor Paperwork", description: "Add a commission-only rep, see who has signed their agreement and sent their W-9.", url: "/admin/contractors", icon: FileSignature },
      { title: "Commissions & Payouts", description: "Who is owed what and by when, record the wires you send, match your bank statement, year-end 1099 totals.", url: "/admin/commissions", icon: Wallet },
      { title: "Legal Vault", description: "Every signed agreement, payout, state filing and company document in one place, with legal hold and a change log.", url: "/admin/legal-vault", icon: ShieldCheck },
    ],
  },
  {
    label: "System",
    items: [
      { title: "Reports", description: "Review sales, billing, bookings, and reviews agency-wide.", url: "/admin/reports", icon: LineChart },
      { title: "Billing", description: "Manage client accounts, invoices, subscriptions, and payments.", url: "/admin/billing", icon: Wallet },
      { title: "Client Revenue", description: "Trace attributed revenue across client accounts.", url: "/admin/client-revenue", icon: DollarSign },
      { title: "System Settings", description: "Configure platform-wide administrative settings.", url: "/admin/settings", icon: SettingsIcon },
      { title: "Branding", description: "NewLight's logo, colors and app name.", url: "/admin/branding", icon: Palette },
      { title: "Notifications", description: "NewLight's alerts.", url: "/admin/notifications", icon: Bell },
    ],
  },
  {
    label: "Newlight Workspace",
    workspace: true,
    items: [
      { title: "Workspace Dashboard", description: "A clear view of NewLight's own workspace today.", url: "/dashboard", icon: LayoutDashboard },
      { title: "AI Insights", description: "AI-surfaced opportunities and research about your business.", url: "/ai-insights", icon: Sparkles },
      { title: "AI Growth Advisor", description: "Your AI-generated growth strategy and roadmap.", url: "/growth-advisor", icon: Brain },
      { title: "Client Acquisition", description: "Finding and generating new leads.", url: "/bdr-lead-sourcing", icon: Target },
      { title: "Pipeline", description: "Every deal, from first contact to close.", url: "/pipeline", icon: BarChart3 },
      { title: "CRM", description: "Your system of record.", url: "/crm", icon: Building2 },
      { title: "Growth Systems", description: "Your marketing channels in one place.", url: "/website", icon: TrendingUp },
      { title: "Communications", description: "Templates, follow-ups, and forms.", url: "/conversations", icon: MessageSquare },
      { title: "Client Overview", description: "Performance and monitoring across your client base.", url: "/client-overview", icon: ClipboardList },
      { title: "Team & Training", description: "Everything about your team.", url: "/team", icon: Users },
    ],
  },
];

export function AdminSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { state, toggleSidebar } = useSidebar();
  const { signOut, setViewMode, setActiveClientId } = useWorkspace();
  const collapsed = state === "collapsed";

  const goToNewLightWorkspace = () => {
    setViewMode("workspace");
    setActiveClientId(NEWLIGHT_INTERNAL_CLIENT_ID);
    navigate("/dashboard");
  };


  const isActive = (path: string) => {
    // The Dashboard has its own tabs (Pipeline, Board, Meetings), so all of them keep "Dashboard" lit.
    if (path === "/admin") return location.pathname === "/admin" || location.pathname.startsWith("/admin/pipeline");
    return location.pathname.startsWith(path);
  };

  const allGroups = adminGroups;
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
          className={`h-auto min-h-12 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-200 group ${
            active
              ? "text-white font-semibold"
              : "text-white/60 hover:text-white hover:bg-white/[0.08]"
          }`}
          style={active ? {
            background: "hsla(211,96%,60%,.18)",
            boxShadow: "0 0 18px -4px hsla(211,96%,60%,.25), inset 0 0 0 1px hsla(211,96%,60%,.15)",
          } : undefined}
        >
          <Link to={item.url} className="items-start">
            <item.icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition-all duration-200 ${
              active
                ? "drop-shadow-[0_0_6px_hsla(211,96%,60%,.7)]"
                : "group-hover:drop-shadow-[0_0_5px_hsla(211,96%,60%,.4)] group-hover:scale-110"
            }`} />
            {!collapsed && (
              <span className="min-w-0">
                <span className="block text-[12px] font-semibold leading-4">{item.title}</span>
                <span className="mt-0.5 block whitespace-normal text-[10px] font-normal leading-4 text-white/40">{item.description}</span>
              </span>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const goToWorkspacePage = (url: string) => {
    setViewMode("workspace");
    setActiveClientId(NEWLIGHT_INTERNAL_CLIENT_ID);
    navigate(url);
  };

  const renderWorkspaceItem = (item: NavItem) => {
    return (
      <SidebarMenuItem key={item.title + item.url}>
        <SidebarMenuButton
          onClick={() => goToWorkspacePage(item.url)}
          tooltip={collapsed ? item.title : undefined}
          className="h-auto min-h-12 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-200 group text-white/60 hover:text-white hover:bg-white/[0.08]"
        >
          <item.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 transition-all duration-200 group-hover:drop-shadow-[0_0_5px_hsla(211,96%,60%,.4)] group-hover:scale-110" />
          {!collapsed && (
            <span className="min-w-0 text-left">
              <span className="block text-[12px] font-semibold leading-4">{item.title}</span>
              <span className="mt-0.5 block whitespace-normal text-[10px] font-normal leading-4 text-white/40">{item.description}</span>
            </span>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const renderGroup = (group: NavGroup) => {
    if (group.ungrouped) {
      return (
        <SidebarGroup key={group.label} className="py-0.5">
          <SidebarGroupContent>
            <SidebarMenu>{group.items.map(renderItem)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      );
    }
    const isOpen = openGroups[group.label] ?? false;
    return (
      <SidebarGroup key={group.label} className="py-0.5">
        {!collapsed && (
          <button
            onClick={() => toggleGroup(group.label)}
            className="flex items-center justify-between w-full px-3 py-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-[10px] font-semibold uppercase tracking-widest text-white/40 hover:text-white/60 transition-colors"
          >
            <span>{group.label}</span>
            <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${isOpen ? "" : "-rotate-90"}`} />
          </button>
        )}
        {(collapsed || isOpen) && (
          <SidebarGroupContent>
            <SidebarMenu>{group.items.map(group.workspace ? renderWorkspaceItem : renderItem)}</SidebarMenu>
          </SidebarGroupContent>
        )}
      </SidebarGroup>
    );
  };

  return (
    <Sidebar collapsible="icon" className="border-r-0 overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" style={{
        background: "linear-gradient(170deg, hsl(218 30% 14%) 0%, hsl(220 35% 10%) 50%, hsl(222 40% 8%) 100%)"
      }} />
      <div className="absolute top-0 left-0 right-0 h-40 pointer-events-none opacity-30" style={{
        background: "radial-gradient(ellipse at 50% 0%, hsla(211,96%,60%,.4), transparent 70%)"
      }} />

      <SidebarHeader className="p-3 relative z-10">
        <div className="flex items-center justify-between px-2 py-1">
          {!collapsed ? (
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl flex items-center justify-center" style={{
                background: "hsla(211,96%,60%,.2)",
                boxShadow: "0 0 20px -4px hsla(211,96%,60%,.35), inset 0 0 0 1px hsla(211,96%,60%,.15)"
              }}>
                <Zap className="h-4 w-4 text-[hsl(var(--nl-neon))] drop-shadow-[0_0_6px_hsla(211,96%,60%,.6)]" />
              </div>
              <div>
                <span className="font-bold text-[13px] tracking-tight text-white drop-shadow-[0_1px_2px_hsla(0,0%,0%,.15)]">NewLight</span>
                <span className="block text-[10px] text-white/40 font-medium">Admin Portal</span>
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
        <button
          onClick={goToNewLightWorkspace}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[12px] font-semibold transition-all duration-200 hover:bg-white/10 min-h-[44px]"
          style={{
            background: "hsla(211,96%,60%,.12)",
            border: "1px solid hsla(211,96%,60%,.18)",
            color: "hsla(0,0%,100%,.85)"
          }}
          title="Go to NewLight Workspace"
        >
          <Building2 className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--nl-sky))]" />
          {!collapsed && <span className="truncate">Go to NewLight Workspace</span>}
        </button>
      </SidebarHeader>

      <SidebarContent className="px-2 relative z-10 overflow-y-auto max-h-screen overscroll-contain">
        {adminGroups.map(renderGroup)}
      </SidebarContent>

      <SidebarFooter className="px-2 pb-3 relative z-10">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={toggleSidebar}
              tooltip={collapsed ? "Expand" : "Collapse"}
              className="h-8 px-3 rounded-xl text-[12px] font-medium text-white/60 hover:text-white hover:bg-white/[0.08] transition-all duration-200 group"
            >
              <ChevronLeft className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 group-hover:scale-110 ${collapsed ? "rotate-180" : ""}`} />
              {!collapsed && <span>Collapse</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={signOut}
              tooltip={collapsed ? "Sign Out" : undefined}
              className="h-8 px-3 rounded-xl text-[12px] font-medium text-red-400/70 hover:text-red-400 hover:bg-red-500/10 transition-all duration-200 group"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && <span>Sign Out</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
