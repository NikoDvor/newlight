import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type StrategyCategory = "client_acquisition" | "engagement" | "viewership";

export const STRATEGY_CATEGORY_LABEL: Record<StrategyCategory, string> = {
  client_acquisition: "Client acquisition",
  engagement: "Engagement",
  viewership: "Viewership",
};
export const STRATEGY_CATEGORY_HINT: Record<StrategyCategory, string> = {
  client_acquisition: "Measured by DMs and bookings",
  engagement: "Measured by comments, saves and shares",
  viewership: "Measured by impressions and reach",
};

export interface Strategy {
  id: string; client_id: string | null; category: StrategyCategory; name: string;
  description: string | null; playbook: string | null; is_active: boolean;
}

export interface Research {
  id: string; client_id: string; title: string; audience: string | null; competitors: string | null;
  angle: string | null; hypothesis: string | null; sources: string | null; notes: string | null;
  status: "draft" | "approved"; approved_at: string | null; is_private: boolean; created_at: string;
}

/** NewLight-wide strategies plus this client's own. */
export function useStrategies(clientId: string | null | undefined) {
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const load = useCallback(async () => {
    let q = (supabase as any).from("growth_strategies").select("*").eq("is_active", true).order("category").order("name");
    q = clientId ? q.or(`client_id.is.null,client_id.eq.${clientId}`) : q.is("client_id", null);
    const { data } = await q;
    setStrategies((data as Strategy[]) || []);
  }, [clientId]);
  useEffect(() => { load(); }, [load]);
  return { strategies, reload: load };
}

export function useResearch(clientId: string | null | undefined) {
  const [research, setResearch] = useState<Research[]>([]);
  const load = useCallback(async () => {
    if (!clientId) return;
    const { data } = await (supabase as any).from("growth_research").select("*").eq("client_id", clientId).order("created_at", { ascending: false });
    setResearch((data as Research[]) || []);
  }, [clientId]);
  useEffect(() => { load(); }, [load]);
  return { research, reload: load };
}

export const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
export const pct = (a: number | null, b: number | null) => (a !== null && b ? `${((a / b) * 100).toFixed(1)}%` : "—");
export const money = (v: number | null) => (v === null ? "—" : `$${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`);
