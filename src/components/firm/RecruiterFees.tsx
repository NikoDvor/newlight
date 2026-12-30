// Dec 29 2026 (Niko): "how much he charges", editable in his own app. Drives the Dialer's Est. fee
// (src/lib/recruiterDialer.ts estFee). Saved by firm_set_fees (owner/managers and NewLight staff only).
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { DEFAULT_FEES, type FeeTerms, type FeeEstimate, type UrgencyPart } from "@/lib/recruiterDialer";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

export function RecruiterFeesDialog({ open, onClose, initial, onSaved, clientId }: { open: boolean; onClose: () => void; initial: FeeTerms | null; onSaved: (f: FeeTerms) => void; clientId?: string | null }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const f = { ...DEFAULT_FEES, ...(initial || {}) };
    setV({ t12_pct: f.t12_pct != null ? String(f.t12_pct) : "", revenue_pct: f.revenue_pct != null ? String(f.revenue_pct) : "", salary_pct: f.salary_pct != null ? String(f.salary_pct) : "", min_fee: f.min_fee != null ? String(f.min_fee) : "" });
  }, [open, initial]);
  const save = async () => {
    const cid = clientId || getAccountScope()?.clientId;
    if (!cid) return;
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("firm_set_fees", { p_client_id: cid, p_fees: v });
    setBusy(false);
    if (error) return toast.error(error.message.includes("manager") ? "Only the owner or a manager can change fees" : error.message);
    toast.success("Fees saved. Estimates updated.");
    onSaved(data as FeeTerms); onClose();
  };
  const field = (k: string, label: string, help: string, unit: string) => (
    <label className="block">
      <span className="text-[12px] font-semibold text-white">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        {unit === "$" && <span className="text-white/60">$</span>}
        <input type="number" min={0} step={unit === "$" ? 1000 : 0.1} value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })}
          className="w-full rounded-md border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white focus:outline-none focus:border-[hsl(211,96%,60%)]" />
        {unit === "%" && <span className="text-white/60">%</span>}
      </div>
      <span className="mt-0.5 block text-[11px] text-white/50">{help}</span>
    </label>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md border-white/10 bg-[hsl(220,35%,10%)] text-white">
        <DialogHeader><DialogTitle>Your fees</DialogTitle></DialogHeader>
        <p className="text-[12px] text-white/60">Used to estimate what each lead could be worth if you fill it. Estimates only, never shown to anyone else.</p>
        <div className="mt-2 space-y-3">
          {field("t12_pct", "Success fee (% of T-12)", "Your fee as a share of the placed advisor's trailing-12-month revenue.", "%")}
          {field("revenue_pct", "Yearly revenue as % of AUM", "Turns a book size into an estimated T-12. About 1% for most advisory books.", "%")}
          {field("salary_pct", "Fee on salaried hires (% of first-year pay)", "For salaried roles with posted pay. Leave blank to skip those estimates.", "%")}
          {field("min_fee", "Minimum fee", "Any estimate below this shows your minimum instead. Leave blank for none.", "$")}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm text-white/80">Cancel</button>
          <button disabled={busy} onClick={save} className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Save fees"}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function UrgencyExplain({ score, parts }: { score: number; parts: UrgencyPart[] }) {
  return (
    <div className="text-[11px] leading-snug">
      {parts.map((p) => (
        <div key={p.label} className="flex gap-2 py-0.5"><span className="w-9 shrink-0 text-right font-bold text-white">+{p.pts}</span><span><span className="font-semibold text-white/90">{p.label}</span><span className="block text-white/50">{p.why}</span></span></div>
      ))}
      <div className="mt-1 flex gap-2 border-t border-white/10 pt-1"><span className="w-9 shrink-0 text-right font-bold text-white">{score}</span><span className="text-white/60">out of 100{parts.reduce((a, p) => a + p.pts, 0) > 100 ? " (capped at 100)" : ""}</span></div>
    </div>
  );
}

export function FeeExplain({ fee, missing }: { fee: FeeEstimate | null; missing: string }) {
  if (!fee) return <p className="text-[11px] text-white/55">{missing}</p>;
  return (
    <div className="text-[11px] leading-snug">
      <p className="text-[13px] font-bold text-emerald-300">Est. fee {fee.amount >= 1e6 ? `$${(fee.amount / 1e6).toFixed(1)}M` : `$${Math.round(fee.amount / 1000)}K`}</p>
      <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-white/65">{fee.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <p className="mt-1 text-white/40">An estimate from your fee terms, not a quote.</p>
    </div>
  );
}
