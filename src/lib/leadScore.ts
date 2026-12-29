// Dec 23 2026 (Niko): one lead score for the firm Dialer — hard gates first, then 0–100 from Fit, Intent, Timing, Reach,
// with the top reasons shown as chips. Weights per firm type: claude/research-3-dialer-plan-by-firm-type-2026-12-23.md (b).
// Pure and tested (src/test/firmDialer.test.ts). Rules-based on purpose: recalibrate against conversion.ts after 90 days.

export type DialerFirmType = "ria" | "advisor" | "hybrid" | "insurance" | "recruiter" | "agency" | string;

/** What the Dialer knows about a lead. Intake fields come from forms, vendors, CSV or the pool (firm_nl_bdr_leads.intake, when present). */
export interface ScoreLead {
  created_at?: string | null;
  received_at?: string | null;
  lead_source?: string | null;
  source_type?: string | null;
  phone_type?: string | null;
  callback_at?: string | null;
  why_now?: string | null;
  signal_tier?: string | null;
  estimated_annual_value?: number | null;
  pipeline_stage?: string | null;
  dead_at?: string | null;
  intake?: Record<string, any> | null;
}
export interface ScoreCtx {
  now?: Date;
  attempts?: number;
  answeredBefore?: boolean;
  lastOutcome?: string | null;
  lastOutcomeAt?: string | null;
  /** Gates — any true means "blocked", no score. */
  dnc?: boolean; optedOut?: boolean; medicareCold?: boolean; unlicensed?: boolean; mailOnly?: boolean; isTest?: boolean;
  /** Firm's account minimum (assets) for RIA fit. */
  minimumAssets?: number;
}
export interface ScoreResult { score: number | null; blocked: string | null; reasons: string[]; parts: { fit: number; intent: number; timing: number; reach: number; penalty: number } }

/** Reads an asset band or number into dollars: the band's LOWER bound ("$500k–1M" → 500,000; "$1M+" → 1,000,000). */
export function assetsOf(v: unknown): number | null {
  if (typeof v === "number" && isFinite(v)) return v;
  const m = String(v || "").replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(k|mm|m|b)?/i);
  if (!m) return null;
  const n = Number(m[1]); const u = (m[2] || "").toLowerCase();
  const out = u === "k" ? n * 1e3 : u === "m" || u === "mm" ? n * 1e6 : u === "b" ? n * 1e9 : n;
  return out > 0 ? out : null;
}
const daysSince = (iso: string | null | undefined, now: Date) => (iso ? (now.getTime() - Date.parse(iso)) / 86_400_000 : Infinity);
const isInbound = (l: ScoreLead) => /form|inbound|webhook|vendor|smartasset|zoe|datalign|everquote|website|referral|campaign|call-in/i.test(`${l.lead_source || ""} ${l.source_type || ""} ${l.intake?.pipe || ""}`);

