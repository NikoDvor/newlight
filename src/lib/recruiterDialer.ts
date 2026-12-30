/**
 * Dec 29 2026 (Niko, from Mike's build plan): the recruiter Dialer's extra columns, filters and sorts.
 * - urgency(): a 0–100 score with the reasons shown, from the signal tier, how fresh the signal is and what happened.
 * - estFee(): an estimate only, from the firm's own fee terms (Form 4): book-based = book AUM × revenue rate × T-12 %;
 *   salaried role = midpoint of the posted pay × salaried-hire %. Nothing is shown when the inputs aren't there.
 * - matchCandidates(): candidates from his own list worth pitching to a hiring firm (place, credentials, title words).
 * - aumBand() / signal types / custodians for the filters; inRecords() for "already in your records".
 * Pure; tested in src/test/recruiterDialer.test.ts. Age and gender are never used.
 */
import type { SignalDetail } from "./signalDetail";
import { daysSince } from "./signalDetail";

export interface FeeTerms { t12_pct?: number | null; revenue_pct?: number | null; salary_pct?: number | null; min_fee?: number | null }
/** Mike's one-pager: success fee 8% of T-12. Yearly revenue ≈ 1% of AUM is the usual advisory-fee assumption. */
export const DEFAULT_FEES = { t12_pct: 8, revenue_pct: 1, salary_pct: null as number | null, min_fee: null as number | null };

export interface RLead { signal_tier?: string | null; signal_lane?: string | null; why_now?: string | null; state?: string | null; city?: string | null; business_name?: string | null }

const TIER_BASE: Record<string, number> = { A: 60, B: 40, C: 25, best_fit: 15, match: 30, rested: 10 };

export interface UrgencyPart { label: string; pts: number; why: string }
/** 0–100 urgency with every point explained (parts add up to the score, before the 0–100 cap). */
export function urgency(lead: RLead, sd: SignalDetail | null | undefined, lastSignalAt?: string | null, now = new Date()): { score: number; reasons: string[]; parts: UrgencyPart[] } {
  const parts: UrgencyPart[] = [];
  const tier = String(lead.signal_tier || "");
  const base = TIER_BASE[tier] ?? 10;
  parts.push({ label: tier ? `Tier ${tier}` : "No tier", pts: base, why: tier === "A" ? "A signal: an advisor left, a job post, an acquisition or a breakaway" : tier === "B" ? "B signal: growth, a team move or a new advisor/firm" : tier === "C" ? "C signal: timing, like a tenure milestone or succession" : "Fits his market, no fresh event" });
  const f = sd?.firm;
  const posted = daysSince(f?.role_posted_on || lastSignalAt || null, now);
  if (posted !== null) {
    const add = posted <= 3 ? 20 : posted <= 7 ? 14 : posted <= 14 ? 8 : posted <= 30 ? 3 : 0;
    if (add) parts.push({ label: posted === 0 ? "Signal today" : `Signal ${posted}d ago`, pts: add, why: "Fresher signals are worth more: up to 3 days +20, a week +14, two weeks +8, a month +3" });
  }
  if (f?.advisors_lost_12m) parts.push({ label: `Lost ${f.advisors_lost_12m} advisor${f.advisors_lost_12m === 1 ? "" : "s"}`, pts: Math.min(12, f.advisors_lost_12m * 4), why: "Each advisor lost in the last 12 months adds 4 (up to 12): they have seats to fill" });
  if (lead.signal_lane === "ma" && f?.owner_75_pct) parts.push({ label: "Owner 75%+", pts: 10, why: "One owner holds 75%+ of the firm: a succession or sale conversation" });
  const p = sd?.contacts?.[0];
  if (lead.signal_lane === "candidate") {
    const since = daysSince(p?.current_firm_since || null, now);
    if (since !== null && since < 120) parts.push({ label: "Just moved / firm changed", pts: 12, why: "Started at a new firm or their firm changed in the last 4 months: most open to talking" });
    else if (since !== null && since >= 5 * 365) parts.push({ label: `${Math.floor(since / 365)} yrs at firm`, pts: 6, why: "5+ years at the same firm: common time to look around" });
  }
  const raw = parts.reduce((a, x) => a + x.pts, 0);
  return { score: Math.max(0, Math.min(100, Math.round(raw))), reasons: parts.filter((x) => x.pts).slice(0, 3).map((x) => x.label), parts };
}

