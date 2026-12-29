import { useEffect } from "react";
import { rememberBrand } from "@/lib/firmBrand";
import { AdminHealthAlerts } from "@/components/admin/AdminHealthAlerts";
import { AdminUrgentBanner } from "@/components/admin/AdminUrgentBanner";
import { StaffTwoStepGate } from "@/components/firm/FirmTwoStep";
import { PageErrorBoundary } from "@/components/ChunkErrorBoundary";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { useSalesmanHome } from "@/components/SalesmanGuard";
import { AdminSidebar } from "@/components/AdminSidebar";
import { Outlet, useLocation, Navigate, useNavigate } from "react-router-dom";
import { LogOut, UserCircle, Zap } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AdminBell } from "@/components/admin/AdminBell";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import NeuralBackground from "@/components/fx/NeuralBackground";
import { useClientManifest } from "@/hooks/useClientManifest";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import { CheckForUpdatesButton } from "@/components/CheckForUpdatesButton";
import { PWAInstallBanner } from "@/components/PWAInstallBanner";
import { AppTour } from "@/components/tour/AppTour";

import { GuideSearch } from "@/components/guide/GuideSearch";
import { GuideTour } from "@/components/guide/GuideTour";

export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { viewMode, user, isAdmin, isSessionLoading, signOut } = useWorkspace();
  const salesmanHome = useSalesmanHome();
  useClientManifest({ adminPortal: true });
  // Dec 29 2026 (Niko): a NewLight admin on this device means it is not a firm person's device — forget any firm look.
  useEffect(() => { if (user && isAdmin) rememberBrand(null); }, [user, isAdmin]);

  // Wait for session restoration to avoid a false redirect on refresh (sync-forced).
  if (isSessionLoading) return null;

  if (!user) {
    return <Navigate to="/auth?staff=1" replace />;
  }

  if (!user.email_confirmed_at) {
    return <Navigate to="/auth?staff=1" replace />;
  }

  if (!isAdmin) {
    // Salesmen go straight to their own portal — never via /dashboard (Dec 10 2026).
    return <Navigate to={salesmanHome || "/dashboard"} replace />;
  }

  return (
    <StaffTwoStepGate enabled userId={user?.id} signOut={() => void signOut()}>
    <SidebarProvider>
      <NeuralBackground />
      <div className="nl-shell relative z-[1] min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <AdminHealthAlerts />
          <header className="h-14 flex items-center justify-between px-3 sm:px-6 shrink-0 border-b relative z-10" style={{
            background: "hsla(218,42%,8%,.97)",
            backdropFilter: "blur(28px) saturate(1.6)",
            borderColor: "hsla(211,96%,60%,.12)",
            boxShadow: "0 1px 0 0 hsla(211,96%,60%,.06), 0 4px 20px -4px hsla(0,0%,0%,.3)"
          }}>
            <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
              <SidebarTrigger className="shrink-0 h-9 w-9 text-white/60 hover:text-white transition-colors" />
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                <div className="h-6 w-6 rounded-md flex items-center justify-center" style={{
                  background: "linear-gradient(135deg, hsl(211 96% 56%), hsl(197 92% 68%))",
                  boxShadow: "0 0 14px -2px hsla(211,96%,60%,.4)"
                }}>
                  <Zap className="h-3 w-3 text-white" />
                </div>
                <span className="text-xs font-bold tracking-tight text-white/80">NewLight Admin</span>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
              <WorkspaceSwitcher />
              <div className="hidden sm:flex items-center gap-1.5 sm:gap-3">
                <PWAInstallButton />
                <CheckForUpdatesButton />
              </div>
              <GuideSearch variant="admin" />
              <AdminBell />
              {/* Account menu: My account + Sign out (Sign out left the sidebar footer, Dec 10 2026). */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" title="Account" aria-label="Account menu" className="h-8 w-8 rounded-full flex items-center justify-center transition-transform hover:scale-105" style={{
                    background: "linear-gradient(135deg, hsl(197 92% 68%), hsl(217 90% 58%))",
                    boxShadow: "0 2px 16px -3px hsla(211,96%,56%,.4)"
                  }}>
                    <span className="text-xs font-bold text-white">NL</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={() => navigate("/account-security")}><UserCircle className="h-4 w-4 mr-2" /> My account</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={signOut} className="text-red-500 focus:text-red-500"><LogOut className="h-4 w-4 mr-2" /> Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          {/* outside the per-page key so a tour survives moving between pages */}
          <AppTour />
          <GuideTour portal="admin" isStaff />
          <main className="flex-1 min-w-0 overflow-auto nl-dark-bg relative flex flex-col">
            <AdminUrgentBanner userId={user?.id} />
            <div key={location.pathname} className="animate-fade-in w-full min-w-0 p-4 sm:p-6 lg:p-10 relative z-1 flex-1">
                <PWAInstallBanner appName="NewLight" />

                <PageErrorBoundary><Outlet /></PageErrorBoundary>
              </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
    </StaffTwoStepGate>
  );
}
