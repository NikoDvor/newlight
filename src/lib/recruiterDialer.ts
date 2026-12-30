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

export interface FeeTerms { t12_pct?: number | null; revenue_pct?: number | null; salary_pct?: number | null }
/** Mike's one-pager: success fee 8% of T-12. Yearly revenue ≈ 1% of AUM is the usual advisory-fee assumption. */
export const DEFAULT_FEES: Required<FeeTerms> = { t12_pct: 8, revenue_pct: 1, salary_pct: null as unknown as number };

export interface RLead { signal_tier?: string | null; signal_lane?: string | null; why_now?: string | null; state?: string | null; city?: string | null; business_name?: string | null }

const TIER_BASE: Record<string, number> = { A: 60, B: 40, C: 25, best_fit: 15, match: 30, rested: 10 };

export function urgency(lead: RLead, sd: SignalDetail | null | undefined, lastSignalAt?: string | null, now = new Date()): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let s = TIER_BASE[String(lead.signal_tier || "")] ?? 10;
  if (lead.signal_tier) reasons.push(`Tier ${lead.signal_tier}`);
  const f = sd?.firm;
  const posted = daysSince(f?.role_posted_on || lastSignalAt || null, now);
  if (posted !== null) {
    const add = posted <= 3 ? 20 : posted <= 7 ? 14 : posted <= 14 ? 8 : posted <= 30 ? 3 : 0;
    if (add) { s += add; reasons.push(posted === 0 ? "Signal today" : `Signal ${posted}d ago`); }
  }
  if (f?.advisors_lost_12m) { s += Math.min(12, f.advisors_lost_12m * 4); reasons.push(`Lost ${f.advisors_lost_12m} advisor${f.advisors_lost_12m === 1 ? "" : "s"}`); }
  if (lead.signal_lane === "ma" && f?.owner_75_pct) { s += 10; reasons.push("Owner 75%+"); }
  const p = sd?.contacts?.[0];
  if (lead.signal_lane === "candidate") {
    const since = daysSince(p?.current_firm_since || null, now);
    if (since !== null && since < 120) { s += 12; reasons.push("Just moved / firm changed"); }
    else if (since !== null && since >= 5 * 365) { s += 6; reasons.push(`${Math.floor(since / 365)} yrs at firm`); }
  }
  return { score: Math.max(0, Math.min(100, Math.round(s))), reasons: reasons.slice(0, 3) };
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

export function estFee(lead: RLead, sd: SignalDetail | null | undefined, terms?: FeeTerms | null): { amount: number; basis: string } | null {
  const t12 = terms?.t12_pct ?? DEFAULT_FEES.t12_pct, rev = terms?.revenue_pct ?? DEFAULT_FEES.revenue_pct;
  const book = lead.signal_lane === "ma" ? null : bookAum(lead, sd);
  if (book && t12 && rev) {
    const amount = Math.round(book * (rev / 100) * (t12 / 100));
    return { amount, basis: `${t12}% of est. T-12 (${rev}% of a $${book >= 1e9 ? (book / 1e9).toFixed(1) + "B" : Math.round(book / 1e6) + "M"} book)` };
  }
  if (lead.signal_lane === "salary" && terms?.salary_pct) {
    const mid = payMidpoint(sd?.firm?.role_pay);
    if (mid) return { amount: Math.round(mid * (terms.salary_pct / 100)), basis: `${terms.salary_pct}% of $${Math.round(mid / 1000)}K midpoint pay` };
  }
  return null;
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
