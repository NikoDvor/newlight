/**
 * NewLight packages & billing engine — ONE source of truth for prices and charge schedules.
 * Pure TypeScript (no imports): this exact file is copied to supabase/functions/_shared/packages.ts
 * so the app, Pay & Sign and the billing runner always agree. Keep the two copies identical.
 *
 * Packages (prices re-set Dec 4, 2026 by Niko; no price floors, no ceilings — salesmen can edit prices on Onboarding Prep (2)):
 *   growth          Steps 1+2 (Get Found + Fill the Calendar).  Setup = 1 × average client value. 90-day guarantee.
 *                   Then 0.5 × average client per month (retainer, raised Dec 5 2026) OR commission 25% yr-1 / 10% after.
 *   command_center  Step 3.  setup = 1 × average client value, monthly = 0.75 × average client value. No guarantee, no commission.
 *   enterprise      Steps 1+2+3 (+ exclusive metro market + dedicated strategist). setup = 1.25 × average client value, monthly = 1 × average client value.
 *   No minimum ad budget (Nov 7, 2026): Growth clients pay the ad platforms directly at a level NewLight recommends in writing.
 *   "Average client value" = the firm's yearly revenue ÷ its number of clients (Discovery numbers). The monthly amount is
 *   worked out once at signing and is then a FIXED dollar amount (it never moves with the client's revenue or AUM).
 *
 * Billing rules:
 *   - Monthly charges on the 1st (Pacific). First charge = partial month (start → month end) + next full month.
 *   - Growth monthly starts after the later of: guarantee end (day 90) / "Made it back".
 *   - Annual (all packages): the first quarter is FREE (3 months), paid by WIRE on the signing date, renews on that date every year.
 *       growth   yr1 = setup + 6 × monthly  (months 1–3 are the guarantee, months 4–6 free)
 *       command_center / enterprise yr1 = setup + 9 × monthly  (12 months with the first 3 free — monthly billing would be setup + 12)
 *       every year after = 12 × monthly (no free months after year one)
 *   - Payment plan (ANNUAL only, no extra cost): the first-year annual amount in 2 equal wires, 30 days apart.
 *       The setup is always paid in full; monthly billing has no payment plan.
 *       (Payment 2 is stored with kind "setup_installment_2" so no DB change was needed; its label says "Annual — payment 2 of 2".)
 *   - Setup method: growth → Stripe; command_center / enterprise → wire.  All monthly / commission → Stripe.
 */

export type PackageKey = "growth" | "command_center" | "enterprise";
export type Cadence = "monthly" | "annual";
export type Ongoing = "retainer" | "commission";
export type Method = "stripe" | "wire";

export interface PackageDefaults {
  key: PackageKey;
  label: string;
  steps: string;
  setup_fee: number | null;        // fixed packages
  monthly_fee: number | null;      // fixed packages
  setup_multiplier: number;        // growth: × average client
  monthly_multiplier: number;      // growth: × average client
  min_avg_client: number;          // growth floor
  commission_rate: number;         // %
  commission_rate_ongoing: number; // %
  annual_discount_pct: number;     // 0 (replaced by annual_free_months, Dec 4 2026)
  annual_free_months: number;      // 3 — free months in the first annual year
  payment_plan_markup_pct: number; // 0 (payment plan has no extra cost since Dec 4 2026)
  discount_approval_pct: number;   // 15
  guarantee_days: number;          // 90 (growth only)
  min_ad_budget: number | null;
}

export const DEFAULT_PACKAGES: Record<PackageKey, PackageDefaults> = {
  growth: {
    key: "growth", label: "Growth", steps: "Steps 1 + 2 · Get Found, Fill the Calendar — organic visibility plus paid campaigns turned into booked meetings",
    setup_fee: null, monthly_fee: null, setup_multiplier: 1, monthly_multiplier: 0.5, min_avg_client: 0,
    commission_rate: 25, commission_rate_ongoing: 10, annual_discount_pct: 0, annual_free_months: 3, payment_plan_markup_pct: 0,
    discount_approval_pct: 15, guarantee_days: 90, min_ad_budget: null,
  },
  command_center: {
    key: "command_center", label: "Command Center", steps: "Step 3 · Win the Client — their own Command Center app and pipeline",
    setup_fee: null, monthly_fee: null, setup_multiplier: 1, monthly_multiplier: 0.75, min_avg_client: 0,
    commission_rate: 0, commission_rate_ongoing: 0, annual_discount_pct: 0, annual_free_months: 3, payment_plan_markup_pct: 0,
    discount_approval_pct: 15, guarantee_days: 0, min_ad_budget: null,
  },
  enterprise: {
    key: "enterprise", label: "Enterprise", steps: "Steps 1 + 2 + 3 · Get Found, Fill the Calendar, Win the Client — plus an exclusive market and a dedicated strategist",
    setup_fee: null, monthly_fee: null, setup_multiplier: 1.25, monthly_multiplier: 1, min_avg_client: 0,
    commission_rate: 0, commission_rate_ongoing: 0, annual_discount_pct: 0, annual_free_months: 3, payment_plan_markup_pct: 0,
    discount_approval_pct: 15, guarantee_days: 0, min_ad_budget: null,
  },
};

