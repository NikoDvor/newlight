import { StaffTwoStepGate } from "@/components/firm/FirmTwoStep";
import { PageErrorBoundary } from "@/components/ChunkErrorBoundary";
import { useEffect, useState } from "react";
import { Outlet, Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, ListTodo, Linkedin, LayoutDashboard, Presentation, Calculator, FileSignature, Film, Award, BarChart3, CalendarDays, CheckCircle2, ClipboardList, Footprints, GraduationCap, KeyRound, Lock, LogOut, Mail, MapPin, MessageSquare, Phone, Search, Target, UserCircle, Users, Zap } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import NeuralBackground from "@/components/fx/NeuralBackground";
import AppTour from "@/components/tour/AppTour";
import { GuideTour } from "@/components/guide/GuideTour";
import { GuideSearch } from "@/components/guide/GuideSearch";
import { navPagesFrom, setGuideNav } from "@/lib/guide/store";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getEmployeeRoute, getRoleBadge, getEmployeeExperience } from "@/lib/employeeRouting";
import newlightLogo from "@/assets/newlight-logo.jpg";
import { groupIcon } from "@/lib/navGroupIcons";
import { useClientManifest } from "@/hooks/useClientManifest";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import { CheckForUpdatesButton } from "@/components/CheckForUpdatesButton";
import { PWAInstallBanner } from "@/components/PWAInstallBanner";

import { EmployeeBell } from "@/components/employee/EmployeeBell";
import { supabase } from "@/integrations/supabase/client";
import { hasAdminBackup, restoreAdminSession } from "@/lib/impersonation";
import { AdminImpersonationBar } from "@/components/AdminImpersonationBar";
import PaperworkBanner from "@/components/employee/PaperworkBanner";
import { staffNav } from "@/lib/salesNav";
import { getStaffPreview, setStaffPreview, effectiveStaff } from "@/lib/staffPreview";

type NavItem = { title: string; url: string; icon: any };
/**
 * Salesman sidebar (Dec 26 2026, Niko): Dashboard, Lead Organization and Dialer always visible on top, then three
 * dropdowns of 4–5 pages each (no one-page dropdowns), My Profile pinned to the bottom. Same groups in
 * GlobalModuleSearch. Rules: src/lib/salesNav.ts (tested).
 */
const NAV_ICONS: Record<string, any> = {
  "/employee": LayoutDashboard, "/employee/account-manager": LayoutDashboard, "/employee/support": LayoutDashboard, "/employee/lead-organization": Users, "/employee/dialer": Phone,
  "/employee/leads": ClipboardList, "/employee/lead-sourcing": Search, "/employee/outreach": MessageSquare, "/employee/posts": Linkedin,
  "/employee/calendar": CalendarDays, "/employee/forms-wizard": FileSignature, "/employee/calculator": Calculator, "/employee/demo": Presentation, "/employee/recordings": Film,
  "/employee/my-stats": Target, "/employee/todos": ListTodo, "/employee/training": GraduationCap, "/employee/paperwork": Award, "/employee/profile": UserCircle,
};
const PROFILE: NavItem = { title: "My Profile", url: "/employee/profile", icon: UserCircle };

