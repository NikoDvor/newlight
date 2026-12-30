import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Lock, Pencil, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  PACKAGE_ORDER, avgWords, buildPlan, defaultPrices, money,
  type Cadence, type Ongoing, type PackageDefaults, type PackageKey, type PlanResult,
} from "@/lib/packages";
import PlanPreview from "./PlanPreview";

export interface PlanState {
  pkg: PackageKey;
  avgClient: number;
  setup: number;
  monthly: number;
  editSetup: boolean;
  editMonthly: boolean;
  cadence: Cadence;
  paymentPlan: boolean;
  ongoing: Ongoing;
  commissionRate: number;
  commissionRateOngoing: number;
  signDate: string; // YYYY-MM-DD
  /** Dec 18 2026 switches (admins + salesmen): Payment, Service agreement, Recurring fee (all on by default), Sales tax (off). */
  payment?: boolean;
  agreement?: boolean;
  recurring?: boolean;
  taxOn?: boolean;
  taxRate?: number;
  /** Dec 29 2026: setup by bank wire (off = by card, the default). */
  setupWire?: boolean;
  /** Dec 29 2026: the client may turn Payment off on Pay & Sign (3). */
  clientPaymentChoice?: boolean;
}

/** The switches as stored on the deal (crm_deals.terms). */
export interface DealTerms { payment: boolean; agreement: boolean; recurring: boolean; tax_rate: number | null; setup_wire: boolean; client_payment_choice: boolean }
export const termsOf = (s: Pick<PlanState, "payment" | "agreement" | "recurring" | "taxOn" | "taxRate" | "setupWire" | "clientPaymentChoice">): DealTerms => ({
  payment: s.payment !== false, agreement: s.agreement !== false, recurring: s.recurring !== false,
  tax_rate: s.taxOn && Number(s.taxRate) > 0 ? Number(s.taxRate) : null,
  setup_wire: s.setupWire === true,
  client_payment_choice: s.payment !== false && s.clientPaymentChoice === true,
});

export function initialPlanState(defs: Record<PackageKey, PackageDefaults>, avgClient = 0): PlanState {
  const p = defs.growth;
  const d = defaultPrices(p, avgClient);
  const today = new Date();
  return {
    pkg: "growth", avgClient, setup: d.setup, monthly: d.monthly, editSetup: false, editMonthly: false,
    cadence: "monthly", paymentPlan: false, ongoing: "retainer", commissionRate: p.commission_rate, commissionRateOngoing: p.commission_rate_ongoing,
    signDate: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
  };
}

export function planFromState(defs: Record<PackageKey, PackageDefaults>, s: PlanState): PlanResult {
  const [y, m, d] = s.signDate.split("-").map(Number);
  return buildPlan({
    pkg: defs[s.pkg], setup: s.setup, monthly: s.monthly, cadence: s.cadence, paymentPlan: s.paymentPlan,
    ongoing: s.pkg === "growth" ? s.ongoing : "retainer", commissionRate: s.commissionRate, commissionRateOngoing: s.commissionRateOngoing,
    signDate: new Date(Date.UTC(y, m - 1, d)),
    recurring: s.recurring !== false, taxRate: termsOf(s).tax_rate ?? 0, setupWire: s.setupWire === true,
  });
}

const chip = (on: boolean) =>
  `rounded-lg border px-3 py-2 text-[12.5px] font-semibold transition-all ${on ? "border-[hsl(197,100%,55%)] bg-[hsla(197,100%,55%,.12)] text-white shadow-[0_0_16px_-6px_hsl(197,100%,55%)]" : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"}`;

