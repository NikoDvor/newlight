// Firm accounts: the buttons that replace NewLight's Onboarding Prep (2) and Pay & Sign (3) on a lead.
// A firm has no NewLight packages or Stripe checkout, so "moved forward" and "won" move the firm's own pipeline
// (src/lib/firmClose.ts): moved forward → hot prospect deal; won → deal won + added to the firm's households/clients.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { firmMovedForward, firmWon, type CloseLead } from "@/lib/firmClose";
import FirmCloseChecklist from "@/components/employee/FirmCloseChecklist";
import FirmFillForm from "@/components/employee/FirmFillForm";

export async function runFirmStep(step: "forward" | "won", lead: CloseLead) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in again");
  if (step === "forward") { await firmMovedForward(lead, user.id); toast({ title: "Moved forward: book the closing meeting" }); }
  else { await firmWon(lead, user.id); toast({ title: "Won: added to your clients" }); }
}

export default function FirmLeadSteps({ lead, onDone }: { lead: CloseLead & { pipeline_stage?: string | null; status?: string | null }; onDone?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const won = lead.pipeline_stage === "won" || /won/i.test(lead.status || "");
  if (won) return null;
  const go = (step: "forward" | "won") => async (e: React.MouseEvent) => {
    e.stopPropagation();
    setBusy(step);
    try { await runFirmStep(step, lead); onDone?.(); }
    catch (err: any) { toast({ title: "Couldn't save", description: err?.message || "Try again.", variant: "destructive" }); }
    finally { setBusy(null); }
  };
  return (
    <>
      <FirmCloseChecklist leadId={lead.id} pipelineStage={lead.pipeline_stage} onDone={onDone} />
      <FirmFillForm leadId={lead.id} name={lead.owner_name || lead.business_name} email={lead.email} phone={lead.phone} />
      {!lead.crm_deal_id && (
        <Button size="sm" className="text-xs h-7 bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]" disabled={!!busy} onClick={go("forward")}>
          {busy === "forward" ? "Saving…" : "Moved forward"}
        </Button>
      )}
      <Button size="sm" variant="outline" className="text-xs h-7 border-[hsl(150,70%,50%)]/40 text-[hsl(150,70%,60%)] hover:bg-[hsl(150,70%,50%)]/10" disabled={!!busy} onClick={go("won")}>
        {busy === "won" ? "Saving…" : "Mark won"}
      </Button>
    </>
  );
}
