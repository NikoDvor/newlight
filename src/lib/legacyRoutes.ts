/**
 * The old client workspace (top-level /dashboard, /crm, /seo … under AppLayout) is retired (Dec 18 2026, Niko approved).
 * Firm accounts live under /firm, NewLight staff under /admin, salesmen under /employee. Every old path still resolves:
 * LegacyRedirect sends admins to the matching /admin page (or AI Insights), salesmen to their home, everyone else to /firm.
 */
export const LEGACY_PATHS = [
  "/dashboard", "/crm", "/crm/contacts/:contactId", "/crm/companies/:companyId", "/call-tracking", "/client-overview", "/sales-team",
  "/website", "/social-media", "/seo", "/paid-ads", "/reviews", "/approvals", "/meetings", "/reports", "/ai-insights", "/training",
  "/profile", "/settings", "/billing", "/tasks", "/pipeline", "/pipeline-insights", "/inbox", "/prospect-detail", "/audit-pack",
  "/meeting-outcome", "/proposal-draft", "/website-builder", "/funnel-builder", "/landing-pages", "/forms", "/automations",
  "/client-performance", "/client-report", "/notifications", "/agency", "/integrations", "/growth-advisor", "/tracking-attribution",
  "/lifecycle-nurture", "/financial-compliance", "/referral-program", "/ai-visibility", "/business-health", "/revenue-opportunities",
  "/priority-actions", "/live-activity", "/market-research", "/competitor-tracking", "/meeting-intelligence", "/onboarding",
  "/enterprise", "/client-setup", "/setup-portal", "/brand-assets", "/internal-system", "/sops", "/workflows", "/roles-permissions",
  "/calendar", "/calendar-management", "/calendar-management/:calendarId", "/appointments/:appointmentId", "/email",
  "/branding-settings", "/welcome", "/how-it-works", "/workforce", "/chat", "/content-planner", "/proposals", "/agreement-template",
  "/payment-settings", "/onboarding-pipeline", "/close-and-send/:dealId", "/documents", "/recordings", "/help-desk", "/knowledge-base",
  "/team", "/staff-calendars", "/staff-calendars/:calendarId", "/employee-performance", "/contractors", "/commissions", "/legal-vault",
  "/training-center", "/revenue-expansion", "/audit-logs", "/team-management", "/bdr-team-pipeline", "/bdr-lead-sourcing", "/bdr-dialer",
  "/calendar-integrations", "/setup-center", "/service-manager", "/client-success", "/support-tickets", "/conversations", "/follow-ups",
  "/message-templates",
];

/** Where an admin lands for each old path (first path segment). Anything not listed → /admin (AI Insights). */
const ADMIN_TARGET: Record<string, string> = {
  crm: "/admin/lead-organization", "sales-team": "/admin/salesmen", website: "/admin/websites", "website-builder": "/admin/websites",
  approvals: "/admin/growth-advisor/compliance/approvals", "financial-compliance": "/admin/growth-advisor/compliance",
  meetings: "/admin/meeting-vault", reports: "/admin/growth-advisor/reports", "client-report": "/admin/growth-advisor/reports",
  "ai-insights": "/admin", training: "/admin/training-center", "training-center": "/admin/training-center", settings: "/admin/settings",
  billing: "/admin/billing", "payment-settings": "/admin/packages-pricing", pipeline: "/admin/sales-pipeline",
  "pipeline-insights": "/admin/statistics", automations: "/admin/automations", notifications: "/admin/notifications",
  "growth-advisor": "/admin/growth-advisor", "tracking-attribution": "/admin/channel-tracking", "call-tracking": "/admin/channel-tracking",
  "meeting-intelligence": "/admin/meeting-intelligence", sops: "/admin/sops", calendar: "/admin/calendars",
  "calendar-management": "/admin/calendars", "calendar-integrations": "/admin/calendars", "staff-calendars": "/admin/staff-calendars",
  proposals: "/admin/proposal-templates", "agreement-template": "/admin/proposal-templates", recordings: "/admin/recordings",
  team: "/admin/team", "team-management": "/admin/team", "employee-performance": "/admin/employee-performance",
  contractors: "/admin/contractors", commissions: "/admin/commissions", "legal-vault": "/admin/legal-vault", documents: "/admin/legal-vault",
  "revenue-expansion": "/admin/revenue-expansion", "audit-logs": "/admin/audit-logs", "bdr-team-pipeline": "/admin/sales-pipeline",
  "bdr-lead-sourcing": "/admin/lead-organization", "bdr-dialer": "/admin/lead-organization", "client-success": "/admin/client-success",
  conversations: "/admin/conversations", "follow-ups": "/admin/follow-ups", "message-templates": "/admin/message-templates",
  "client-overview": "/admin/won-clients", "client-performance": "/admin/won-clients/health", "business-health": "/admin/won-clients/health",
  "onboarding-pipeline": "/admin/firm-activation", onboarding: "/admin/firm-activation", "client-setup": "/admin/firm-activation",
  "how-it-works": "/admin/how-it-works", welcome: "/admin/welcome", "branding-settings": "/admin/branding", "brand-assets": "/admin/branding",
};

export function legacyTarget(pathname: string, who: "admin" | "employee" | "firm", employeeHome?: string | null): string {
  if (who === "employee") return employeeHome || "/employee/generic";
  if (who === "firm") return "/firm";
  const seg = pathname.replace(/^\/+/, "").split("/")[0];
  return ADMIN_TARGET[seg] || "/admin";
}
