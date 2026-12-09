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
}

/**
 * A sub-account is "live" (shown in the workspace switcher) only when the client has
 * paid AND signed on Pay & Sign (Form 3) AND been activated on Form 4 (steps set).
 * Everything else — mostly sub-accounts auto-created at the Form 1 booking — is a prospect,
 * kept in the Prospects vault on Admin → Clients. Archived clients are in the Archive vault.
 */
export async function loadClientTiers(): Promise<{ live: TierClient[]; prospects: TierClient[] }> {
  const db = supabase as any;
  const [{ data: clients }, { data: deals }] = await Promise.all([
    db.from("clients")
      .select("id, business_name, workspace_slug, status, payment_status, active_steps, created_at")
      .neq("status", "archived").order("business_name"),
    db.from("crm_deals").select("provisioned_client_id, pay_sign_status")
      .not("provisioned_client_id", "is", null).in("pay_sign_status", ["paid", "signed", "paid_signed"]),
  ]);
  const dealStatus = new Map<string, string>();
  for (const d of (deals || []) as any[]) {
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
    if (paidSigned && activated) live.push({ ...c, stage: "live" });
    else prospects.push({ ...c, stage: paidSigned ? "paid_signed" : ps === "paid" || c.payment_status === "paid" ? "paid" : "booked" });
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