function EmployeeSidebar({ offset }: { offset?: boolean }) {
  const location = useLocation();
  const { userRole, employeeProfile, isAdmin } = useWorkspace();
  const eff = effectiveStaff(isAdmin, userRole, employeeProfile?.job_title, getStaffPreview());
  const dashboardRoute = getEmployeeRoute(eff.role, eff.jobTitle) || "/employee/generic";
  const nav = staffNav(getEmployeeExperience(eff.role, eff.jobTitle), dashboardRoute);
  const withIcon = (x: { title: string; url: string }): NavItem => ({ ...x, icon: NAV_ICONS[x.url] || LayoutDashboard });
  const TOP: NavItem[] = nav.top.map((x) => withIcon(x.url === dashboardRoute ? { ...x, url: "/employee" } : x));
  const DROPDOWNS = nav.groups.map((g) => ({ label: g.label, items: g.items.map(withIcon) }));
  // The tour uses the dashboard's real address: "/employee" itself redirects and remounts this layout (losing the tour).
  useEffect(() => { setGuideNav("employee", navPagesFrom([{ label: "Start here", ungrouped: true, items: TOP.map((x) => (x.url === "/employee" ? { ...x, url: dashboardRoute } : x)) }, ...DROPDOWNS]), "your sales portal"); });
  const urlOf = (item: NavItem) => (item.url === "/employee" ? dashboardRoute : item.url);
  const isActive = (item: NavItem) => {
    const url = urlOf(item);
    if (item.url === "/employee") return location.pathname === dashboardRoute;
    return location.pathname === url || location.pathname.startsWith(url + "/");
  };
  // A dropdown starts open when you're on one of its pages; otherwise closed.
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DROPDOWNS.map((g) => [g.label, g.items.some(isActive)])));
  useEffect(() => {
    const hit = DROPDOWNS.find((g) => g.items.some(isActive));
    if (hit && !open[hit.label]) setOpen((o) => ({ ...o, [hit.label]: true }));
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const Item = ({ item, indent }: { item: NavItem; indent?: boolean }) => (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive(item)} tooltip={item.title}>
        <NavLink to={urlOf(item)} className={`h-10 text-[14px] text-muted-foreground hover:text-foreground ${indent ? "pl-4" : ""}`}>
          <item.icon className="h-[18px] w-[18px]" />
          <span>{item.title}</span>
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );

  return (
    <Sidebar collapsible="icon" className={`nl-glass-sidebar border-r border-border/50 ${offset ? "md:top-8 md:h-[calc(100svh-2rem)]" : ""}`}>
      <SidebarContent className="bg-background/95 md:bg-transparent flex flex-col">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-1/2 md:block" style={{ background: "radial-gradient(ellipse 120% 70% at 50% 100%, #3b9cff26, transparent 70%)" }} />
        <SidebarGroup className="nl-sidebar-tint relative">
          <div className="px-3 py-4 flex items-center gap-2">
            <img src={newlightLogo} alt="NewLight" className="h-7 w-auto object-contain" />
            <span className="text-xs font-bold text-foreground/80 group-data-[collapsible=icon]:hidden">Employee Portal</span>
          </div>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">{TOP.map((item) => <Item key={item.title} item={item} />)}</SidebarMenu>
            {DROPDOWNS.map((g) => (
              <SidebarMenu key={g.label} className="mt-2 gap-1">
                <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
                  {(() => { const GIcon = groupIcon(g.label, g.items[0]?.icon); return (
                  <button type="button" onClick={() => setOpen((o) => ({ ...o, [g.label]: !o[g.label] }))} aria-expanded={!!open[g.label]}
                    className={`flex h-10 w-full items-center gap-2 rounded-md px-2 text-[14px] font-medium hover:bg-white/[0.05] hover:text-foreground ${open[g.label] ? "text-foreground" : "text-muted-foreground"}`}>
                    <GIcon className="h-[18px] w-[18px] shrink-0" />
                    <span className="flex-1 text-left">{g.label}</span>
                    <ChevronRight className={`h-3.5 w-3.5 transition-transform ${open[g.label] ? "rotate-90" : ""}`} />
                  </button>); })()}
                </SidebarMenuItem>
                {/* Collapsed (icon) sidebar: always show every icon so nothing is hidden behind a closed dropdown. */}
                {g.items.map((item) => (
                  <div key={item.title} className={open[g.label] ? "" : "hidden group-data-[collapsible=icon]:block"}>
                    <Item item={item} indent />
                  </div>
                ))}
              </SidebarMenu>
            ))}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

export function EmployeeLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, userRole, employeeProfile, isAdmin, isSessionLoading, signOut } = useWorkspace();
  useClientManifest();

  if (isSessionLoading) return null;
  if (!user) return <Navigate to="/auth?staff=1" replace />;
  if (!user.email_confirmed_at) return <Navigate to="/auth?staff=1" replace />;

  // Dec 26 2026: admins see the portal only while previewing a staff view (Admin Portal → Staff views).
  const preview = getStaffPreview();
  if (isAdmin && !preview) return <Navigate to="/admin" replace />;
  const eff = effectiveStaff(isAdmin, userRole, employeeProfile?.job_title, preview);

  const employeeRoute = getEmployeeRoute(eff.role, eff.jobTitle);
  if (!employeeRoute) return <Navigate to="/dashboard" replace />;
  if (location.pathname === "/employee") return <Navigate to={employeeRoute} replace />;
  // The Account Manager and Support dashboards belong to those roles only; a salesman goes to his own pipeline.
  const ROLE_HOMES = ["/employee/account-manager", "/employee/support"];
  if (ROLE_HOMES.includes(location.pathname) && location.pathname !== employeeRoute) return <Navigate to={employeeRoute} replace />;

  const name = employeeProfile?.full_name || user.user_metadata?.full_name || user.email || "NewLight";
  const badge = eff.role === "support_staff" ? "Support" : getRoleBadge(eff.jobTitle);
  const impersonating = hasAdminBackup();

  return (
    <StaffTwoStepGate enabled={!impersonating} userId={user?.id} signOut={() => void signOut()}>
    <SidebarProvider>
      <NeuralBackground />
      <div className={`relative z-[1] min-h-screen flex w-full text-foreground ${impersonating || eff.previewing ? "pt-8" : ""}`}>
        <AdminImpersonationBar />
        {eff.previewing && preview && (
          <div className="fixed inset-x-0 top-0 z-[200] flex h-8 items-center gap-3 bg-[hsl(211,96%,45%)] px-4 text-xs text-white">
            <button type="button" onClick={() => { setStaffPreview(null); navigate("/admin"); }} className="rounded-md bg-white/20 px-2 py-0.5 font-semibold hover:bg-white/30">← Back to Admin</button>
            <span>Previewing the <b>{preview.label}</b> view · pages show your admin data</span>
          </div>
        )}
        <EmployeeSidebar offset={impersonating || eff.previewing} />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between px-3 sm:px-6 shrink-0 border-b border-border/60 bg-background relative z-10">
            <div className="flex items-center gap-3 min-w-0">
              <SidebarTrigger className="shrink-0 h-9 w-9 text-muted-foreground hover:text-foreground" />
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <div className="h-7 w-7 rounded-md flex items-center justify-center bg-primary/15 text-primary">
                  <Zap className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold truncate">NewLight Employee Portal</span>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-3 overflow-x-auto touch-x-scroll">
              <div className="hidden sm:flex items-center gap-1.5 sm:gap-3 shrink-0">
                <PWAInstallButton />
                <CheckForUpdatesButton />
              </div>
              <GuideSearch variant="employee" />
              <EmployeeBell />
              <div className="hidden sm:flex flex-col items-end leading-tight">
                <span className="text-xs font-semibold text-foreground/80 max-w-40 truncate">{name}</span>
                <span className="text-[10px] text-primary font-bold uppercase tracking-wide">{badge}</span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => navigate("/employee/profile")} title="My Profile">
                <KeyRound className="h-4 w-4" />
              </Button>
              <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                <Users className="h-4 w-4" />
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={async () => {
                  if (hasAdminBackup()) {
                    await restoreAdminSession();
                    return;
                  }
                  await signOut();
                  navigate("/auth?staff=1", { replace: true });
                }}
                title={hasAdminBackup() ? "Exit impersonation" : "Sign out"}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>
          <main className="flex-1 min-w-0 overflow-auto nl-dark-bg relative">
            <AppTour />
            <GuideTour portal="employee" isStaff />
            <div key={location.pathname} className="animate-fade-in w-full min-w-0 p-4 sm:p-6 lg:p-10 relative z-1">
                <PWAInstallBanner />
                <PaperworkBanner />

                <PageErrorBoundary><Outlet /></PageErrorBoundary>
              </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
    </StaffTwoStepGate>
  );
}