export const PACKAGE_ORDER: PackageKey[] = ["growth", "command_center", "enterprise"];

export const round2 = (n: number) => Math.round(n * 100) / 100;
/** "1 average client", "0.5 × average client", "1.25 average clients" — for help text. */
export const avgWords = (mult: number) =>
  mult === 1 ? "1 average client" : Number.isInteger(mult) ? `${mult} average clients` : `${mult} × average client`;
export const money = (n: number | null | undefined, cents = false) =>
  n == null ? "—" : "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

/**
 * Default setup + monthly for a package. A fixed fee (setup_fee / monthly_fee) wins; otherwise the amount is
 * average client value × the multiplier. min_avg_client is an optional floor (0 = none, the default).
 */
export function defaultPrices(d: PackageDefaults, avgClient: number | null): { setup: number; monthly: number } {
  const avg = Math.max(Number(d.min_avg_client || 0), Number(avgClient || 0));
  const setup = d.setup_fee != null ? Number(d.setup_fee) : avg * Number(d.setup_multiplier || 0);
  const monthly = d.monthly_fee != null ? Number(d.monthly_fee) : avg * Number(d.monthly_multiplier || 0);
  return { setup: round2(setup), monthly: round2(monthly) };
}

export interface PlanInput {
  pkg: PackageDefaults;
  setup: number;
  monthly: number;
  cadence: Cadence;
  paymentPlan: boolean;          // annual cadence only: first-year annual in 2 equal wires
  ongoing: Ongoing;              // growth only; others always retainer
  commissionRate?: number;
  commissionRateOngoing?: number;
  signDate: Date;                // date of signing / first payment
  madeBackDate?: Date | null;    // growth: when "Made it back" was confirmed (preview assumes by day 90)
  /** Dec 18 2026 switches (Onboarding Prep (2)): false = setup only, no monthly / commission / renewal and no guarantee. */
  recurring?: boolean;
  /** Sales tax in percent (e.g. 6.25), added on top of every charge; 0 / undefined = no tax. */
  taxRate?: number;
  /** Dec 29 2026 (Niko): setup is paid by card unless this is on (the "Setup by wire" switch). Annual stays wire. */
  setupWire?: boolean;
}

export interface ChargeLine {
  date: string;                  // YYYY-MM-DD
  kind: "setup" | "setup_installment_1" | "setup_installment_2" | "monthly" | "annual" | "annual_renewal" | "commission";
  method: Method;
  amount: number | null;         // null = depends on revenue (commission)
  label: string;
  covers?: string;
  /** Sales tax on this charge (on top of amount). Commission: worked out when charged, at taxRate. */
  tax?: number;
}

export interface PlanResult {
  lines: ChargeLine[];
  milestones: { date: string; label: string }[];
  annualFirst: number | null;
  annualRenewal: number | null;
  paymentPlanTotal: number | null;
  firstYearTotal: number | null; // known amounts in the first 12 months (null if commission)
  billingStart: string | null;   // date ongoing billing starts (growth after guarantee)
  guaranteeEnds: string | null;
  taxRate?: number;              // percent, when sales tax is on
  firstYearTax?: number | null;  // tax on the known first-year charges
}

// ─── date helpers (calendar dates; UTC-safe) ───────────────────────────────
export function ymd(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
/** Calendar date in Pacific time for an instant. */
export function pacificDate(at: Date = new Date()): Date {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  return parseYmd(p);
}
export function addDaysUTC(d: Date, n: number): Date { const x = new Date(d.getTime()); x.setUTCDate(x.getUTCDate() + n); return x; }
export function addMonthsUTC(d: Date, n: number): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(d.getUTCDate(), last));
  return x;
}
export function addYearsUTC(d: Date, n: number): Date { return addMonthsUTC(d, 12 * n); }
export const daysInMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
export const firstOfNextMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
const fmtShort = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthName = (d: Date) => d.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });

/**
 * First monthly charge for service starting on `start`:
 * charged on the next 1st (or on `start` itself if it IS the 1st) = partial (start → month end) + the next full month.
 */
