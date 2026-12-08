import { ReactNode, useMemo } from "react";
import { WorkspaceContext, useWorkspace } from "@/contexts/WorkspaceContext";
import { NEWLIGHT_INTERNAL_CLIENT_ID, NEWLIGHT_INTERNAL_CLIENT_NAME } from "@/lib/newlightInternal";

/**
 * Admin wrapper (Dec 2026): renders one of NewLight's own admin pages locked to NewLight's data.
 * It never switches the app into a sub-account — the workspace is overridden for the children only,
 * and nothing inside can change it.
 */
export function InternalWorkspace({ children }: { children: ReactNode }) {
  const ctx = useWorkspace();
  const value = useMemo(() => ({
    ...ctx,
    viewMode: "workspace" as const,
    activeClientId: NEWLIGHT_INTERNAL_CLIENT_ID,
    activeClientName: NEWLIGHT_INTERNAL_CLIENT_NAME,
    setActiveClientId: () => {},
    setViewMode: () => {},
  }), [ctx]);
  return (
    <WorkspaceContext.Provider value={value}>
      <div className="rounded-2xl bg-background text-foreground p-3 sm:p-5">{children}</div>
    </WorkspaceContext.Provider>
  );
}
