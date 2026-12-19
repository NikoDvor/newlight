import { isAppHost } from "@/lib/siteHost";
import { lazy, Suspense } from "react";
import { SalesmanGuard } from "@/components/SalesmanGuard";
import { Loader2 } from "lucide-react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useParams } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WorkspaceProvider, useWorkspace } from "@/contexts/WorkspaceContext";
import { PWAInstallProvider } from "@/hooks/usePWAInstall";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

// Speed (Dec 6): every page component remembers how to load itself, so the pages in your sidebar can be
// loaded quietly in the background after the app opens — clicking a menu item then opens it immediately
// instead of first downloading that page.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyP<T extends React.ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  const C = lazy(factory) as React.LazyExoticComponent<T> & { preload: () => Promise<unknown> };
  C.preload = factory;
  return C;
}
// Portal shells load on demand so each role only downloads its own layout.
const AppLayout = lazyP(() => import("@/components/AppLayout").then(m => ({ default: m.AppLayout })));
const AdminLayout = lazyP(() => import("@/components/AdminLayout").then(m => ({ default: m.AdminLayout })));
const EmployeeLayout = lazyP(() => import("@/components/EmployeeLayout").then(m => ({ default: m.EmployeeLayout })));
import { PermissionGuard } from "@/components/PermissionGuard";
import { ClientFlagGate } from "@/components/ClientFlagGate";
import { ChunkErrorBoundary } from "@/components/ChunkErrorBoundary";

// Pages
const Dashboard = lazyP(() => import("./pages/Dashboard"));
const CRM = lazyP(() => import("./pages/CRM"));
const ContactDetail = lazyP(() => import("./pages/ContactDetail"));
const CompanyDetail = lazyP(() => import("./pages/CompanyDetail"));
const Website = lazyP(() => import("./pages/Website"));
const SocialMedia = lazyP(() => import("./pages/SocialMedia"));
const SEO = lazyP(() => import("./pages/SEO"));
const PaidAds = lazyP(() => import("./pages/PaidAds"));
const Reviews = lazyP(() => import("./pages/Reviews"));
const Meetings = lazyP(() => import("./pages/Meetings"));
const Reports = lazyP(() => import("./pages/Reports"));
const SalesPipelineInsights = lazyP(() => import("./pages/SalesPipelineInsights"));
const AIInsights = lazyP(() => import("./pages/AIInsights"));
const Training = lazyP(() => import("./pages/Training"));
const PipelineGuide = lazyP(() => import("./pages/PipelineGuide"));
const SettingsPage = lazyP(() => import("./pages/Settings"));
const Billing = lazyP(() => import("./pages/Billing"));
const Tasks = lazyP(() => import("./pages/Tasks"));
const Pipeline = lazyP(() => import("./pages/Pipeline"));

const ProspectDetail = lazyP(() => import("./pages/ProspectDetail"));
const AuditPack = lazyP(() => import("./pages/AuditPack"));
const MeetingOutcome = lazyP(() => import("./pages/MeetingOutcome"));
const WebsiteBuilder = lazyP(() => import("./pages/WebsiteBuilder"));
const FunnelBuilder = lazyP(() => import("./pages/FunnelBuilder"));
const LandingPageEditor = lazyP(() => import("./pages/LandingPageEditor"));
const FormBuilder = lazyP(() => import("./pages/FormBuilder"));
const ClientPerformance = lazyP(() => import("./pages/ClientPerformance"));
const ClientReport = lazyP(() => import("./pages/ClientReport"));
const Notifications = lazyP(() => import("./pages/Notifications"));
const AgencyDashboard = lazyP(() => import("./pages/AgencyDashboard"));
const NotFound = lazyP(() => import("./pages/NotFound"));
const BusinessHealth = lazyP(() => import("./pages/BusinessHealth"));
const RevenueOpportunities = lazyP(() => import("./pages/RevenueOpportunities"));
const PriorityActions = lazyP(() => import("./pages/PriorityActions"));
const LiveActivity = lazyP(() => import("./pages/LiveActivity"));
const MarketResearch = lazyP(() => import("./pages/MarketResearch"));
const CompetitorTracking = lazyP(() => import("./pages/CompetitorTracking"));
const MeetingIntelligence = lazyP(() => import("./pages/MeetingIntelligence"));
const Integrations = lazyP(() => import("./pages/Integrations"));
const GrowthAdvisor = lazyP(() => import("./pages/GrowthAdvisor"));
const TrackingAttribution = lazyP(() => import("./pages/TrackingAttribution"));
const LifecycleNurture = lazyP(() => import("./pages/LifecycleNurture"));
const FinancialCompliance = lazyP(() => import("./pages/FinancialCompliance"));
const ReferralProgram = lazyP(() => import("./pages/ReferralProgram"));
const AIVisibility = lazyP(() => import("./pages/AIVisibility"));
const Auth = lazyP(() => import("./pages/Auth"));
const PaySign = lazyP(() => import("./pages/PaySign"));
const MeetingTextsOptIn = lazyP(() => import("./pages/MeetingTextsOptIn"));
const Activation = lazyP(() => import("./pages/Activation"));
const ResetPassword = lazyP(() => import("./pages/ResetPassword"));
const AccountSecurity = lazyP(() => import("./pages/AccountSecurity"));
const MyProfilePage = lazyP(() => import("./pages/AccountSecurity").then(m => ({ default: m.MyProfilePage })));

// Admin pages
const AdminPipeline = lazyP(() => import("./pages/admin/AdminPipeline"));
const AdminClients = lazyP(() => import("./pages/admin/AdminClients"));
const AdminClientProfile = lazyP(() => import("./pages/admin/AdminClientProfile"));

