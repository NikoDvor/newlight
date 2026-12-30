import { useState } from "react";
import { Loader2, Landmark, CreditCard, CheckCircle2, Clock, ShieldCheck, Copy, Check, Printer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { money, parseYmd, type PlanResult } from "@/lib/packages";
import { cn } from "@/lib/utils";

const PK: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
const fmtD = (s: string) => parseYmd(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export interface PackagePlanCtx {
  preview: PlanResult;
  schedule: any[];
  wire: Record<string, string | null> | null;
  wire_reference: string;
  method_saved: boolean;
}

const HELP_EMAIL = "team@newlightgen.com";
const HELP_PHONE = "(805) 836-3557";
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function CopyBtn({ value, label }: { value: string; label: string }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1500); }
    catch { toast.error("Couldn't copy. Select the text and copy it by hand."); }
  };
  return (
    <button type="button" onClick={copy} aria-label={`Copy ${label}`} title={`Copy ${label}`}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-foreground/10">
      {ok ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

/** Step-by-step "How to send your wire" card. Bank details come only from the saved wire settings. */
function WireSteps({ wire, amount, reference }: { wire: Record<string, string | null>; amount: number; reference: string }) {
  const fields = ([["Beneficiary / account name", wire.account_name], ["Bank name", wire.bank_name], ["Bank address", wire.bank_address],
    ["Routing number (ABA)", wire.routing_number], ["Account number", wire.account_number], ["SWIFT code (international)", wire.swift_code]] as [string, string | null][])
    .filter(([, v]) => v && v.trim()) as [string, string][];
  const amountText = money(amount, true);
  const print = () => {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) { toast.error("Your browser blocked the print window. Allow pop-ups for this page and try again."); return; }
    w.document.write(`<!DOCTYPE html><html><head><title>NewLight wire instructions ${escHtml(reference)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#111;max-width:640px;margin:32px auto;padding:0 20px;line-height:1.5}h1{font-size:20px}td{padding:6px 10px;border-bottom:1px solid #ddd;font-size:14px}td:first-child{color:#555}li{margin-bottom:10px}.ref{font-size:18px;font-weight:700}</style></head><body>
<h1>How to send your wire to NewLight</h1><ol>
<li>Log into your bank and choose <b>domestic wire</b> (international: use the SWIFT code).</li>
<li>Enter these details exactly:<table>${fields.map(([k, v]) => `<tr><td>${escHtml(k)}</td><td><b>${escHtml(v)}</b></td></tr>`).join("")}</table></li>
<li>Amount: <b>${escHtml(amountText)}</b> (exact).</li>
<li>Memo / reference: <span class="ref">${escHtml(reference)}</span> — must be included so we can match your payment.</li>
<li>After sending, email your bank's confirmation to ${HELP_EMAIL}. Questions: ${HELP_PHONE}.</li></ol>
${wire.note ? `<p>${escHtml(wire.note)}</p>` : ""}
<p style="font-size:12px;color:#555">NewLight will never change bank details by email. If you get a message saying otherwise, call us first.</p>
<script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };
  const step = "flex gap-3";
  const num = "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/25 text-xs font-bold";
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm" data-testid="wire-steps">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold flex items-center gap-2"><Landmark className="h-4 w-4" />How to send your wire</p>
        <Button type="button" variant="outline" size="sm" onClick={print}><Printer className="h-3.5 w-3.5 mr-1.5" />Download / print instructions</Button>
      </div>
      <ol className="space-y-3">
        <li className={step}><span className={num}>1</span><span>Log into your bank and choose <b>domestic wire</b> (sending from outside the US: choose international and use the SWIFT code).</span></li>
        <li className={step}><span className={num}>2</span>
          <div className="min-w-0 flex-1">
            <p className="mb-1">Enter these details exactly:</p>
            <dl className="divide-y divide-amber-500/20 rounded-md border border-amber-500/20">
              {fields.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <div className="min-w-0"><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="font-semibold break-words select-all">{v}</dd></div>
                  <CopyBtn value={v} label={k} />
                </div>
              ))}
            </dl>
          </div>
        </li>
        <li className={step}><span className={num}>3</span><span className="inline-flex flex-wrap items-center gap-1">Amount: <b>{amountText}</b> (exact)<CopyBtn value={Number(amount).toFixed(2)} label="amount" /></span></li>
        <li className={step}><span className={num}>4</span><span>Memo / reference: <span className="inline-flex items-center gap-1 align-middle"><b className="text-base select-all">{reference}</b><CopyBtn value={reference} label="reference" /></span><br /><span className="text-xs">Must be included so we can match your payment.</span></span></li>
        <li className={step}><span className={num}>5</span><span>After sending, email your bank's confirmation to <a className="underline" href={`mailto:${HELP_EMAIL}`}>{HELP_EMAIL}</a>. Questions: {HELP_PHONE}.</span></li>
      </ol>
      {wire.note && <p className="mt-3 text-xs">{wire.note}</p>}
      <p className="mt-3 text-[11px] text-muted-foreground">We also emailed these instructions to you. Work starts when the wire arrives — we'll confirm by email. NewLight will never change bank details by email; if you get a message saying otherwise, call us first.</p>
    </div>
  );
}

/** First charge of a package plan. */
export function firstRow(pp: PackagePlanCtx | null | undefined) {
  return (pp?.schedule || []).find((r) => ["setup", "setup_installment_1", "annual"].includes(r.kind)) || null;
}

/** Pay step is done when the first payment is paid / clearing, or (wire first) the wire is pending and a method is saved for the automatic charges. */
export function packagePayDone(pp: PackagePlanCtx | null | undefined) {
  const f = firstRow(pp);
  if (!pp || !f) return false;
  if (f.status === "paid" || f.status === "processing") return pp.method_saved || f.method === "stripe";
  return f.method === "wire" && pp.method_saved;
}

/**
 * Pay & Sign "Step 2" for package deals. Growth: pay setup through Stripe (bank first, card second) — this also saves
 * the method for later charges. Wire-first (Command Center / Enterprise setup, every annual): show wire instructions and
 * require saving a bank account / card for the automatic charges.
 */
export default function PackagePayCard({ token, deal, plan, enabled, onChanged }: {
  token: string; deal: any; plan: PackagePlanCtx; enabled: boolean; onChanged: () => void;
}) {
  const [busy, setBusy] = useState<"pay" | "method" | null>(null);
  const [wireShown, setWireShown] = useState(false);
  const pv = plan.preview;
  const first = firstRow(plan);
  const firstLine = pv.lines[0];
  const isWireFirst = first ? first.method === "wire" : firstLine?.method === "wire";
  const firstAmount = first?.amount ?? firstLine?.amount ?? 0;
  const done = packagePayDone(plan);
  const paid = first?.status === "paid";
  const clearing = first?.status === "processing";
  const awaitingApproval = deal?.price_approval_status === "pending" || deal?.price_approval_status === "rejected";

  const call = async (action: "plan_pay" | "save_method") => {
    setBusy(action === "plan_pay" ? "pay" : "method");
    const { data, error } = await supabase.functions.invoke("pay-sign-context", { body: { share_token: token, action } });
    setBusy(null);
    const err = (error as any)?.message || (data as any)?.error;
    if (err) { toast.error(err); return; }
    if ((data as any)?.url) { window.location.href = (data as any).url; return; }
    if ((data as any)?.wire) { setWireShown(true); onChanged(); return; }
    onChanged();
  };

  const next = pv.lines.slice(1, 4);
  const showWire = isWireFirst && (wireShown || !!first) && plan.wire && !paid;

  return (
    <Card className={cn("p-6 mb-6 transition-opacity", !enabled && "opacity-50 pointer-events-none")}>
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center", done ? "bg-emerald-500/15 text-emerald-500" : "bg-primary/15 text-primary")}>
            {done ? <CheckCircle2 className="h-5 w-5" /> : isWireFirst ? <Landmark className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-semibold">Step 2 · {PK[deal.package]} — {isWireFirst ? "setup by bank wire" : "setup by card"}</h2>
            <p className="text-xs text-muted-foreground">
              {paid ? "Payment received." : clearing ? "Bank payment is clearing (1–4 business days). You can continue." : `${firstLine?.label || "Due today"}: ${money(firstAmount, true)}`}
            </p>
          </div>
        </div>
        {paid && <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 text-emerald-500">Paid</span>}
        {clearing && <span className="text-xs px-2 py-1 rounded bg-sky-500/15 text-sky-500">Clearing</span>}
      </div>

      {awaitingApproval && (
        <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">Your pricing is being finalized by NewLight. Your rep will let you know as soon as it's ready.</p>
      )}

      {/* What happens after today */}
      <div className="mb-4 rounded-lg border border-border p-3">
        <p className="text-xs font-semibold mb-2">Your schedule</p>
        <ul className="space-y-1 text-xs">
          {[firstLine, ...next].filter(Boolean).map((l, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="text-muted-foreground">{fmtD(l.date)} · {l.label}{l.covers ? ` (${l.covers})` : ""}</span>
              <span className="tabular-nums font-medium whitespace-nowrap">{l.amount != null ? money(l.amount, true) : "Varies"} · {l.method === "wire" ? "bank wire" : "card · automatic"}</span>
            </li>
          ))}
        </ul>
        {pv.guaranteeEnds && <p className="mt-2 text-[11px] text-muted-foreground"><ShieldCheck className="inline h-3 w-3 mr-1" />Growth commitment: if your setup isn't made back within 90 days of your first payment, we keep working at no extra charge until it is. This is continued service, not a refund or a promise of results. Ongoing billing starts the 1st after day 90 and once your setup has been made back.</p>}
      </div>

      {!isWireFirst && !paid && !clearing && (
        <Button onClick={() => call("plan_pay")} disabled={!!busy || awaitingApproval} className="w-full sm:w-auto">
          {busy === "pay" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CreditCard className="h-4 w-4 mr-2" />}
          Pay {money(firstAmount, true)} setup by card
        </Button>
      )}
      {!isWireFirst && !paid && !clearing && <p className="mt-2 text-[11px] text-muted-foreground">Charged now. The same card is saved and charged automatically for each monthly payment on your schedule above. You can choose a bank account (ACH) instead on the next screen.</p>}

      {isWireFirst && !paid && !first && (
        <Button onClick={() => call("plan_pay")} disabled={!!busy || awaitingApproval} className="w-full sm:w-auto">
          {busy === "pay" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Landmark className="h-4 w-4 mr-2" />}
          Show wire instructions
        </Button>
      )}

      {showWire && <WireSteps wire={plan.wire!} amount={firstAmount} reference={plan.wire_reference} />}
      {isWireFirst && !plan.wire && first && !paid && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm space-y-2" data-testid="wire-fallback">
          <p className="font-semibold flex items-center gap-2"><Landmark className="h-4 w-4" />Wire {money(firstAmount, true)}</p>
          <p>Your wire instructions will be emailed to you within 1 business day from {HELP_EMAIL}. Questions: {HELP_PHONE} / {HELP_EMAIL}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
            <span><span className="text-muted-foreground">Amount:</span> <b>{money(firstAmount, true)}</b></span>
            <span className="inline-flex items-center gap-1"><span className="text-muted-foreground">Reference:</span> <b className="select-all">{plan.wire_reference}</b><CopyBtn value={plan.wire_reference} label="reference" /></span>
          </div>
        </div>
      )}

      {/* Saved method for the automatic charges (required when the first payment is a wire). */}
      {isWireFirst && (
        <div className="mt-4 rounded-lg border border-border p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{plan.method_saved ? "Payment method saved" : "Save a payment method for the automatic charges"}</p>
              <p className="text-xs text-muted-foreground">
                {deal.billing_cadence === "annual" ? "Used only if anything is ever billed automatically (annual payments stay by wire)." : "Monthly charges run automatically on the 1st. Bank account (ACH) is listed first; card also works."}
              </p>
            </div>
            {plan.method_saved ? <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" /> : (
              <Button variant="outline" onClick={() => call("save_method")} disabled={!!busy || awaitingApproval || !first}>
                {busy === "method" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}Save bank or card
              </Button>
            )}
          </div>
          {!first && <p className="mt-2 text-[11px] text-muted-foreground"><Clock className="inline h-3 w-3 mr-1" />Show the wire instructions first.</p>}
        </div>
      )}
    </Card>
  );
}
