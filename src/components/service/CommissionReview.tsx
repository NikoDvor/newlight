import { useEffect, useState } from "react";
import { BadgeDollarSign, ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { canApproveCommission, commissionFor, needsReview } from "@/lib/commission";

/**
 * Commission ready to review (Dec 18 2026) — the alert at the top of AI Growth Advisor. The billing run works out each
 * commission client's monthly commission from the revenue they confirmed and holds it here; nothing is charged until
 * Jordan approves it — as calculated, or after editing each new client's revenue / the total (with a reason). Approve →
 * nl-billing approve_commission charges the saved method right away. Everyone else sees it as waiting on Jordan.
 * Unconfirmed tracking is shown for context only and is never billed.
 */
const db = supabase as any;
const money = (n: number) => `$${(Math.round(n * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const monthLabel = (d: string) => new Date(`${d.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

interface Item { row: any; deal: any; lines: any[]; tracked: { count: number; amount: number }; firmType?: string | null }

export function CommissionReview() {
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [adjust, setAdjust] = useState<Record<string, { amount: string; note: string; revenue: string[] } | undefined>>({});
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => { Promise.resolve(supabase.auth?.getUser?.()).then((r: any) => setMe(r?.data?.user?.id ?? null)).catch(() => setMe(null)); }, []);
  const isJordan = canApproveCommission(me);

  const load = async () => {
    const { data: rows } = await Promise.resolve(db.from("nl_billing_schedule").select("*").eq("kind", "commission").eq("status", "scheduled").order("due_date")).catch(() => ({ data: [] as any[] }));
    const pending = (rows || []).filter(needsReview);
    if (!pending.length) { setItems([]); return; }
    const dealIds = [...new Set(pending.map((r: any) => r.deal_id))];
    const [{ data: deals }, { data: rev }] = await Promise.all([
      db.from("crm_deals").select("id, deal_name, commission_rate, commission_rate_ongoing, provisioned_client_id").in("id", dealIds),
      db.from("nl_attributed_revenue").select("deal_id, new_client_label, client_started_on, month, revenue").in("deal_id", dealIds),
    ]);
    const cids = [...new Set(pending.map((r: any) => r.client_id).filter(Boolean))];
    const { data: firms } = cids.length ? await db.from("clients").select("id, firm_type").in("id", cids) : { data: [] };
    const out: Item[] = [];
    for (const row of pending) {
      const deal = (deals || []).find((d: any) => d.id === row.deal_id) || {};
      const month = row.period_start || row.due_date;
      const lines = (rev || []).filter((r: any) => r.deal_id === row.deal_id && String(r.month).slice(0, 7) === String(month).slice(0, 7));
      let tracked = { count: 0, amount: 0 };
      const cid = row.client_id || deal.provisioned_client_id;
      if (cid && row.period_start && row.period_end) {
        const { data: links } = await db.from("attribution_revenue_links").select("matched_amount, status").eq("client_id", cid)
          .neq("status", "confirmed").gte("created_at", `${row.period_start}T00:00:00Z`).lte("created_at", `${row.period_end}T23:59:59Z`);
        tracked = { count: (links || []).length, amount: (links || []).reduce((s: number, l: any) => s + (Number(l.matched_amount) || 0), 0) };
      }
      out.push({ row, deal, lines, tracked, firmType: (firms || []).find((f: any) => f.id === cid)?.firm_type ?? null });
    }
    setItems(out);
  };
  useEffect(() => { load().catch(() => setItems([])); }, []);

  const approve = async (it: Item, amount?: number, note?: string, lines?: any[]) => {
    setBusy(it.row.id);
    try {
      const { data, error } = await supabase.functions.invoke("nl-billing", { body: { action: "approve_commission", schedule_id: it.row.id, amount, note, lines } });
      const err = (error as any)?.message || (data as any)?.error;
      if (err) throw new Error(err);
      const d = data as any;
      toast({ title: d.waived ? "Commission waived" : d.charged ? (d.row?.status === "paid" ? "Approved and paid" : d.row?.status === "processing" ? "Approved — bank payment processing" : "Approved — the charge didn't go through, see Billing") : "Approved", description: d.note });
      await load();
    } catch (e: any) { toast({ title: "Couldn't approve", description: e.message, variant: "destructive" }); }
    setBusy(null);
  };

  if (!items.length) return null;
  return (
    <div className="rounded-xl border border-amber-400/40 bg-amber-500/[0.07] p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-100"><BadgeDollarSign className="h-4 w-4" />Commission ready to review · {items.length}</p>
      <p className="mt-0.5 text-[11px] text-amber-100/60">Worked out automatically from the revenue each client confirmed came from us. Nothing is charged until Jordan approves{isJordan ? " — check it, edit it if anything's off, then approve" : ""}.</p>
      <div className="mt-2 space-y-2">
        {items.map(it => {
          const r1 = Number(it.deal.commission_rate ?? 25), r2 = Number(it.deal.commission_rate_ongoing ?? 10);
          const calc = commissionFor(it.lines, r1, r2);
          const amt = Number(it.row.amount);
          const off = Math.abs(calc.total - amt) > 0.01;
          const isOpen = open === it.row.id; const adj = adjust[it.row.id];
          return (
            <div key={it.row.id} className="rounded-lg border border-white/10 bg-black/20 p-2.5">
              <button onClick={() => setOpen(isOpen ? null : it.row.id)} className="flex w-full items-center gap-2 text-left text-sm">
                {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-white/50" /> : <ChevronRight className="h-3.5 w-3.5 text-white/50" />}
                <span className="font-medium text-white">{it.deal.deal_name || "Client"}</span>
                <span className="text-white/50">· {monthLabel(it.row.period_start || it.row.due_date)}</span>
                <span className="ml-auto font-semibold text-white">{money(amt)}</span>
              </button>
              {isOpen && (
                <div className="mt-2 space-y-2 text-xs">
                  <table className="w-full text-left">
                    <thead className="text-white/40"><tr><th className="font-normal">New client</th><th className="font-normal">Revenue</th><th className="font-normal">Rate</th><th className="text-right font-normal">Commission</th></tr></thead>
                    <tbody className="text-white/80">
                      {calc.lines.map((l, i) => {
                        const editRev = adj ? Number(adj.revenue[i] || 0) : l.revenue;
                        return (
                          <tr key={i}><td>{l.label}</td>
                            <td>{adj ? <input value={adj.revenue[i] ?? ""} inputMode="decimal" onChange={e => {
                              const revenue = [...adj.revenue]; revenue[i] = e.target.value;
                              const total = calc.lines.reduce((s2, x, j) => s2 + (Number(revenue[j] || 0) * x.rate) / 100, 0);
                              setAdjust(a => ({ ...a, [it.row.id]: { ...adj, revenue, amount: String(Math.round(total * 100) / 100) } }));
                            }} className="w-24 rounded border border-white/15 bg-black/30 px-1.5 py-0.5 text-white" /> : money(l.revenue)}</td>
                            <td>{l.rate}% {l.firstYear ? "first year" : "ongoing"}</td><td className="text-right">{money(Math.round(editRev * l.rate) / 100)}</td></tr>
                        );
                      })}
                      {!calc.lines.length && <tr><td colSpan={4} className="text-white/50">No confirmed revenue lines found for this month.</td></tr>}
                    </tbody>
                  </table>
                  {it.firmType && !["ria", "hybrid", "recruiter"].includes(it.firmType) && <p className="text-red-300">This firm is {it.firmType === "insurance" ? "an insurance firm" : it.firmType === "advisor" ? "a broker-dealer advisor" : `"${it.firmType}"`} — commission is only for RIAs, hybrid firms and recruiters. Waive this and move them to a flat fee.</p>}
                  {it.firmType === "hybrid" && <p className="text-sky-200/80">Hybrid firm: the revenue must be advisory fees only — no brokerage commissions.</p>}
                  {it.firmType === "recruiter" && <p className="text-sky-200/80">Recruiter: the revenue must be placement fees from hires NewLight brought in.</p>}
                  {off && <p className="text-red-300">The lines add up to {money(calc.total)}, not {money(amt)} — revenue was changed after the row was made. Adjust to the right amount.</p>}
                  {it.tracked.count > 0 && <p className="text-white/50">Tracking also saw {it.tracked.count} more win{it.tracked.count === 1 ? "" : "s"}{it.tracked.amount ? ` worth ${money(it.tracked.amount)}` : ""} this month that the client hasn't confirmed. Not billed — ask them to confirm it in their account if it's theirs.</p>}
                  {adj ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-white/50">Charge</span><input value={adj.amount} onChange={e => setAdjust(a => ({ ...a, [it.row.id]: { ...adj, amount: e.target.value } }))} inputMode="decimal" placeholder="Amount" className="w-28 rounded border border-white/15 bg-black/30 px-2 py-1 text-white" />
                      <input value={adj.note} onChange={e => setAdjust(a => ({ ...a, [it.row.id]: { ...adj, note: e.target.value } }))} placeholder="Why (kept on the record)" className="min-w-[12rem] flex-1 rounded border border-white/15 bg-black/30 px-2 py-1 text-white" />
                      <button disabled={busy === it.row.id || adj.amount === "" || !adj.note.trim()} onClick={() => approve(it, Number(adj.amount), adj.note, calc.lines.map((l, i) => ({ label: l.label, rate: l.rate, revenue: Number(adj.revenue[i] || 0), amount: Math.round(Number(adj.revenue[i] || 0) * l.rate) / 100 })))} className="rounded bg-amber-500 px-2.5 py-1 font-semibold text-black disabled:opacity-40">{Number(adj.amount) === 0 && adj.amount !== "" ? "Waive" : "Approve & charge"}</button>
                      <button onClick={() => setAdjust(a => ({ ...a, [it.row.id]: undefined }))} className="text-white/50 hover:text-white">Cancel</button>
                    </div>
                  ) : !isJordan ? (
                    <p className="text-amber-200/80">Waiting on Jordan's approval — it charges automatically once he approves.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button disabled={busy === it.row.id || off} onClick={() => approve(it)} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white disabled:opacity-40">{busy === it.row.id && <Loader2 className="h-3 w-3 animate-spin" />}Approve & charge {money(amt)}</button>
                      <button onClick={() => setAdjust(a => ({ ...a, [it.row.id]: { amount: String(off ? calc.total : amt), note: "", revenue: calc.lines.map(l => String(l.revenue)) } }))} className="rounded border border-white/15 px-2.5 py-1 text-white/80 hover:bg-white/5">Edit</button>
                      <button onClick={() => setAdjust(a => ({ ...a, [it.row.id]: { amount: "0", note: "", revenue: calc.lines.map(l => String(l.revenue)) } }))} className="rounded border border-white/15 px-2.5 py-1 text-white/60 hover:bg-white/5">Waive</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[10px] text-white/35">Being paid on a client's new-client revenue can count as compensated solicitation (SEC Marketing Rule; FINRA Rule 2040 for broker-dealers). Have the client's compliance or attorney confirm the arrangement before the first charge.</p>
    </div>
  );
}