function PriceField({ label, val, def, editing, onEdit, onVal, hint }: { label: string; val: number; def: number; editing: boolean; onEdit: (e: boolean) => void; onVal: (n: number) => void; hint?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-wider text-white/50">{label}</span>
        {editing ? (
          <button type="button" onClick={() => { onEdit(false); onVal(def); }} className="inline-flex items-center gap-1 text-[11px] text-white/55 hover:text-white"><RotateCcw className="h-3 w-3" />Default</button>
        ) : (
          <button type="button" onClick={() => onEdit(true)} className="inline-flex items-center gap-1 text-[11px] text-[hsl(197,100%,65%)]"><Pencil className="h-3 w-3" />Edit</button>
        )}
      </div>
      {editing ? (
        <Input type="number" min={0} value={val || ""} onChange={(e) => onVal(Number(e.target.value || 0))} className="mt-1.5 bg-white/5 border-white/10 text-white text-lg font-semibold" autoFocus />
      ) : (
        <div className="mt-1 text-xl font-bold tabular-nums text-white">{money(val)}</div>
      )}
      <div className="mt-1 flex items-center gap-2 text-[10.5px] text-white/40">
        {editing && Math.abs(val - def) > 0.5 && <span className="rounded bg-[hsla(42,100%,60%,.12)] px-1.5 py-0.5 font-bold text-[hsl(42,100%,65%)]">CUSTOM PRICE</span>}
        <span>{hint || `Default ${money(def)}`}</span>
      </div>
    </div>
  );
}

/**
 * Package + price + payment-option picker with a live dated preview.
 * Prices fill in automatically (Growth from the average client value); each has an Edit pencil for negotiated numbers.
 */
