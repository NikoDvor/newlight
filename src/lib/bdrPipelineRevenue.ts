/**
 * BDR Pipeline Revenue — admin-only data source.
 *
 * NewLight's own pipeline does NOT live in `crm_deals`. A BDR lead
 * (`nl_bdr_leads`) never becomes a "deal" in NewLight's workspace — it becomes
 * an entirely new *client* via Onboarding Prep (2) (close-prep-submit) / Pay & Sign (3) (Pay & Sign).
 * These stay separate domains: this module simply projects `nl_bdr_leads`
 * (+ the `crm_deals` row that close-prep-submit creates for a converting lead)
 * onto the SAME Cold/Warm/Hot/Won/Lost shape the shared compute layer already
 * understands, so the widget maths is never forked.
 *
 * Linkage (verified against supabase/functions/close-prep-submit/index.ts):
 *   nl_bdr_leads.crm_deal_id  →  crm_deals.id     (written on Onboarding Prep (2) submit)
 *   close_prep_links(lead_id, deal_id)            (audit mirror of the above)
 *   crm_deals.initial_fee / recurring_fee / pricing_model / commission_rate
 *   crm_deals.pay_sign_status = 'paid_signed'     (Pay & Sign (3) completed → Won)
 */

import {
  computePipelineRevenue,
  type CanonStage,
  type DealRow,
  type MeetingRow,
  type PipelineRevenueModel,
  toCanonStage,
} from "@/lib/pipelineRevenue";

/** Months of recurring revenue counted into a converted lead's value. */
export const RECURRING_MONTHS = 12;

export interface BdrLeadRow {
  id: string;
  user_id: string | null;
  business_name: string | null;
  pipeline_stage: string | null;
  status: string | null;
  called: boolean | null;
  meeting_booked: string | null;
  objection_category: string | null;
  crm_deal_id: string | null;
  estimated_annual_value: number | string | null;
  created_at: string;
  updated_at: string | null;
  /** Set when the lead was released to the archive (Dec 2026). */
  released_at?: string | null;
}

export interface BdrLinkedDealRow {
  id: string;
  deal_value: number | string | null;
  initial_fee: number | string | null;
  recurring_fee: number | string | null;
  pricing_model: string | null;
  pay_sign_status: string | null;
  pipeline_stage: string | null;
  close_prep_completed_at: string | null;
  /** Saved Pay & Sign schedule (packages.ts buildPlan) — holds the real first-year total. */
  plan_preview?: { firstYearTotal?: number | null; annualFirst?: number | null } | null;
  annual_amount_first?: number | string | null;
}

export interface BdrEventRow {
  id: string;
  lead_id: string | null;
  user_id: string | null;
  source: string | null;
  attendance: string | null;
  starts_at: string | null;
  meeting_kind?: string | null;
}

/** Every Warm or Hot lead counts as this much pipeline, flat. Cold counts as $0. */
/**
 * Pipeline ticket (Dec 9 2026, Niko): every warm or hot lead is worth NewLight's AVERAGE year-one ticket.
 * It starts at $51,500 (blended across Growth / Command Center / Enterprise) and moves toward the real
 * average as deals close: the starting value counts as PIPELINE_SEED_WEIGHT deals, so after 5 wins it's
 * half real, after 20 mostly real. A won deal's ticket = what its plan bills in year one (bdrDealValue).
 */
export const PIPELINE_SEED_TICKET = 51500;
export const PIPELINE_SEED_WEIGHT = 5;
/** @deprecated use averageTicket(); kept for anything still importing the starting value. */
export const PIPELINE_LEAD_VALUE = PIPELINE_SEED_TICKET;

/** seed: the starting ticket. Admin Settings' average deal value replaces the $51,500 default once set (Dec 16 2026). */
// Dec 31 2026: seed FIRM_UNSET (-1) = a firm that hasn't set its own value yet — no NewLight $51,500 starting point; only real wins count.
export const FIRM_UNSET = -1;
export function averageTicket(wonTickets: number[], seed?: number | null): number {
  const real = wonTickets.filter((v) => v > 0);
  if (seed === FIRM_UNSET) return real.length ? Math.round(real.reduce((s, v) => s + v, 0) / real.length) : 0;
  const start = seed && seed > 0 ? seed : PIPELINE_SEED_TICKET;
  const sum = real.reduce((s, v) => s + v, 0);
  return Math.round((start * PIPELINE_SEED_WEIGHT + sum) / (PIPELINE_SEED_WEIGHT + real.length));
}

