import { StaffMfaGate } from "@/components/firm/FirmMfa";
import { useEffect, useState } from "react";
import { Outlet, Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, ListTodo, Linkedin, LayoutDashboard, Presentation, Calculator, FileSignature, Film, Award, BarChart3, CalendarDays, CheckCircle2, ClipboardList, Footprints, GraduationCap, KeyRound, Lock, LogOut, Mail, MapPin, MessageSquare, Phone, Search, Target, UserCircle, Users, Zap } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import NeuralBackground from "@/components/fx/NeuralBackground";
import AppTour from "@/components/tour/AppTour";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getEmployeeRoute, getRoleBadge } from "@/lib/employeeRouting";
import newlightLogo from "@/assets/newlight-logo.jpg";
import { useClientManifest } from "@/hooks/useClientManifest";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import { CheckForUpdatesButton } from "@/components/CheckForUpdatesButton";
import { PWAInstallBanner } from "@/components/PWAInstallBanner";

import { GlobalModuleSearch } from "@/components/GlobalModuleSearch";
import { EmployeeBell } from "@/components/employee/EmployeeBell";
import { supabase } from "@/integrations/supabase/client";
import { hasAdminBackup, restoreAdminSession } from "@/lib/impersonation";
import { AdminImpersonationBar } from "@/components/AdminImpersonationBar";
import PaperworkBanner from "@/components/employee/PaperworkBanner";

type NavItem = { title: string; url: string; icon: any };
/**
 * Salesman sidebar (Dec 9 2026, Niko): three pages on top with no dropdown, four dropdowns, My Profile pinned
 * to the bottom. Email was removed (its route still redirects to the Dialer).
 */
const TOP: NavItem[] = [
  { title: "My Pipeline", url: "/employee", icon: BarChart3 },
  { title: "Lead Organization", url: "/employee/lead-organization", icon: LayoutDashboard },
  // Dec 17 2026: the forms wizard, Discovery Meeting (1) → Onboarding Prep (2) → Pay & Sign (3).
  { title: "Forms (1–3)", url: "/employee/forms-wizard", icon: FileSignature },
  { title: "My Stats", url: "/employee/my-stats", icon: Target },
  { title: "My To-do List", url: "/employee/todos", icon: ListTodo },
];
const DROPDOWNS: { label: string; items: NavItem[] }[] = [
  { label: "Leads", items: [
    { title: "My Leads", url: "/employee/leads", icon: ClipboardList },
    { title: "Lead Sourcing", url: "/employee/lead-sourcing", icon: Search },
  ] },
  { label: "Outreach", items: [
    { title: "Dialer", url: "/employee/dialer", icon: Phone },
    { title: "Text & LinkedIn", url: "/employee/outreach", icon: MessageSquare },
    { title: "Post Library", url: "/employee/posts", icon: Linkedin },
  ] },
  { label: "Onboarding", items: [
    { title: "Training Center", url: "/employee/training", icon: GraduationCap },
    { title: "My Paperwork & Pay", url: "/employee/paperwork", icon: FileSignature },
  ] },
  { label: "Meetings", items: [
    { title: "Calculator", url: "/employee/calculator", icon: Calculator },
    { title: "Demo", url: "/employee/demo", icon: Presentation },
    { title: "My Recordings", url: "/employee/recordings", icon: Film },
    { title: "My Calendar", url: "/employee/calendar", icon: CalendarDays },
  ] },
];
const PROFILE: NavItem = { title: "My Profile", url: "/employee/profile", icon: UserCircle };

function EmployeeSidebar() {
  const location = useLocation();
  const { userRole, employeeProfile } = useWorkspace();
  const dashboardRoute = getEmployeeRoute(userRole, employeeProfile?.job_title) || "/employee/generic";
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
        <NavLink to={urlOf(item)} className={`text-muted-foreground hover:text-foreground ${indent ? "pl-4" : ""}`}>
          <item.icon className="h-4 w-4" />
          <span>{item.title}</span>
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );

  return (
    <Sidebar collapsible="icon" className="border-r border-border/50">
      <SidebarContent className="bg-background/95 flex flex-col">
        <SidebarGroup className="flex-1">
          <div className="px-3 py-4 flex items-center gap-2">
            <img src={newlightLogo} alt="NewLight" className="h-7 w-auto object-contain" />
            <span className="text-xs font-bold text-foreground/80 group-data-[collapsible=icon]:hidden">Employee Portal</span>
          </div>
          <SidebarGroupContent>
            <SidebarMenu>{TOP.map((item) => <Item key={item.title} item={item} />)}</SidebarMenu>
            {DROPDOWNS.map((g) => (
              <SidebarMenu key={g.label} className="mt-1">
                <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
                  <button type="button" onClick={() => setOpen((o) => ({ ...o, [g.label]: !o[g.label] }))} aria-expanded={!!open[g.label]}
                    className="flex w-full items-center justify-between px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground hover:text-foreground">
                    {g.label}
                    <ChevronRight className={`h-3.5 w-3.5 transition-transform ${open[g.label] ? "rotate-90" : ""}`} />
                  </button>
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
        <SidebarGroup className="mt-auto border-t border-border/50">
          <SidebarGroupContent>
            <SidebarMenu><Item item={PROFILE} /></SidebarMenu>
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
  if (!user) return <Navigate to="/auth" replace />;
  if (!user.email_confirmed_at) return <Navigate to="/auth" replace />;

  if (isAdmin) return <Navigate to="/admin" replace />;

  const employeeRoute = getEmployeeRoute(userRole, employeeProfile?.job_title);
  if (!employeeRoute) return <Navigate to="/dashboard" replace />;
  if (location.pathname === "/employee") return <Navigate to={employeeRoute} replace />;
  // The Account Manager and Support dashboards belong to those roles only; a salesman goes to his own pipeline.
  const ROLE_HOMES = ["/employee/account-manager", "/employee/support"];
  if (ROLE_HOMES.includes(location.pathname) && location.pathname !== employeeRoute) return <Navigate to={employeeRoute} replace />;

  const name = employeeProfile?.full_name || user.user_metadata?.full_name || user.email || "NewLight";
  const badge = userRole === "support_staff" ? "Support" : getRoleBadge(employeeProfile?.job_title);
  const impersonating = hasAdminBackup();

  return (
    <StaffMfaGate isAdmin={false} role={userRole} viewingAs={impersonating} userId={user.id} email={user.email} signOut={signOut}>
    <SidebarProvider>
      <NeuralBackground />
      <div className={`relative z-[1] min-h-screen flex w-full text-foreground ${impersonating ? "pt-8" : ""}`}>
        <AdminImpersonationBar />
        <EmployeeSidebar />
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
              <GlobalModuleSearch variant="employee" />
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
                  navigate("/auth", { replace: true });
                }}
                title={hasAdminBackup() ? "Exit impersonation" : "Sign out"}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>
          <main className="flex-1 min-w-0 overflow-auto nl-dark-bg relative">
            <AppTour />
            <div key={location.pathname} className="animate-fade-in w-full min-w-0 p-4 sm:p-6 lg:p-10 relative z-1">
                <PWAInstallBanner />
                <PaperworkBanner />

                <Outlet />
              </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
    </StaffMfaGate>
  );
}
