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
import { CANDIDATE_STEPS, candidateCore, candidateGate, candidateStepOf } from "@/lib/recruiterLists";
import { RecruiterPaperwork } from "@/components/firm/RecruiterPaperwork";
import { FeeAgreementPanel } from "@/components/firm/FeeAgreementPanel";
import { consentNeed, consentScript, mayRecord, type ConsentMark } from "@/lib/recordingConsent";

const db = supabase as any;

export default function FirmCloseChecklist({ leadId, pipelineStage, onDone }: { leadId: string; pipelineStage?: string | null; onDone?: () => void }) {
  const scope = getAccountScope();
  const firmType = scope?.firmType || null;
  const [open, setOpen] = useState(false);
  const [stages, setStages] = useState<string[]>([]);
  // Dec 30 2026 (Niko): a recruiter's candidate uses the candidate steps (src/lib/recruiterLists.ts), not the firm's.
  const [cand, setCand] = useState(false);
  const [row, setRow] = useState<{ firm_step: string | null; close_record: CloseRecord; close_product: Product; state?: string | null } | null>(null);
  const [who, setWho] = useState<{ name: string | null; email: string | null } | null>(null);
  // Recording consent (Dec 23 2026): asked at the start of the next meeting, kept on that meeting.
  const [meet, setMeet] = useState<{ id: string; starts_at: string; metadata: Record<string, unknown> | null } | null>(null);
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const [{ data: t }, { data: l }, { data: u }] = await Promise.all([
        db.from("firm_templates").select("content").eq("kind", "pipeline_stages").maybeSingle(),
        db.from("nl_bdr_leads").select("firm_step, close_record, close_product, state, signal_lane, owner_name, email").eq("id", leadId).maybeSingle(),
        supabase.auth.getUser(),
      ]);
      const { data: m } = await db.from("bdr_calendar_events").select("id, starts_at, metadata").eq("lead_id", leadId)
        .gte("starts_at", new Date(Date.now() - 3 * 3600000).toISOString()).not("attendance", "in", "(cancelled,rescheduled)").order("starts_at").limit(1);
      setMeet(m?.[0] || null);
      const isCand = firmType === "recruiter" && l?.signal_lane === "candidate";
      const list = isCand ? [...CANDIDATE_STEPS] : Array.isArray(t?.content) && t.content.length ? (t.content as string[]) : defaultTemplate(firmType, "pipeline_stages");
      setCand(isCand);
      setStages(list);
      setRow({ firm_step: isCand ? candidateStepOf({ firm_step: l?.firm_step, pipeline_stage: pipelineStage }) : l?.firm_step || stepForCore(firmType, list, pipelineStage), close_record: l?.close_record || {}, close_product: (firmType === "recruiter" && l?.signal_lane === "candidate" ? "candidate" : l?.close_product || null) as Product, state: l?.state || null });
      setUid(u.user?.id || null);
      setWho({ name: l?.owner_name || null, email: l?.email || null });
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
    const block = cand ? candidateGate(row?.firm_step, step) : null;
    if (block) { toast({ title: "Not yet", description: block, variant: "destructive" }); return; }
    const core = cand ? candidateCore(step) : firmCoreStage(firmType, stages, step);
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
  // Dec 30 2026 (Niko): attach the signed fee agreement / wire confirmation; it's kept in the firm's Documents (Vault)
  // and the record is ticked with the file's name.
  const attach = async (k: string, f: File) => {
    if (!row || !scope) return;
    const path = `${scope.clientId}/leads/${leadId}/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
    const up = await db.storage.from("firm-vault").upload(path, f);
    if (up.error) { toast({ title: "Couldn't upload", description: up.error.message, variant: "destructive" }); return; }
    const { error } = await db.from("firm_vault_items").insert({ title: f.name, category: k === "agreement_signed" ? "agreement" : "statement", storage_path: path, mime_type: f.type || null, size_bytes: f.size, uploaded_by: uid });
    if (error) { toast({ title: "Couldn't save the file", description: error.message, variant: "destructive" }); return; }
    const rec = tickStep(row.close_record, k, true, uid, new Date().toISOString(), `File: ${f.name}`);
    if (await save({ close_record: rec })) { setRow({ ...row, close_record: rec }); toast({ title: "Attached and ticked", description: `${f.name} is in Documents.` }); }
  };
  const setProduct = async (p: Product) => {
    if (!row) return;
    if (await save({ close_product: p })) setRow({ ...row, close_product: p });
  };
  const markConsent = async (answer: "yes" | "no") => {
    if (!meet) return;
    const mark: ConsentMark = { at: new Date().toISOString(), by: uid, how: "verbal", answer };
    const metadata = { ...(meet.metadata || {}), recording_consent: mark };
    const { error } = await db.from("bdr_calendar_events").update({ metadata }).eq("id", meet.id);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    setMeet({ ...meet, metadata });
    toast({ title: answer === "yes" ? "Consent saved: you can record" : "Saved: don't record this meeting" });
  };
  if (!scope || !["ria", "advisor", "hybrid", "insurance", "recruiter"].includes(String(firmType))) return null;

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
                  {stages.map((s) => <option key={s} value={s}>{s} · {cand ? candidateCore(s) : firmCoreStage(firmType, stages, s)}</option>)}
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
              {(() => {
                const need = consentNeed(row.state, null, row.close_product === "medicare");
                const mark = (meet?.metadata as any)?.recording_consent as ConsentMark | undefined;
                return (
                  <div className="rounded-md border p-3">
                    <p className="text-xs font-semibold">Recording consent {need === "all_party" ? "· everyone must agree here" : need === "unknown" ? "· state unknown, ask everyone" : "· one-party state, still ask"}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">Read before recording: “{consentScript(scope.name, row.close_product === "medicare")}”</p>
                    {meet ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                        <span>Next meeting {new Date(meet.starts_at).toLocaleString()}:</span>
                        <Button size="sm" variant="outline" className="h-6 text-[11px]" onClick={() => markConsent("yes")}>They said yes</Button>
                        <Button size="sm" variant="outline" className="h-6 text-[11px]" onClick={() => markConsent("no")}>They said no</Button>
                        <span className={mayRecord(need, mark) ? "text-emerald-500" : "text-amber-500"}>{mark ? `${mark.answer === "yes" ? "Agreed" : "Declined"} ${new Date(mark.at).toLocaleTimeString()}` : ""} · {mayRecord(need, mark) ? "OK to record" : "Don't record yet"}</span>
                      </div>
                    ) : <p className="mt-2 text-[11px] text-muted-foreground">No upcoming meeting with this lead.</p>}
                  </div>
                );
              })()}
              {firmType === "recruiter" && !cand && (
                <FeeAgreementPanel leadId={leadId} lead={who} dark={false} />
              )}
              {firmType === "recruiter" && steps.length > 0 && (
                <div>
                  <p className="text-xs font-semibold">Your paperwork templates</p>
                  <div className="mt-2"><RecruiterPaperwork clientId={scope.clientId} dark={false} /></div>
                </div>
              )}
              <div>
                <p className="text-xs font-semibold">Records needed before won {missing.length ? <span className="text-amber-500">· {missing.length} to go</span> : <span className="text-emerald-500">· all done</span>}</p>
                <ul className="mt-2 space-y-2">
                  {steps.map((s) => {
                    const done = row.close_record[s.k];
                    return (
                      <li key={s.k} className="flex gap-2">
                        <input type="checkbox" className="mt-1" checked={!!done?.at} onChange={(e) => tick(s.k, e.target.checked)} />
                        <div className="flex-1"><p className="font-medium">{s.l}</p><p className="text-[11px] text-muted-foreground">{s.hint}{done?.at ? ` · ticked ${new Date(done.at).toLocaleDateString()}` : ""}{done?.note ? ` · ${done.note}` : ""}</p></div>
                        {firmType === "recruiter" && (
                          <label className="shrink-0 cursor-pointer rounded-md border px-2 py-1 text-[11px]">Attach
                            <input type="file" className="hidden" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" onChange={(e) => { const f = e.target.files?.[0]; if (f) attach(s.k, f); e.currentTarget.value = ""; }} />
                          </label>
                        )}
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