export function firstMonthlyCharge(start: Date, monthly: number): { date: Date; amount: number; partial: number; covers: string } {
  if (start.getUTCDate() === 1) {
    return { date: start, amount: round2(monthly), partial: 0, covers: monthName(start) };
  }
  const dim = daysInMonth(start);
  const daysLeft = dim - start.getUTCDate() + 1;
  const partial = round2(monthly * daysLeft / dim);
  const next = firstOfNextMonth(start);
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), dim));
  return { date: next, amount: round2(partial + monthly), partial, covers: `${fmtShort(start)}–${fmtShort(lastDay)} partial + ${monthName(next)}` };
}

/** Annual: setup + the paid months of year one (the first quarter is free), then 12 months a year after. */
export function annualAmounts(pkg: PackageDefaults, setup: number, monthly: number) {
  const free = Number(pkg.annual_free_months ?? 3);
  const f = 1 - Number(pkg.annual_discount_pct || 0) / 100;
  // Paying monthly, year one is setup + 9 monthly charges for Growth (after the 90-day guarantee) and setup + 12 for the others.
  const months = Math.max(0, (pkg.key === "growth" ? 9 : 12) - free);
  return { first: round2((setup + months * monthly) * f), renewal: round2(12 * monthly * f), months, free };
}

/** Wording for what the first annual payment covers. */
export function annualCovers(pkg: PackageDefaults): string {
  const a = annualAmounts(pkg, 0, 0);
  return pkg.key === "growth"
    ? `Setup + ${a.months} months (the 90-day guarantee, then ${a.free} months free)`
    : `Setup + ${a.months} months (first ${a.free} months free)`;
}

/** Dec 29 2026 (Niko): setup is paid by card for every package by default; "Setup by wire" switches it to a wire. */
export function setupMethod(_pkg: PackageKey, wire = false): Method { return wire ? "wire" : "stripe"; }

/** Builds the full dated schedule for the first ~13 months (+ next renewal for annual). */
function buildPlanBase(p: PlanInput): PlanResult {
  const sign = new Date(Date.UTC(p.signDate.getUTCFullYear(), p.signDate.getUTCMonth(), p.signDate.getUTCDate()));
  const lines: ChargeLine[] = [];
  const milestones: { date: string; label: string }[] = [];
  const key = p.pkg.key;
  const isGrowth = key === "growth";
  const ongoing: Ongoing = isGrowth ? p.ongoing : "retainer";
  let annualFirst: number | null = null, annualRenewal: number | null = null, planTotal: number | null = null;
  let guaranteeEnds: string | null = null, billingStart: string | null = null;

  if (isGrowth) {
    const g = addDaysUTC(sign, p.pkg.guarantee_days);
    guaranteeEnds = ymd(g);
    milestones.push({ date: ymd(sign), label: "Guarantee starts (first payment received)" });
    milestones.push({ date: guaranteeEnds, label: `${p.pkg.guarantee_days}-day guarantee ends` });
  }

  if (p.cadence === "annual") {
    const a = annualAmounts(p.pkg, p.setup, p.monthly);
    annualFirst = a.first; annualRenewal = a.renewal;
    const covers = annualCovers(p.pkg);
    if (p.paymentPlan) {
      planTotal = a.first;
      const half = round2(a.first / 2);
      lines.push({ date: ymd(sign), kind: "annual", method: "wire", amount: half, label: "Annual — payment 1 of 2", covers });
      lines.push({ date: ymd(addDaysUTC(sign, 30)), kind: "setup_installment_2", method: "wire", amount: round2(a.first - half), label: "Annual — payment 2 of 2", covers });
    } else {
      lines.push({ date: ymd(sign), kind: "annual", method: "wire", amount: a.first, label: "Annual — first year", covers });
    }
    lines.push({ date: ymd(addYearsUTC(sign, 1)), kind: "annual_renewal", method: "wire", amount: a.renewal, label: "Annual renewal", covers: "12 months" });
    milestones.push({ date: ymd(addYearsUTC(sign, 1)), label: "Annual renews (every year on this date)" });
    return { lines, milestones, annualFirst, annualRenewal, paymentPlanTotal: planTotal, firstYearTotal: a.first, billingStart: null, guaranteeEnds };
  }

  // Setup — always paid in full (the payment plan applies only to annual).
  const sm = setupMethod(key, !!p.setupWire);
  lines.push({ date: ymd(sign), kind: "setup", method: sm, amount: round2(p.setup), label: "Setup" });

  // Ongoing start
  let start: Date;
  if (isGrowth) {
    const g = addDaysUTC(sign, p.pkg.guarantee_days);
    start = p.madeBackDate && p.madeBackDate > g ? new Date(Date.UTC(p.madeBackDate.getUTCFullYear(), p.madeBackDate.getUTCMonth(), p.madeBackDate.getUTCDate())) : g;
    milestones.push({ date: ymd(start), label: "Made it back → ongoing billing starts" });
  } else {
    start = sign;
  }
  billingStart = ymd(start);

  const horizon = addYearsUTC(sign, 1);
  if (ongoing === "retainer") {
    const first = firstMonthlyCharge(start, p.monthly);
    lines.push({ date: ymd(first.date), kind: "monthly", method: "stripe", amount: first.amount, label: "Monthly — first charge", covers: first.covers });
    let d = addMonthsUTC(first.date, 1);
    while (d < horizon) {
      lines.push({ date: ymd(d), kind: "monthly", method: "stripe", amount: round2(p.monthly), label: "Monthly", covers: monthName(d) });
      d = addMonthsUTC(d, 1);
    }
  } else {
    let d = firstOfNextMonth(start);
    while (d < horizon) {
      lines.push({ date: ymd(d), kind: "commission", method: "stripe", amount: null, label: "Commission",
        covers: `${p.commissionRate ?? p.pkg.commission_rate}% of last month's revenue from new clients we brought in (yr 1), then ${p.commissionRateOngoing ?? p.pkg.commission_rate_ongoing}%` });
      d = addMonthsUTC(d, 1);
    }
  }

  lines.sort((x, y) => x.date.localeCompare(y.date));
  const known = lines.filter((l) => l.amount != null && parseYmd(l.date) < horizon).reduce((s, l) => s + (l.amount || 0), 0);
  return {
    lines, milestones, annualFirst: null, annualRenewal: null, paymentPlanTotal: planTotal,
    firstYearTotal: ongoing === "commission" ? null : round2(known), billingStart, guaranteeEnds,
  };
}

