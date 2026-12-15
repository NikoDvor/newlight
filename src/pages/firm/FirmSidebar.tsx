import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard, BarChart3, Rocket, Briefcase, Globe, ShieldCheck, FileText, BellRing, Vault, ScrollText, Calendar, Users,
  TrendingUp, ClipboardList, FileStack, Upload, ChevronDown, ChevronLeft, Settings as SettingsIcon, Building2,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton,
  SidebarHeader, SidebarFooter, useSidebar,
} from "@/components/ui/sidebar";
import { CHANNELS } from "@/lib/firmChannels";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import type { Firm } from "./FirmLayout";
import type { firmWords } from "@/lib/firmWorkspace";

/**
 * Firm sidebar (Dec 15 2026): the NewLight admin sidebar, as a variation for a financial firm.
 * Same look and behavior (grouped dropdowns, a description under every item, collapse to icons, Settings bottom-left).
 * Groups follow ours: Dashboard · Sales · Clients · Team · System · Outreach, trimmed by the firm's package.
 */
interface NavItem { title: string; description: string; url: string; icon: any }
interface NavGroup { label: string; ungrouped?: boolean; items: NavItem[]; sections?: { label: string; items: NavItem[] }[] }

export function firmNav(firm: Firm, steps: number[], words: ReturnType<typeof firmWords>): NavGroup[] {
  const has3 = steps.includes(3);
  const growth = steps.includes(1) || steps.includes(2);
  const ins = firm.firm_type === "insurance";
  const policies = ins || firm.firm_type === "hybrid";
  const channel = (c: (typeof CHANNELS)[number]): NavItem => ({ title: c.l, description: c.tagline, url: `/firm/marketing?c=${c.k}`, icon: c.icon });
  const out: NavGroup[] = [
    { label: "Dashboard", ungrouped: true, items: [
      { title: "AI Insights", description: "Your firm's day: the live pipeline belt, what's late and who's on it. Dashboard and AI Growth Advisor tabs.", url: "/firm", icon: LayoutDashboard },
      ...(growth ? [{ title: "Growth Systems", description: "The marketing NewLight runs for you: Google, website, AI visibility, LinkedIn, ads and funnels.", url: "/firm/marketing", icon: Rocket }] : []),
      ...(has3 ? [{ title: "Statistics", description: "Every sales number for any day, week, month, quarter or year, compared and trended: close rates, funnel, cold outreach, meetings, losses and salesmen.", url: "/firm/statistics", icon: BarChart3 }] : []),
    ] },
  ];
  if (has3) out.push(
    { label: "Sales", items: [
      { title: "Deals", description: `Every prospect by pipeline stage, from first call to ${ins ? "policy issued" : "signed and funded"}.`, url: "/firm/pipeline", icon: Briefcase },
      { title: "Lead Organization", description: "Each salesman's lead rules: sources, territories, pace and pull size, plus the lead pool by city.", url: "/firm/lead-organization", icon: Globe },
      { title: "Meeting Vault", description: "Every meeting ever, with its outcome, objections and notes. Log outcomes, filter, export.", url: "/firm/meetings", icon: ShieldCheck },
    ] },
    { label: "Clients", items: [
      { title: words.clients, description: `Every ${words.client.toLowerCase()}'s file: people, ${words.holdings.toLowerCase()}, documents, notes and contact history.`, url: "/firm/clients", icon: FileText },
      ...(policies ? [{ title: "Policies", description: "Every policy by status: quote, application, underwriting, issued, in force, renewals.", url: "/firm/policies", icon: ScrollText }] : []),
      { title: "Monitoring", description: ins ? "Renewals, birthdays, Medicare at 65, reviews due and anyone you haven't talked to in 90 days." : "Reviews due, birthdays, RMDs at 73, Medicare at 65 and anyone you haven't talked to in 90 days.", url: "/firm/monitoring", icon: BellRing },
      { title: "Client Vault", description: "Every client document in one private place, with legal hold.", url: "/firm/vault", icon: Vault },
    ] },
    { label: "Team", items: [
      { title: "Calendars", description: "Every meeting on a week view, by salesman.", url: "/firm/calendar", icon: Calendar },
      { title: "Salesmen", description: "One file per person: role, license, states, pay, lead rules and this month's numbers.", url: "/firm/team", icon: Users },
      { title: "Salesmen Performance", description: "Dials, conversations, bookings, meetings held and wins by salesman, for any period.", url: "/firm/scoreboard", icon: TrendingUp },
    ] },
  );
  out.push({ label: "System", items: [
    { title: "Firm Settings", description: "Your firm's profile, compliance contacts, software and package, as set at activation.", url: "/firm/settings", icon: Building2 },
    { title: "Compliance Center", description: "Every post, ad, page and message waits for approval, and every approval is logged and archived.", url: "/firm/compliance", icon: ShieldCheck },
    ...(has3 ? [
      { title: "Templates", description: "Your sales playbook (company, objection answers, call script), pipeline stages and meeting types.", url: "/firm/templates", icon: FileStack },
      { title: "Forms", description: "Booking, discovery and onboarding forms with public links and responses.", url: "/firm/forms", icon: ClipboardList },
      { title: "Bring your CRM", description: "Import your clients from Redtail, Wealthbox, AgencyBloc or a spreadsheet.", url: "/firm/import", icon: Upload },
    ] : []),
  ] });
  if (growth) {
    const sections = ([1, 2] as const).filter((s) => steps.includes(s)).map((s) => ({ label: s === 1 ? "Step One" : "Step Two", items: CHANNELS.filter((c) => c.step === s).map(channel) }));
    out.push({ label: "Outreach", items: sections.flatMap((x) => x.items), sections });
  }
  return out;
}