const AdminProvision = lazyP(() => import("./pages/admin/AdminProvision"));
const AdminFixNow = lazyP(() => import("./pages/admin/AdminFixNow"));
const AdminAuditLogs = lazyP(() => import("./pages/admin/AdminAuditLogs"));
const AdminTemplates = lazyP(() => import("./pages/admin/AdminTemplates"));
const AdminSettings = lazyP(() => import("./pages/admin/AdminSettings"));
const FirmSettings = lazyP(() => import("./pages/firm/FirmSettings"));
const AdminFirmVault = lazyP(() => import("./pages/admin/AdminFirmVault"));
const AdminAppHealth = lazyP(() => import("./pages/admin/AdminAppHealth"));
const FirmBookingPublic = lazyP(() => import("./pages/FirmBookingPublic"));
const AdminMonitoring = lazyP(() => import("./pages/admin/AdminMonitoring"));
const AdminTeam = lazyP(() => import("./pages/admin/AdminTeam"));
const AdminResults = lazyP(() => import("./pages/admin/AdminResults"));
const AdminStatistics = lazyP(() => import("./pages/admin/AdminStatistics"));
const AdminGrowthAdvisor = lazyP(() => import("./pages/admin/AdminGrowthAdvisor"));
// NewLight's own system in admin (Dec 2026) — pages that used to need the NewLight Internal sub-account
const AdminInbound = lazyP(() => import("./pages/admin/AdminNewLightSystem").then((m) => ({ default: m.AdminInbound })));
const FirmAdminLayout = lazyP(() => import("@/components/FirmAdminLayout"));
const FirmModulePage = lazyP(() => import("./pages/firm/FirmModulePage"));
const FirmGrowthAdvisor = lazyP(() => import("./pages/firm/FirmGrowthAdvisor"));
const FirmActivation = lazyP(() => import("./pages/admin/FirmActivation"));
const FirmFormPublic = lazyP(() => import("./pages/FirmFormPublic"));
const AdminOutreach = lazyP(() => import("./pages/admin/AdminOutreach"));
const AdminBranding = lazyP(() => import("./pages/admin/AdminNewLightSystem").then((m) => ({ default: m.AdminBranding })));
const AdminNotifications = lazyP(() => import("./pages/admin/AdminNewLightSystem").then((m) => ({ default: m.AdminNotifications })));
const AdminClientSetup = lazyP(() => import("./pages/admin/AdminClientSetup"));
const AdminChannelTracking = lazyP(() => import("./pages/admin/AdminChannelTracking"));
const AdminClientSOP = lazyP(() => import("./pages/admin/AdminClientSOP"));
const AdminWelcome = lazyP(() => import("./pages/admin/AdminWelcome"));
const AdminAppSettings = lazyP(() => import("./pages/admin/AdminAppSettings"));
// Dec 16 2026: the old Master Activation (first Activation Meeting (4)) is retired; its addresses open the firm Activation Meeting (4).
const ToFirmForm4 = () => { const { clientId } = useParams(); return <Navigate to={clientId ? `/admin/firm-activation/${clientId}` : "/admin/firm-activation"} replace />; };
const AdminSalesPipeline = lazyP(() => import("./pages/admin/AdminSalesPipeline"));
const AdminDealDetail = lazyP(() => import("./pages/admin/AdminDealDetail"));
const AdminMeetingDetail = lazyP(() => import("./pages/admin/AdminMeetingDetail"));
const AdminProposalDetail = lazyP(() => import("./pages/admin/AdminProposalDetail"));
const AdminSalesDemoCreator = lazyP(() => import("./pages/admin/AdminSalesDemoCreator"));
const AdminBilling = lazyP(() => import("./pages/admin/AdminBilling"));
const CalculatorPage = lazyP(() => import("./pages/calculator/CalculatorPage"));
const ClientShowcase = lazyP(() => import("./pages/sales/ClientShowcase"));
const AdminPackagesPricing = lazyP(() => import("./pages/admin/AdminPackagesPricing"));
const AdminClientRevenue = lazyP(() => import("./pages/admin/AdminClientRevenue"));
const AdminClientHub = lazyP(() => import("./pages/admin/AdminClientHub"));
const AdminDeals = lazyP(() => import("./pages/admin/AdminDeals"));
const AdminSalesmen = lazyP(() => import("./pages/admin/AdminSalesmen"));
const AdminSalesPerformance = lazyP(() => import("./pages/admin/AdminSalesPerformance"));
const AdminAutomations = lazyP(() => import("./pages/admin/AdminAutomations"));
const AdminLaunchChecklist = lazyP(() => import("./pages/admin/AdminLaunchChecklist"));
const AdminArchitecture = lazyP(() => import("./pages/admin/AdminArchitecture"));
const AdminRevenueExpansion = lazyP(() => import("./pages/admin/AdminRevenueExpansion"));
const AdminImplementationRequests = lazyP(() => import("./pages/admin/AdminImplementationRequests"));
const AdminHandoffChecklist = lazyP(() => import("./pages/admin/AdminHandoffChecklist"));
const AdminClientLifecycle = lazyP(() => import("./pages/admin/AdminClientLifecycle"));
const AdminCloseCenter = lazyP(() => import("./pages/admin/AdminCloseCenter"));
const AdminImplementationQueue = lazyP(() => import("./pages/admin/AdminImplementationQueue"));
const AdminImplementationDetail = lazyP(() => import("./pages/admin/AdminImplementationDetail"));
const AdminOnboardingCommandCenter = lazyP(() => import("./pages/admin/AdminOnboardingCommandCenter"));
const AdminMarketingReview = lazyP(() => import("./pages/admin/AdminMarketingReview"));
const AdminMarketingTemplates = lazyP(() => import("./pages/admin/AdminMarketingTemplates"));
const AdminRiskProfiles = lazyP(() => import("./pages/admin/AdminRiskProfiles"));
const AdminPromoters = lazyP(() => import("./pages/admin/AdminPromoters"));
const AdminNotetakerIntegrations = lazyP(() => import("./pages/admin/AdminNotetakerIntegrations"));
const AdminHouseholds = lazyP(() => import("./pages/admin/AdminHouseholds"));
const AdminWebinars = lazyP(() => import("./pages/admin/AdminWebinars"));
const WebinarRegistration = lazyP(() => import("./pages/WebinarRegistration"));
const MeetingCancel = lazyP(() => import("./pages/MeetingCancel"));
const CheckinReschedule = lazyP(() => import("./pages/CheckinReschedule"));
const TodosPage = lazyP(() => import("./pages/TodosPage"));
const Onboarding = lazyP(() => import("./pages/Onboarding"));
const Enterprise = lazyP(() => import("./pages/Enterprise"));
const ClientSetup = lazyP(() => import("./pages/ClientSetup"));
const BrandAssets = lazyP(() => import("./pages/BrandAssets"));

const PlaceholderPage = lazyP(() => import("./pages/PlaceholderPage"));
const InternalSystem = lazyP(() => import("./pages/InternalSystem"));
const CalendarPage = lazyP(() => import("./pages/CalendarPage"));
const BrandingSettings = lazyP(() => import("./pages/BrandingSettings"));
const EmailPage = lazyP(() => import("./pages/Email"));
const HowItWorks = lazyP(() => import("./pages/HowItWorks"));
const BookingPage = lazyP(() => import("./pages/BookingPage"));

const WorkspaceEntry = lazyP(() => import("./pages/WorkspaceEntry"));
const Workforce = lazyP(() => import("./pages/Workforce"));
const Chat = lazyP(() => import("./pages/Chat"));
const Proposals = lazyP(() => import("./pages/Proposals"));
const ClientDocuments = lazyP(() => import("./pages/ClientDocuments"));
const HelpDesk = lazyP(() => import("./pages/HelpDesk"));
const KnowledgeBase = lazyP(() => import("./pages/KnowledgeBase"));
const CalendarManagement = lazyP(() => import("./pages/CalendarManagement"));
const CalendarDetail = lazyP(() => import("./pages/CalendarDetail"));
const AppointmentDetail = lazyP(() => import("./pages/AppointmentDetail"));
const TeamManagement = lazyP(() => import("./pages/TeamManagement"));
const BDRTeamPipeline = lazyP(() => import("./pages/BDRTeamPipeline"));
const BDRLeadSourcing = lazyP(() => import("./pages/BDRLeadSourcing"));
const SalesTeamPipeline = lazyP(() => import("./pages/SalesTeamPipeline"));
const CalendarIntegrations = lazyP(() => import("./pages/CalendarIntegrations"));
const ProposalView = lazyP(() => import("./pages/ProposalView"));
const ClientCloseAndSign = lazyP(() => import("./pages/ClientCloseAndSign"));
const ClientAgreementTemplate = lazyP(() => import("./pages/ClientAgreementTemplate"));
const ClientPaymentSettings = lazyP(() => import("./pages/ClientPaymentSettings"));
const OnboardingPipelineSetup = lazyP(() => import("./pages/OnboardingPipelineSetup"));
const ClientCloseAndSend = lazyP(() => import("./pages/ClientCloseAndSend"));
const SetupCenter = lazyP(() => import("./pages/SetupCenter"));
const ServiceManager = lazyP(() => import("./pages/ServiceManager"));
const ClientSuccessCenter = lazyP(() => import("./pages/ClientSuccessCenter"));
const SupportTickets = lazyP(() => import("./pages/SupportTickets"));
const ConversationsPage = lazyP(() => import("./pages/ConversationsPage"));
const FollowUpQueue = lazyP(() => import("./pages/FollowUpQueue"));
const MessageTemplates = lazyP(() => import("./pages/MessageTemplates"));
const PublicSite = lazyP(() => import("./pages/PublicSite"));

