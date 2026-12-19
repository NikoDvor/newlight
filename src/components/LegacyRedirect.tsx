import { Navigate, useLocation } from "react-router-dom";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getEmployeeRoute } from "@/lib/employeeRouting";
import { legacyTarget } from "@/lib/legacyRoutes";

/** Old client-workspace paths (retired Dec 18 2026) land on today's page for whoever opens them. See src/lib/legacyRoutes.ts. */
export default function LegacyRedirect() {
  const { pathname } = useLocation();
  const { isAdmin, userRole, employeeProfile, isSessionLoading, user } = useWorkspace() as any;
  if (isSessionLoading) return null;
  if (!user) return <Navigate to={`/auth?redirect=${encodeURIComponent(pathname)}`} replace />;
  const empHome = getEmployeeRoute(userRole, employeeProfile?.job_title);
  const who = isAdmin ? "admin" : empHome ? "employee" : "firm";
  return <Navigate to={legacyTarget(pathname, who, empHome)} replace />;
}