/** Taxes a pre-tax amount at `rate` percent (rounded to cents). */
export const taxOn = (amount: number, rate?: number | null) => (rate && rate > 0 ? round2(amount * rate / 100) : 0);

/**
 * The schedule with the Onboarding Prep (2) switches applied (Dec 18 2026):
 *  - recurring false: only the first payment(s) — no monthly, commission or annual renewal, and no guarantee milestones.
 *  - taxRate: every known charge gets `tax` on top (amount stays pre-tax); commission is taxed when it's worked out.
 */
export function buildPlan(p: PlanInput): PlanResult {
  const base = buildPlanBase(p);
  let lines = base.lines, milestones = base.milestones;
  let out: PlanResult = base;
  if (p.recurring === false) {
    lines = lines.filter((l) => !["monthly", "commission", "annual_renewal"].includes(l.kind));
    milestones = milestones.filter((m) => !/guarantee|Made it back|renews/i.test(m.label));
    const known = lines.reduce((t, l) => t + (l.amount || 0), 0);
    out = { ...base, lines, milestones, annualRenewal: null, billingStart: null, guaranteeEnds: null, firstYearTotal: round2(known) };
  }
  const rate = Number(p.taxRate || 0);
  if (rate > 0) {
    const horizon = addYearsUTC(p.signDate, 1);
    const taxed = out.lines.map((l) => (l.amount != null ? { ...l, tax: taxOn(l.amount, rate) } : l));
    const firstYearTax = round2(taxed.filter((l) => l.amount != null && parseYmd(l.date) < horizon).reduce((t, l) => t + (l.tax || 0), 0));
    out = { ...out, lines: taxed, taxRate: rate, firstYearTax };
  }
  return out;
}

/** True when an entered price is more than discount_approval_pct below its default. */
export function needsApproval(pkg: PackageDefaults, setup: number, monthly: number, defaults: { setup: number; monthly: number }) {
  const lim = 1 - pkg.discount_approval_pct / 100;
  return (defaults.setup > 0 && setup < defaults.setup * lim) || (defaults.monthly > 0 && monthly < defaults.monthly * lim);
}

/** Merge DB overrides (nl_package_defaults rows) onto the built-in defaults. */
export function mergeDefaults(rows: Partial<PackageDefaults>[] | null | undefined): Record<PackageKey, PackageDefaults> {
  const out: Record<PackageKey, PackageDefaults> = JSON.parse(JSON.stringify(DEFAULT_PACKAGES));
  for (const r of rows || []) {
    if (!r.key || !(r.key in out)) continue;
    const k = r.key as PackageKey;
    for (const [f, v] of Object.entries(r)) if (v !== null && v !== undefined && f in out[k]) (out[k] as any)[f] = typeof (out[k] as any)[f] === "number" ? Number(v) : v;
    // Setup and monthly for every package are multiples of the average client; a fixed dollar amount can't be stored as an override.
    out[k].setup_fee = null;
    out[k].monthly_fee = null;
  }
  return out;
}