const SetupPortal = lazyP(() => import("./pages/SetupPortal"));
const Landing = lazyP(() => import("./pages/Landing"));
const Install = lazyP(() => import("./pages/Install"));
const ActivateAccount = lazyP(() => import("./pages/ActivateAccount"));
const AppDownload = lazyP(() => import("./pages/AppDownload"));
const AccountManagerDashboard = lazyP(() => import("./pages/employee/EmployeeDashboards").then(m => ({ default: m.AccountManagerDashboard })));
const EmployeePlaceholder = lazyP(() => import("./pages/employee/EmployeeDashboards").then(m => ({ default: m.EmployeePlaceholder })));
const GenericEmployeeDashboard = lazyP(() => import("./pages/employee/EmployeeDashboards").then(m => ({ default: m.GenericEmployeeDashboard })));
const SupportEmployeeDashboard = lazyP(() => import("./pages/employee/EmployeeDashboards").then(m => ({ default: m.SupportEmployeeDashboard })));
const AcademyHub = lazyP(() => import("./pages/employee/academy/AcademyHub"));
const AcademyModule = lazyP(() => import("./pages/employee/academy/AcademyModule"));
const AcademyChapter = lazyP(() => import("./pages/employee/academy/AcademyChapter"));
const AcademyVault = lazyP(() => import("./pages/employee/academy/AcademyVault"));
const AcademyGlossary = lazyP(() => import("./pages/employee/academy/AcademyGlossary"));
const AdminTeamTraining = lazyP(() => import("./pages/admin/AdminTeamTraining"));
const EmployeeRecordings = lazyP(() => import("./pages/recordings/RecordingsPages").then(m => ({ default: m.EmployeeRecordings })));
const AdminRecordings = lazyP(() => import("./pages/recordings/RecordingsPages").then(m => ({ default: m.AdminRecordings })));
const AdminClientRecordings = lazyP(() => import("./pages/recordings/RecordingsPages").then(m => ({ default: m.AdminClientRecordings })));
const ClientRecordings = lazyP(() => import("./pages/recordings/RecordingsPages").then(m => ({ default: m.ClientRecordings })));
const BDRMyLeads = lazyP(() => import("./pages/employee/BDRMyLeads"));
const LeadOrganization = lazyP(() => import("./pages/employee/LeadOrganization"));
const BDRMyStats = lazyP(() => import("./pages/employee/BDRMyStats"));
const BDRDialer = lazyP(() => import("./pages/employee/BDRDialer"));
const BDROutreach = lazyP(() => import("./pages/employee/BDROutreach"));
const PostLibrary = lazyP(() => import("./pages/employee/PostLibrary"));




const BDRCalendar = lazyP(() => import("./pages/employee/BDRCalendar"));
const ClosePrep = lazyP(() => import("./pages/employee/ClosePrep"));
const EmployeePaySign = lazyP(() => import("./pages/employee/EmployeePaySign"));
const FormsWizard = lazyP(() => import("./pages/FormsWizard"));
const MyPaperwork = lazyP(() => import("./pages/employee/MyPaperwork"));
const AdminContractors = lazyP(() => import("./pages/admin/AdminContractors"));
const AdminCommissions = lazyP(() => import("./pages/admin/AdminCommissions"));
const LegalVault = lazyP(() => import("./pages/admin/LegalVault"));
const ClientLegalVault = lazyP(() => import("./pages/admin/ClientLegalVault"));
const SellGate = lazyP(() => import("./components/employee/SellGate"));
const BDRBookingPublic = lazyP(() => import("./pages/BDRBookingPublic"));
const AdminBDRPerformance = lazyP(() => import("./pages/admin/AdminBDRPerformance"));
const AdminOutreachStats = lazyP(() => import("./pages/admin/AdminOutreachStats"));
const AdminLeadOrganization = lazyP(() => import("./pages/admin/AdminLeadOrganization"));
const AdminCompanyCalendar = lazyP(() => import("./pages/admin/AdminCompanyCalendar"));
const AdminStaffCalendars = lazyP(() => import("./pages/admin/AdminStaffCalendars"));
const AdminMeetingVault = lazyP(() => import("./pages/admin/AdminMeetingVault"));
const AdminStaffCalendarView = lazyP(() => import("./pages/admin/AdminStaffCalendarView"));
const AdminEmployeePerformance = lazyP(() => import("./pages/admin/AdminEmployeePerformance"));
const AdminWebsites = lazyP(() => import("./pages/admin/AdminWebsites"));
const Approvals = lazyP(() => import("./pages/Approvals"));
const CallTracking = lazyP(() => import("./pages/CallTracking"));
const ClientOverview = lazyP(() => import("./pages/ClientOverview"));
import SessionGate from "@/components/SessionGate";
import { PWAUpdateBanner } from "@/components/PWAUpdateBanner";


const queryClient = new QueryClient();

const RouteFallback = () => (
  <div className="flex min-h-screen w-full items-center justify-center bg-background">
    <Loader2 className="h-6 w-6 animate-spin text-primary" />
  </div>
);


/** Loads the current portal's sidebar pages in the background, one at a time while the browser is idle. */
function RoutePreloader() {
  const { pathname } = useLocation();
  const portal = pathname.startsWith("/employee") ? "employee" : pathname.startsWith("/admin") ? "admin" : null;
  useEffect(() => {
    if (!portal || (window as any).__nl_preloaded?.[portal]) return;
    ((window as any).__nl_preloaded ||= {})[portal] = true;
    const list: { preload: () => Promise<unknown> }[] = portal === "employee"
      ? [LeadOrganization, BDRMyLeads, BDRDialer, BDRCalendar, BDRMyStats, CalculatorPage, ClientShowcase, BDROutreach, BDRLeadSourcing,
         ClosePrep, EmployeePaySign, AcademyHub, AcademyModule, AcademyChapter, EmployeeRecordings, MyPaperwork, MyProfilePage, GenericEmployeeDashboard]
      : [AdminPipeline, AdminGrowthAdvisor, AdminResults, AdminRecordings, AdminLeadOrganization, AdminBDRPerformance, AdminOutreachStats,
         CalculatorPage, ClientShowcase, AdminPackagesPricing, AdminClientHub, AdminClients, AdminCompanyCalendar,
         AdminStaffCalendars, AdminContractors, AdminCommissions, LegalVault, AdminBilling, AdminClientRevenue, AdminSettings];
    const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
    const nextIdle = () => new Promise<void>((r) => (ric ? ric(() => r(), { timeout: 2000 }) : window.setTimeout(r, 200)));
    let stop = false;
    // start a few seconds in, after the page you opened has its data
    const t = window.setTimeout(async () => {
      for (const c of list) {
        if (stop) return;
        await nextIdle();
        try { await c.preload(); } catch { /* a failed preload just means it loads on click, as before */ }
      }
    }, 4000);
    return () => { stop = true; window.clearTimeout(t); };
  }, [portal]);
  return null;
}