export default function PlanBuilder({ defs, value, onChange, showSignDate = false, lockAvgFromDiscovery, commission, showSwitches = false }: {
  defs: Record<PackageKey, PackageDefaults>;
  value: PlanState;
  onChange: (v: PlanState) => void;
  showSignDate?: boolean;
  lockAvgFromDiscovery?: number | null; // average client value found in Discovery numbers
  /** Dec 18 2026: whether commission may be offered to this firm (RIA / hybrid, NewLight set up, state allows). Omit = allowed (admin pricing page). */
  commission?: { ok: boolean; reason: string; note?: string };
  /** Show the Payment / Agreement / Recurring fee / Sales tax switches (Onboarding Prep (2) and the Forms wizard). */
  showSwitches?: boolean;
}) {
  const pkg = defs[value.pkg];
  const dflt = useMemo(() => defaultPrices(pkg, value.avgClient), [pkg, value.avgClient]);
  const set = (patch: Partial<PlanState>) => onChange({ ...value, ...patch });

  // Keep auto prices in sync unless the salesman edited them.
  useEffect(() => {
    const patch: Partial<PlanState> = {};
    if (!value.editSetup && value.setup !== dflt.setup) patch.setup = dflt.setup;
    if (!value.editMonthly && value.monthly !== dflt.monthly) patch.monthly = dflt.monthly;
    if (Object.keys(patch).length) onChange({ ...value, ...patch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dflt.setup, dflt.monthly, value.editSetup, value.editMonthly]);

  const plan = useMemo(() => planFromState(defs, value), [defs, value]);
  const isGrowth = value.pkg === "growth";


  // Commission can't stay picked once it's not allowed for this firm.
  useEffect(() => {
    if (commission && !commission.ok && value.ongoing === "commission") onChange({ ...value, ongoing: "retainer" });
  }, [commission?.ok, value.ongoing]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      {/* Package */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {PACKAGE_ORDER.map((k) => (
          <button key={k} type="button" onClick={() => set({ pkg: k, editSetup: false, editMonthly: false, ongoing: k === "growth" ? value.ongoing : "retainer" })}
            className={`${chip(value.pkg === k)} text-left`}>
            <div className="text-[14px]">{defs[k].label}</div>
            <div className="mt-0.5 text-[10.5px] font-normal leading-snug text-white/50">{defs[k].steps}</div>
          </button>
        ))}
      </div>

      {/* Average client value: sets the default price of every package */}
      {(
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <label className="text-[11px] uppercase tracking-wider text-white/50">Their average client value (per year)</label>
          <Input type="number" min={0} value={value.avgClient || ""} onChange={(e) => set({ avgClient: Number(e.target.value || 0) })}
            placeholder="e.g. 10000" className="mt-1.5 bg-white/5 border-white/10 text-white" />
          <p className="mt-1 text-[11px] text-white/45">
            {lockAvgFromDiscovery ? `From their Discovery numbers: ${money(lockAvgFromDiscovery)}. ` : "Revenue ÷ number of clients. "}
            {`Setup = ${avgWords(pkg.setup_multiplier)} · ${isGrowth ? "retainer" : "monthly"} = ${avgWords(pkg.monthly_multiplier)} a month.`} The monthly is then a fixed amount for the whole term.
            {" "}Insurance firms: use the commission they earn per client sale as the average client value.
          </p>
          {!value.avgClient && <p className="mt-1 text-[11px] text-[hsl(42,100%,65%)]">Enter their average client value to set the price.</p>}
        </div>
      )}

      {showSwitches && <DealSwitches value={value} set={set} />}

      {/* Payment options */}
      <div className="flex flex-wrap gap-2">
        {(["monthly", "annual"] as const).map((c) => (
          <button key={c} type="button" onClick={() => set({ cadence: c, paymentPlan: c === "monthly" ? false : value.paymentPlan, ongoing: c === "annual" ? "retainer" : value.ongoing })} className={chip(value.cadence === c)}>
            {c === "monthly" ? "Monthly" : `Annual · first ${pkg.annual_free_months ?? 3} months free`}
          </button>
        ))}
        {value.cadence === "annual" && (
          <button type="button" onClick={() => set({ paymentPlan: !value.paymentPlan })} className={chip(value.paymentPlan)}>
            Payment plan · annual in 2 payments
          </button>
        )}
        {isGrowth && value.cadence === "monthly" && (["retainer", "commission"] as const).map((o) => {
          const locked = o === "commission" && commission && !commission.ok;
          return (
            <button key={o} type="button" disabled={locked} title={locked ? commission!.reason : undefined} onClick={() => set({ ongoing: o })}
              className={`${chip(value.ongoing === o)} ${locked ? "cursor-not-allowed opacity-45" : ""} inline-flex items-center gap-1.5`}>
              {locked && <Lock className="h-3 w-3" />}
              {o === "retainer" ? "Retainer" : `Commission ${value.commissionRate}% / ${value.commissionRateOngoing}%`}
            </button>
          );
        })}
      </div>
      {isGrowth && value.cadence === "monthly" && commission && (!commission.ok || commission.note) && (
        <p className={`-mt-1 text-[11px] ${commission.ok ? "text-sky-200/80" : "text-white/45"}`}>{commission.ok ? commission.note : `Commission: ${commission.reason}`}</p>
      )}

      {/* Prices */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <PriceField label="Setup" val={value.setup} def={dflt.setup} editing={value.editSetup}
          onEdit={(e) => set({ editSetup: e })} onVal={(n) => set({ setup: n })} />
        {!(isGrowth && value.ongoing === "commission" && value.cadence === "monthly") ? (
          <PriceField label={isGrowth ? "Monthly retainer (after 90 days)" : "Monthly"} val={value.monthly} def={dflt.monthly} editing={value.editMonthly}
            onEdit={(e) => set({ editMonthly: e })} onVal={(n) => set({ monthly: n })} />
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 grid grid-cols-2 gap-2">
            <label className="text-[11px] text-white/50">Year 1 %<Input type="number" value={value.commissionRate} onChange={(e) => set({ commissionRate: Number(e.target.value || 0) })} className="mt-1 bg-white/5 border-white/10 text-white" /></label>
            <label className="text-[11px] text-white/50">After %<Input type="number" value={value.commissionRateOngoing} onChange={(e) => set({ commissionRateOngoing: Number(e.target.value || 0) })} className="mt-1 bg-white/5 border-white/10 text-white" /></label>
          </div>
        )}
      </div>

      {showSignDate && (
        <label className="block text-[11px] uppercase tracking-wider text-white/50">Example signing date
          <Input type="date" value={value.signDate} onChange={(e) => set({ signDate: e.target.value })} className="mt-1 bg-white/5 border-white/10 text-white" />
        </label>
      )}


      <PlanPreview plan={plan} />
    </div>
  );
}

// Until crm_deals.terms exists (migration pending), only the no-charge path works (the browser marks it): the switches
// that need the server (pay-only, sign-only, setup-only, tax) stay hidden so nothing looks set that isn't.
let termsProbe: Promise<boolean> | null = null;
function useTermsReady() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    termsProbe ??= Promise.resolve((supabase as any).from("crm_deals").select("terms").limit(1)).then((r: any) => !r.error).catch(() => false);
    termsProbe.then(setReady);
  }, []);
  return ready;
}

/** Dec 18 2026: the four switches. Payment + Agreement off = Pay & Sign is skipped and the deal is Won · no charge. */
function DealSwitches({ value, set }: { value: PlanState; set: (p: Partial<PlanState>) => void }) {
  const ready = useTermsReady();
  if (ready === null) return null;
  if (!ready) {
    const noCharge = value.payment === false && value.agreement === false;
    return (
      <button type="button" onClick={() => set({ payment: noCharge, agreement: noCharge })}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left ${noCharge ? "border-emerald-400/40 bg-emerald-400/[0.07]" : "border-white/10 bg-white/[0.03]"}`}>
        <span><span className="block text-[12.5px] font-semibold text-white">No charge (no payment, nothing to sign)</span>
          <span className="block text-[10.5px] text-white/45">{noCharge ? "Pay & Sign is skipped and they're Won · no charge." : "Turn on for a free client — they're marked Won with $0."}</span></span>
        <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${noCharge ? "bg-emerald-500" : "bg-white/15"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${noCharge ? "left-[18px]" : "left-0.5"}`} /></span>
      </button>
    );
  }
  const row = (label: string, hint: string, on: boolean, flip: () => void) => (
    <button type="button" onClick={flip} className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left ${on ? "border-sky-400/40 bg-sky-400/[0.07]" : "border-white/10 bg-white/[0.02]"}`}>
      <span><span className="block text-[12.5px] font-semibold text-white">{label}</span><span className="block text-[10.5px] text-white/45">{hint}</span></span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-sky-500" : "bg-white/15"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${on ? "left-[18px]" : "left-0.5"}`} /></span>
    </button>
  );
  const payment = value.payment !== false, agreement = value.agreement !== false, recurring = value.recurring !== false, tax = !!value.taxOn, wire = value.setupWire === true, choice = value.clientPaymentChoice === true;
  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="text-[11px] uppercase tracking-wider text-white/50">Payment & agreement</div>
      <div className="grid gap-2 sm:grid-cols-2">
        {row("Payment", payment ? "They pay on Pay & Sign" : "No charge — nothing is collected", payment, () => set({ payment: !payment }))}
        {row("Service agreement", agreement ? "They sign the service agreement" : "Nothing to sign", agreement, () => set({ agreement: !agreement }))}
        {row("Recurring fee", recurring ? "Monthly / commission after setup" : "Setup only — one-time", recurring, () => set({ recurring: !recurring }))}
        {row("Sales tax", tax ? "Added on top of every charge" : "No tax", tax, () => set({ taxOn: !tax }))}
        {payment && row("Client can turn payment off", choice ? "They see a Pay now switch on Pay & Sign (3) and can sign only" : "Off: they must pay on Pay & Sign (3)", choice, () => set({ clientPaymentChoice: !choice }))}
        {payment && value.cadence !== "annual" && row("Setup by wire", wire ? "They pay the setup by bank wire" : "Off: they pay the setup by card on Pay & Sign", wire, () => set({ setupWire: !wire }))}
      </div>
      {payment && wire && value.cadence !== "annual" && <p className="text-[11px] text-amber-200/80">Wire: the deal isn't paid until the wire arrives and you mark it received (Billing). Activation Meeting (4) stays locked until then.</p>}
      {tax && (
        <label className="flex items-center gap-2 text-[12px] text-white/70">Tax rate
          <Input type="number" min={0} max={20} step={0.01} value={value.taxRate ?? ""} onChange={(e) => set({ taxRate: Number(e.target.value || 0) })} placeholder="6.25" className="h-8 w-24 bg-white/5 border-white/10 text-white" />%
          {!(Number(value.taxRate) > 0) && <span className="text-[11px] text-amber-200">Enter the rate</span>}
        </label>
      )}
      {!payment && !agreement && <p className="text-[11px] text-emerald-200/90">Pay & Sign is skipped: they're marked <b>Won · no charge</b> — counts as a win, $0 revenue, no commission. Turn Payment on later if they start paying.</p>}
      {payment && !agreement && <p className="text-[11px] text-amber-200/80">Pay only, no signature. Automatic charges are harder to defend without a signed authorization.</p>}
      {!payment && agreement && <p className="text-[11px] text-white/50">Sign only — nothing is charged.</p>}
    </div>
  );
}