/** First dollar figure(s) in a pay text ("$160K–$210K + bonus" → midpoint 185000). */
export function payMidpoint(pay?: string | null): number | null {
  if (!pay) return null;
  const nums = [...pay.matchAll(/\$\s?(\d+(?:\.\d+)?)\s?([KkMm])?/g)].map((m) => Number(m[1]) * (/[Mm]/.test(m[2] || "") ? 1e6 : /[Kk]/.test(m[2] || "") ? 1e3 : 1)).filter((n) => n >= 1000);
  if (!nums.length) return null;
  return nums.length > 1 ? (nums[0] + nums[1]) / 2 : nums[0];
}

/** "$420M book" in the why-now line, or a book on the candidate. */
export function bookAum(lead: RLead, sd: SignalDetail | null | undefined): number | null {
  const own = (sd?.contacts?.[0] as { book_aum?: number } | undefined)?.book_aum;
  if (typeof own === "number" && own > 0) return own;
  const m = String(lead.why_now || "").match(/\$\s?(\d+(?:\.\d+)?)\s?([MB])\s?book/i);
  return m ? Number(m[1]) * (m[2].toUpperCase() === "B" ? 1e9 : 1e6) : null;
}

export interface FeeEstimate { amount: number; basis: string; steps: string[] }
const m$ = (n: number) => n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : `$${Math.round(n / 1000)}K`;
export function estFee(lead: RLead, sd: SignalDetail | null | undefined, terms?: FeeTerms | null): FeeEstimate | null {
  const t12 = terms?.t12_pct ?? DEFAULT_FEES.t12_pct, rev = terms?.revenue_pct ?? DEFAULT_FEES.revenue_pct, min = terms?.min_fee || 0;
  const withMin = (amount: number, basis: string, steps: string[]): FeeEstimate =>
    amount < min ? { amount: min, basis: `minimum fee (${basis} = ${m$(amount)})`, steps: [...steps, `Below the ${m$(min)} minimum fee, so the minimum applies`] } : { amount, basis, steps };
  const book = lead.signal_lane === "ma" ? null : bookAum(lead, sd);
  if (book && t12 && rev) {
    const t12v = book * (rev / 100), amount = Math.round(t12v * (t12 / 100));
    return withMin(amount, `${t12}% of est. T-12 (${rev}% of a ${m$(book)} book)`, [
      `Book: ${m$(book)} (${(sd?.contacts?.[0] as { book_aum?: number } | undefined)?.book_aum ? "from the lead's data" : "from the why-now line"})`,
      `Yearly revenue (T-12) ≈ ${rev}% of the book = ${m$(t12v)}`,
      `Success fee ${t12}% of T-12 = ${m$(amount)}`,
    ]);
  }
  if (lead.signal_lane === "salary" && terms?.salary_pct) {
    const mid = payMidpoint(sd?.firm?.role_pay);
    if (mid) { const amount = Math.round(mid * (terms.salary_pct / 100)); return withMin(amount, `${terms.salary_pct}% of $${Math.round(mid / 1000)}K midpoint pay`, [
      `Posted pay: ${sd?.firm?.role_pay} → midpoint $${Math.round(mid / 1000)}K`, `Salaried-hire fee ${terms.salary_pct}% = ${m$(amount)}`]); }
  }
  return null;
}
/** Why there's no estimate, in plain words. */
export function feeMissing(lead: RLead, sd: SignalDetail | null | undefined, terms?: FeeTerms | null): string {
  if (lead.signal_lane === "ma") return "M&A deals aren't estimated: the fee depends on the deal.";
  if (lead.signal_lane === "salary" && !terms?.salary_pct) return "Add your fee on salaried hires (Your fees) to estimate salaried roles.";
  if (lead.signal_lane === "salary" && !payMidpoint(sd?.firm?.role_pay)) return "No pay posted for this role yet.";
  return "No book size known for this lead yet.";
}
export const money = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1000)}K`;

export interface CandidateRef { id: string; name: string; state?: string | null; sd?: SignalDetail | null }
const WORDS = (s?: string | null) => new Set(String(s || "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !["with", "track", "senior", "associate"].includes(w)));

export function matchCandidates(firm: RLead, firmSd: SignalDetail | null | undefined, candidates: CandidateRef[], max = 3): { id: string; name: string; why: string }[] {
  if (firm.signal_lane !== "salary") return [];
  const role = firmSd?.firm?.role_posted || "";
  const wantsCfp = /cfp/i.test(role);
  const roleWords = WORDS(role);
  const scored = candidates.map((c) => {
    const p = c.sd?.contacts?.[0];
    const why: string[] = []; let s = 0;
    if (c.state && firm.state && c.state === firm.state) { s += 3; why.push(`in ${c.state}`); }
    if (wantsCfp && p?.designations?.some((d) => /cfp/i.test(d))) { s += 3; why.push("CFP®"); }
    const overlap = [...WORDS(p?.title)].filter((w) => roleWords.has(w));
    if (overlap.length) { s += 2; why.push(p?.title || ""); }
    if ((p?.years_experience || 0) >= 5) s += 1;
    return { id: c.id, name: c.name, s, why: why.join(", ") };
  }).filter((x) => x.s >= 3).sort((a, b) => b.s - a.s);
  return scored.slice(0, max).map(({ id, name, why }) => ({ id, name, why }));
}

export const AUM_BANDS = [
  { k: "lt250", l: "Under $250M", min: 0, max: 250e6 },
  { k: "250to1b", l: "$250M–$1B", min: 250e6, max: 1e9 },
  { k: "1to5b", l: "$1B–$5B", min: 1e9, max: 5e9 },
  { k: "5b", l: "$5B+", min: 5e9, max: Infinity },
] as const;
export function aumBand(aum?: number | null): string | null {
  if (typeof aum !== "number" || aum <= 0) return null;
  return AUM_BANDS.find((b) => aum >= b.min && aum < b.max)?.k || null;
}

export const SIGNAL_TYPE_LABEL: Record<string, string> = {
  job_post: "Job post", advisor_left: "Advisor left", acquisition: "Acquisition", ma: "M&A", breakaway: "Breakaway",
  fast_growth: "Fast growth", aum_growth: "AUM growth", team_move: "Team move", teammates_left: "Teammates left",
  new_advisor: "New advisor", new_ria: "New RIA", tenure_milestone: "Tenure milestone", succession: "Succession",
  ma_target: "M&A target", leadership_change: "Leadership change", firm_shrinking: "Firm shrinking",
};
export function signalTypesOf(signals: unknown): string[] {
  return [...new Set((Array.isArray(signals) ? signals : []).map((s: any) => String(s?.type || "")).filter(Boolean))];
}

const norm = (s?: string | null) => String(s || "").toLowerCase().replace(/\b(llc|inc|lp|ltd|group|the|co)\b/g, "").replace(/[^a-z0-9]/g, "");
export function inRecords(name: string | null | undefined, known: Set<string>): boolean { const n = norm(name); return !!n && known.has(n); }
export const recordKey = norm;

export type RecruiterSort = "signal" | "urgency" | "fee" | "newest" | "gap";
export const RECRUITER_SORTS: { k: RecruiterSort; l: string }[] = [
  { k: "signal", l: "Strongest signal" }, { k: "urgency", l: "Most urgent" }, { k: "fee", l: "Biggest est. fee" },
  { k: "newest", l: "Newest signal" }, { k: "gap", l: "Biggest gap (book lost)" },
];