// Dec 18 2026 (Niko): opened on a client's own domain, the app is just that client's website.
const ClientDomainSite = () => (
  <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<PublicSite domain={window.location.hostname} />} />
        <Route path="/:pageSlug" element={<PublicSite domain={window.location.hostname} />} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);

const App = () => {
  if (typeof window !== "undefined" && !isAppHost(window.location.hostname)) return <ClientDomainSite />;
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <WorkspaceProvider>
            <PWAInstallProvider>
              <PWAUpdateBanner />
              <RoutePreloader />
              <ChunkErrorBoundary>
              <Suspense fallback={<RouteFallback />}>
              <Routes>

              {/* Public landing */}
              <Route path="/" element={<SessionGate><Landing /></SessionGate>} />
              <Route path="/install" element={<Install />} />


              {/* Auth */}
              <Route path="/auth" element={<SessionGate><Auth /></SessionGate>} />

              <Route path="/activate" element={<ActivateAccount />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/account-security" element={<AccountSecurity />} />
              <Route path="/meeting/cancel/:token" element={<MeetingCancel />} />
              <Route path="/checkin/:token" element={<CheckinReschedule />} />
              <Route path="/book/:slug" element={<BookingPage />} />
              <Route path="/meet/:slug" element={<FirmBookingPublic />} />
              <Route path="/bdr/book/:slug" element={<BDRBookingPublic />} />
              <Route path="/bdr/meet/:slug" element={<BDRBookingPublic mode="meeting" />} />
              {/* Dec 10 2026: one salesman role — /sales/ is the main booking address; /bdr/ and /sdr/ keep working */}
              {/* "Book a demo" team link → Niko's calendar until a shared team calendar exists */}
              <Route path="/sales/book/team" element={<Navigate to="/sales/book/niko-dcced0" replace />} />
              <Route path="/sales/meet/team" element={<Navigate to="/sales/meet/niko-dcced0" replace />} />
              <Route path="/bdr/book/team" element={<Navigate to="/sales/book/niko-dcced0" replace />} />
              <Route path="/bdr/meet/team" element={<Navigate to="/sales/meet/niko-dcced0" replace />} />
              <Route path="/sdr/book/team" element={<Navigate to="/sales/book/niko-dcced0" replace />} />
              <Route path="/sdr/meet/team" element={<Navigate to="/sales/meet/niko-dcced0" replace />} />
              <Route path="/get-started" element={<Navigate to="/sales/book/niko-dcced0" replace />} />
              <Route path="/sales/book/:slug" element={<BDRBookingPublic />} />
              <Route path="/sales/meet/:slug" element={<BDRBookingPublic mode="meeting" />} />
              <Route path="/sdr/book/:slug" element={<BDRBookingPublic />} />
              <Route path="/sdr/meet/:slug" element={<BDRBookingPublic mode="meeting" />} />
              <Route path="/bdr" element={<Navigate to="/employee/generic" replace />} />
              <Route path="/sdr" element={<Navigate to="/employee/generic" replace />} />
              <Route path="/salesman" element={<Navigate to="/employee/generic" replace />} />
              <Route path="/salesmen" element={<Navigate to="/employee/generic" replace />} />
              <Route path="/app/:slug" element={<AppDownload />} />
              <Route path="/webinar/:slug" element={<WebinarRegistration />} />
              <Route path="/w/:slug" element={<WorkspaceEntry />} />
              <Route path="/proposal/:token" element={<ProposalView />} />
              <Route path="/close-and-sign/:envelopeId" element={<ClientCloseAndSign />} />
              <Route path="/site/:clientSlug" element={<PublicSite />} />
              
              <Route path="/pay-sign/:token" element={<PaySign />} />
              <Route path="/meeting-texts/:token" element={<MeetingTextsOptIn />} />
              <Route path="/sign/:token" element={<PaySign />} />
              <Route path="/activation" element={<SalesmanGuard><Activation /></SalesmanGuard>} />
              <Route path="/site/:clientSlug/:pageSlug" element={<PublicSite />} />

              {/* Admin Portal */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminPipeline />} />
                <Route path="pipeline/service" element={<Navigate to="/admin/growth-advisor" replace />} />
                <Route path="pipeline/:tab" element={<AdminPipeline />} />
                <Route path="dashboard" element={<Navigate to="/admin" replace />} />
                <Route path="clients-overview" element={<Navigate to="/admin/won-clients/health" replace />} />
                <Route path="won-clients" element={<AdminClientHub />} />
                <Route path="won-clients/:clientId" element={<AdminClientHub />} />
                <Route path="client-records" element={<Navigate to="/admin/won-clients" replace />} />
                <Route path="clients" element={<AdminClients />} />
                <Route path="clients/acquisition-analytics" element={<Navigate to="/admin/statistics" replace />} />
                <Route path="clients/:clientId" element={<AdminClientProfile />} />
                <Route path="clients/:clientId/recordings" element={<AdminClientRecordings />} />
                <Route path="recordings" element={<AdminRecordings />} />
                <Route path="channel-tracking" element={<AdminChannelTracking />} />

                <Route path="monitoring" element={<AdminMonitoring />} />
                <Route path="team" element={<AdminTeam />} />
                <Route path="salesmen-performance" element={<AdminSalesPerformance />} />
                <Route path="salesmen" element={<AdminSalesmen />} />
                <Route path="salesmen/:userId" element={<AdminSalesmen />} />
                <Route path="training-center" element={<AcademyHub />} />
                <Route path="training-center/team" element={<AdminTeamTraining />} />
                <Route path="training-center/m/:n" element={<AcademyModule />} />
                <Route path="training-center/m/:n/c/:c" element={<AcademyChapter />} />
                <Route path="training-center/vault" element={<AcademyVault />} />
                <Route path="training-center/glossary" element={<AcademyGlossary />} />
                <Route path="training-center/pipeline-guide" element={<PipelineGuide />} />
                <Route path="sops" element={<Navigate to="/admin/training-center" replace />} />
                
                {/* old training screens retired Oct 29, 2026 */}
                <Route path="training-health" element={<Navigate to="/admin/training-center/team" replace />} />
                <Route path="training-center/*" element={<Navigate to="/admin/training-center" replace />} />
                {/* old flow (Prospects / Demo Builds) retired Oct 28, 2026 */}
                <Route path="prospects" element={<Navigate to="/admin" replace />} />
                <Route path="provision" element={<AdminProvision />} />
                <Route path="fix-now" element={<AdminFixNow />} />
                <Route path="audit-logs" element={<AdminAuditLogs />} />
                <Route path="templates" element={<AdminTemplates />} />
                <Route path="packages" element={<Navigate to="/admin/packages-pricing" replace />} />
                <Route path="packages/:id" element={<Navigate to="/admin/packages-pricing" replace />} />
                <Route path="firm-workspaces" element={<AdminFirmVault />} />
                <Route path="app-health" element={<AdminAppHealth />} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="reports" element={<Navigate to="/admin/statistics" replace />} />
                <Route path="pipeline-insights" element={<Navigate to="/admin/statistics" replace />} />
                <Route path="master-activation" element={<ToFirmForm4 />} />
                <Route path="clients/:clientId/activate" element={<ToFirmForm4 />} />
                {/* old flow (Prospects / Demo Builds) retired Oct 28, 2026 */}
                <Route path="demo-builds" element={<Navigate to="/admin" replace />} />
                {/* old flow (Prospects / Demo Builds) retired Oct 28, 2026 */}
                <Route path="demo-builds/:buildId/close" element={<Navigate to="/admin" replace />} />
                <Route path="clients/:clientId/setup" element={<AdminClientSetup />} />
                <Route path="clients/:clientId/sop" element={<AdminClientSOP />} />
                {/* old flow (Prospects / Demo Builds) retired Oct 28, 2026 */}
                <Route path="prospects/:prospectId" element={<Navigate to="/admin" replace />} />
                <Route path="welcome" element={<AdminWelcome />} />
                <Route path="app-settings" element={<AdminAppSettings />} />
                <Route path="sales-pipeline" element={<AdminDeals />} />
                <Route path="deals-legacy" element={<AdminSalesPipeline />} />
                <Route path="deals/:dealId" element={<AdminDealDetail />} />
                <Route path="meetings/:meetingId" element={<AdminMeetingDetail />} />
                <Route path="proposals/:proposalId" element={<AdminProposalDetail />} />
                <Route path="proposal-templates" element={<Navigate to="/admin/packages-pricing" replace />} />
                <Route path="sales-demo-creator" element={<AdminSalesDemoCreator />} />
                <Route path="meeting-intelligence" element={<Navigate to="/admin/recordings" replace />} />
                <Route path="employee-performance" element={<AdminEmployeePerformance />} />
                <Route path="contractors" element={<AdminContractors />} />
                <Route path="commissions" element={<AdminCommissions />} />
                <Route path="legal-vault" element={<ClientLegalVault />} />
                <Route path="company-records" element={<LegalVault />} />
                <Route path="clients/:clientId/proposal-wizard" element={<Navigate to="/admin/packages-pricing" replace />} />
                <Route path="billing" element={<AdminBilling />} />
                <Route path="packages-pricing" element={<AdminPackagesPricing />} />
                <Route path="calculator" element={<CalculatorPage />} />
                <Route path="calculator/:leadId" element={<CalculatorPage />} />
                <Route path="showcase" element={<ClientShowcase />} />
                <Route path="client-revenue" element={<AdminClientRevenue />} />
                <Route path="automations" element={<AdminAutomations />} />
                <Route path="executive" element={<Navigate to="/admin/won-clients/health" replace />} />
                <Route path="launch-checklist" element={<AdminLaunchChecklist />} />
                <Route path="client-success" element={<Navigate to="/admin/won-clients/health" replace />} />
                <Route path="conversations" element={<ConversationsPage scopeType="admin_global" title="Admin Conversations" />} />
                <Route path="follow-ups" element={<FollowUpQueue />} />
                <Route path="message-templates" element={<MessageTemplates />} />
                <Route path="how-it-works" element={<HowItWorks />} />
                <Route path="architecture" element={<AdminArchitecture />} />
                <Route path="revenue-expansion" element={<AdminRevenueExpansion />} />
                <Route path="implementation-requests" element={<AdminImplementationRequests />} />
                <Route path="clients/:clientId/handoff" element={<AdminHandoffChecklist />} />
                <Route path="clients/:clientId/lifecycle" element={<AdminClientLifecycle />} />
                <Route path="clients/:clientId/close" element={<AdminCloseCenter />} />
                <Route path="implementation-queue" element={<AdminImplementationQueue />} />
                <Route path="clients/:clientId/implementation" element={<AdminImplementationDetail />} />
                <Route path="onboarding-command-center" element={<AdminOnboardingCommandCenter />} />
                <Route path="sales-control-center" element={<Navigate to="/admin/packages-pricing" replace />} />
                {/* Dec 9 2026: Dialer Activity folded into Team → Salesmen Performance. */}
                <Route path="bdr-performance" element={<Navigate to="/admin/salesmen-performance" replace />} />
                <Route path="outreach-stats" element={<Navigate to="/admin/statistics/cold" replace />} />
                <Route path="statistics" element={<AdminStatistics />} />
                <Route path="statistics/:tab" element={<AdminStatistics />} />
                {/* Dec 17 2026: Growth Systems removed from admin; the AI Growth Advisor took its place. */}
                <Route path="growth" element={<Navigate to="/admin/growth-advisor" replace />} />
                <Route path="growth-advisor" element={<AdminGrowthAdvisor />} />
                <Route path="todos" element={<Navigate to="/admin/growth-advisor" replace />} />
                <Route path="forms-wizard" element={<FormsWizard />} />
                <Route path="forms-wizard/:leadId" element={<FormsWizard />} />
                <Route path="growth-advisor/:view" element={<AdminGrowthAdvisor />} />
                <Route path="growth-advisor/:view/:slug" element={<AdminGrowthAdvisor />} />
                {/* NewLight's own system (admin) */}
                <Route path="inbound" element={<AdminInbound />} />
                <Route path="onboarding-calendars" element={<Navigate to="/admin/staff-calendars" replace />} />
                <Route path="onboarding-calendars/:calendarId" element={<Navigate to="/admin/staff-calendars" replace />} />
                <Route path="agency-view" element={<Navigate to="/admin" replace />} />
                <Route path="lost-deals" element={<Navigate to="/admin/statistics/losses" replace />} />
                <Route path="branding" element={<AdminBranding />} />
                <Route path="outreach" element={<Navigate to="/admin/outreach/seo" replace />} />
                <Route path="outreach/:slug" element={<AdminOutreach />} />
                <Route path="notifications" element={<AdminNotifications />} />
                <Route path="results" element={<AdminResults />} />
                <Route path="results/:tab" element={<AdminResults />} />
                <Route path="rep-scorecard" element={<Navigate to="/admin/statistics/scorecard" replace />} />
                <Route path="revenue-cash" element={<Navigate to="/admin/statistics/revenue" replace />} />
                <Route path="bdr-meeting-analytics" element={<Navigate to="/admin/statistics" replace />} />
                <Route path="lead-organization" element={<AdminLeadOrganization />} />
                <Route path="lead-organization/:tab" element={<AdminLeadOrganization />} />
                <Route path="territories" element={<Navigate to="/admin/lead-organization/territories" replace />} />
                <Route path="lead-import" element={<Navigate to="/admin/lead-organization/import" replace />} />
                <Route path="bdr-calendars" element={<Navigate to="/admin/staff-calendars" replace />} />
                <Route path="sdr-performance" element={<Navigate to="/admin/salesmen-performance" replace />} />
                <Route path="sdr-calendars" element={<Navigate to="/admin/staff-calendars" replace />} />
                <Route path="sdr-meeting-analytics" element={<Navigate to="/admin/statistics" replace />} />
                <Route path="calendars" element={<Navigate to="/admin/staff-calendars" replace />} />
                <Route path="websites" element={<AdminWebsites />} />
                <Route path="staff-calendars" element={<AdminStaffCalendars />} />
                <Route path="meeting-vault" element={<AdminMeetingVault />} />
                <Route path="staff-calendars/:calendarId" element={<AdminStaffCalendarView />} />
                <Route path="company-calendar" element={<Navigate to="/admin/staff-calendars" replace />} />
                <Route path="client-intelligence/health" element={<Navigate to="/admin/won-clients/health" replace />} />
                <Route path="client-intelligence/revenue" element={<Navigate to="/admin/statistics/revenue" replace />} />
                <Route path="client-intelligence/alerts" element={<Navigate to="/admin/won-clients/health" replace />} />
                <Route path="client-intelligence/setup-flags" element={<Navigate to="/admin/won-clients/health" replace />} />
                <Route path="client-intelligence/wins" element={<Navigate to="/admin/statistics" replace />} />
                <Route path="client-intelligence/optimization" element={<Navigate to="/admin/won-clients/health" replace />} />
                <Route path="client-intelligence/retention" element={<Navigate to="/admin/won-clients" replace />} />
                <Route path="client-intelligence/signed-documents" element={<ClientLegalVault />} />
                <Route path="marketing-review" element={<AdminMarketingReview />} />
                <Route path="marketing-templates" element={<AdminMarketingTemplates />} />
                <Route path="risk-profiles" element={<AdminRiskProfiles />} />
                <Route path="promoters" element={<AdminPromoters />} />
                <Route path="notetaker-integrations" element={<AdminNotetakerIntegrations />} />
                <Route path="households" element={<AdminHouseholds />} />
                <Route path="webinars" element={<AdminWebinars />} />

              </Route>

              {/* Employee Portal */}
              <Route path="/employee" element={<EmployeeLayout />}>
                <Route index element={<Navigate to="/employee/generic" replace />} />
                <Route path="bdr" element={<Navigate to="/employee/generic" replace />} />
                <Route path="sdr" element={<Navigate to="/employee/generic" replace />} />
                <Route path="salesman" element={<Navigate to="/employee/generic" replace />} />
                <Route path="salesmen" element={<Navigate to="/employee/generic" replace />} />
                <Route path="bdr/*" element={<Navigate to="/employee/generic" replace />} />
                <Route path="sdr/*" element={<Navigate to="/employee/generic" replace />} />
                <Route path="account-manager" element={<AccountManagerDashboard />} />
                <Route path="support" element={<SupportEmployeeDashboard />} />
                <Route path="generic" element={<GenericEmployeeDashboard />} />
                <Route path="training" element={<AcademyHub />} />
                <Route path="calculator" element={<CalculatorPage />} />
                <Route path="calculator/:leadId" element={<CalculatorPage />} />
                <Route path="demo" element={<ClientShowcase />} />
                <Route path="showcase" element={<Navigate to="/employee/demo" replace />} />
                <Route path="recordings" element={<EmployeeRecordings />} />
                <Route path="training/m/:n" element={<AcademyModule />} />
                <Route path="training/m/:n/c/:c" element={<AcademyChapter />} />
                <Route path="training/vault" element={<AcademyVault />} />
                <Route path="training/glossary" element={<AcademyGlossary />} />
                <Route path="training/pipeline-guide" element={<PipelineGuide />} />
                <Route path="training/*" element={<Navigate to="/employee/training" replace />} />
                <Route path="certification/bdr" element={<Navigate to="/employee/training/m/10" replace />} />
                <Route path="certification/sdr" element={<Navigate to="/employee/training/m/10" replace />} />
                <Route path="certification/salesman" element={<Navigate to="/employee/training/m/10" replace />} />
                <Route path="leads" element={<ClientFlagGate flag="has_sales_team" source="employee"><BDRMyLeads /></ClientFlagGate>} />
                <Route path="lead-organization" element={<ClientFlagGate flag="has_sales_team" source="employee"><LeadOrganization /></ClientFlagGate>} />
                <Route path="my-stats" element={<ClientFlagGate flag="has_sales_team" source="employee"><BDRMyStats /></ClientFlagGate>} />
                <Route path="todos" element={<TodosPage />} />
                <Route path="lead-sourcing" element={<ClientFlagGate flag="has_sales_team" source="employee"><BDRLeadSourcing /></ClientFlagGate>} />
                <Route path="dialer" element={<ClientFlagGate flag="has_sales_team" source="employee"><SellGate><BDRDialer /></SellGate></ClientFlagGate>} />
                <Route path="email" element={<Navigate to="/employee/dialer" replace />} />
                <Route path="outreach" element={<ClientFlagGate flag="has_sales_team" source="employee"><SellGate><BDROutreach /></SellGate></ClientFlagGate>} />
                <Route path="posts" element={<ClientFlagGate flag="has_sales_team" source="employee"><SellGate><PostLibrary /></SellGate></ClientFlagGate>} />




                <Route path="pipeline" element={<Navigate to="/employee" replace />} />
                <Route path="calendar" element={<ClientFlagGate flag="has_sales_team" source="employee"><BDRCalendar /></ClientFlagGate>} />
                <Route path="close-prep/:leadId" element={<ClientFlagGate flag="has_sales_team" source="employee"><ClosePrep /></ClientFlagGate>} />
                <Route path="forms-wizard" element={<ClientFlagGate flag="has_sales_team" source="employee"><FormsWizard /></ClientFlagGate>} />
                <Route path="forms-wizard/:leadId" element={<ClientFlagGate flag="has_sales_team" source="employee"><FormsWizard /></ClientFlagGate>} />
                <Route path="pay-sign/:leadId" element={<ClientFlagGate flag="has_sales_team" source="employee"><EmployeePaySign /></ClientFlagGate>} />
                <Route path="profile" element={<MyProfilePage />} />
                <Route path="paperwork" element={<MyPaperwork />} />
              </Route>

              {/* Legacy employee dashboard redirect */}
              <Route path="/employee/dashboard" element={<Navigate to="/employee/generic" replace />} />

              {/* Client Workspace */}
              {/* Firm accounts (Dec 15 2026 restart): NewLight's admin pages, scoped to one firm and trimmed to its package. */}
              <Route path="/firm" element={<FirmAdminLayout />}>
                <Route index element={<AdminPipeline />} />
                <Route path="pipeline/:tab" element={<AdminPipeline />} />
                {/* Dec 18 2026: Growth Systems → AI Growth Advisor (the service view, for this firm only). */}
                <Route path="growth" element={<FirmGrowthAdvisor />} />
                <Route path="growth/:view" element={<FirmGrowthAdvisor />} />
                <Route path="statistics" element={<AdminStatistics />} />
                <Route path="statistics/:tab" element={<AdminStatistics />} />
                <Route path="sales-pipeline" element={<AdminDeals />} />
                <Route path="deals/:dealId" element={<AdminDealDetail />} />
                <Route path="lead-organization" element={<AdminLeadOrganization />} />
                <Route path="lead-organization/:tab" element={<AdminLeadOrganization />} />
                <Route path="outreach-stats" element={<Navigate to="/firm/statistics/cold" replace />} />
                <Route path="meeting-vault" element={<AdminMeetingVault />} />
                <Route path="meetings/:meetingId" element={<AdminMeetingDetail />} />
                <Route path="won-clients" element={<AdminClientHub />} />
                <Route path="won-clients/:clientId" element={<AdminClientHub />} />
                <Route path="staff-calendars" element={<AdminStaffCalendars />} />
                <Route path="staff-calendars/:calendarId" element={<AdminStaffCalendarView />} />
                <Route path="salesmen" element={<AdminSalesmen />} />
                <Route path="salesmen/:userId" element={<AdminSalesmen />} />
                <Route path="salesmen-performance" element={<AdminSalesPerformance />} />
                <Route path="recordings" element={<AdminRecordings />} />
                <Route path="outreach/:slug" element={<AdminOutreach />} />
                <Route path="branding" element={<AdminBranding />} />
                <Route path="settings" element={<FirmSettings />} />
                {/* My Work: NewLight's salesman pages on the firm's copies and the salesperson's own leads. */}
                <Route path="my" element={<GenericEmployeeDashboard />} />
                <Route path="my/generic" element={<Navigate to="/firm/my" replace />} />
                <Route path="my/leads" element={<BDRMyLeads />} />
                <Route path="my/lead-organization" element={<LeadOrganization />} />
                <Route path="my/my-stats" element={<BDRMyStats />} />
                <Route path="my/dialer" element={<BDRDialer />} />
                <Route path="my/calendar" element={<BDRCalendar />} />
                <Route path="my/profile" element={<MyProfilePage />} />
                {/* Positions & Access and firm-only modules (built or planned): src/lib/firmModules.ts */}
                <Route path="*" element={<FirmModulePage />} />
              </Route>
              <Route path="/f/:slug" element={<FirmFormPublic />} />
              <Route path="/admin/firm-activation" element={<FirmActivation />} />
              <Route path="/admin/firm-activation/:clientId" element={<FirmActivation />} />
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/crm" element={<PermissionGuard moduleKey="crm"><CRM /></PermissionGuard>} />
                <Route path="/crm/contacts/:contactId" element={<PermissionGuard moduleKey="crm"><ContactDetail /></PermissionGuard>} />
                <Route path="/crm/companies/:companyId" element={<PermissionGuard moduleKey="crm"><CompanyDetail /></PermissionGuard>} />
                <Route path="/call-tracking" element={<PermissionGuard moduleKey="crm"><CallTracking /></PermissionGuard>} />
                <Route path="/client-overview" element={<ClientOverview />} />
                <Route path="/sales-team" element={<PermissionGuard moduleKey="crm"><ClientFlagGate flag="has_sales_team"><SalesTeamPipeline /></ClientFlagGate></PermissionGuard>} />
                <Route path="/website" element={<PermissionGuard moduleKey="website"><Website /></PermissionGuard>} />
                <Route path="/social-media" element={<PermissionGuard moduleKey="social"><SocialMedia /></PermissionGuard>} />
                <Route path="/seo" element={<PermissionGuard moduleKey="seo"><SEO /></PermissionGuard>} />
                <Route path="/paid-ads" element={<PermissionGuard moduleKey="ads"><PaidAds /></PermissionGuard>} />
                <Route path="/reviews" element={<PermissionGuard moduleKey="reviews"><Reviews /></PermissionGuard>} />
                <Route path="/approvals" element={<PermissionGuard moduleKey="approvals"><Approvals /></PermissionGuard>} />
                <Route path="/meetings" element={<Meetings />} />
                <Route path="/reports" element={<PermissionGuard moduleKey="reports"><Reports /></PermissionGuard>} />
                <Route path="/ai-insights" element={<PermissionGuard moduleKey="ai"><AIInsights /></PermissionGuard>} />
                <Route path="/training" element={<PermissionGuard moduleKey="training"><Training /></PermissionGuard>} />
                <Route path="/profile" element={<MyProfilePage />} />
                <Route path="/settings" element={<PermissionGuard moduleKey="settings"><SettingsPage /></PermissionGuard>} />
                <Route path="/billing" element={<Billing />} />
                <Route path="/tasks" element={<Tasks />} />
                <Route path="/pipeline" element={<PermissionGuard moduleKey="crm"><Pipeline /></PermissionGuard>} />
                <Route path="/pipeline-insights" element={<PermissionGuard moduleKey="reports"><SalesPipelineInsights /></PermissionGuard>} />
                <Route path="/inbox" element={<Navigate to="/conversations" replace />} />

                
                <Route path="/prospect-detail" element={<ProspectDetail />} />
                <Route path="/audit-pack" element={<AuditPack />} />
                <Route path="/meeting-outcome" element={<MeetingOutcome />} />
                <Route path="/proposal-draft" element={<Navigate to="/admin/packages-pricing" replace />} />
                <Route path="/website-builder" element={<PermissionGuard moduleKey="website"><WebsiteBuilder /></PermissionGuard>} />
                <Route path="/funnel-builder" element={<PermissionGuard moduleKey="website"><FunnelBuilder /></PermissionGuard>} />
                <Route path="/landing-pages" element={<PermissionGuard moduleKey="website"><LandingPageEditor /></PermissionGuard>} />
                <Route path="/forms" element={<PermissionGuard moduleKey="forms"><FormBuilder /></PermissionGuard>} />
                <Route path="/automations" element={<PermissionGuard moduleKey="intelligence"><AdminAutomations /></PermissionGuard>} />
                <Route path="/client-performance" element={<PermissionGuard moduleKey="reports"><ClientPerformance /></PermissionGuard>} />
                <Route path="/client-report" element={<PermissionGuard moduleKey="reports"><ClientReport /></PermissionGuard>} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/agency" element={<AgencyDashboard />} />
                <Route path="/integrations" element={<PermissionGuard moduleKey="settings"><Integrations /></PermissionGuard>} />
                <Route path="/growth-advisor" element={<PermissionGuard moduleKey="ai"><GrowthAdvisor /></PermissionGuard>} />
                <Route path="/tracking-attribution" element={<PermissionGuard moduleKey="reports"><TrackingAttribution /></PermissionGuard>} />
                <Route path="/lifecycle-nurture" element={<PermissionGuard moduleKey="intelligence"><LifecycleNurture /></PermissionGuard>} />
                <Route path="/financial-compliance" element={<PermissionGuard moduleKey="finance"><FinancialCompliance /></PermissionGuard>} />
                <Route path="/referral-program" element={<PermissionGuard moduleKey="intelligence"><ReferralProgram /></PermissionGuard>} />
                <Route path="/ai-visibility" element={<PermissionGuard moduleKey="ai"><AIVisibility /></PermissionGuard>} />
                <Route path="/business-health" element={<PermissionGuard moduleKey="reports"><BusinessHealth /></PermissionGuard>} />
                <Route path="/revenue-opportunities" element={<PermissionGuard moduleKey="reports"><RevenueOpportunities /></PermissionGuard>} />
                <Route path="/priority-actions" element={<PriorityActions />} />
                <Route path="/live-activity" element={<LiveActivity />} />
                <Route path="/market-research" element={<PermissionGuard moduleKey="reports"><MarketResearch /></PermissionGuard>} />
                <Route path="/competitor-tracking" element={<PermissionGuard moduleKey="reports"><CompetitorTracking /></PermissionGuard>} />
                <Route path="/meeting-intelligence" element={<PermissionGuard moduleKey="meeting_intel"><MeetingIntelligence /></PermissionGuard>} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/enterprise" element={<Enterprise />} />
                <Route path="/client-setup" element={<ClientSetup />} />
                <Route path="/setup-portal" element={<SetupPortal />} />
                <Route path="/brand-assets" element={<BrandAssets />} />
                <Route path="/internal-system" element={<InternalSystem />} />
                <Route path="/sops" element={<PlaceholderPage title="SOPs" description="Standard operating procedures for your team." />} />
                <Route path="/workflows" element={<PlaceholderPage title="Workflows" description="Internal process workflows and step-by-step playbooks." />} />
                <Route path="/roles-permissions" element={<PlaceholderPage title="Roles & Permissions" description="Manage team roles and access levels." />} />
                <Route path="/calendar" element={<PermissionGuard moduleKey="calendar"><CalendarPage /></PermissionGuard>} />
                <Route path="/calendar-management" element={<PermissionGuard moduleKey="calendar" minLevel="edit"><CalendarManagement /></PermissionGuard>} />
                <Route path="/calendar-management/:calendarId" element={<PermissionGuard moduleKey="calendar" minLevel="edit"><CalendarDetail /></PermissionGuard>} />
                <Route path="/appointments/:appointmentId" element={<PermissionGuard moduleKey="calendar"><AppointmentDetail /></PermissionGuard>} />
                <Route path="/email" element={<PermissionGuard moduleKey="email"><EmailPage /></PermissionGuard>} />
                <Route path="/branding-settings" element={<PermissionGuard moduleKey="settings"><BrandingSettings /></PermissionGuard>} />
                <Route path="/welcome" element={<Dashboard />} />
                <Route path="/how-it-works" element={<HowItWorks />} />
                <Route path="/workforce" element={<PermissionGuard moduleKey="workforce"><Workforce /></PermissionGuard>} />
                <Route path="/chat" element={<PermissionGuard moduleKey="messaging"><Chat /></PermissionGuard>} />
                <Route path="/content-planner" element={<Navigate to="/social-media" replace />} />
                <Route path="/proposals" element={<PermissionGuard moduleKey="proposals"><Proposals /></PermissionGuard>} />
                <Route path="/agreement-template" element={<PermissionGuard moduleKey="settings" minLevel="manage"><ClientAgreementTemplate /></PermissionGuard>} />
                <Route path="/payment-settings" element={<PermissionGuard moduleKey="settings" minLevel="manage"><ClientPaymentSettings /></PermissionGuard>} />
                <Route path="/onboarding-pipeline" element={<PermissionGuard moduleKey="crm"><OnboardingPipelineSetup /></PermissionGuard>} />
                <Route path="/close-and-send/:dealId" element={<PermissionGuard moduleKey="crm"><ClientCloseAndSend /></PermissionGuard>} />
                <Route path="/documents" element={<ClientDocuments />} />
                <Route path="/recordings" element={<ClientRecordings />} />
                
                <Route path="/help-desk" element={<PermissionGuard moduleKey="support"><HelpDesk /></PermissionGuard>} />
                <Route path="/knowledge-base" element={<PermissionGuard moduleKey="support"><KnowledgeBase /></PermissionGuard>} />
                <Route path="/team" element={<PermissionGuard moduleKey="team"><AdminTeam /></PermissionGuard>} />
                <Route path="/staff-calendars" element={<PermissionGuard moduleKey="team"><AdminStaffCalendars /></PermissionGuard>} />
                <Route path="/staff-calendars/:calendarId" element={<PermissionGuard moduleKey="team"><AdminStaffCalendarView /></PermissionGuard>} />
                <Route path="/employee-performance" element={<PermissionGuard moduleKey="team"><AdminEmployeePerformance /></PermissionGuard>} />
                <Route path="/contractors" element={<AdminContractors />} />
                <Route path="/commissions" element={<AdminCommissions />} />
                <Route path="/legal-vault" element={<ClientLegalVault />} />
                <Route path="/training-center" element={<PermissionGuard moduleKey="training"><PlaceholderPage title="Training" description="Training for your team is coming soon." /></PermissionGuard>} />
                <Route path="/revenue-expansion" element={<PermissionGuard moduleKey="intelligence"><AdminRevenueExpansion /></PermissionGuard>} />
                <Route path="/audit-logs" element={<PermissionGuard moduleKey="intelligence"><AdminAuditLogs /></PermissionGuard>} />
                <Route path="/team-management" element={<TeamManagement />} />
                <Route path="/bdr-team-pipeline" element={<ClientFlagGate flag="has_sales_team"><BDRTeamPipeline /></ClientFlagGate>} />
                <Route path="/bdr-lead-sourcing" element={<ClientFlagGate flag="has_sales_team"><BDRLeadSourcing /></ClientFlagGate>} />
                <Route path="/bdr-dialer" element={<PermissionGuard moduleKey="crm"><ClientFlagGate flag="has_sales_team"><SellGate><BDRDialer /></SellGate></ClientFlagGate></PermissionGuard>} />
                <Route path="/calendar-integrations" element={<PermissionGuard moduleKey="calendar"><CalendarIntegrations /></PermissionGuard>} />
                <Route path="/setup-center" element={<SetupCenter />} />
                <Route path="/service-manager" element={<PermissionGuard moduleKey="services"><ServiceManager /></PermissionGuard>} />
                <Route path="/client-success" element={<ClientSuccessCenter />} />
                <Route path="/support-tickets" element={<PermissionGuard moduleKey="support"><SupportTickets /></PermissionGuard>} />
                <Route path="/conversations" element={<PermissionGuard moduleKey="messaging"><ConversationsPage /></PermissionGuard>} />
                <Route path="/follow-ups" element={<PermissionGuard moduleKey="crm"><FollowUpQueue /></PermissionGuard>} />
                <Route path="/message-templates" element={<PermissionGuard moduleKey="messaging"><MessageTemplates /></PermissionGuard>} />
              </Route>

              <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
              </ChunkErrorBoundary>
            </PWAInstallProvider>
          </WorkspaceProvider>
        </BrowserRouter>
      </TooltipProvider>
      </QueryClientProvider>
  );
};

export default App;
