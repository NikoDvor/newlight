import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { DollarSign, CreditCard, Receipt, FileText, ShieldCheck, TrendingUp, Plus, Copy, Check, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { DEMO_CLIENTS_FILTER, NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";
import { supabase } from "@/integrations/supabase/client";


const statusColor: Record<string, string> = {
  Active: "bg-emerald-500/20 text-emerald-400",
  Paid: "bg-emerald-500/20 text-emerald-400",
  Succeeded: "bg-emerald-500/20 text-emerald-400",
  Signed: "bg-emerald-500/20 text-emerald-400",
  "Pending Setup": "bg-amber-500/20 text-amber-400",
  "Pending Payment": "bg-amber-500/20 text-amber-400",
  Draft: "bg-white/10 text-white/50",
  Issued: "bg-sky-500/20 text-sky-400",
  Sent: "bg-sky-500/20 text-sky-400",
  "Past Due": "bg-red-500/20 text-red-400",
  Failed: "bg-red-500/20 text-red-400",
  Delinquent: "bg-red-500/20 text-red-400",
  Cancelled: "bg-white/10 text-white/40",
  Expired: "bg-white/10 text-white/40",
};

function SBadge({ status }: { status: string }) {
  return <Badge variant="outline" className={`border-0 text-[10px] font-semibold ${statusColor[status] || "bg-white/10 text-white/50"}`}>{status}</Badge>;
}

/** Rows whose client workspace still exists and isn't archived (test workspaces and the old NewLight Internal are archived). */
const liveRows = (rows: any[] | null | undefined) => (rows ?? []).filter((x: any) => x.clients && x.clients.status !== "archived");

export default function AdminBilling() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);

  const [metrics, setMetrics] = useState({ mrr: 0, setupCollected: 0, activeSubs: 0, pastDue: 0, totalInvoiced: 0, totalPaid: 0 });

  const loadInvoices = useCallback(async () => {
    const r0 = await supabase.from("invoices").select("*, clients!invoices_client_id_fkey(business_name, status)").not("client_id", "in", DEMO_CLIENTS_FILTER).order("created_at", { ascending: false });
    const data = liveRows(r0.data);
    setInvoices(data);
    const totalInvoiced = data.reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
    const totalPaid = data.filter((i: any) => i.invoice_status === "Paid").reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
    const setupCollected = data.filter((i: any) => i.invoice_type === "initial_fee" && i.invoice_status === "Paid").reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
    setMetrics(prev => ({ ...prev, totalInvoiced, totalPaid, setupCollected }));
  }, []);

  useEffect(() => {

    Promise.all([
      supabase.from("billing_accounts").select("*, clients(business_name, status)").not("client_id", "in", DEMO_CLIENTS_FILTER).order("created_at", { ascending: false }).then(r => setAccounts(liveRows(r.data))),
      supabase.from("subscriptions").select("*, clients(business_name, status)").not("client_id", "in", DEMO_CLIENTS_FILTER).order("created_at", { ascending: false }).then(r => {
        const data = liveRows(r.data);
        setSubs(data);
        const active = data.filter((s: any) => s.subscription_status === "Active");
        const pastDue = data.filter((s: any) => s.subscription_status === "Past Due");
        const mrr = active.reduce((sum: number, s: any) => sum + Number(s.monthly_amount || 0), 0);
        setMetrics(prev => ({ ...prev, mrr, activeSubs: active.length, pastDue: pastDue.length }));
      }),
      loadInvoices(),
      supabase.from("payment_records").select("*, clients(business_name, status)").order("created_at", { ascending: false }).then(r => setPayments(liveRows(r.data))),
      supabase.from("contract_records").select("*, clients(business_name, status)").order("created_at", { ascending: false }).then(r => setContracts(liveRows(r.data))),
    ]);
  }, []);


  const stats = [
    { label: "Monthly Recurring", value: `$${metrics.mrr.toLocaleString()}`, icon: TrendingUp, color: "hsl(var(--nl-neon))" },
    { label: "Active Subscriptions", value: metrics.activeSubs.toString(), icon: CreditCard, color: "hsl(var(--nl-sky))" },
    { label: "Setup Fees Collected", value: `$${metrics.setupCollected.toLocaleString()}`, icon: DollarSign, color: "hsl(var(--nl-cyan))" },
    { label: "Total Invoiced", value: `$${metrics.totalInvoiced.toLocaleString()}`, icon: Receipt, color: "hsl(var(--nl-electric))" },
    { label: "Total Paid", value: `$${metrics.totalPaid.toLocaleString()}`, icon: ShieldCheck, color: "hsl(var(--nl-neon))" },
    { label: "Past Due", value: metrics.pastDue.toString(), icon: FileText, color: metrics.pastDue > 0 ? "#ef4444" : "hsl(var(--nl-sky))" },
  ];

  const cellCls = "text-sm text-white/70 py-3 px-4";
  const headCls = "text-[10px] text-white/40 uppercase tracking-wider font-semibold py-3 px-4 text-left";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Revenue & Billing</h1>
          <p className="text-sm text-white/50 mt-1">Billing accounts, subscriptions, invoices, and payments</p>
        </div>
      </div>

      {/* KPI tiles removed Dec 9 2026: the totals live in Statistics → Revenue. */}
      <Tabs defaultValue="accounts" className="space-y-4">
        <TabsList className="bg-white/[0.04] border border-white/[0.06]">
          <TabsTrigger value="accounts" className="text-white/60 data-[state=active]:text-white data-[state=active]:bg-white/10">Accounts</TabsTrigger>
          <TabsTrigger value="subscriptions" className="text-white/60 data-[state=active]:text-white data-[state=active]:bg-white/10">Subscriptions</TabsTrigger>
          <TabsTrigger value="invoices" className="text-white/60 data-[state=active]:text-white data-[state=active]:bg-white/10">Invoices</TabsTrigger>
          <TabsTrigger value="payments" className="text-white/60 data-[state=active]:text-white data-[state=active]:bg-white/10">Payments</TabsTrigger>
          <TabsTrigger value="contracts" className="text-white/60 data-[state=active]:text-white data-[state=active]:bg-white/10">Contracts</TabsTrigger>
        </TabsList>

        {/* ACCOUNTS */}
        <TabsContent value="accounts">
          <Card className="border-0 bg-white/[0.04]">
            <CardHeader className="pb-2"><CardTitle className="text-sm text-white/80">Billing Accounts</CardTitle></CardHeader>
            <CardContent className="overflow-auto">
              {accounts.length === 0 ? (
                <ExampleRows className="py-3" note="No billing accounts yet. One is created automatically for each paying client:" rows={[{ primary: "Summit Wealth Partners", secondary: "billing@summitwealth.com · Card on file", meta: "Active" }]} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr className="border-b border-white/[0.06]">
                      <th className={headCls}>Company</th><th className={headCls}>Status</th><th className={headCls}>Email</th><th className={headCls}>Created</th>
                    </tr></thead>
                    <tbody>
                      {accounts.map((a: any) => (
                        <tr key={a.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                          <td className={cellCls + " font-medium text-white"}>{(a.clients as any)?.business_name || "—"}</td>
                          <td className={cellCls}><SBadge status={a.billing_status} /></td>
                          <td className={cellCls}>{a.billing_email || "—"}</td>
                          <td className={cellCls}>{new Date(a.created_at).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SUBSCRIPTIONS */}
        <TabsContent value="subscriptions">
          <Card className="border-0 bg-white/[0.04]">
            <CardHeader className="pb-2"><CardTitle className="text-sm text-white/80">Subscriptions</CardTitle></CardHeader>
            <CardContent className="overflow-auto">
              {subs.length === 0 ? (
                <ExampleRows className="py-3" note="No subscriptions yet:" rows={[{ primary: "Summit Wealth Partners — Growth", secondary: "$5,000 / month", meta: "Next charge Jan 5" }]} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr className="border-b border-white/[0.06]">
                      <th className={headCls}>Name</th><th className={headCls}>Company</th><th className={headCls}>Status</th><th className={headCls}>Monthly</th><th className={headCls}>Setup Fee</th><th className={headCls}>Term</th><th className={headCls}>Next Invoice</th>
                    </tr></thead>
                    <tbody>
                      {subs.map((s: any) => (
                        <tr key={s.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                          <td className={cellCls + " font-medium text-white"}>{s.subscription_name}</td>
                          <td className={cellCls}>{(s.clients as any)?.business_name || "—"}</td>
                          <td className={cellCls}><SBadge status={s.subscription_status} /></td>
                          <td className={cellCls + " tabular-nums"}>${Number(s.monthly_amount || 0).toLocaleString()}</td>
                          <td className={cellCls + " tabular-nums"}>${Number(s.setup_fee_amount || 0).toLocaleString()}</td>
                          <td className={cellCls}>{s.contract_length_months}mo</td>
                          <td className={cellCls}>{s.next_invoice_date || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* INVOICES */}
        <TabsContent value="invoices">
          <Card className="border-0 bg-white/[0.04]">
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm text-white/80">Invoices</CardTitle>
              <Button size="sm" onClick={() => setInvoiceDialogOpen(true)} className="h-8 text-xs gap-1">
                <Plus className="h-3.5 w-3.5" /> Send Invoice
              </Button>
            </CardHeader>

            <CardContent className="overflow-auto">
              {invoices.length === 0 ? (
                <ExampleRows className="py-3" note="No invoices yet:" rows={[{ primary: "INV-0001 · Summit Wealth Partners", secondary: "Setup fee", meta: "$10,000 · Paid" }]} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr className="border-b border-white/[0.06]">
                      <th className={headCls}>Invoice #</th><th className={headCls}>Company</th><th className={headCls}>Type</th><th className={headCls}>Status</th><th className={headCls}>Total</th><th className={headCls}>Due Date</th><th className={headCls}>Paid At</th>
                    </tr></thead>
                    <tbody>
                      {invoices.map((inv: any) => (
                        <tr key={inv.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                          <td className={cellCls + " font-medium text-white"}>{inv.invoice_number}</td>
                          <td className={cellCls}>{(inv.clients as any)?.business_name || "—"}</td>
                          <td className={cellCls}>{inv.invoice_type}</td>
                          <td className={cellCls}><SBadge status={inv.invoice_status} /></td>
                          <td className={cellCls + " tabular-nums"}>${Number(inv.total_amount || 0).toLocaleString()}</td>
                          <td className={cellCls}>{inv.due_date || "—"}</td>
                          <td className={cellCls}>{inv.paid_at ? new Date(inv.paid_at).toLocaleDateString() : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* PAYMENTS */}
        <TabsContent value="payments">
          <Card className="border-0 bg-white/[0.04]">
            <CardHeader className="pb-2"><CardTitle className="text-sm text-white/80">Payment Records</CardTitle></CardHeader>
            <CardContent className="overflow-auto">
              {payments.length === 0 ? (
                <ExampleRows className="py-3" note="No payments yet:" rows={[{ primary: "Summit Wealth Partners", secondary: "Card · Stripe", meta: "$10,000 · Dec 5" }]} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr className="border-b border-white/[0.06]">
                      <th className={headCls}>Company</th><th className={headCls}>Provider</th><th className={headCls}>Method</th><th className={headCls}>Status</th><th className={headCls}>Amount</th><th className={headCls}>Date</th>
                    </tr></thead>
                    <tbody>
                      {payments.map((p: any) => (
                        <tr key={p.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                          <td className={cellCls + " font-medium text-white"}>{(p.clients as any)?.business_name || "—"}</td>
                          <td className={cellCls}>{p.payment_provider}</td>
                          <td className={cellCls}>{p.payment_method_type}</td>
                          <td className={cellCls}><SBadge status={p.payment_status} /></td>
                          <td className={cellCls + " tabular-nums"}>${Number(p.amount || 0).toLocaleString()}</td>
                          <td className={cellCls}>{p.paid_at ? new Date(p.paid_at).toLocaleDateString() : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* CONTRACTS */}
        <TabsContent value="contracts">
          <Card className="border-0 bg-white/[0.04]">
            <CardHeader className="pb-2"><CardTitle className="text-sm text-white/80">Contract Records</CardTitle></CardHeader>
            <CardContent className="overflow-auto">
              {contracts.length === 0 ? (
                <ExampleRows className="py-3" note="No contracts yet:" rows={[{ primary: "Service Agreement — Growth · Summit Wealth Partners", secondary: "Signed by Dana Lee", meta: "Dec 5" }]} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr className="border-b border-white/[0.06]">
                      <th className={headCls}>Company</th><th className={headCls}>Status</th><th className={headCls}>Term</th><th className={headCls}>Start</th><th className={headCls}>End</th><th className={headCls}>Auto-Renew</th><th className={headCls}>Enforcement</th>
                    </tr></thead>
                    <tbody>
                      {contracts.map((c: any) => (
                        <tr key={c.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                          <td className={cellCls + " font-medium text-white"}>{(c.clients as any)?.business_name || "—"}</td>
                          <td className={cellCls}><SBadge status={c.contract_status} /></td>
                          <td className={cellCls}>{c.contract_length_months}mo</td>
                          <td className={cellCls}>{c.start_date || "—"}</td>
                          <td className={cellCls}>{c.end_date || "—"}</td>
                          <td className={cellCls}>{c.auto_renew ? "Yes" : "No"}</td>
                          <td className={cellCls}>{c.enforcement_mode}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AdhocInvoiceDialog
        open={invoiceDialogOpen}
        onOpenChange={setInvoiceDialogOpen}
        onCreated={loadInvoices}
      />
    </div>

  );
}

function AdhocInvoiceDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: () => void }) {
  const [clients, setClients] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [clientId, setClientId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLink(null); setCopied(false);
    // Live clients only (Dec 9 2026 audit): no archived, demo or NewLight's own workspace.
    supabase.from("clients").select("id, business_name").not("id", "in", DEMO_CLIENTS_FILTER).neq("id", NEWLIGHT_INTERNAL_CLIENT_ID)
      .or("status.is.null,status.neq.archived").order("business_name").limit(1000)
      .then(r => setClients(r.data ?? []));
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? clients.filter((c: any) => (c.business_name || "").toLowerCase().includes(q)) : clients;
    return list.slice(0, 50);
  }, [clients, search]);

  const selected = clients.find((c: any) => c.id === clientId);

  const submit = async () => {
    const amt = Number(amount);
    if (!clientId) return toast.error("Select a client");
    if (!(amt > 0)) return toast.error("Enter a valid amount");
    if (!description.trim()) return toast.error("Enter a description");
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-adhoc-invoice", {
        body: { client_id: clientId, amount: amt, description: description.trim() },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setLink((data as any)?.payment_link_url ?? null);
      toast.success("Invoice created");
      onCreated();
    } catch (e: any) {
      toast.error(e?.message || "Failed to create invoice");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Send Invoice</DialogTitle></DialogHeader>
        {link ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Payment link created. Share it with the client.</p>
            <div className="flex items-center gap-2">
              <Input readOnly value={link} className="text-xs" />
              <Button
                size="icon"
                variant="outline"
                onClick={() => { navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied"); }}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <Button className="w-full" onClick={() => onOpenChange(false)}>Done</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Client</Label>
              <Input placeholder="Search clients…" value={search} onChange={e => setSearch(e.target.value)} />
              <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                {filtered.length === 0 ? (
                  <p className="p-3 text-xs text-muted-foreground">No clients found.</p>
                ) : filtered.map((c: any) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setClientId(c.id)}
                    className={`w-full px-3 py-2 text-left text-xs hover:bg-muted ${clientId === c.id ? "bg-muted font-medium" : ""}`}
                  >
                    {c.business_name}
                  </button>
                ))}
              </div>
              {selected && <p className="text-[11px] text-muted-foreground">Selected: {selected.business_name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Amount (USD)</Label>
              <Input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="500.00" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Description</Label>
              <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="What is this charge for?" rows={3} />
            </div>
            <Button className="w-full" onClick={submit} disabled={submitting}>
              {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Creating…</> : "Create & Send"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
