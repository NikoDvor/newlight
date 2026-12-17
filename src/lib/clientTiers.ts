import { supabase } from "@/integrations/supabase/client";
import { NEWLIGHT_DEMO_CLIENT_IDS } from "@/lib/newlightInternal";

export interface TierClient {
  id: string;
  business_name: string;
  workspace_slug: string;
  status: string;
  payment_status: string | null;
  active_steps: number[] | null;
  created_at: string;
  /** Where the client is in the funnel, for the Prospects vault. */
  stage: "live" | "demo" | "booked" | "paid_signed" | "paid";
  /** Dec 17 2026: a firm account · Activation Meeting (4). It opens at /firm, not the old client workspace. */
  firm?: boolean;
}

/**
 * A sub-account is "live" (shown in the workspace switcher) only when the client has
 * paid AND signed on Pay & Sign (3) AND been activated on Activation Meeting (4) (steps set).
 * Everything else — mostly sub-accounts auto-created at the Discovery Meeting (1) booking — is a prospect,
 * kept in the Prospects vault on Admin → Clients. Archived clients are in the Archive vault.
 */
export async function loadClientTiers(): Promise<{ live: TierClient[]; prospects: TierClient[] }> {
  const db = supabase as any;
  const [{ data: clients }, { data: deals }] = await Promise.all([
    db.from("clients")
      .select("id, business_name, workspace_slug, status, payment_status, active_steps, created_at, firm_type, is_demo, onboarding_stage")
      .neq("status", "archived").order("business_name"),
    db.from("crm_deals").select("provisioned_client_id, pay_sign_status, paid_signed_at")
      .not("provisioned_client_id", "is", null),
  ]);
  const dealStatus = new Map<string, string>();
  const hasDeal = new Set<string>();
  for (const d of (deals || []) as any[]) {
    hasDeal.add(d.provisioned_client_id);
    if (d.paid_signed_at) { dealStatus.set(d.provisioned_client_id, "paid_signed"); continue; }
    if (!["paid", "signed", "paid_signed"].includes(d.pay_sign_status)) continue;
    const prev = dealStatus.get(d.provisioned_client_id);
    if (prev !== "paid_signed") dealStatus.set(d.provisioned_client_id, d.pay_sign_status);
  }
  const live: TierClient[] = [];
  const prospects: TierClient[] = [];
  for (const c of (clients || []) as any[]) {
    if (NEWLIGHT_DEMO_CLIENT_IDS.includes(c.id)) { live.push({ ...c, stage: "demo" }); continue; }
    const ps = dealStatus.get(c.id);
    const paidSigned = ps === "paid_signed";
    const activated = Array.isArray(c.active_steps) && c.active_steps.length > 0;
    const isFirm = !!c.firm_type && c.firm_type !== "agency";
    // A Discovery Meeting (1) prospect demo is never live, even once paid: Activation Meeting (4) must clear its sample data first.
    const prospectDemo = !!c.is_demo && c.onboarding_stage === "prospect_demo";
    // A Activation Meeting (4) firm account is live once activated (status active) and paid, or set up by hand with no deal.
    const liveFirm = isFirm && !c.is_demo && activated && c.status === "active" && (paidSigned || !hasDeal.has(c.id));
    if (liveFirm) live.push({ ...c, stage: "live", firm: true });
    else if (!prospectDemo && !isFirm && paidSigned && activated) live.push({ ...c, stage: "live" });
    else if (isFirm && !prospectDemo && !hasDeal.has(c.id)) continue; // hand-made firm not activated yet, or a sales demo firm: Firm Workspaces lists those
    else prospects.push({ ...c, ...(prospectDemo ? { firm: true } : {}), stage: paidSigned ? "paid_signed" : ps === "paid" || c.payment_status === "paid" ? "paid" : "booked" });
  }
  return { live, prospects };
}

export const PROSPECT_STAGE_LABEL: Record<TierClient["stage"], string> = {
  live: "Live",
  demo: "Demo",
  booked: "Booked · not paid",
  paid: "Paid · not signed",
  paid_signed: "Paid & signed · not activated",
};
