// Dec 26 2026 (Niko · cold calling): what a firm Dialer outcome does besides being logged. Rules in firmCold.ts (tested).
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { nextStep } from "@/lib/firmCold";

const db = supabase as any;
const digits = (p: unknown) => String(p || "").replace(/\D/g, "").slice(-10);

/** Saves the lead's next try / rest / consent and returns the new intake (or null when nothing changed). */
export async function afterFirmOutcome(lead: Record<string, any> & { id: string }, outcome: string, tries: number): Promise<Record<string, any> | null> {
  const scope = getAccountScope();
  if (!scope?.clientId) return null;
  const intake = { ...(lead.intake || {}) };
  const business = intake.kind === "business";
  const step = nextStep(outcome, tries, business);
  const patch: Record<string, any> = { tries };
  if (step.next_try_at) { patch.next_try_at = step.next_try_at; patch.rest_until = null; }
  else if (step.rest_until) { patch.rest_until = step.rest_until; patch.next_try_at = null; }
  else if (step.label === "" ) { patch.next_try_at = null; }
  if (outcome === "OK to Text") patch.text_consent = { at: new Date().toISOString(), how: "said yes on a call" };
  if (outcome === "Asked Not to Be Called") {
    const { data: { user } } = await supabase.auth.getUser();
    const phones = [lead.phone, lead.owner_direct_phone, lead.front_desk_phone].map(digits).filter((p) => p.length === 10);
    for (const p of [...new Set(phones)]) await db.from("firm_dnc").insert({ client_id: scope.clientId, phone_normalized: p, reason: "Asked not to be called (on a call)", added_by: user?.id }).then(() => {}, () => {});
    patch.opted_out_at = new Date().toISOString();
    patch.next_try_at = null;
  }
  const next = { ...intake, ...patch };
  const { error } = await db.from("firm_nl_bdr_leads").update({ intake: next }).eq("id", lead.id);
  return error ? null : next;
}
