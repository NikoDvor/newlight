import { createContext, useContext } from "react";
import { useWorkspace } from "@/contexts/WorkspaceContext";

/**
 * Firm salesman portal context (Dec 15 2026). Present only inside /rep. Shared firm pages (Dialer, Lead Sourcing,
 * Meetings, Calendar) read it to scope every query to this salesman and to go read-only in an admin preview.
 */
export interface RepSeat { client_id: string; business_name: string; firm_type: string | null; service_package: string | null; active_steps: number[] | null; full_name: string | null; role: string | null }
export interface RepCtxValue { me: string; name: string; seat: RepSeat; preview: boolean }
export const RepCtx = createContext<RepCtxValue | null>(null);
export const useRep = () => useContext(RepCtx);
/** The user whose work a page shows: the salesman in /rep (or the one an admin previews), else the signed-in user. */
export function useActingUser() {
  const rep = useRep();
  const { user } = useWorkspace();
  return { id: (rep?.me || user?.id || "") as string, rep, readOnly: !!rep?.preview };
}
