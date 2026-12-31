import { useCallback, useEffect, useMemo, useState } from "react";
import { getAccountScope } from "@/lib/accountScope";
import { isNewLightInternal } from "@/lib/newlightInternal";
import { supabase } from "@/integrations/supabase/client";
import {
  computeBdrPipelineRevenue,
  computeBdrStageCloseRates,
  isLiveMeeting,
  type BdrEventRow,
  type BdrLeadRow,
  type BdrLinkedDealRow,
  type BdrStageCloseRates,
} from "@/lib/bdrPipelineRevenue";
import type { PipelineRevenueModel } from "@/lib/pipelineRevenue";
import type { UsePipelineRevenueResult } from "@/hooks/usePipelineRevenue";

export interface UseBdrPipelineRevenueResult extends UsePipelineRevenueResult {
  /** BDR-only: multi-stage, reschedule-stratified close rates. */
  stageCloseRates: BdrStageCloseRates;
  /** Average year-one ticket each warm / hot lead is worth (starts $51,500, adjusts as deals close). */
  ticket: { value: number; wins: number };
}

/**
 * Admin-only variant of usePipelineRevenue. Same output contract, different
 * source: NewLight's BDR pipeline lives in `nl_bdr_leads` (+ the `crm_deals`
 * row a converting lead produces), never in crm_deals scoped to the internal
 * client id — that workspace is, and will stay, empty of BDR activity.
 *
 * `clientId` is only used for the revenue target (and the widget's target
 * editor), not to scope the pipeline itself.
 */
export function useBdrPipelineRevenue(
  clientId: string | null | undefined,
): UseBdrPipelineRevenueResult {
  const [loading, setLoading] = useState(true);
  const [leads, setLeads] = useState<BdrLeadRow[]>([]);
  const [deals, setDeals] = useState<BdrLinkedDealRow[]>([]);
  const [events, setEvents] = useState<BdrEventRow[]>([]);
  const [revenueTarget, setRevenueTarget] = useState<number | null>(null);
  const [seedTicket, setSeedTicket] = useState<number | null>(null);
  const [repNames, setRepNames] = useState<Record<string, string>>({});
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);

      const [leadRes, evtRes, clientRes, staffRes] = await Promise.all([
        // Fetch every lead in pages (the API caps one request at 1000 rows).
        (async () => {
          const out: any[] = [];
          for (let from = 0; ; from += 1000) {
            const { data, error } = await (supabase as any)
              .from("nl_bdr_leads")
              .select(
                "id,user_id,business_name,pipeline_stage,status,called,meeting_booked,objection_category,crm_deal_id,estimated_annual_value,created_at,updated_at,released_at",
              )
              .order("id")
              .range(from, from + 999);
            if (error || !data) break;
            out.push(...data);
            if (data.length < 1000) break;
          }
          return { data: out };
        })(),
        // Every meeting, in pages of 1,000 (one request returns at most 1,000 rows).
        (async () => {
          const out: any[] = [];
          for (let from = 0; ; from += 1000) {
            const { data, error } = await (supabase as any)
              .from("bdr_calendar_events")
              .select("id,lead_id,user_id,source,attendance,starts_at,meeting_kind")
              .not("meeting_kind", "is", null)
              .order("id")
              .range(from, from + 999);
            if (error || !data) break;
            out.push(...data);
            if (data.length < 1000) break;
          }
          return { data: out };
        })(),
        // Dec 31 2026: inside a firm account the card is handed NewLight's internal id (AdminPipeline is reused). Never
        // read NewLight's agency settings there: read the firm's own client row.
        getAccountScope()?.clientId && getAccountScope()?.firmType !== "agency"
          ? (supabase as any).from("clients").select("id,revenue_target,avg_deal_value").eq("id", getAccountScope()!.clientId).maybeSingle()
          : clientId
          ? isNewLightInternal(clientId)
            // NewLight's own target lives in admin settings, not a sub-account (Dec 2026).
            ? (supabase as any).from("agency_settings").select("revenue_target,avg_deal_value").limit(1).maybeSingle()
            : (supabase as any)
                .from("clients")
                .select("id,revenue_target,avg_deal_value")
                .eq("id", clientId)
                .maybeSingle()
          : Promise.resolve({ data: null }),
        (supabase as any)
          .from("employee_profiles")
          .select("user_id,full_name,email"),
      ]);

      if (!active) return;

      const leadRows = (leadRes?.data ?? []) as BdrLeadRow[];
      setLeads(leadRows);
      setEvents(((evtRes?.data ?? []) as BdrEventRow[]).filter(isLiveMeeting));
      setRevenueTarget(
        clientRes?.data?.revenue_target != null ? Number(clientRes.data.revenue_target) : null,
      );
      // Dec 31 2026: a firm account never borrows NewLight's $51,500 — unset is FIRM_UNSET (-1): 0 until the firm sets its own value.
      const firmScope = !!getAccountScope()?.clientId && !!getAccountScope()?.firmType && getAccountScope()?.firmType !== "agency";
      setSeedTicket(Number(clientRes?.data?.avg_deal_value) > 0 ? Number(clientRes.data.avg_deal_value) : firmScope ? -1 : null);

      const names: Record<string, string> = {};
      for (const s of staffRes?.data ?? []) {
        if (s.user_id) names[s.user_id] = s.full_name || s.email || "Team member";
      }
      setRepNames(names);

      // Only the deals BDR leads actually produced — the Onboarding Prep (2) linkage.
      const dealIds = Array.from(
        new Set(leadRows.map((l) => l.crm_deal_id).filter(Boolean) as string[]),
      );
      if (dealIds.length) {
        // Looked up 200 at a time: one request with hundreds of ids is too long and fails.
        const chunks: string[][] = [];
        for (let i = 0; i < dealIds.length; i += 200) chunks.push(dealIds.slice(i, i + 200));
        const parts = await Promise.all(chunks.map((ids) => (supabase as any)
          .from("crm_deals")
          .select(
            "id,deal_value,initial_fee,recurring_fee,pricing_model,pay_sign_status,pipeline_stage,close_prep_completed_at,plan_preview,annual_amount_first",
          )
          .in("id", ids)));
        if (active) setDeals(parts.flatMap((r: any) => r.data ?? []) as BdrLinkedDealRow[]);
      } else if (active) {
        setDeals([]);
      }

      if (active) setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [clientId, nonce]);

  const computed = useMemo(
    () => computeBdrPipelineRevenue({ leads, deals, events, revenueTarget: null /* no revenue target (Dec 17 2026) */, seedTicket }),
    [leads, deals, events, revenueTarget, seedTicket],
  );

  const model: PipelineRevenueModel | null = leads.length || !loading ? computed.model : null;

  const stageCloseRates = useMemo(
    () => computeBdrStageCloseRates(leads, deals, events),
    [leads, deals, events],
  );

  const openDeals = useMemo(
    () =>
      computed.rows
        .filter((r) => r.pipeline_stage !== "won" && r.pipeline_stage !== "lost")
        .map((r) => ({ stage: r.pipeline_stage as any, value: Number(r.deal_value) || 0 })),
    [computed.rows],
  );

  return { loading, model, openDeals, repNames, vertical: null, refresh, stageCloseRates, ticket: computed.ticket };
}
