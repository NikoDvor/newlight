import { useLocation, useNavigate, Link } from "react-router-dom";
import {
  Users, ListChecks, ChevronLeft, Zap, Activity, Shield, LogOut,
  Calendar, FileText, ChevronDown, Rocket, Brain,
  HeartPulse, TrendingUp, AlertTriangle, Sparkles,
  LayoutDashboard, GitBranch, MessageSquare, Target,
  ClipboardList, FileSignature, Star, Share2, Search, Megaphone, Globe,
  LineChart, Briefcase, Wallet, Plug, Settings as SettingsIcon,
  Mail, BookOpen, LifeBuoy, HelpCircle, GraduationCap,
  CalendarCog, Bell, Image as ImageIcon, Package, ClipboardCheck, Home, ShieldCheck, Mic,
  Eye, BarChart3, DollarSign, Upload,
} from "lucide-react";

import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarMenu, SidebarMenuItem, SidebarMenuButton,
  SidebarHeader, SidebarFooter
} from "@/components/ui/sidebar";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";
import { Building2, Calculator, Film, Presentation } from "lucide-react";

import { ADMIN_SECTIONS, SETTINGS_SECTION, sectionFor, type AdminSection } from "@/lib/adminSections";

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


  const current = sectionFor(location.pathname)?.section;

  // One link per page (no drop-downs). A page's sub-pages are tabs at the top of the page.
  const renderSection = (sec: AdminSection) => {
    const active = current === sec;
    return (
      <SidebarMenuItem key={sec.title}>
        <SidebarMenuButton
          asChild
          isActive={active}
          tooltip={collapsed ? sec.title : undefined}
          className={`h-auto min-h-12 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-200 group ${active ? "bg-[hsla(211,96%,60%,.18)] text-white shadow-[inset_0_0_0_1px_hsla(211,96%,60%,.25)]" : "text-white/60 hover:text-white hover:bg-white/[0.08]"}`}
        >
          <Link to={sec.pages[0].url}>
            <sec.icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-[hsl(var(--nl-neon))]" : ""}`} />
            {!collapsed && (
              <span className="min-w-0 text-left">
                <span className="block text-[13px] font-semibold leading-4">{sec.title}</span>
                <span className="mt-0.5 block whitespace-normal text-[10px] font-normal leading-4 text-white/40">{sec.description}</span>
              </span>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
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
        <SidebarGroup className="py-1">
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">{ADMIN_SECTIONS.map(renderSection)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="px-2 pb-3 relative z-10">
        <div className="border-t border-white/10 pt-2 mb-1">
          {/* Settings: just the gear (no title or description) */}
          <Link to={SETTINGS_SECTION.pages[0].url} title="Settings" aria-label="Settings"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 ${current === SETTINGS_SECTION ? "bg-[hsla(211,96%,60%,.18)] text-white shadow-[inset_0_0_0_1px_hsla(211,96%,60%,.25)]" : "text-white/60 hover:text-white hover:bg-white/[0.08]"} ${collapsed ? "mx-auto" : "ml-1"}`}>
            <SETTINGS_SECTION.icon className="h-4 w-4" />
          </Link>
        </div>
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
