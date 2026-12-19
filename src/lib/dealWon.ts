/**
 * When is a deal won? (Dec 18 2026, Niko)
 *  - Paid + signed (crm_deals.paid_signed_at, or pay_sign_status "paid_signed"), or
 *  - Won with no charge: pay_sign_status "no_charge" — Pay & Sign (3) skipped as "No charge", Payment and Agreement both
 *    switched off on Onboarding Prep (2), or Activation Meeting (4) done without a payment. Win time = close_date (or updated_at).
 * A no-charge win counts as a win in close rates and conversion, $0 revenue (nothing is paid, so every paid_signed_at-based
 * money figure stays 0), and no salesman commission (those come from payments). If they pay later, paid_signed_at is set
 * and revenue counts from then. Filling in Activation Meeting (4) always makes the firm a Won, live client.
 */
import { supabase } from "@/integrations/supabase/client";

export const NO_CHARGE = "no_charge";
export interface WonDealFields { paid_signed_at?: string | null; pay_sign_status?: string | null; close_date?: string | null; updated_at?: string | null }

export function dealWonAt(d?: WonDealFields | null): string | null {
  if (!d) return null;
  if (d.paid_signed_at) return d.paid_signed_at;
  if (d.pay_sign_status === "paid_signed") return d.updated_at || null;
  if (d.pay_sign_status === NO_CHARGE) return d.close_date ? `${d.close_date}T20:00:00.000Z` : d.updated_at || null;
  return null;
}
export const isNoCharge = (d?: WonDealFields | null) => !!d && d.pay_sign_status === NO_CHARGE && !d.paid_signed_at;

/** Columns a caller must select for dealWonAt. */
export const WON_COLS = "paid_signed_at,pay_sign_status,close_date,updated_at";

const pacificToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

/**
 * Marks a lead's deal Won with no charge (idempotent; never touches a deal that's already paid).
 * Lead → won; deal → status won, closed_won, close_date today, pay_sign_status no_charge.
 */
export async function markWonNoCharge(opts: { dealId?: string | null; leadId?: string | null }): Promise<{ ok: boolean; error?: string }> {
  const db = supabase as any;
  let dealId = opts.dealId || null;
  if (!dealId && opts.leadId) {
    const { data } = await db.from("nl_bdr_leads").select("crm_deal_id").eq("id", opts.leadId).maybeSingle();
    dealId = data?.crm_deal_id || null;
  }
  if (dealId) {
    const { data: d } = await db.from("crm_deals").select("id, paid_signed_at, pay_sign_status").eq("id", dealId).maybeSingle();
    if (d && !d.paid_signed_at && d.pay_sign_status !== "paid_signed") {
      const { error } = await db.from("crm_deals").update({ pay_sign_status: NO_CHARGE, status: "won", pipeline_stage: "closed_won", close_date: pacificToday() }).eq("id", dealId);
      if (error) return { ok: false, error: error.message };
    }
    const { error: le } = await db.from("nl_bdr_leads").update({ pipeline_stage: "won" }).eq("crm_deal_id", dealId);
    if (le) return { ok: false, error: le.message };
  } else if (opts.leadId) {
    const { error } = await db.from("nl_bdr_leads").update({ pipeline_stage: "won" }).eq("id", opts.leadId);
    if (error) return { ok: false, error: error.message };
  }
  return { ok: true };
}

/** Reverses a no-charge win (undo of a Pay & Sign skip). Paid deals and activated firms are left alone. */
export async function undoWonNoCharge(opts: { dealId?: string | null; leadId?: string | null }): Promise<{ ok: boolean; error?: string }> {
  const db = supabase as any;
  if (!opts.dealId) return { ok: true };
  const { data: d } = await db.from("crm_deals").select("pay_sign_status, paid_signed_at, fully_activated_at").eq("id", opts.dealId).maybeSingle();
  if (!d || d.pay_sign_status !== NO_CHARGE || d.paid_signed_at || d.fully_activated_at) return { ok: true };
  const { error } = await db.from("crm_deals").update({ pay_sign_status: "pending", status: "open", pipeline_stage: "proposal_sent", close_date: null }).eq("id", opts.dealId);
  if (error) return { ok: false, error: error.message };
  if (opts.leadId) await db.from("nl_bdr_leads").update({ pipeline_stage: "hot" }).eq("id", opts.leadId);
  return { ok: true };
}
