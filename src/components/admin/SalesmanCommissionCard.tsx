import { useCallback, useEffect, useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/contexts/WorkspaceContext";

const db = supabase as any;
const usd = (n: number | string | null | undefined) => (n == null || n === "" ? "—" : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" }));
const todayLocal = () => new Date().toLocaleDateString("en-CA");
const toAmount = (s: string): number | null | undefined => {
  const t = s.replace(/[$,\s]/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? Math.round(n * 100) / 100 : undefined;
};

export interface OwedRow {
  id: string; deal_id: string; kind: "setup" | "monthly"; amount: number | null; status: "owed" | "paid";
  salesman_name: string | null; client_name: string | null; payment_label: string | null; payment_amount: number | null;
  payment_received_on: string | null; paid_on: string | null; paid_note: string | null; created_at: string;
}

/** Ledger of commission owed to salesmen. Amounts are typed by an admin; "Mark paid" records the date and a note. */
export function CommissionOwedTable({ rows, showClient, onChanged }: { rows: OwedRow[]; showClient?: boolean; onChanged: () => void }) {
  const [paying, setPaying] = useState<string | null>(null);
  const [date, setDate] = useState(todayLocal());
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const open = (r: OwedRow) => { setPaying(r.id); setDate(todayLocal()); setNote(""); setAmount(r.amount == null ? "" : String(r.amount)); };
  const save = async (r: OwedRow) => {
    const amt = toAmount(amount);
    if (amt == null) return toast.error("Enter the commission amount you paid.");
    if (!date) return toast.error("Pick the date you paid it.");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("nl_closer_commission_owed")
      .update({ status: "paid", amount: amt, paid_on: date, paid_note: note.trim() || null, paid_by: u.user?.id ?? null }).eq("id", r.id).eq("status", "owed");
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Commission marked paid");
    setPaying(null); onChanged();
  };

  if (rows.length === 0) return <p className="text-sm text-white/50">No commission lines yet. One is added each time a payment from this client is received.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-white/10">
      <table className="w-full text-sm">
        <thead className="text-xs text-white/45"><tr>
          {showClient && <th className="p-3 text-left font-medium">Client</th>}
          {showClient && <th className="px-3 text-left font-medium">Salesman</th>}
          <th className="px-3 py-3 text-left font-medium">From payment</th>
          <th className="px-3 text-right font-medium">Commission</th>
          <th className="px-3 text-left font-medium">Status</th>
          <th className="p-3" />
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-white/5 align-top" data-testid="commission-owed-row">
              {showClient && <td className="p-3 text-white">{r.client_name || "—"}</td>}
              {showClient && <td className="px-3 py-3 text-white/80">{r.salesman_name || "—"}</td>}
              <td className="px-3 py-3 text-white/80">
                {r.kind === "monthly" ? "Monthly" : "Setup"} · {r.payment_label || "Client payment"}
                <p className="text-xs text-white/40">{usd(r.payment_amount)} received {r.payment_received_on || ""}</p>
              </td>
              <td className="px-3 py-3 text-right tabular-nums font-semibold text-white">
                {r.amount == null ? <span className="rounded bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-200">Enter amount</span> : usd(r.amount)}
              </td>
              <td className="px-3 py-3">
                {r.status === "paid"
                  ? <span className="text-emerald-300">Paid {r.paid_on}{r.paid_note ? <span className="block text-xs text-white/50">{r.paid_note}</span> : null}</span>
                  : <span className="text-amber-300">Owed</span>}
              </td>
              <td className="p-3 text-right">
                {r.status === "owed" && paying !== r.id && <Button size="sm" variant="outline" onClick={() => open(r)}>Mark paid</Button>}
                {paying === r.id && (
                  <div className="ml-auto flex w-56 flex-col gap-1.5 text-left">
                    <label className="text-[11px] text-white/60">Amount paid ($)
                      <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-0.5 h-8 bg-white/5 border-white/10 text-white" /></label>
                    <label className="text-[11px] text-white/60">Paid on
                      <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-0.5 h-8 bg-white/5 border-white/10 text-white" /></label>
                    <label className="text-[11px] text-white/60">Note (wire confirmation, etc.)
                      <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="mt-0.5 h-8 bg-white/5 border-white/10 text-white" /></label>
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy} onClick={() => save(r)}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save as paid"}</Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPaying(null)}>Cancel</Button>
                    </div>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Admin-only card on a client's profile: who closed it, the hand-entered commission amounts, and the owed/paid ledger. */
export default function SalesmanCommissionCard({ deal, clientStatus }: { deal: any | null; clientStatus?: { former?: boolean; paused?: boolean } }) {
  const { isAdmin } = useWorkspace();
  const [rows, setRows] = useState<OwedRow[] | null>(null);
  const [setup, setSetup] = useState("");
  const [monthly, setMonthly] = useState("");
  const [name, setName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dealId: string | undefined = deal?.id;

  const load = useCallback(async () => {
    if (!dealId) return;
    const [t, o] = await Promise.all([
      db.from("nl_closer_commission_terms").select("setup_amount, monthly_amount").eq("deal_id", dealId).maybeSingle(),
      db.from("nl_closer_commission_owed").select("*").eq("deal_id", dealId).order("created_at", { ascending: false }),
    ]);
    if (t.error || o.error) { setRows([]); return; }
    setSetup(t.data?.setup_amount == null ? "" : String(t.data.setup_amount));
    setMonthly(t.data?.monthly_amount == null ? "" : String(t.data.monthly_amount));
    setRows(o.data || []);
  }, [dealId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!deal) return;
    if (deal.closer_name) { setName(deal.closer_name); return; }
    const uid = deal.closer_user_id || deal.assigned_user;
    if (!uid) { setName(null); return; }
    db.from("employee_profiles").select("full_name").eq("user_id", uid).maybeSingle().then(({ data }: any) => setName(data?.full_name || null));
  }, [deal]);

  if (!isAdmin || !dealId) return null;

  const retainer = (deal.pricing_model || "retainer") !== "commission";
  const stopped = !!deal.work_paused_at || !!clientStatus?.former || !!clientStatus?.paused;
  const save = async () => {
    const s = toAmount(setup), m = toAmount(monthly);
    if (s === undefined || m === undefined) return toast.error("Enter dollar amounts only, for example 1500.");
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("nl_closer_commission_terms").upsert({ deal_id: dealId, setup_amount: s, monthly_amount: m, updated_by: u.user?.id ?? null, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Commission amounts saved");
    load();
  };

  return (
    <div className="rounded-xl p-5" style={{ background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.12)" }} data-testid="salesman-commission-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-white"><Wallet className="h-4 w-4" /> Salesman commission</p>
        <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-white/60">Admins only · paid by hand</span>
      </div>
      <p className="text-sm text-white/80">Salesman: <b className="text-white">{name || "Not recorded"}</b></p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="text-[11.5px] text-white/60">Setup commission ($)
          <Input inputMode="decimal" value={setup} onChange={(e) => setSetup(e.target.value)} placeholder="Type the amount" className="mt-1 bg-white/5 border-white/10 text-white" /></label>
        <label className="text-[11.5px] text-white/60">Monthly commission ($)
          <Input inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="Type the amount" className="mt-1 bg-white/5 border-white/10 text-white" /></label>
        <Button size="sm" disabled={saving} onClick={save}>{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save amounts"}</Button>
      </div>
      <p className="mt-2 text-xs text-white/50">
        {!retainer ? "Monthly commission does not apply: this client's ongoing plan is the commission plan."
          : stopped ? "Monthly commission is stopped: this client is paused or a former client."
          : "Monthly commission applies to each monthly retainer payment received while the client is active."}
        {" "}Amounts are never calculated automatically.
      </p>
      <div className="mt-4">
        {rows === null ? <Loader2 className="h-4 w-4 animate-spin text-white/40" /> : <CommissionOwedTable rows={rows} onChanged={load} />}
      </div>
    </div>
  );
}
