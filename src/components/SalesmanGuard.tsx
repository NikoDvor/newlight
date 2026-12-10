import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getEmployeeRoute } from "@/lib/employeeRouting";

/** NewLight staff roles that live only in the salesman portal (/employee/*). */
export const SALESMAN_ROLES = ["marketing_staff", "support_staff"];

/** The salesman's home page, or null when this user is not a salesman (admins, clients, signed-out). */
export function useSalesmanHome(): string | null {
  const { isAdmin, userRole, employeeProfile } = useWorkspace();
  if (isAdmin || !userRole || !SALESMAN_ROLES.includes(userRole)) return null;
  return getEmployeeRoute(userRole, employeeProfile?.job_title) || "/employee/generic";
}

/**
 * Dec 10 2026: salesmen only ever see their own portal. Wrap any non-salesman page with this —
 * a salesman is sent straight to his pipeline (no /dashboard hop); everyone else sees the page unchanged.
 */
export function SalesmanGuard({ children }: { children: ReactNode }) {
  const { isSessionLoading } = useWorkspace();
  const home = useSalesmanHome();
  if (isSessionLoading) return null;
  if (home) return <Navigate to={home} replace />;
  return <>{children}</>;
}
