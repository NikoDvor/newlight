// Firm accounts (Dec 16 2026): what "moved forward" and "won" mean for a firm's salesperson. NewLight's own path
// goes to Onboarding Prep (2) and Pay & Sign (3) for NewLight's packages and Stripe; a firm has neither.
// Discovery moved forward → the lead becomes a prospect deal in the firm's pipeline (hot), next step a closing meeting.
// Closing won → the deal is won, the lead is won, and the person becomes one of the firm's households/clients.
// All writes go through the firm scope (firm_ tables, the firm's client_id). Pure helpers tested in src/test/firmClose.test.ts.
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { closeMissing, type Product } from "@/lib/firmCloseSteps";

const db = supabase as any;

export interface CloseLead { id: string; business_name: string | null; owner_name?: string | null; crm_deal_id?: string | null; estimated_annual_value?: number | null; phone?: string | null; email?: string | null; city?: string | null; state?: string | null; user_id?: string | null }

export const dealNameFor = (l: Pick<CloseLead, "business_name" | "owner_name">) => (l.business_name || l.owner_name || "New prospect").trim();
/** A person (no firm name, or "The … Family") is a household; a business is a business. */
export const householdKindFor = (l: Pick<CloseLead, "business_name" | "owner_name">, firmType?: string | null, lane?: string | null) =>
  // Dec 30 2026 (Niko): a recruiter's won candidate is a candidate (kind 'individual'), a won hiring firm a business.
  firmType === "recruiter" ? (lane === "candidate" ? "individual" : "business")
  : !l.business_name || /famil|household|^the\s/i.test(l.business_name) ? "household" : "business";

async function ensureDeal(lead: CloseLead, userId: string, stage: string): Promise<string> {
  if (lead.crm_deal_id) {
    const { error } = await db.from("crm_deals").update({ pipeline_stage: stage, updated_at: new Date().toISOString() }).eq("id", lead.crm_deal_id);
    if (error) throw new Error(error.message);
    return lead.crm_deal_id;
  }
  const { data, error } = await db.from("crm_deals").insert({
    deal_name: dealNameFor(lead), pipeline_stage: stage, status: "open", assigned_user: userId,
    deal_value: Number(lead.estimated_annual_value) || 0, lead_source: "Dialer",
  }).select("id").single();
  if (error) throw new Error(error.message);
  const { error: le } = await db.from("nl_bdr_leads").update({ crm_deal_id: data.id }).eq("id", lead.id);
  if (le) throw new Error(le.message);
  return data.id;
}

/** Discovery went well: the lead is a hot prospect with a deal; book the closing meeting next. */
export async function firmMovedForward(lead: CloseLead, userId: string) {
  await ensureDeal(lead, userId, "proposal_sent");
  const { error } = await db.from("nl_bdr_leads").update({ pipeline_stage: "hot", status: "Moved forward", updated_at: new Date().toISOString() }).eq("id", lead.id);
  if (error) throw new Error(error.message);
}

/** Closing won: deal won, lead won, and they're added to the firm's households/clients. */
export async function firmWon(lead: CloseLead, userId: string) {
  // Dec 23 2026 (Phase 3): a financial firm's sale needs its close records first (Form CRS, Reg BI, SOA…).
  const scope = getAccountScope();
  const { data: rec } = await db.from("nl_bdr_leads").select("close_record, close_product, signal_lane, search_id").eq("id", lead.id).maybeSingle();
  // Recruiters: a candidate needs no fee agreement or payment (same rule as private.firm_close_guard).
  const product = (scope?.firmType === "recruiter" && rec?.signal_lane === "candidate" ? "candidate" : rec?.close_product || null) as Product;
  const missing = closeMissing(scope?.firmType, rec?.close_record, product);
  if (missing.length && !scope?.readOnly) throw new Error(`Tick these in Step & records first: ${missing.map((m) => m.l).join(", ")}`);
  const now = new Date().toISOString();
  const dealId = await ensureDeal(lead, userId, "closed_won");
  const { error: de } = await db.from("crm_deals").update({ status: "won", close_date: now.slice(0, 10), closer_user_id: userId, updated_at: now }).eq("id", dealId);
  if (de) throw new Error(de.message);
  const { error: le } = await db.from("nl_bdr_leads").update({ pipeline_stage: "won", status: "Won", updated_at: now }).eq("id", lead.id);
  if (le) throw new Error(le.message);
  // A candidate is filed under their own name, not their current firm.
  const name = scope?.firmType === "recruiter" && rec?.signal_lane === "candidate" ? (lead.owner_name || lead.business_name || "New candidate").trim() : dealNameFor(lead);
  const { data: have } = await db.from("firm_households").select("id").eq("name", name).limit(1);
  let householdId: string | null = have?.[0]?.id || null;
  if (!have?.length) {
    const { data: made, error: he } = await db.from("firm_households").insert({
      name, kind: householdKindFor(lead, scope?.firmType, rec?.signal_lane), status: "client", primary_phone: lead.phone || null, primary_email: lead.email || null,
      city: lead.city || null, state: lead.state || null, advisor_user_id: userId, created_by: userId, source: "Dialer",
      value_amount: Number(lead.estimated_annual_value) || null,
    }).select("id").single();
    if (he) throw new Error(he.message);
    householdId = made?.id || null;
  }
  // Dec 31 2026 (Niko): a placed candidate from a search carries the role and hiring firm onto a placement, so the
  // fee ties to that firm. Fee basis, fee and guarantee end are filled in on the Placements page (never guessed).
  if (scope?.firmType === "recruiter" && rec?.signal_lane === "candidate" && rec?.search_id && householdId) await placementFromSearch(householdId, rec.search_id, now.slice(0, 10));
}

/** The placement row for a placed candidate's search (null when the search is gone). Pure; tested in src/test/firmClose.test.ts. */
export function placementRow(householdId: string, search: { title?: string | null; hiring_firm?: string | null } | null, today: string) {
  if (!search?.title) return null;
  const firm = search.hiring_firm && search.hiring_firm !== "Talent pool (no client yet)" ? search.hiring_firm : null;
  return { household_id: householdId, kind: "placement", label: search.title, provider: firm, opened_at: today, status: "guarantee",
    notes: "Added when the candidate was marked placed. Fill in the fee basis, fee and guarantee end." };
}

async function placementFromSearch(householdId: string, searchId: string, today: string) {
  const { data: search } = await db.from("firm_searches").select("title, hiring_firm").eq("id", searchId).maybeSingle();
  const row = placementRow(householdId, search, today);
  if (!row) return;
  const { data: dup } = await db.from("firm_holdings").select("id").eq("household_id", householdId).eq("kind", "placement").eq("label", row.label).limit(1);
  if (dup?.length) return;
  const { error } = await db.from("firm_holdings").insert(row);
  if (error) throw new Error(error.message);
}
