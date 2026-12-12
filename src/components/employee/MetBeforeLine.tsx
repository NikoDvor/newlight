import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { History } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";

/**
 * "Met before: {date} with {salesman} — {outcome}" on a re-pulled firm's lead. One request covers all of the
 * viewer's leads (nl_met_before); every line on the page shares it. Only admins get the link to the Meeting Vault.
 */
interface Met { lead_id: string; event_id: string; met_at: string; salesman: string; outcome: string; meeting_kind: string | null }

export function useMetBefore() {
  return useQuery({
    queryKey: ["met-before"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("nl_met_before", { _lead_ids: null });
      if (error) throw new Error(error.message);
      return new Map(((data || []) as Met[]).map((m) => [m.lead_id, m]));
    },
  });
}

export default function MetBeforeLine({ leadId, className = "" }: { leadId: string | null | undefined; className?: string }) {
  const { isAdmin, roles } = useWorkspace();
  const { data } = useMetBefore();
  const m = leadId ? data?.get(leadId) : null;
  if (!m) return null;
  const admin = isAdmin || roles.some((r) => r.role === "admin" || r.role === "operator");
  const text = `Met before: ${new Date(m.met_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} with ${m.salesman} — ${m.outcome}`;
  return (
    <div className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium ${className}`}
      style={{ background: "hsla(270,60%,60%,.14)", color: "hsl(270,80%,82%)" }} data-testid="met-before">
      <History className="h-3 w-3 shrink-0" />
      <span>{text}</span>
      {admin && <Link to={`/admin/meeting-vault?m=${m.event_id}`} className="underline underline-offset-2 hover:text-white">Open in vault</Link>}
    </div>
  );
}