export function scoreLead(lead: ScoreLead, firmType: DialerFirmType, ctx: ScoreCtx = {}): ScoreResult {
  const now = ctx.now || new Date();
  const parts = { fit: 0, intent: 0, timing: 0, reach: 0, penalty: 0 };
  const gate = ctx.dnc ? "Do not call" : ctx.optedOut ? "Opted out" : ctx.medicareCold ? "Medicare: no permission to contact"
    : ctx.unlicensed ? "Not licensed in their state" : ctx.mailOnly ? "Mail only" : ctx.isTest ? "Test lead" : null;
  if (gate) return { score: null, blocked: gate, reasons: [gate], parts };

  const x = lead.intake || {};
  const r: [number, string][] = [];
  const add = (k: keyof typeof parts, n: number, why?: string) => { parts[k] += n; if (why && n > 0) r.push([n, why]); };
  const assets = assetsOf(x.assets ?? x.investable_assets);
  const inbound = isInbound(lead);
  const age = String(x.age_band || "");
  const fresh = daysSince(lead.received_at || lead.created_at, now);
  const trigger = String(x.trigger || x.money_in_motion || lead.why_now || "");
  const triggerDays = daysSince(x.trigger_date || null, now);

  const t = String(firmType || "ria");
  if (t === "insurance") {
    if (x.product_line) add("fit", 15, String(x.product_line));
    if (age) add("fit", 12, `Age ${age}`);
    if (x.coverage || x.budget) add("fit", 8, "Coverage/budget stated");
    if (inbound) add("intent", 15, "Came in themselves");
    if (x.quote_requested) add("intent", 10, "Asked for a quote");
    if (x.consent_names_agency) add("intent", 5, "Consent names you");
    if (fresh < 1 / 24) add("timing", 12, "Under 1 hour old");
    if (x.renewal_date && daysSince(x.renewal_date, now) > -45 && daysSince(x.renewal_date, now) <= 0) add("timing", 8, "Renews within 45 days");
  } else if (t === "recruiter") {
    if (x.licenses) add("fit", 15, "Licences match");
    if (x.book_band || lead.estimated_annual_value) add("fit", 12, "Book size known");
    if (lead.signal_tier) add("intent", 15, `Signal ${lead.signal_tier}`);
    if (lead.why_now) add("timing", 12, lead.why_now.slice(0, 40));
    if (x.tenure_years >= 10) add("timing", 8, "10+ yrs at firm");
  } else {
    // RIA / advisor (BD) / hybrid / agency — households and business owners; business mode for plan sponsors.
    const isBiz = x.kind === "business" || x.participants != null;
    if (isBiz) {
      const p = Number(x.participants || 0);
      if (p >= 50 && p <= 500) add("fit", 15, `${p} participants`); else if (p > 0) add("fit", 8, `${p} participants`);
      if (/no advisor|none/i.test(String(x.current_advisor || ""))) add("fit", 12, "No advisor on plan");
      if (x.decision_maker) add("reach", 10, "Decision-maker named");
    } else {
      const min = ctx.minimumAssets || 250_000;
      if (assets != null && assets >= min) add("fit", 20, assets >= 1_000_000 ? `$${Math.round(assets / 1e6)}M+ assets` : `$${Math.round(assets / 1e3)}k+ assets`);
      if (/^(5|6|7)/.test(age)) add("fit", 8, `Age ${age}`);
      if (/no|unhappy|second/i.test(String(x.has_advisor || ""))) add("intent", 7, "No advisor / unhappy");
      if (t === "advisor" && x.product_interest) add("fit", 12, String(x.product_interest));
      if (t === "hybrid" && x.advisory_need) add("fit", 12, "Advisory need");
    }
    if (inbound) add("intent", 15, "Came in themselves");
    if (x.survey_depth || x.answers) add("intent", 8, "Detailed answers");
    if (trigger) add("timing", triggerDays <= 30 || !isFinite(triggerDays) ? 12 : 6, trigger.slice(0, 40));
    if (/now|asap|this month/i.test(String(x.timeline || ""))) add("timing", 8, "Timeline: now");
  }
  if (/mobile|cell/i.test(lead.phone_type || "")) add("reach", 5);
  if (ctx.answeredBefore) add("reach", 5, "Answered before");
  if (lead.callback_at) add("reach", 5, "Callback set");

  const attempts = ctx.attempts || 0;
  if (attempts > 4) add("penalty", -5 * (attempts - 4));
  if (x.shared_with && Number(x.shared_with) > 1) add("penalty", -5);
  if (/not now|need to think/i.test(ctx.lastOutcome || "") && daysSince(ctx.lastOutcomeAt, now) < 14) add("penalty", -10);
  if (lead.dead_at) add("penalty", -15);

  const cap = (n: number, m: number) => Math.max(0, Math.min(m, n));
  const total = cap(parts.fit, 35) + cap(parts.intent, 30) + cap(parts.timing, 20) + cap(parts.reach, 15) + parts.penalty;
  const reasons = r.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, w]) => w);
  return { score: Math.max(0, Math.min(100, Math.round(total))), blocked: null, reasons, parts };
}

export type Lane = "now" | "callback" | "ready" | "later" | "blocked";
export const LANE_LABEL: Record<Lane, string> = { now: "Call now — new", callback: "Callbacks due", ready: "Ready, by score", later: "Not callable yet", blocked: "Blocked" };

/** Which lane a lead sits in. speedGoalMin: the firm's speed goal (default 5). */
export function laneOf(a: { score: ScoreResult; createdAt?: string | null; callbackAt?: string | null; callable: boolean; inbound: boolean; touched: boolean }, now = new Date(), speedGoalMin = 5): Lane {
  if (a.score.blocked) return "blocked";
  if (!a.callable) return "later";
  if (a.callbackAt && Date.parse(a.callbackAt) <= now.getTime()) return "callback";
  if (a.inbound && !a.touched && a.createdAt && now.getTime() - Date.parse(a.createdAt) < speedGoalMin * 3 * 60_000) return "now";
  return "ready";
}
const LANE_ORDER: Lane[] = ["now", "callback", "ready", "later", "blocked"];

/** Today's 10: the lane order, then score, then fewer attempts. */
export function todaysTen<T extends { lane: Lane; score: ScoreResult; attempts?: number; createdAt?: string | null; callbackAt?: string | null }>(rows: T[], n = 10): T[] {
  return [...rows].filter((r) => r.lane !== "blocked" && r.lane !== "later").sort((a, b) => {
    const la = LANE_ORDER.indexOf(a.lane) - LANE_ORDER.indexOf(b.lane); if (la) return la;
    if (a.lane === "now") return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    if (a.lane === "callback") return String(a.callbackAt || "").localeCompare(String(b.callbackAt || ""));
    return (b.score.score || 0) - (a.score.score || 0) || (a.attempts || 0) - (b.attempts || 0);
  }).slice(0, n);
}

/** One line on why this lead is in Today's 10. */
export function whyToday(r: { lane: Lane; score: ScoreResult }): string {
  if (r.lane === "now") return "New lead — call within your speed goal";
  if (r.lane === "callback") return "Callback due";
  return r.score.reasons[0] ? `Score ${r.score.score} · ${r.score.reasons[0]}` : `Score ${r.score.score}`;
}