export function FirmSidebar({ firm, steps, words }: { firm: Firm; steps: number[]; words: ReturnType<typeof firmWords> }) {
  const location = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const collapsed = state === "collapsed";
  const groups = firmNav(firm, steps, words);
  const here = location.pathname + location.search;
  const isActive = (url: string) => {
    if (url === "/firm") return location.pathname === "/firm";
    if (url.includes("?")) return here === url;
    if (url === "/firm/marketing") return location.pathname === url && !location.search;
    return location.pathname === url || location.pathname.startsWith(url + "/");
  };
  const [open, setOpen] = useState<Record<string, boolean>>({}); // groups start open; a click closes one
  const typeLabel = FIRM_TYPES.find((t) => t.k === firm.firm_type)?.l || "Firm";

  const renderItem = (item: NavItem) => {
    const active = isActive(item.url);
    return (
      <SidebarMenuItem key={item.title + item.url}>
        <SidebarMenuButton asChild isActive={active} tooltip={collapsed ? item.title : undefined}
          className={`h-auto min-h-12 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-200 group ${active ? "text-white font-semibold" : "text-white/60 hover:text-white hover:bg-white/[0.08]"}`}
          style={active ? { background: "hsla(211,96%,60%,.18)", boxShadow: "0 0 18px -4px hsla(211,96%,60%,.25), inset 0 0 0 1px hsla(211,96%,60%,.15)" } : undefined}>
          <Link to={item.url} className="items-start">
            <item.icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition-all duration-200 ${active ? "drop-shadow-[0_0_6px_hsla(211,96%,60%,.7)]" : "group-hover:drop-shadow-[0_0_5px_hsla(211,96%,60%,.4)] group-hover:scale-110"}`} />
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

  return (
    <Sidebar collapsible="icon" className="border-r-0 overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(170deg, hsl(218 30% 14%) 0%, hsl(220 35% 10%) 50%, hsl(222 40% 8%) 100%)" }} />
      <div className="absolute top-0 left-0 right-0 h-40 pointer-events-none opacity-30" style={{ background: "radial-gradient(ellipse at 50% 0%, hsla(211,96%,60%,.4), transparent 70%)" }} />
      <SidebarHeader className="p-3 relative z-10">
        <div className={`flex items-center gap-2.5 px-2 py-1 ${collapsed ? "justify-center" : ""}`}>
          <div className="h-8 w-8 shrink-0 rounded-xl flex items-center justify-center text-[13px] font-bold text-white" style={{ background: "hsla(211,96%,60%,.2)", boxShadow: "0 0 20px -4px hsla(211,96%,60%,.35), inset 0 0 0 1px hsla(211,96%,60%,.15)" }}>
            {firm.business_name.slice(0, 1).toUpperCase()}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="block truncate font-bold text-[13px] tracking-tight text-white">{firm.business_name.replace(/ \(Demo\)$/, "")}</span>
              <span className="block text-[10px] text-white/40 font-medium">{typeLabel} · Admin Portal</span>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent className="px-2 relative z-10 overflow-y-auto max-h-screen overscroll-contain">
        {groups.map((g) => g.ungrouped ? (
          <SidebarGroup key={g.label} className="py-0.5"><SidebarGroupContent><SidebarMenu>{g.items.map(renderItem)}</SidebarMenu></SidebarGroupContent></SidebarGroup>
        ) : (
          <SidebarGroup key={g.label} className="py-0.5">
            {!collapsed && (
              <button onClick={() => setOpen((o) => ({ ...o, [g.label]: o[g.label] === false }))}
                className="flex items-center justify-between w-full px-3 py-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-[10px] font-semibold uppercase tracking-widest text-white/40 hover:text-white/60 transition-colors">
                <span>{g.label}</span><ChevronDown className={`h-3 w-3 transition-transform duration-200 ${open[g.label] !== false ? "" : "-rotate-90"}`} />
              </button>
            )}
            {(collapsed || open[g.label] !== false) && (
              <SidebarGroupContent>
                {g.sections ? g.sections.map((sec) => (
                  <div key={sec.label} className="mb-1">
                    {!collapsed && <p className="px-3 pb-1 pt-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/70">{sec.label}</p>}
                    <SidebarMenu>{sec.items.map(renderItem)}</SidebarMenu>
                  </div>
                )) : <SidebarMenu>{g.items.map(renderItem)}</SidebarMenu>}
              </SidebarGroupContent>
            )}
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="px-3 pb-3 relative z-10">
        <div className={`flex items-center border-t border-white/10 pt-2 ${collapsed ? "flex-col gap-1" : "justify-between"}`}>
          <Link to="/firm/settings" title="Firm settings" aria-label="Firm settings"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 ${location.pathname.startsWith("/firm/settings") ? "bg-[hsla(211,96%,60%,.18)] text-white shadow-[inset_0_0_0_1px_hsla(211,96%,60%,.25)]" : "text-white/60 hover:text-white hover:bg-white/[0.08]"}`}>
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