/**
 * A real, live meeting: a calendar event with a meeting_kind that isn't cancelled or rescheduled.
 * Dialer call-log entries (source 'dialer', no meeting_kind) are never meetings, so they never make a lead Warm.
 */
export function isLiveMeeting(e: BdrEventRow): boolean {
  return !!e.meeting_kind && e.source !== "dialer" && !["cancelled", "rescheduled"].includes(e.attendance ?? "");
}

const num = (v: unknown) => Number(v) || 0;

/**
 * Dollar value of a converting lead: the initial fee plus a fixed multiple of
 * the recurring fee. Falls back to `deal_value` when the fee columns were
 * never filled (legacy rows), so nothing silently reads as $0.
 */
export function bdrDealValue(deal: BdrLinkedDealRow | undefined | null): number {
  if (!deal) return 0;
  // Package deals: use what the plan actually bills in year one (Growth bills monthly only after the
  // 90-day guarantee, annual has its first 3 months free). Same engine as Pay & Sign.
  const planned = num(deal.plan_preview?.firstYearTotal) || num(deal.plan_preview?.annualFirst) || num(deal.annual_amount_first);
  if (planned > 0) return planned;
  const fees = num(deal.initial_fee) + num(deal.recurring_fee) * RECURRING_MONTHS;
  return fees > 0 ? fees : num(deal.deal_value);
}

/** Whether a lead's linked deal proves Pay & Sign (3) (pay + sign) completed. */
function isConverted(deal: BdrLinkedDealRow | undefined): boolean {
  if (!deal) return false;
  return (
    deal.pay_sign_status === "paid_signed" ||
    toCanonStage(deal.pipeline_stage) === "won"
  );
}

/**
 * Canonical stage for a BDR lead.
 *
 * Both BDR writers use their own vocabulary — the Dialer writes
 * new_lead/contacted/appointment_booked/closed_won/closed_lost, the forms
 * writes cold/warm/hot/won — and `toCanonStage` already maps every one of
 * those. On top of that we escalate using hard evidence: a booked meeting
 * proves Warm, a close-prep meeting or Onboarding Prep (2) artefact proves Hot, and a
 * paid+signed deal proves Won.
 */
export function bdrLeadStage(
  lead: BdrLeadRow,
  deal: BdrLinkedDealRow | undefined,
  events: BdrEventRow[],
): CanonStage {
  if (isConverted(deal)) return "won";

  const declared = toCanonStage(lead.pipeline_stage ?? lead.status);
  if (declared === "lost") return "lost";
  if (declared === "won") return "won";

  const hasClosing =
    events.some((e) => e.source === "closing_meeting") ||
    !!deal?.close_prep_completed_at;
  if (hasClosing) return "hot";

  const hasBooking = events.length > 0 || !!lead.meeting_booked;
  if (hasBooking) return declared === "hot" ? "hot" : "warm";

  // Cold = not contacted, or contacted with no meeting booked.
  return declared === "cold" || declared === "warm" || declared === "hot"
    ? declared === "cold"
      ? "cold"
      : declared
    : "cold";
}

export interface BdrComputeInput {
  leads: BdrLeadRow[];
  deals: BdrLinkedDealRow[];
  events: BdrEventRow[];
  revenueTarget: number | null;
  /** Starting average ticket (Admin Settings' average deal value); $51,500 when unset. */
  seedTicket?: number | null;
  now?: Date;
}

export interface BdrPipelineResult {
  model: PipelineRevenueModel;
  /** Synthetic deal rows, exposed so the widget can drive the slider. */
  rows: DealRow[];
  /** Value of each warm / hot lead right now, and how many real wins shaped it. */
  ticket: { value: number; wins: number };
}

/**
 * Projects BDR leads onto DealRow shape and runs the SAME compute layer used by
 * sub-account dashboards. Valuation rules:
 *  - cold leads contribute $0 — no meeting booked means no pipeline value;
 *  - won leads use the real linked deal (initial fee + 12× recurring);
 *  - every warm or hot lead = the average ticket (starts $51,500, adjusts as deals close — averageTicket()).
 */
