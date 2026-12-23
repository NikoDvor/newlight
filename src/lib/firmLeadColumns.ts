// Dec 23 2026 (Niko): the firm Dialer's tailored columns and one-page briefing, by firm type.
// Spec: claude/research-3-dialer-plan-by-firm-type-2026-12-23.md (a) and (c); plan: claude/sub-account-dialer-build-plan-2026-12-23.md.
// Pure and tested (src/test/firmDialer.test.ts). Values come from the lead row and its intake JSON (firm_nl_bdr_leads.intake).

export type LeadMode = "person" | "business";
export interface ColLead { [k: string]: any; intake?: Record<string, any> | null }
export interface DialerColumn { key: string; label: string; value: (l: ColLead) => string }

const ix = (l: ColLead, ...keys: string[]) => { for (const k of keys) { const v = l.intake?.[k] ?? l[k]; if (v != null && v !== "") return String(v); } return ""; };

/** Person mode for households/individuals; business mode for plan sponsors, companies, hiring firms. */
export function modeOf(l: ColLead): LeadMode {
  const k = l.intake?.kind || l.lead_kind;
  if (k === "business" || k === "person") return k;
  return l.intake?.participants != null || l.intake?.plan_assets != null ? "business" : "person";
}

const PERSON_COLS: Record<string, DialerColumn[]> = {
  ria: [
    { key: "assets", label: "Investable assets", value: (l) => ix(l, "assets", "investable_assets") },
    { key: "trigger", label: "Money in motion", value: (l) => ix(l, "trigger", "money_in_motion", "why_now") },
    { key: "timeline", label: "Timeline", value: (l) => ix(l, "timeline") },
    { key: "has_advisor", label: "Has an advisor?", value: (l) => ix(l, "has_advisor") },
    { key: "age_band", label: "Age band", value: (l) => ix(l, "age_band") },
  ],
  advisor: [
    { key: "product_interest", label: "Product interest", value: (l) => ix(l, "product_interest") },
    { key: "assets", label: "Investable assets", value: (l) => ix(l, "assets", "investable_assets") },
    { key: "trigger", label: "Money in motion", value: (l) => ix(l, "trigger", "money_in_motion", "why_now") },
    { key: "channel", label: "Approved channel", value: (l) => ix(l, "approved_channel") || "Calls only" },
    { key: "state", label: "State", value: (l) => ix(l, "state") },
  ],
  hybrid: [
    { key: "advisory_need", label: "Advisory or brokerage?", value: (l) => ix(l, "advisory_need") },
    { key: "assets", label: "Investable assets", value: (l) => ix(l, "assets", "investable_assets") },
    { key: "trigger", label: "Money in motion", value: (l) => ix(l, "trigger", "money_in_motion", "why_now") },
    { key: "timeline", label: "Timeline", value: (l) => ix(l, "timeline") },
    { key: "channel", label: "Approved channel", value: (l) => ix(l, "approved_channel") || "Calls only" },
  ],
  insurance: [
    { key: "product_line", label: "Product line", value: (l) => ix(l, "product_line") },
    { key: "state", label: "State", value: (l) => ix(l, "state") },
    { key: "age_band", label: "Age band", value: (l) => ix(l, "age_band") },
    { key: "coverage", label: "Coverage / budget", value: (l) => ix(l, "coverage", "budget") },
    { key: "consent", label: "Consent record", value: (l) => (l.intake?.consent_cert || l.intake?.consent_text ? "✓ on file" : "—") },
  ],
  recruiter: [
    { key: "current_firm", label: "Current firm + tenure", value: (l) => [ix(l, "current_firm"), ix(l, "tenure_years") && `${ix(l, "tenure_years")} yrs`].filter(Boolean).join(" · ") },
    { key: "signal", label: "Move signal", value: (l) => ix(l, "why_now", "move_signal") },
    { key: "book", label: "Book / AUM band", value: (l) => ix(l, "book_band") },
    { key: "licenses", label: "Licences", value: (l) => ix(l, "licenses") },
  ],
};
const BUSINESS_COLS: DialerColumn[] = [
  { key: "participants", label: "Participants", value: (l) => ix(l, "participants") },
  { key: "plan_assets", label: "Plan assets", value: (l) => ix(l, "plan_assets") },
  { key: "current_advisor", label: "Current advisor / recordkeeper", value: (l) => [ix(l, "current_advisor"), ix(l, "recordkeeper")].filter(Boolean).join(" · ") },
  { key: "trigger", label: "Trigger", value: (l) => ix(l, "trigger", "why_now") },
  { key: "filed", label: "Filed", value: (l) => ix(l, "filed_at", "trigger_date") },
];

