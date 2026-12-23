// The tailored sale (Dec 23 2026, Niko · Phase 3): the firm's own pipeline step and the records each firm type must
// keep before a sale is won (Form CRS, Reg BI, Scope of Appointment…). Rules in src/lib/firmCloseSteps.ts; the
// database refuses "won" on a real firm until they're all ticked (private.firm_close_missing, migration 0092).
import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { closeMissing, closeSteps, firmCoreStage, stepForCore, tickStep, type CloseRecord, type Product } from "@/lib/firmCloseSteps";
import { defaultTemplate } from "@/lib/firmWorkspace";

const db = supabase as any;

export default function FirmCloseChecklist({ leadId, pipelineStage, onDone }: { leadId: string; pipelineStage?: string | null; onDone?: () => void }) {
  const scope = getAccountScope();
  const firmType = scope?.firmType || null;
  const [open, setOpen] = useState(false);
  const [stages, setStages] = useState<string[]>([]);
  const [row, setRow] = useState<{ firm_step: string | null; close_record: CloseRecord; close_product: Product } | null>(null);
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const [{ data: t }, { data: l }, { data: u }] = await Promise.all([
        db.from("firm_templates").select("content").eq("kind", "pipeline_stages").maybeSingle(),
        db.from("nl_bdr_leads").select("firm_step, close_record, close_product").eq("id", leadId).maybeSingle(),
        supabase.auth.getUser(),
      ]);
      const list = Array.isArray(t?.content) && t.content.length ? (t.content as string[]) : defaultTemplate(firmType, "pipeline_stages");
      setStages(list);
      setRow({ firm_step: l?.firm_step || stepForCore(firmType, list, pipelineStage), close_record: l?.close_record || {}, close_product: (l?.close_product || null) as Product });
      setUid(u.user?.id || null);
    })().catch(() => {});
  }, [open, leadId, firmType, pipelineStage]);

  const steps = useMemo(() => (row ? closeSteps(firmType, row.close_product) : []), [row, firmType]);
  const missing = row ? closeMissing(firmType, row.close_record, row.close_product) : [];
  const save = async (patch: Record<string, unknown>) => {
    const { error } = await db.from("nl_bdr_leads").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", leadId);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return false; }
    return true;
  };
  const setStep = async (step: string) => {
    const core = firmCoreStage(firmType, stages, step);
    // Won only through Mark won, which checks the records first.
    const patch: Record<string, unknown> = { firm_step: step };
    if (core !== "won") patch.pipeline_stage = core;
    if (await save(patch)) { setRow((r) => r && { ...r, firm_step: step }); onDone?.(); if (core === "won") toast({ title: "Step saved", description: "Use Mark won once every record is ticked." }); }
  };
  const tick = async (k: string, on: boolean) => {
    if (!row) return;
    const rec = tickStep(row.close_record, k, on, uid);
    if (await save({ close_record: rec })) setRow({ ...row, close_record: rec });
  };
  const setProduct = async (p: Product) => {
    if (!row) return;
    if (await save({ close_product: p })) setRow({ ...row, close_product: p });
  };
  if (!scope || !["ria", "advisor", "hybrid", "insurance"].includes(String(firmType))) return null;

  return (
    <>
      <Button size="sm" variant="outline" className="text-xs h-7 border-white/15 bg-transparent text-white/80" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        <ClipboardCheck className="h-3.5 w-3.5 mr-1" /> Step & records
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg" onClick={(e) => e.stopPropagation()}>
          <DialogHeader><DialogTitle>Pipeline step and close records</DialogTitle></DialogHeader>
          {!row ? <p className="text-sm text-muted-foreground">Loading…</p> : (
            <div className="space-y-4 text-sm">
              <label className="block text-xs text-muted-foreground">Your step
                <select className="mt-1 w-full rounded-md border bg-transparent px-2 py-1.5 text-sm" value={row.firm_step || ""} onChange={(e) => setStep(e.target.value)}>
                  {stages.map((s) => <option key={s} value={s}>{s} · {firmCoreStage(firmType, stages, s)}</option>)}
                </select>
              </label>
              {(firmType === "insurance" || firmType === "hybrid" || firmType === "advisor") && (
                <label className="block text-xs text-muted-foreground">Product
                  <select className="mt-1 w-full rounded-md border bg-transparent px-2 py-1.5 text-sm" value={row.close_product || ""} onChange={(e) => setProduct((e.target.value || null) as Product)}>
                    <option value="">Other</option>
                    {firmType !== "advisor" && <option value="medicare">Medicare</option>}
                    <option value="annuity">Annuity</option>
                  </select>
                </label>
              )}
              <div>
                <p className="text-xs font-semibold">Records needed before won {missing.length ? <span className="text-amber-500">· {missing.length} to go</span> : <span className="text-emerald-500">· all done</span>}</p>
                <ul className="mt-2 space-y-2">
                  {steps.map((s) => {
                    const done = row.close_record[s.k];
                    return (
                      <li key={s.k} className="flex gap-2">
                        <input type="checkbox" className="mt-1" checked={!!done?.at} onChange={(e) => tick(s.k, e.target.checked)} />
                        <div><p className="font-medium">{s.l}</p><p className="text-[11px] text-muted-foreground">{s.hint}{done?.at ? ` · ticked ${new Date(done.at).toLocaleDateString()}` : ""}</p></div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