export function computeBdrPipelineRevenue(input: BdrComputeInput): BdrPipelineResult {
  const dealById = new Map(input.deals.map((d) => [d.id, d]));
  const eventsByLead = new Map<string, BdrEventRow[]>();
  for (const e of input.events) {
    if (!e.lead_id) continue;
    const arr = eventsByLead.get(e.lead_id) ?? [];
    arr.push(e);
    eventsByLead.set(e.lead_id, arr);
  }

  const staged = input.leads
    .map((lead) => {
      const deal = lead.crm_deal_id ? dealById.get(lead.crm_deal_id) : undefined;
      const events = eventsByLead.get(lead.id) ?? [];
      return { lead, deal, stage: bdrLeadStage(lead, deal, events) };
    })
    // Archived (released) leads are out of the live pipeline unless they were won.
    // Their meetings still feed show-up rates below, so history keeps counting.
    .filter((s) => !s.lead.released_at || s.stage === "won");

  const wonTickets = staged.filter((s) => s.stage === "won").map((s) => bdrDealValue(s.deal));
  const ticketValue = averageTicket(wonTickets, input.seedTicket);

  const rows: DealRow[] = staged.map(({ lead, deal, stage }) => {
    const known = bdrDealValue(deal);
    const value =
      stage === "cold"
        ? 0
        : stage === "won"
          ? known
          : // Warm and Hot: every lead is worth the current average ticket.
            ticketValue;
    return {
      id: lead.id,
      client_id: null,
      deal_name: lead.business_name || "Untitled lead",
      deal_value: value,
      pipeline_stage: stage,
      status: stage === "won" || stage === "lost" ? "closed" : "open",
      assigned_user: lead.user_id,
      created_at: lead.created_at,
      lost_reason: stage === "lost" ? lead.objection_category || "other" : null,
      lost_at: stage === "lost" ? lead.updated_at || lead.created_at : null,
      close_date: stage === "won" ? lead.updated_at || lead.created_at : null,
    };
  });

  /**
   * Show-up rates come from the BDR's own calendar, not `sales_meetings`:
   * a `closing_meeting` event is the Onboarding Prep (2) (second/final) meeting, anything
   * else booked against a lead is the Discovery Meeting (1) discovery meeting.
   */
  const meetings: MeetingRow[] = input.events
    .filter((e) => !!e.lead_id)
    .map((e) => ({
      id: e.id,
      meeting_type: e.source === "closing_meeting" ? "second" : "first",
      attended:
        e.attendance === "attended"
          ? true
          : e.attendance === "no_show" || e.attendance === "cancelled"
            ? false
            : null,
      start_time: e.starts_at,
      assigned_salesman_user_id: e.user_id,
      deal_id: e.lead_id,
    }));

  const model = computePipelineRevenue({
    deals: rows,
    meetings,
    revenueTarget: input.revenueTarget,
    now: input.now,
  });

  return { model, rows, ticket: { value: ticketValue, wins: wonTickets.filter((v) => v > 0).length } };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Multi-stage, reschedule-stratified close rates (BDR only).
 *
 * A "reschedule" is inferred from the calendar: a lead with N events of a given
 * meeting kind was rescheduled N-1 times for that kind. Discovery-kind = every
 * event whose `source` is NOT "closing_meeting" · Discovery Meeting (1); closing_meeting-kind
 * = the Onboarding Prep (2) close-prep call.
 *
 * NOTE — no reschedule tier exists for the final stage. Pay & Sign (3) (onboarding)
 * currently has NO reschedule mechanism at all: `schedule_onboarding` in
 * supabase/functions/pay-sign-context hard-blocks a second scheduling call once
 * `onboarding_meeting_id` is set on the deal, so a lead can never accumulate
 * more than one onboarding event. `finalClose` is therefore a flat overall rate
 * (first booked meeting → won), not reschedule-stratified, until a reschedule
 * flow is built for Pay & Sign (3) separately.
 * ──────────────────────────────────────────────────────────────────────────── */

/** Sample size below which the UI should mark a rate as low confidence. */
export const LOW_CONFIDENCE_N = 5;

export type RescheduleTier = "0" | "1" | "2" | "3+";
export const RESCHEDULE_TIERS: RescheduleTier[] = ["0", "1", "2", "3+"];
export const RESCHEDULE_TIER_LABEL: Record<RescheduleTier, string> = {
  "0": "Booked on time",
  "1": "After 1 reschedule",
  "2": "After 2 reschedules",
  "3+": "After 3+ reschedules",
};

export interface CloseRate {
  /** 0-1. Zero when there is no sample. */
  rate: number;
  /** Denominator — how many leads this rate was computed from. */
  n: number;
  /** Numerator, kept for tooltips/debugging. */
  hits: number;
  lowConfidence: boolean;
}

export interface StageCloseRate extends CloseRate {
  byReschedule: Array<{ tier: RescheduleTier; label: string } & CloseRate>;
}

export interface BdrStageCloseRates {
  firstMeeting: StageCloseRate;
  secondMeeting: StageCloseRate;
  /** Main close rate: first booked meeting → won (decided leads). Not reschedule-stratified — see note above. */
  finalClose: CloseRate;
}

const rateOf = (hits: number, n: number): CloseRate => ({
  rate: n > 0 ? hits / n : 0,
  n,
  hits,
  lowConfidence: n > 0 && n < LOW_CONFIDENCE_N,
});

const tierOf = (eventCount: number): RescheduleTier => {
  const t = Math.max(0, eventCount - 1);
  return t >= 3 ? "3+" : (String(t) as RescheduleTier);
};

/**
 * Stage-by-stage close rates for NewLight's BDR pipeline, stratified by how
 * many times each meeting was rescheduled.
 */
export function computeBdrStageCloseRates(
  leads: BdrLeadRow[],
  deals: BdrLinkedDealRow[],
  events: BdrEventRow[],
): BdrStageCloseRates {
  const dealById = new Map(deals.map((d) => [d.id, d]));
  const eventsByLead = new Map<string, BdrEventRow[]>();
  for (const e of events) {
    if (!e.lead_id) continue;
    const arr = eventsByLead.get(e.lead_id) ?? [];
    arr.push(e);
    eventsByLead.set(e.lead_id, arr);
  }

  const rows = leads.map((lead) => {
    const leadEvents = eventsByLead.get(lead.id) ?? [];
    const deal = lead.crm_deal_id ? dealById.get(lead.crm_deal_id) : undefined;
    const closing = leadEvents.filter((e) => e.source === "closing_meeting");
    const discovery = leadEvents.filter((e) => e.source !== "closing_meeting");
    const stage = bdrLeadStage(lead, deal, leadEvents);
    return {
      stage,
      nonCold: stage !== "cold",
      booked: discovery.length > 0 || stage === "warm" || stage === "hot" || stage === "won",
      won: stage === "won",
      discoveryTier: tierOf(discovery.length),
      closingTier: tierOf(closing.length),
      hasClosingEvent: closing.length > 0,
    };
  });

  const tierBreakdown = (
    pool: typeof rows,
    tierKey: (r: (typeof rows)[number]) => RescheduleTier,
    hit: (r: (typeof rows)[number]) => boolean,
  ) =>
    RESCHEDULE_TIERS.map((tier) => {
      const inTier = pool.filter((r) => tierKey(r) === tier);
      return {
        tier,
        label: RESCHEDULE_TIER_LABEL[tier],
        ...rateOf(inTier.filter(hit).length, inTier.length),
      };
    });

  // Stage 1 — did a booked discovery call lead to real progress?
  const firstPool = rows;
  const firstMeeting: StageCloseRate = {
    ...rateOf(firstPool.filter((r) => r.nonCold).length, firstPool.length),
    byReschedule: tierBreakdown(firstPool, (r) => r.discoveryTier, (r) => r.nonCold),
  };

  // Stage 2 — of the leads that reached a close-prep call, how many won?
  const secondPool = rows.filter((r) => r.hasClosingEvent);
  const secondMeeting: StageCloseRate = {
    ...rateOf(secondPool.filter((r) => r.won).length, secondPool.length),
    byReschedule: tierBreakdown(secondPool, (r) => r.closingTier, (r) => r.won),
  };

  // Final = THE main close rate: first booked meeting · Discovery Meeting (1) → won client.
  // Decided leads only (won ÷ won + lost); leads still in progress don't count yet.
  const finalPool = rows.filter((r) => r.booked && (r.stage === "won" || r.stage === "lost"));
  const finalClose = rateOf(finalPool.filter((r) => r.won).length, finalPool.length);

  return { firstMeeting, secondMeeting, finalClose };
}