/** The 3–5 tailored columns for a firm type and mode (the 8 core columns are fixed in the grid). */
export function columnsFor(firmType: string | null | undefined, mode: LeadMode = "person"): DialerColumn[] {
  if (mode === "business") return BUSINESS_COLS;
  return PERSON_COLS[String(firmType || "ria")] || PERSON_COLS.ria;
}

/** Firm types that use the person-mode Dialer (everything except NewLight's own B2B selling). */
export const PERSON_DIALER_TYPES = new Set(["ria", "advisor", "hybrid", "insurance", "recruiter", "agency"]);

export interface Briefing { header: string; theirWords: string; facts: { label: string; value: string }[]; ask: string[]; avoid: string[]; compliance: string[] }

/** The one-page pre-call briefing. Facts only from the lead; never invented. Suggested lines are static per type (AI lines come later, through aiGateway + compliance scan). */
export function buildBriefing(l: ColLead, firmType: string | null | undefined, opts: { score?: { score: number | null; reasons: string[] }; localTime?: string; contact?: string[] } = {}): Briefing {
  const mode = modeOf(l);
  const cols = columnsFor(firmType, mode).map((c) => ({ label: c.label, value: c.value(l) })).filter((f) => f.value);
  const t = String(firmType || "ria");
  const name = l.owner_name || l.business_name || "Lead";
  const header = [name, l.business_name && l.owner_name ? l.business_name : "", opts.localTime ? `${opts.localTime} their time` : "", opts.score?.score != null ? `Score ${opts.score.score}` : ""].filter(Boolean).join(" · ");
  const theirWords = ix(l, "their_words", "message", "answers") || l.customer_notes || "";
  const ASK: Record<string, string[]> = {
    ria: ["What prompted you to reach out now?", "What would a great outcome look like a year from now?", "Who else is part of this decision?"],
    advisor: ["What are you hoping to do with these accounts?", "Where are the accounts held today?", "What matters most to you in how it's managed?"],
    hybrid: ["Are you looking for ongoing planning or help with one decision?", "Where are things held today?", "Who else should be on the call?"],
    insurance: ["What's got you looking at coverage now?", "Who would this protect?", "What monthly amount feels comfortable?"],
    recruiter: ["How are things at the firm right now?", "What would make a move worth it?", "What does your book look like today?"],
  };
  const AVOID: Record<string, string[]> = {
    ria: ["Promising returns or performance", "Recommending anything before a discovery meeting"],
    advisor: ["Recommending a product before gathering their profile (Reg BI)", "Texting unless your firm approved and archives it"],
    hybrid: ["Mixing advisory and brokerage pitches", "Texting unless approved and archived"],
    insurance: ["Quoting or naming plans before you're licensed in their state", "Medicare benefits before the TPMO disclaimer"],
    recruiter: ["Asking their age", "Promising a specific deal"],
  };
  const businessAsk = ["Who handles the company's retirement plan today?", "How do employees feel about the plan?", "When does the plan get reviewed?"];
  return {
    header, theirWords,
    facts: [{ label: "Source", value: [l.lead_source, l.source_type].filter(Boolean).join(" · ") }, ...cols, { label: "Why now", value: l.why_now || "" }].filter((f) => f.value),
    ask: mode === "business" ? businessAsk : (ASK[t] || ASK.ria),
    avoid: AVOID[t] || AVOID.ria,
    compliance: opts.contact || [],
  };
}
