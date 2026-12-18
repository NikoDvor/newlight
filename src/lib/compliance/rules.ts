/**
 * Compliance rule library (Dec 17 2026, Niko). The automatic checker behind every "Run compliance check" button:
 * the AI Growth Advisor, each Outreach module, Google Business Profile / LinkedIn and the firm Approval Queue.
 *
 * Built from the Dec 2026 research report (SEC Rule 206(4)-1 + staff FAQs + risk alerts Sept 2022 → Dec 2025,
 * SEC enforcement sweeps 2023–2025, FINRA Rule 2210 + FAQs + Reg Notice 17-18 + 2026 oversight report, Reg BI,
 * Advisers Act §208, CFP Board marks guide, NASAA senior-designation model rule, NAIC Model 570, FTC Consumer Review
 * Rule 16 CFR 465, FDIC Part 328, 42 U.S.C. 1320b-10).
 *
 * Severity:
 *   block  — prohibited or indefensible. The content can't be approved or used until it's changed (hard stop).
 *   fix    — allowed only with the required disclosure or substantiation on file.
 *   review — depends on context; a compliance officer / principal must look at it.
 *
 * IMPORTANT: a clean scan never means "compliant". The firm's CCO or registered principal approves. Never label
 * output as compliant, approved or SEC/FINRA compliant.
 */

export type Severity = "block" | "fix" | "review";
/** Regulatory regime. "bd" = broker-dealer affiliated advisor (firm_type "advisor"). */
export type Regime = "ria" | "bd" | "hybrid" | "insurance";
export type Channel = "website" | "landing" | "seo" | "ads" | "social" | "linkedin" | "gbp" | "email" | "text" | "video" | "research" | "other";

export const SEV_RANK: Record<Severity, number> = { block: 3, fix: 2, review: 1 };
export const SEV_LABEL: Record<Severity, string> = { block: "Not allowed", fix: "Needs disclosure / proof", review: "Compliance review" };

export const CHANNELS: { k: Channel; l: string }[] = [
  { k: "website", l: "Website page" }, { k: "landing", l: "Landing page" }, { k: "seo", l: "SEO / location page" },
  { k: "ads", l: "Paid ad" }, { k: "social", l: "Social post" }, { k: "linkedin", l: "LinkedIn" },
  { k: "gbp", l: "Google Business Profile / review reply" }, { k: "email", l: "Email" }, { k: "text", l: "Text message" },
  { k: "video", l: "Video / podcast script" }, { k: "research", l: "Research / internal notes" }, { k: "other", l: "Other" },
];
/** Channels that reach many people at once (mass audience): hypothetical performance is never OK here. */
export const MASS_CHANNELS: Channel[] = ["website", "landing", "seo", "ads", "social", "linkedin", "gbp", "email", "video"];
/** Short-form channels with no room for full performance disclosure. */
export const SHORT_CHANNELS: Channel[] = ["ads", "social", "linkedin", "gbp", "text"];

export const REGIMES: { k: Regime; l: string }[] = [
  { k: "ria", l: "RIA (SEC or state-registered adviser)" },
  { k: "bd", l: "Broker-dealer rep (FINRA)" },
  { k: "hybrid", l: "Hybrid RIA + broker-dealer" },
  { k: "insurance", l: "Insurance agency" },
];
/** clients.firm_type → regime. */
export function regimeFor(firmType?: string | null): Regime {
  if (firmType === "advisor") return "bd";
  if (firmType === "hybrid") return "hybrid";
  if (firmType === "insurance") return "insurance";
  return "ria";
}

export type Category =
  | "superlatives" | "guarantees" | "performance" | "testimonials" | "ratings" | "credentials" | "regulators"
  | "fees" | "conflicts" | "urgency" | "tax" | "insurance" | "retirement" | "ai-crypto-esg" | "comparisons" | "privacy" | "reviews";

export const CATEGORIES: { k: Category; l: string; blurb: string }[] = [
  { k: "superlatives", l: "Best / top / #1 claims", blurb: "\"Best advisor in Austin\", \"#1 wealth manager\", \"most trusted\": claims nobody can prove." },
  { k: "guarantees", l: "Guarantees & safety", blurb: "\"Guaranteed\", \"risk-free\", \"can't lose\", \"protect your principal\"." },
  { k: "performance", l: "Performance & predictions", blurb: "Return numbers, \"beat the market\", backtests, projections, track records." },
  { k: "testimonials", l: "Testimonials & endorsements", blurb: "Client quotes, star ratings, influencers, \"as seen on\", celebrity mentions." },
  { k: "reviews", l: "Review requests", blurb: "Asking for 5 stars, rewarding reviews, filtering out bad ones." },
  { k: "ratings", l: "Awards & rankings", blurb: "Forbes, Barron's, Five Star, \"award-winning\": allowed only with full disclosure." },
  { k: "credentials", l: "Titles & credentials", blurb: "CFP® mark misuse, \"RIA\" after a name, senior designations, \"expert\"." },
  { k: "regulators", l: "Regulator & government", blurb: "\"SEC approved\", \"FINRA certified\", regulator logos, Social Security / Medicare affiliation." },
  { k: "fees", l: "Free, fees & costs", blurb: "\"Free\", \"no fees\", \"fee-only\", \"lowest cost\"." },
  { k: "conflicts", l: "Conflicts, independence & fiduciary", blurb: "\"Conflict-free\", \"unbiased\", \"fiduciary\" as a selling point." },
  { k: "urgency", l: "Urgency & fear", blurb: "\"Act now\", \"limited spots\", \"the crash is coming\"." },
  { k: "tax", l: "Tax claims", blurb: "\"Tax-free\", \"avoid taxes\", tax-loss harvesting claims." },
  { k: "insurance", l: "Insurance & annuities", blurb: "Calling insurance an investment or savings plan, \"bonus\", \"CD annuity\"." },
  { k: "retirement", l: "Retirement & seniors", blurb: "\"Retire worry-free\", \"never run out of money\", Social Security maximization." },
  { k: "ai-crypto-esg", l: "AI, crypto & ESG", blurb: "AI that \"predicts\", crypto that's \"safe\", green claims without a real mandate." },
  { k: "comparisons", l: "Comparisons & hype", blurb: "\"Better than other advisors\", \"revolutionary\", client success stories." },
  { k: "privacy", l: "Client privacy", blurb: "Naming clients or confirming someone is a client (Reg S-P)." },
];

/** Citations used by the rules, with links for the guide. */
export const CITES: Record<string, { l: string; url: string }> = {
  "206(4)-1": { l: "SEC Marketing Rule, Rule 206(4)-1", url: "https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1" },
  "206(4)-1(a)": { l: "SEC Marketing Rule general prohibitions, 206(4)-1(a)(1)–(7)", url: "https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1" },
  "206(4)-1(b)": { l: "SEC Marketing Rule testimonials & endorsements, 206(4)-1(b)", url: "https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1" },
  "206(4)-1(c)": { l: "SEC Marketing Rule third-party ratings, 206(4)-1(c)", url: "https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1" },
  "206(4)-1(d)": { l: "SEC Marketing Rule performance, 206(4)-1(d)", url: "https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1" },
  "SEC-FAQ": { l: "SEC staff Marketing Rule FAQs (updated Jan 15, 2026)", url: "https://sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions" },
  "RA-2024": { l: "SEC Risk Alert, Apr 17, 2024 (general prohibitions)", url: "https://www.sec.gov/files/exams-risk-alert-marketing-observation-2024.pdf" },
  "RA-2025": { l: "SEC Risk Alert, Dec 16, 2025 (testimonials, endorsements, ratings)", url: "https://www.sec.gov/files/exams-riskalert-mrkt-rule-2512-508.pdf" },
  "SEC-2024-121": { l: "SEC charges nine advisers, Sept 9, 2024 ($1.24M)", url: "https://www.sec.gov/newsroom/press-releases/2024-121" },
  "SEC-2024-36": { l: "SEC AI-washing cases: Delphia & Global Predictions, Mar 18, 2024", url: "https://www.sec.gov/newsroom/press-releases/2024-36" },
  "Meridian": { l: "SEC v. Meridian Financial, Sept 4, 2025 (\"refuse all conflicts\")", url: "https://www.akingump.com/en/insights/alerts/atkins-led-sec-brings-first-enforcement-action-for-compliance-failures-under-the-marketing-rule" },
  "208": { l: "Advisers Act §208 (no implied government approval; \"RIA\" after a name)", url: "https://www.sec.gov/files/rules/final/2020/ia-5653.pdf" },
  "2210": { l: "FINRA Rule 2210, Communications with the Public", url: "https://www.finra.org/rules-guidance/rulebooks/finra-rules/2210" },
  "2210(d)(1)": { l: "FINRA 2210(d)(1) content standards (fair & balanced; no promissory, exaggerated or predictive claims)", url: "https://www.finra.org/rules-guidance/rulebooks/finra-rules/2210" },
  "2210(d)(6)": { l: "FINRA 2210(d)(6) testimonials", url: "https://www.finra.org/rules-guidance/rulebooks/finra-rules/2210" },
  "2210(d)(8)": { l: "FINRA 2210(d)(8) BrokerCheck link", url: "https://www.finra.org/rules-guidance/rulebooks/finra-rules/2210" },
  "2210(e)": { l: "FINRA 2210(e) use of FINRA's name", url: "https://www.finra.org/rules-guidance/rulebooks/finra-rules/2210" },
  "FINRA-FAQ": { l: "FINRA Advertising Regulation FAQs (AI content D.8, hyperlinks D.5, target returns D.7)", url: "https://www.finra.org/rules-guidance/guidance/faqs/advertising-regulation" },
  "17-18": { l: "FINRA Regulatory Notice 17-18 (social media, likes/shares, influencers, texting)", url: "https://www.finra.org/rules-guidance/notices/17-18" },
  "FINRA-2026": { l: "FINRA 2026 Annual Regulatory Oversight Report: communications", url: "https://www.finra.org/rules-guidance/guidance/reports/2026-finra-annual-regulatory-oversight-report/communication-with-public" },
  "RegBI": { l: "Regulation Best Interest: \"adviser/advisor\" title presumption", url: "https://www.sec.gov/resources-small-businesses/small-business-compliance-guides/regulation-best-interest" },
  "CFP": { l: "CFP Board Guide to Use of the CFP® Certification Marks (2024)", url: "https://www.cfp.net/-/media/files/cfp-board/career-and-growth/market-yourself/guide-to-use-of-the-cfpr-certification-marks-2024.pdf" },
  "NASAA-senior": { l: "NASAA Model Rule on senior-specific certifications and designations", url: "https://www.nasaa.org/wp-content/uploads/2011/07/3-Senior_Model_Rule_Adopted.pdf" },
  "NAIC-570": { l: "NAIC Model 570, life insurance & annuity advertising", url: "https://content.naic.org/sites/default/files/model-law-570.pdf" },
  "NAIC-23": { l: "NAIC Market Regulation Handbook ch. 23 (\"bonus\", producer titles, government look-alikes)", url: "https://content.naic.org/sites/default/files/inline-files/Chapter%2023%20Conducting%20the%20Life%20and%20Annuity%20Exam%2006-06-23.pdf" },
  "FTC-465": { l: "FTC Consumer Review Rule, 16 CFR Part 465 (effective Oct 21, 2024)", url: "https://www.ftc.gov/business-guidance/resources/consumer-reviews-testimonials-rule-questions-answers" },
  "FDIC-328": { l: "FDIC Part 328 subpart B (misrepresenting deposit insurance)", url: "https://www.fdic.gov/news/inactive-financial-institution-letters/2024/compliance-date-extension-part-328-subpart-amendments-fdic" },
  "1320b-10": { l: "42 U.S.C. 1320b-10 (Social Security / Medicare names implying government affiliation)", url: "https://www.law.cornell.edu/uscode/text/42/1320b-10" },
  "RegSP": { l: "Regulation S-P (client privacy)", url: "https://www.sec.gov/rules-regulations/2024/05/s7-05-22" },
  "NamesRule": { l: "Investment Company Act Names Rule (2023 amendments) and ESG observations", url: "https://www.sec.gov/files/exams-risk-alert-marketing-observation-2024.pdf" },
};

export interface Rule {
  id: string;
  cat: Category;
  sev: Severity;
  /** Short name shown on the hit. */
  label: string;
  patterns: RegExp[];
  cites: string[];
  why: string;
  /** What to do / compliant alternative wording. */
  fix: string;
  /** One-click replacement text (only where a plain swap is safe). "" = delete the phrase. */
  replace?: string;
  /** Only for these regimes (default: all). */
  regimes?: Regime[];
  /** Severity override per channel (e.g. performance numbers are a hard block in short-form ads/social). */
  sevByChannel?: Partial<Record<Channel, Severity>>;
  /** Severity override per regime. */
  sevByRegime?: Partial<Record<Regime, Severity>>;
  /** Skip the hit when the whole text matches this (e.g. the needed disclosure is present). */
  unlessText?: RegExp;
  /** Example of what this catches (shown in the guide's database). */
  example: string;
}

// ---- pattern helpers ----
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Words/phrases with flexible spaces and hyphens, whole words only, case-insensitive. */
const phrase = (p: string) => p.split(/[\s-]+/).map(esc).join("[\\s\\-]*");
export const W = (...ps: string[]) => new RegExp(`(?<![\\w#])(?:${ps.map(phrase).join("|")})(?![\\w])`, "gi");
const R = (src: string) => new RegExp(src, "gi");

const SUP = "(?:the\\s+)?(?:best|top|#\\s?1|number\\s+one|no\\.?\\s?1|leading|premier|elite|finest|greatest|foremost|top[\\s\\-]*rated|highest[\\s\\-]*rated|top[\\s\\-]*ranked|most\\s+(?:trusted|respected|recommended|reliable|experienced|successful))";
const ROLE = "(?:financial\\s+(?:advisors?|advisers?|planners?|planning|firms?|professionals?|consultants?|services?)|wealth\\s+(?:managers?|management|advisors?|advisers?|planners?|firms?)|investment\\s+(?:advisors?|advisers?|firms?|managers?|management)|retirement\\s+(?:planners?|planning|advisors?|specialists?)|insurance\\s+(?:agents?|agency|agencies|brokers?)|advisors?|advisers?|planners?|brokers?|RIAs?|fiduciar(?:y|ies)|CFPs?|firms?|money\\s+managers?|estate\\s+planners?|annuity\\s+(?:agents?|specialists?))";
const LOC = "(?:in|near|of|serving|around|across|throughout)\\s+(?:me|you|the\\s+(?:area|region|city|state|county|valley|bay\\s+area)|[A-Za-z][A-Za-z'\\-]+(?:,?[ \\t]+[A-Za-z][A-Za-z'\\-]+){0,3})";

/** Every rule. Order matters only for ties (first rule wins on identical spans). */
export const RULES: Rule[] = [
  // ───────────── 1. Superlatives ─────────────
  { id: "SUP-LOC", cat: "superlatives", sev: "block", label: "\"Best / top / #1 … in [place]\" claim",
    patterns: [R(`(?<![\\w#])${SUP}\\b[^.!?\\n]{0,40}?\\b${ROLE}\\b[^.!?\\n]{0,15}?\\b${LOC}`)],
    cites: ["206(4)-1(a)", "2210(d)(1)", "RA-2024"],
    why: "A factual ranking claim the firm can't substantiate on demand, and it implies an objective ranking exists. The SEC presumes unsubstantiated material claims are misleading (206(4)-1(a)(2)); FINRA bans exaggerated or unwarranted claims.",
    fix: "Say what's true and provable: \"Serving families in Austin, TX since 2009.\" Only cite an award by its exact name, with the rater, date, period covered and any fee paid.",
    example: "best financial advisor in Austin, TX · top wealth manager near me · #1 advisor in Ohio" },
  { id: "SUP-ROLE", cat: "superlatives", sev: "block", label: "\"Best / top / #1\" advisor or firm",
    patterns: [R(`(?<![\\w#])${SUP}\\b[^.!?\\n]{0,40}?\\b${ROLE}\\b`)],
    cites: ["206(4)-1(a)", "2210(d)(1)"],
    why: "Unprovable superlative about the firm or advisor. Same problem as \"best in [city]\": a material claim with no substantiation.",
    fix: "Describe the experience or process instead: \"Our advisors have helped local families plan for retirement for 15 years.\"",
    example: "the best advisors · a top-rated wealth management firm · leading financial planners" },
  { id: "SUP-AREA", cat: "superlatives", sev: "block", label: "\"The area's leading / most trusted\"",
    patterns: [W("area's leading", "region's leading", "city's leading", "town's leading", "county's leading", "state's leading", "most trusted", "most respected", "highest rated", "highest-rated", "most recommended", "best reviewed", "best-reviewed", "most reviewed"), R("(?<![\\w])(?:[A-Z][a-z]+)'s\\s+(?:best|top|#\\s?1|leading|premier)\\b")],
    cites: ["206(4)-1(a)", "2210(d)(1)"],
    why: "Unverifiable comparative fact about the market.",
    fix: "Use a documented, dated fact: \"Trusted by 300 local households (as of June 2026).\" Keep the proof on file.",
    example: "the area's leading planner · most trusted · Austin's best advisor" },
  { id: "SUP-NUM1", cat: "superlatives", sev: "block", label: "\"#1\" / \"number one\" claim",
    patterns: [R("(?<![\\w])(?:#\\s?1|number\\s+one|no\\.\\s?1)(?![\\w])")],
    cites: ["206(4)-1(a)", "2210(d)(1)", "RA-2024"],
    why: "A ranking claim. If it comes from an award shared with other recipients, saying \"#1\" implies you were the sole top recipient (flagged in the April 2024 risk alert).",
    fix: "\"One of [N] advisors named to [Award], [Rater], [date]\" with the full rating disclosure, or remove it.",
    example: "#1 in client satisfaction · the number one choice" },
  { id: "SUP-PUFF", cat: "superlatives", sev: "review", label: "Puffery (\"world-class\", \"industry-leading\")",
    patterns: [W("world-class", "world class", "best-in-class", "best in class", "industry-leading", "industry leading", "cutting-edge", "cutting edge", "state-of-the-art", "second to none", "unmatched", "unparalleled", "unrivaled", "unbeatable", "superior", "the gold standard", "elite service", "premier service", "white-glove", "white glove", "best possible", "top-notch", "top notch")],
    cites: ["2210(d)(1)", "206(4)-1(a)"], sevByChannel: { ads: "fix" },
    why: "Vague praise can become a material, unprovable claim, especially next to performance or comparisons.",
    fix: "Describe something concrete: \"Our process includes a written plan and a review every quarter.\"",
    example: "world-class service · industry-leading strategies · unmatched results" },
  { id: "SUP-FIRST", cat: "superlatives", sev: "review", label: "\"First / only / unique\" claim",
    patterns: [W("the first", "the only", "only firm", "only advisor", "only adviser", "first firm", "first advisor", "one of a kind", "one-of-a-kind", "unique approach", "proprietary system", "secret strategy", "secret formula")],
    cites: ["206(4)-1(a)", "SEC-2024-36"],
    why: "\"First\" and \"only\" are factual claims that need proof. Global Predictions was fined for calling itself the \"first regulated AI financial advisor\".",
    fix: "Describe the feature itself, factually, without the ranking.",
    example: "the only firm in Dallas that… · our secret strategy" },
  { id: "SUP-PROVEN", cat: "superlatives", sev: "fix", label: "\"Proven\" / \"track record\" claim",
    patterns: [W("proven track record", "proven results", "proven strategy", "proven strategies", "proven system", "proven process", "track record of success", "time-tested results", "results speak for themselves")],
    cites: ["206(4)-1(a)", "206(4)-1(d)", "2210(d)(1)"],
    why: "Implies documented, recurring results. Needs performance substantiation and balance, or it reads as a promise that past results will recur.",
    fix: "\"Our process has been in place since 2012.\" If you show results, use a full compliant performance presentation.",
    example: "proven track record · results speak for themselves" },

  // ───────────── 2. Guarantees & safety ─────────────
  { id: "GUAR-RET", cat: "guarantees", sev: "block", label: "Guaranteed returns / results",
    patterns: [R("\\bguarantee[ds]?\\b[^.!?\\n]{0,40}?\\b(?:returns?|income|growth|gains?|results?|success|profits?|performance|retirement|outcomes?|yield|interest|appreciation|wealth|money)\\b"), R("\\b(?:returns?|income|growth|gains?|results?|success|profits?|performance|retirement|yield)\\b[^.!?\\n]{0,25}?\\bguaranteed\\b")],
    cites: ["206(4)-1(a)", "2210(d)(1)"], sevByRegime: { insurance: "fix" },
    why: "Promissory. Investment results can't be guaranteed; FINRA 2210(d)(1)(B) bans promissory claims and (F) bans predictions. For insurance, a contractual guarantee is allowed only with the insurer's claims-paying-ability disclosure.",
    fix: "\"Designed to help you pursue…\" / \"seeks to…\". Insurance: \"Guarantees are backed by the claims-paying ability of [insurer] and subject to the contract's terms.\"",
    example: "guaranteed returns · guaranteed income · results guaranteed" },
  { id: "GUAR-WORD", cat: "guarantees", sev: "review", label: "\"Guarantee\" used anywhere",
    patterns: [W("guarantee", "guaranteed", "guarantees", "we promise", "promise you", "promised returns", "assured returns", "assured income")],
    cites: ["2210(d)(1)", "206(4)-1(a)"], sevByChannel: { ads: "fix", social: "fix" },
    why: "Any guarantee or promise language near financial products reads as promissory; regulators look for it in keyword surveillance.",
    fix: "Remove it, or make clear exactly what is (and isn't) guaranteed and by whom.",
    example: "we promise · guarantee" },
  { id: "GUAR-RISK", cat: "guarantees", sev: "block", label: "\"Risk-free\" / \"can't lose\"",
    patterns: [W("risk-free", "risk free", "riskfree", "no risk", "zero risk", "without risk", "can't lose", "cannot lose", "can not lose", "never lose money", "never lose a dime", "won't lose", "no way to lose", "sure thing", "sure bet", "safe bet", "100% safe", "completely safe", "totally safe", "foolproof", "fool-proof", "bulletproof", "bullet-proof", "can't go wrong", "no downside", "zero downside", "free money", "easy money")],
    cites: ["2210(d)(1)", "206(4)-1(a)"],
    why: "Contradicts the uncertainty inherent in investing. Among the first things regulator keyword searches catch.",
    fix: "\"All investing involves risk, including possible loss of principal.\"", replace: "",
    example: "risk-free investing · you can't lose · a sure thing" },
  { id: "GUAR-CERTAIN", cat: "guarantees", sev: "block", label: "Certainty language",
    patterns: [R("\\b(?:certain(?:ly)?|definitely|absolutely|always)\\s+(?:will\\s+)?(?:grow|earn|profit|make\\s+money|beat|outperform|increase|rise|go\\s+up)\\b"), W("guaranteed to grow", "will never go down", "never goes down", "only goes up", "can only go up")],
    cites: ["2210(d)(1)", "206(4)-1(a)"],
    why: "Predicts results with certainty.", fix: "Remove the prediction; describe the goal: \"seeks long-term growth\".",
    example: "will definitely grow · only goes up" },
  { id: "GUAR-SAFE", cat: "guarantees", sev: "fix", label: "\"Safe\" / \"protect your principal\"",
    patterns: [W("safe investment", "safe investments", "safe returns", "safe income", "safe haven", "secure investment", "secure returns", "protect your principal", "protects your principal", "principal protection", "principal protected", "preserve your wealth", "protect your wealth", "protect your money", "downside protection", "crash-proof", "crash proof", "recession-proof", "recession proof", "inflation-proof", "inflation proof", "market-proof", "safe and secure", "safety of principal", "keep your money safe")],
    cites: ["206(4)-1(a)", "2210(d)(1)"],
    why: "Implies safety. Allowed only with balanced treatment of the risks (206(4)-1(a)(4); 2210(d)(1)(D)).",
    fix: "\"Strategies that seek to manage downside risk; they cannot eliminate losses.\"",
    example: "protect your principal · recession-proof portfolio · safe investments" },
  { id: "GUAR-INSURED", cat: "guarantees", sev: "block", label: "FDIC / SIPC / \"insured\" claims",
    patterns: [W("fdic insured", "fdic-insured", "fdic protected", "fdic backed", "insured by the government", "government-backed", "government backed", "government guaranteed", "government-guaranteed", "federally insured", "sipc protects your investments", "sipc insured", "sipc-insured", "insured against losses", "insured against market loss", "fully insured")],
    cites: ["FDIC-328", "2210(d)(1)"],
    unlessText: /does not protect against (?:market )?loss|not fdic[\s-]insured|is not (?:fdic|a bank)/i,
    why: "Misrepresents what's protected. A non-bank must name the insured bank, say it isn't FDIC-insured itself and that coverage only applies if the bank fails (FDIC Part 328). SIPC doesn't protect against market loss.",
    fix: "\"SIPC protects securities customers' assets up to $500,000 (including $250,000 cash) if a member firm fails; it does not protect against market loss.\"",
    example: "FDIC insured investments · SIPC protects your investments" },

  // ───────────── 3. Performance & predictions ─────────────
  { id: "PERF-PCT", cat: "performance", sev: "fix", label: "Return / performance number",
    patterns: [R("\\b\\d{1,3}(?:\\.\\d+)?\\s?%\\s*(?:(?:annual(?:ized|ly)?|average|avg\\.?|yearly|a\\s+year|per\\s+year|per\\s+annum|/yr|cumulative|total|net|gross)\\s*)*(?:returns?|gains?|growth|yield|roi|performance|increase|appreciation)\\b"), R("\\b(?:returns?|returned|gains?|gained|grew|growth|yield(?:ed)?|roi|performance|averaged|outperformed\\s+(?:by)?)\\s+(?:of\\s+|by\\s+|an?\\s+)?(?:average\\s+(?:of\\s+)?)?\\d{1,3}(?:\\.\\d+)?\\s?%")],
    cites: ["206(4)-1(d)", "2210(d)(1)", "SEC-FAQ"],
    sevByChannel: { ads: "block", social: "block", linkedin: "block", gbp: "block", text: "block", seo: "block" },
    unlessText: /past performance (?:is|does) not (?:a )?(?:guarantee|indicat)/i,
    why: "Performance must be shown net of fees (with gross no more prominent), for 1-, 5- and 10-year periods ending at the latest calendar year-end, with full disclosure. That can't fit in an ad or social post, so short-form channels are a hard stop.",
    fix: "Remove the number from short-form content. On a website, link a full compliant performance page (net and gross, 1/5/10-year, benchmark, disclosures) reviewed by compliance.",
    example: "12% average annual return · our clients grew 18%" },
  { id: "PERF-BEAT", cat: "performance", sev: "block", label: "\"Beat the market\" / \"outperform\"",
    patterns: [W("beat the market", "beats the market", "beating the market", "outperform the market", "outperforms the market", "outperformed the market", "beat the s&p", "beat the s&p 500", "beat the index", "outperform the index", "market-beating", "market beating", "consistent returns", "consistently outperform", "consistent outperformance", "steady gains", "steady returns", "reliable returns", "predictable returns", "generate alpha", "alpha generation", "above-market returns", "above market returns", "superior returns", "superior performance", "high returns", "big returns", "huge returns", "outsized returns", "maximum returns", "maximize your returns", "maximize returns")],
    cites: ["206(4)-1(a)", "2210(d)(1)"],
    why: "Implies recurring superior results. Needs full, compliant substantiation; in mass marketing it's effectively not defensible.",
    fix: "Describe the approach, not the outcome: \"Our investment approach focuses on diversification and costs.\"",
    example: "we beat the market · consistent returns · maximize your returns" },
  { id: "PERF-HYPE", cat: "performance", sev: "block", label: "Get-rich / explosive growth language",
    patterns: [W("double your money", "triple your money", "double your investment", "double your wealth", "10x", "100x", "explosive growth", "explosive returns", "skyrocket", "skyrocketing", "the next big thing", "next big winner", "before everyone else", "get rich", "get wealthy", "make a fortune", "massive gains", "moonshot", "to the moon", "life-changing returns", "life changing returns", "retire rich", "build wealth fast", "grow your wealth fast", "quick profits", "fast money")],
    cites: ["2210(d)(1)", "206(4)-1(a)", "SEC-2024-36"],
    why: "Promissory and exaggerated. Delphia was fined for claiming its AI would find companies \"about to make it big… before everyone else\".",
    fix: "Remove it. There's no compliant version.", replace: "",
    example: "double your money · explosive growth · get in before everyone else" },
  { id: "PERF-HYPO", cat: "performance", sev: "block", label: "Hypothetical / backtested / projected returns",
    patterns: [W("backtested", "back-tested", "back tested", "hypothetical returns", "hypothetical performance", "model portfolio returned", "model portfolio returns", "model returns", "projected returns", "projected return", "projected growth", "target return", "target returns", "targeted return", "targeted returns", "expected return", "expected returns", "forecasted returns", "simulated returns", "would have returned", "would have grown", "would have earned", "if you had invested", "if you invested")],
    cites: ["206(4)-1(d)", "2210(d)(1)", "FINRA-FAQ"],
    sevByChannel: { research: "review", other: "fix" },
    why: "Hypothetical performance needs policies tying it to the audience's financial situation, plus assumptions and risks. The SEC charged 9 advisers in Sept 2023 and 5 more in Apr 2024 for putting it on public websites. FINRA treats target returns to retail as projections (FAQ D.7).",
    fix: "Use educational, non-numeric descriptions in public content. Hypotheticals only one-on-one, with compliance-approved policies and disclosures.",
    example: "our backtested strategy returned 14% · if you had invested $10,000 in 2010" },
  { id: "PERF-PREDICT", cat: "performance", sev: "block", label: "Prediction of results",
    patterns: [R("\\b(?:you|your\\s+(?:money|portfolio|investments?|savings|nest\\s+egg|wealth))\\s+will\\s+(?:grow|earn|double|triple|increase|make|gain|reach|have|retire\\s+with)\\b"), W("you'll have $", "you will have $", "you'll retire with", "ensure your retirement", "ensures your retirement", "secure your financial future", "never run out of money", "never outlive your money", "will grow your wealth", "will make you money", "will earn you")],
    cites: ["2210(d)(1)", "206(4)-1(a)"], sevByRegime: { insurance: "fix" },
    why: "FINRA 2210(d)(1)(F): communications may not predict or project performance. The SEC treats it as misleading.",
    fix: "\"Planning designed to help you pursue your retirement goals.\"",
    example: "your portfolio will grow · you'll never run out of money" },
  { id: "PERF-PAST", cat: "performance", sev: "block", label: "Implies past results will repeat",
    patterns: [W("past performance shows", "track record proves", "history shows we", "never had a down year", "never had a losing year", "not a single losing year", "every year positive", "positive every year", "we've never lost", "we have never lost", "never lost money", "our clients never lose")],
    cites: ["2210(d)(1)", "206(4)-1(a)"],
    why: "Implies past performance will recur, and is usually cherry-picked.",
    fix: "Remove it. If performance is shown: \"Past performance does not guarantee future results.\" plus the full context.",
    example: "we've never had a down year · our track record proves it" },
  { id: "PERF-GROSS", cat: "performance", sev: "block", label: "Gross returns without net",
    patterns: [W("before fees", "gross of fees", "gross returns", "gross return", "gross performance", "pre-fee", "pre fee")],
    unlessText: /net of (?:all )?fees|net returns?|net performance/i,
    cites: ["206(4)-1(d)", "SEC-FAQ"],
    why: "Gross performance must be shown with net performance at least as prominently, over the same periods and method.",
    fix: "Show net-of-fee performance next to gross with equal prominence.", example: "15% gross returns" },
  { id: "PERF-PICK", cat: "performance", sev: "fix", label: "Single winning pick (cherry-picking)",
    patterns: [R("\\bwe\\s+(?:bought|picked|recommended|called|got\\s+(?:clients|our\\s+clients)\\s+into)\\b[^.!?\\n]{0,40}?\\b(?:at|before|when)\\b"), W("our best pick", "our top pick", "our winning pick", "stock pick that", "we called it", "we predicted the", "we saw it coming")],
    cites: ["206(4)-1(a)"],
    why: "Featuring one winning recommendation without the full list is cherry-picking (206(4)-1(a)(5)).",
    fix: "Show every recommendation of the same kind over the period, or none.",
    example: "we bought NVDA at $40 · we called the 2020 crash" },
  { id: "PERF-CALC", cat: "performance", sev: "review", label: "Growth calculator / illustration",
    patterns: [W("retirement calculator", "growth calculator", "investment calculator", "see how much you could have", "how much you could earn", "how much you'll have", "compound growth chart", "assuming a return of", "assuming an annual return", "at an annual return of")],
    cites: ["2210(d)(1)", "206(4)-1(d)"],
    why: "Calculators and illustrations with growth rates can be hypothetical performance. Allowed only as a mathematical illustration with stated assumptions, not tied to a product (2210(d)(1)(F)(i), Rule 2214).",
    fix: "State the assumptions, say it's a hypothetical illustration of a mathematical principle, not tied to any product or result.",
    example: "assuming a 7% annual return, you'd have…" },

  // ───────────── 4. Testimonials & endorsements ─────────────
  { id: "TEST-STARS", cat: "testimonials", sev: "fix", label: "Star rating / client quote",
    patterns: [R("★{3,}|⭐{3,}"), W("5 stars", "five stars", "5-star", "five-star rating", "5 star rating", "4.9 stars", "4.8 stars", "rated 5", "rated 4.9", "rated 4.8", "out of 5 stars"), R("\\b(?:client|customer)\\s+(?:says|said|review|testimonial|feedback|story)\\b"), R("\\b(?:testimonials?|what\\s+our\\s+clients\\s+say|hear\\s+from\\s+our\\s+clients|client\\s+reviews?|reviews\\s+from\\s+(?:our\\s+)?clients)\\b")],
    unlessText: /(?:current|former)\s+client|not\s+a\s+(?:current\s+)?client|non-?client/i,
    cites: ["206(4)-1(b)", "2210(d)(6)", "RA-2025"],
    why: "A testimonial or endorsement needs clear and prominent disclosure in the same place (a link isn't enough, per the Dec 2025 risk alert): client or non-client, whether they were paid, and any material conflicts. FINRA also requires \"may not be representative\" and \"no guarantee of future performance\".",
    fix: "Add inline, at least as prominent as the quote: \"Current client. No compensation provided. [Conflicts, if any]. May not be representative of other clients' experience; not a guarantee of future performance.\"",
    example: "★★★★★ \"Best decision we ever made!\" – Sarah, client" },
  { id: "TEST-PAID", cat: "testimonials", sev: "fix", label: "Paid endorsement / influencer / referral reward",
    patterns: [W("refer a friend", "refer-a-friend", "referral bonus", "referral reward", "referral program", "referral gift", "brand ambassador", "brand ambassadors", "influencer", "affiliate link", "affiliate partner", "sponsored by", "paid partnership", "#ad", "#sponsored", "promo code", "gift card for referring", "thank you gift for referrals")],
    cites: ["206(4)-1(b)", "17-18", "RA-2025"],
    why: "A compensated testimonial or endorsement: needs the paid disclosure, a written agreement if over $1,000 in 12 months, and an ineligible-person check. The Dec 2025 risk alert found refer-a-friend programs not treated as testimonials.",
    fix: "Label it \"Paid endorsement\" with the material terms of compensation and conflicts, and keep the written agreement on file.",
    example: "Refer a friend and get a $100 gift card · our brand ambassador" },
  { id: "TEST-MEDIA", cat: "testimonials", sev: "fix", label: "\"As seen on\" / media mention",
    patterns: [W("as seen on", "as seen in", "as featured on", "as featured in", "featured on cnbc", "featured in forbes", "featured in the wall street journal", "as heard on", "seen on tv", "as seen on tv", "featured on fox business", "featured on bloomberg", "quoted in", "appeared on")],
    cites: ["206(4)-1(a)", "RA-2024"],
    why: "The April 2024 risk alert found \"as seen on\" national media where the appearances were paid ads. Implies an endorsement by the outlet.",
    fix: "If it was paid: \"Paid advertisement appeared in…\". If earned, keep proof on file and don't imply the outlet endorses you.",
    example: "As seen on CNBC, Forbes and WSJ" },
  { id: "TEST-CELEB", cat: "testimonials", sev: "review", label: "Recommended by / endorsed by",
    patterns: [W("recommended by", "endorsed by", "approved by experts", "trusted by experts", "validated by", "certified by", "backed by experts", "doctor recommended", "as recommended by")],
    cites: ["206(4)-1(a)", "206(4)-1(b)", "RA-2024"],
    why: "Implies an endorsement. The April 2024 risk alert cited \"validated by\" institutions that never validated the adviser.",
    fix: "Only state endorsements that are real, documented and disclosed as endorsements.",
    example: "recommended by top CPAs · validated by Morningstar" },

  // ───────────── 5. Review requests (FTC Consumer Review Rule) ─────────────
  { id: "REV-GATE", cat: "reviews", sev: "block", label: "Asking only for good reviews",
    patterns: [W("leave us 5 stars", "leave us a 5-star review", "leave a 5-star review", "leave us five stars", "give us 5 stars", "give us five stars", "rate us 5 stars", "only if you were happy", "if you were happy with us, please leave", "if you loved working with us", "happy clients please review", "positive review", "positive reviews only", "good review", "great review", "5-star review", "five-star review")],
    cites: ["FTC-465", "206(4)-1(b)"],
    why: "The FTC Consumer Review Rule bans review gating and sentiment-conditioned requests. A solicited review is also a testimonial under the SEC Marketing Rule.",
    fix: "\"We welcome honest feedback on Google.\" Ask every client the same way, with no condition on what they say.",
    example: "Loved working with us? Leave us 5 stars!" },
  { id: "REV-PAY", cat: "reviews", sev: "block", label: "Rewarding reviews",
    patterns: [R("\\b(?:gift\\s+cards?|rewards?|discounts?|\\$\\s?\\d+|raffle|drawing|prizes?|entry)\\b[^.!?\\n]{0,40}?\\b(?:for|when\\s+you|if\\s+you)\\b[^.!?\\n]{0,20}?\\b(?:review|rating|leave|rate)"), R("\\b(?:leave|write|post|give)\\s+(?:us\\s+)?(?:a\\s+)?(?:\\d\\s*[- ]?stars?\\s+)?(?:review|rating|stars?)\\b[^.!?\\n]{0,40}?\\b(?:get|receive|earn|win)\\b"), R("\\b(?:review|rate)\\s+us\\b[^.!?\\n]{0,40}?\\b(?:get|receive|earn|win)\\b")],
    cites: ["FTC-465", "206(4)-1(b)", "RA-2025"],
    why: "Paying for reviews makes them paid testimonials (disclosure required) and, if tied to positive sentiment, is banned by the FTC. The Dec 2025 risk alert found gift cards for reviews with no disclosure.",
    fix: "Don't reward reviews. If any compensation is given, it must be unconditional and disclosed as a paid testimonial.",
    example: "Leave a review and get a $25 Starbucks card" },
  { id: "REV-FAKE", cat: "reviews", sev: "block", label: "Fake, staff or AI-written reviews",
    patterns: [W("write a review for us", "we'll write the review", "we can write the review", "sample review", "review template", "draft review", "ai-generated review", "ai generated review", "employee review", "staff review", "family review")],
    cites: ["FTC-465", "206(4)-1(b)"],
    why: "The FTC bans fake or AI-generated reviews and undisclosed insider reviews; penalties were up to $51,744 per violation at adoption.",
    fix: "Only real, unedited reviews from real clients. Disclose any employee or family relationship.",
    example: "Here's a sample review you can post for us" },
  { id: "REV-FILTER", cat: "reviews", sev: "block", label: "Showing only positive reviews",
    patterns: [W("only showing 5-star", "only 5-star reviews", "hide negative reviews", "remove bad reviews", "filter out negative", "only display positive", "suppress reviews", "delete negative reviews")],
    cites: ["FTC-465", "206(4)-1(b)"],
    why: "Review suppression is banned by the FTC, and curating reviews makes them your testimonials under the SEC rule (adoption).",
    fix: "Show an unfiltered feed from the review platform with the required disclosures.",
    example: "Widget set to only show 5-star reviews" },
  { id: "REV-REPLY", cat: "privacy", sev: "review", label: "Review reply that confirms a client",
    patterns: [W("thank you for being a client", "thanks for being a client", "thank you for being our client", "great working with you on your", "glad we could help you with your", "as your advisor", "as your adviser", "your account", "your portfolio", "your retirement plan", "your policy")],
    cites: ["RegSP", "206(4)-1(b)"],
    why: "Replying to a public review in a way that confirms someone is a client, or discusses their account, risks Reg S-P privacy problems, and thanking or amplifying a review can make it your testimonial (adoption).",
    fix: "Use a neutral reply: \"Thank you for your feedback. We're not able to discuss any relationship publicly; please call our office.\"",
    example: "Thanks for being a client, John! Glad your retirement plan is on track." },

  // ───────────── 6. Awards, ratings & rankings ─────────────
  { id: "RATE-AWARD", cat: "ratings", sev: "fix", label: "Award / rating / ranking",
    patterns: [W("award-winning", "award winning", "nationally recognized", "nationally-recognized", "top-rated", "top rated", "five star wealth manager", "five star professional", "forbes best-in-state", "forbes best in state", "forbes top", "barron's top", "barrons top", "barron's hall of fame", "ft 300", "financial times 300", "investmentnews", "top 100", "top 50", "top 25", "best-in-state", "best in state", "best of", "readers' choice", "readers choice", "people's choice", "hall of fame", "ranked by", "named to the", "named one of", "recognized by", "voted best", "voted #1", "voted top")],
    unlessText: /(?:awarded|issued|given|published)\s+(?:on\s+)?(?:in\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d)/i,
    cites: ["206(4)-1(c)", "RA-2025", "SEC-2024-121"],
    why: "A third-party rating needs, in the same place: the date it was given, the period it covers, who gave it, and any compensation (participation fees, logo licenses, placement). Five firms were fined in Sept 2024 for undated ratings or unearned awards.",
    fix: "\"Named to [Award] by [Rater], published [date], covering [period]. [$X paid / No fee paid]. Based on [criteria, e.g. AUM and revenue]; not indicative of future performance.\" Upload the award proof.",
    example: "Award-winning advisors · Forbes Best-in-State 2025 · Five Star Wealth Manager" },
  { id: "RATE-RANGE", cat: "ratings", sev: "fix", label: "Award year range",
    patterns: [R("\\b(?:award|named|winner|recipient|honoree|best|top|five\\s+star)[^.!?\\n]{0,40}?\\b(?:19|20)\\d{2}\\s?(?:[-–—]|to|through)\\s?(?:19|20)?\\d{2,4}\\b")],
    cites: ["RA-2025"],
    why: "The Dec 2025 risk alert found year ranges that included years the adviser didn't win.",
    fix: "List only the years actually received: \"2021, 2023 and 2025\".", example: "Five Star Wealth Manager 2019–2025" },
  { id: "RATE-OLD", cat: "ratings", sev: "review", label: "Award may be stale",
    patterns: [R("\\b(?:award|named|winner|recipient|honoree|best\\s+of|top)\\b[^.!?\\n]{0,30}?\\b(?:2010|2011|2012|2013|2014|2015|2016|2017|2018|2019|2020|2021|2022)\\b")],
    cites: ["SEC-2024-121", "206(4)-1(c)"],
    why: "Four advisers were fined in Sept 2024 for ratings more than five years old shown without dates. Older awards need a clear date and period.",
    fix: "Show the date and period clearly, or retire awards older than about 3 years.", example: "Top Advisor 2017" },

  // ───────────── 7. Titles & credentials ─────────────
  { id: "CRED-CFP", cat: "credentials", sev: "block", label: "CFP® mark misused",
    patterns: [R("\\b(?:an?|the|our|my|his|her|their)\\s+CFPs?\\b(?!®|\\s*\\(?r\\)?\\s*(?:professional|practitioner|certificant|certification|mark|exam))"), R("\\bCFP'?s\\b"), R("\\bCFP\\s*(?:-|\\s)\\s*certified\\b"), R("\\bCFP\\s+(?:firm|company|team|group|advisors?|planners?)\\b"), R("\\bcertified\\s+financial\\s+planners?\\b(?!\\s*™)")],
    cites: ["CFP"],
    why: "CFP Board rules: the marks are adjectives, not nouns. Always \"CFP®\" with ®, followed by an approved noun (professional, practitioner, certificant, certification), never plural or possessive, and never in a firm name.",
    fix: "\"Jane Doe, CFP®\" or \"Jane is a CFP® professional.\"", example: "Jane is a CFP · our CFPs · CFP-certified advisor" },
  { id: "CRED-RIA", cat: "credentials", sev: "block", label: "\"RIA\" after a name / registration as a skill",
    patterns: [R("\\b[A-Z][a-z]+\\s+[A-Z][a-z]+,\\s*R\\.?I\\.?A\\.?\\b"), W("i am an ria", "i'm an ria", "i am a registered investment advisor", "i am a registered investment adviser", "certified ria", "licensed ria", "ria certified"), R("\\bregistered\\s+investment\\s+advis[eo]rs?\\b[^.!?\\n]{0,40}?\\b(?:means|so\\s+you\\s+know|guarantees|ensures|proves|qualified|expertise|expert)")],
    cites: ["208"],
    why: "The SEC says putting \"RIA\" after a person's name, or using registration to suggest skill or training, is misleading (Advisers Act §208).",
    fix: "\"[Firm] is an SEC-registered investment adviser. Registration does not imply a certain level of skill or training.\"",
    example: "John Smith, RIA · I'm an RIA so you can trust me" },
  { id: "CRED-ADVISOR-BD", cat: "credentials", sev: "review", label: "\"Advisor\" title for a broker-dealer rep",
    patterns: [W("financial advisor", "financial adviser", "wealth advisor", "wealth adviser", "investment advisor", "investment adviser", "retirement advisor", "your advisor", "our advisors")],
    regimes: ["bd"], cites: ["RegBI"],
    why: "Under Reg BI, a broker-dealer rep who isn't also an investment adviser representative is presumed to violate the rule by using \"advisor\" or \"adviser\" in a title.",
    fix: "If the rep isn't dually registered: \"financial professional\" or \"registered representative\".",
    example: "Call our financial advisor today" },
  { id: "CRED-FIDUCIARY-BD", cat: "credentials", sev: "block", label: "\"Fiduciary\" claim by a broker-dealer",
    patterns: [W("fiduciary", "fiduciaries", "fee-only fiduciary", "fiduciary advisor", "act as a fiduciary")],
    regimes: ["bd"], cites: ["RegBI", "206(4)-1(a)"],
    why: "A broker-dealer acting only as a broker owes Reg BI, not an adviser's fiduciary duty. Calling yourself a fiduciary is misleading.",
    fix: "Describe the actual standard: \"We act in your best interest when making a recommendation, as required by Regulation Best Interest.\"",
    example: "We're fiduciaries" },
  { id: "CRED-SENIOR", cat: "credentials", sev: "block", label: "Senior / retirement \"specialist\" designation",
    patterns: [W("senior specialist", "certified senior advisor", "certified senior adviser", "senior financial specialist", "retirement specialist", "certified retirement specialist", "elder planning specialist", "certified elder", "senior advisor", "seniors specialist", "medicare specialist", "social security specialist", "annuity specialist", "certified annuity", "chartered senior", "chartered retirement"), R("\\b(?:certified|chartered|accredited|registered)\\s+(?:senior|retirement|elder|elderly|medicare|social\\s+security|annuity)\\s+\\w+")],
    cites: ["NASAA-senior", "NAIC-23"],
    why: "The NASAA model rule (adopted by most states) bans senior-specific designations that weren't earned, are self-conferred, imply expertise the person lacks, or come from unaccredited groups.",
    fix: "Use only designations you actually earned from an accredited body, with the issuer named.",
    example: "Certified Senior Advisor · Retirement Specialist" },
  { id: "CRED-EXPERT", cat: "credentials", sev: "review", label: "\"Expert\" / \"specialist\" / \"guru\"",
    patterns: [W("expert", "experts", "expertise in", "specialist", "specialists", "guru", "master", "wizard", "authority on", "the authority", "certified expert", "leading expert", "renowned")],
    cites: ["206(4)-1(a)"],
    why: "A claim of special skill that needs substantiation; with a senior or retirement word it can become a banned designation.",
    fix: "\"Experienced in…\", \"focuses on…\"", example: "retirement expert · the market guru" },
  { id: "CRED-TEAM", cat: "credentials", sev: "review", label: "Team size / resources claim",
    patterns: [W("team of analysts", "team of experts", "team of specialists", "network of advisors", "network of professionals", "army of", "dozens of advisors", "our research department", "in-house research team", "team of cpas", "team of attorneys")],
    cites: ["RA-2024", "206(4)-1(a)"],
    why: "The April 2024 risk alert cited a \"network of personnel\" when one person did the work.",
    fix: "Describe your actual staffing.", example: "our team of analysts" },
  { id: "CRED-INS-TITLE", cat: "credentials", sev: "block", label: "Insurance agent using an advisory title",
    patterns: [W("financial planner", "financial planning", "investment advisor", "investment adviser", "financial consultant", "financial counselor", "wealth manager", "wealth management", "financial advisor")],
    regimes: ["insurance"], cites: ["NAIC-23"],
    why: "Insurance producers paid by commission can't use advisory titles unless they're licensed for that business (NAIC exam handbook ch. 23).",
    fix: "\"Licensed insurance agent\", unless the person is actually licensed as an adviser.",
    example: "Our financial planner will review your annuity" },

  // ───────────── 8. Regulators & government ─────────────
  { id: "REG-APPROVED", cat: "regulators", sev: "block", label: "\"SEC / FINRA approved\"",
    patterns: [R("\\b(?:sec|finra|state|government|federally|regulator|securities\\s+and\\s+exchange\\s+commission)[\\s\\-]*(?:approved|endorsed|certified|sanctioned|recommended|backed|vetted|accredited)\\b"), R("\\b(?:approved|endorsed|certified|licensed|vetted|accredited|recommended)\\s+by\\s+(?:the\\s+)?(?:sec|finra|securities\\s+and\\s+exchange\\s+commission|state|government)\\b"), W("licensed by the sec", "licensed by finra", "sec licensed", "finra licensed", "sec certified", "finra certified", "regulated and approved")],
    cites: ["208", "2210(e)"],
    why: "Implies government or regulator approval. Banned by Advisers Act §208(a) and FINRA 2210(e).",
    fix: "\"[Firm] is registered with the SEC\" (a fact), or \"Member FINRA/SIPC\" with a link to finra.org.",
    replace: "registered with the SEC", example: "SEC-approved advisor · licensed by FINRA" },
  { id: "REG-FINRA-REVIEWED", cat: "regulators", sev: "block", label: "Wrong \"FINRA reviewed\" wording",
    patterns: [R("\\b(?:approved|cleared|passed|verified|checked)\\s+by\\s+finra\\b"), R("\\bfinra[\\s\\-]*(?:approved|cleared|verified|passed)\\b")],
    cites: ["2210(e)"], why: "FINRA allows only \"Reviewed by FINRA\" or \"FINRA Reviewed\", and only if it's true.",
    fix: "\"Reviewed by FINRA\", only if the piece was actually filed and reviewed.", replace: "Reviewed by FINRA",
    example: "approved by FINRA" },
  { id: "REG-LOGO", cat: "regulators", sev: "block", label: "Regulator or government logo / seal",
    patterns: [W("sec logo", "finra logo", "sipc logo", "fdic logo", "sec seal", "official seal", "government seal", "ssa logo", "medicare logo", "cms logo", "irs logo")],
    cites: ["RA-2024", "FDIC-328", "1320b-10"],
    why: "The April 2024 risk alert cited an SEC logo on an adviser's website. Government logos imply affiliation.",
    fix: "Use a plain-text membership statement (\"Member FINRA/SIPC\" with links), no logos.", example: "Add the SEC logo to the footer" },
  { id: "REG-GOV", cat: "regulators", sev: "block", label: "Implies Social Security / Medicare affiliation",
    patterns: [W("social security office", "social security administration approved", "medicare approved", "medicare-approved advisor", "official medicare", "official social security", "government program advisor", "medicare advisor", "medicare advisors", "social security advisor", "irs approved", "irs-approved", "official notice", "government notice", "final notice", "benefits update notice")],
    cites: ["1320b-10", "NAIC-23"],
    why: "Using Social Security, Medicare, SSA or CMS names or look-alike notices in a way that implies government affiliation is banned by federal law; insurance examiners check for mailers that look like government notices.",
    fix: "\"Independent educational seminar; not affiliated with or endorsed by the Social Security Administration, CMS or any government agency.\"",
    example: "Official Medicare Notice · Medicare-approved advisor" },
  { id: "REG-REG-SKILL", cat: "regulators", sev: "review", label: "\"Registered\" / \"licensed\" as a selling point",
    patterns: [W("fully licensed", "fully registered", "licensed and regulated", "registered and regulated", "highly regulated", "government regulated", "heavily regulated so you're protected")],
    cites: ["208", "2210(e)"],
    why: "Registration can be stated as a fact but can't be used to imply skill, safety or approval.",
    fix: "State it plainly and add: \"Registration does not imply a certain level of skill or training.\"",
    example: "We're fully licensed and regulated, so your money is protected" },

  // ───────────── 9. Free, fees & costs ─────────────
  { id: "FEE-FREE", cat: "fees", sev: "fix", label: "\"Free\" offer",
    patterns: [W("free consultation", "free consult", "free review", "free portfolio review", "free retirement review", "free financial plan", "free plan", "free analysis", "free assessment", "free second opinion", "free advice", "free financial advice", "free seminar", "free dinner", "free lunch", "free steak dinner", "no-cost consultation", "no cost consultation", "no-cost review", "no obligation", "no-obligation", "at no cost", "100% free", "completely free", "totally free")],
    unlessText: /fee[\s-]based|advisory (?:fee|services are)|form adv/i,
    cites: ["206(4)-1(a)", "2210(d)(1)"],
    why: "\"Free\" can mislead if ongoing services cost money or the meeting is a sales pitch. Free-meal seminars get extra scrutiny.",
    fix: "\"Complimentary initial meeting. Advisory services are fee-based; see our Form ADV Part 2A.\"",
    example: "Free retirement review · free steak dinner seminar" },
  { id: "FEE-NOFEES", cat: "fees", sev: "review", label: "\"No fees\" / \"commission-free\"",
    patterns: [W("no fees", "zero fees", "no fee", "fee-free", "fee free", "commission-free", "commission free", "no commissions", "no hidden fees", "no hidden costs", "no-load", "no load", "costs nothing", "no charge")],
    cites: ["206(4)-1(a)", "2210(d)(1)"], sevByChannel: { ads: "fix" },
    why: "Must be literally true, including indirect costs (fund expenses, spreads, revenue sharing).",
    fix: "Disclose all fees and indirect costs, or remove.", example: "No hidden fees · commission-free investing" },
  { id: "FEE-ONLY", cat: "fees", sev: "fix", label: "\"Fee-only\"",
    patterns: [W("fee-only", "fee only")],
    cites: ["206(4)-1(a)"], sevByRegime: { bd: "block", hybrid: "block", insurance: "block" },
    why: "\"Fee-only\" must be literally true: no commissions to the firm or any of its people. Hybrid, broker-dealer and insurance firms earn commissions.",
    fix: "\"Fee-based\" if any commissions exist; otherwise keep proof that no one receives commissions.", replace: "fee-based",
    example: "fee-only financial planning" },
  { id: "FEE-LOW", cat: "fees", sev: "review", label: "\"Lowest / cheapest\" cost claim",
    patterns: [W("lowest fees", "lowest fee", "lowest cost", "lowest-cost", "cheapest", "low-cost", "low cost", "low fees", "affordable", "below-market fees", "fraction of the cost", "half the fees", "cheaper than")],
    cites: ["206(4)-1(a)"],
    why: "A comparative cost claim needs substantiation.", fix: "\"Our advisory fee is X% of assets; see our fee schedule.\"",
    example: "the lowest fees in town" },

  // ───────────── 10. Conflicts, independence & fiduciary ─────────────
  { id: "CONF-FREE", cat: "conflicts", sev: "block", label: "\"Conflict-free\"",
    patterns: [W("conflict-free", "conflict free", "conflicts free", "free of conflicts", "free of all conflicts", "free from conflicts", "no conflicts", "no conflict of interest", "no conflicts of interest", "zero conflicts", "without conflicts", "refuse all conflicts", "avoid all conflicts", "eliminate all conflicts", "eliminates conflicts", "unconflicted", "never any conflicts")],
    cites: ["206(4)-1(a)", "Meridian", "SEC-2024-121"],
    why: "Every adviser has some conflicts (at minimum, the fee). Meridian Financial ($75,000, Sept 2025) and four firms in the Sept 2024 sweep were fined for exactly these words.",
    fix: "\"We seek to minimize conflicts of interest and disclose them in our Form ADV Part 2A.\"",
    replace: "with conflicts of interest disclosed in our Form ADV", example: "conflict-free advice · we refuse all conflicts of interest" },
  { id: "CONF-UNBIASED", cat: "conflicts", sev: "review", label: "\"Unbiased\" / \"independent\" / \"objective\"",
    patterns: [W("unbiased", "100% unbiased", "completely unbiased", "totally objective", "completely objective", "objective advice", "truly independent", "completely independent", "100% independent", "independent advice", "no agenda", "no sales pressure", "nothing to sell", "we don't sell products", "we sell nothing")],
    cites: ["206(4)-1(a)"],
    why: "Must match the firm's actual ownership and compensation. \"Independent\" is often fine for an independently owned firm; \"unbiased\" is hard to substantiate.",
    fix: "\"Independently owned firm\" (if true), with conflicts disclosed.", example: "completely unbiased advice" },
  { id: "CONF-BESTINT", cat: "conflicts", sev: "review", label: "\"Unlike others, we act in your best interest\"",
    patterns: [R("\\b(?:unlike|not\\s+like)\\s+(?:other|most|many|typical|traditional)\\s+(?:advisors?|advisers?|firms?|brokers?|planners?)\\b"), W("we always put you first", "always act in your best interest", "only firm that puts clients first", "the only fiduciary", "one of the few fiduciaries", "rare fiduciary", "most advisors aren't fiduciaries", "most advisors are just salespeople")],
    cites: ["RA-2024", "206(4)-1(a)"],
    why: "The April 2024 risk alert flagged \"best interest\" presented as a differentiator without noting that every adviser owes it.",
    fix: "\"As an investment adviser, we owe our clients a fiduciary duty, as all registered advisers do.\"",
    example: "Unlike other advisors, we always act in your best interest" },

  // ───────────── 11. Urgency & fear ─────────────
  { id: "URG-PRESSURE", cat: "urgency", sev: "review", label: "Pressure / urgency",
    patterns: [W("act now", "act fast", "act today", "limited time", "limited-time", "don't miss out", "dont miss out", "last chance", "only a few spots left", "only 3 spots left", "spots are filling", "spots filling fast", "exclusive opportunity", "once in a lifetime", "once-in-a-lifetime", "while it lasts", "before it's too late", "before its too late", "time is running out", "today only", "hurry", "urgent", "deadline is approaching", "lock in now", "lock in your rate")],
    cites: ["2210(d)(1)", "206(4)-1(a)"], sevByChannel: { ads: "fix" },
    why: "Pressure tactics aren't fair and balanced, and become a hard problem when tied to a product or performance.",
    fix: "\"Schedule a meeting at your convenience.\"", example: "Act now, only 3 spots left!" },
  { id: "URG-FEAR", cat: "urgency", sev: "block", label: "Fear / crash predictions",
    patterns: [W("market crash is coming", "crash is coming", "the coming crash", "next crash", "the collapse is coming", "economic collapse", "protect yourself from the crash", "protect yourself from the collapse", "before the crash", "before the market crashes", "dollar collapse", "recession is coming", "lose everything", "wipe out your savings", "your savings are at risk unless")],
    cites: ["2210(d)(1)"],
    why: "A prediction (2210(d)(1)(F)) used to scare people into acting.",
    fix: "An educational discussion of risk: \"Markets go through declines; here's how diversification works.\"",
    example: "The crash is coming: protect yourself now" },

  // ───────────── 12. Tax ─────────────
  { id: "TAX-FREE", cat: "tax", sev: "fix", label: "\"Tax-free\" / \"avoid taxes\"",
    patterns: [W("tax-free", "tax free", "avoid taxes", "avoid paying taxes", "eliminate taxes", "eliminate your taxes", "never pay taxes", "pay no taxes", "pay zero taxes", "zero taxes", "tax-free retirement", "tax free retirement", "tax-free income", "tax loopholes", "beat the irs", "irs doesn't want you to know")],
    unlessText: /consult (?:a|your) tax|tax (?:professional|advisor|adviser)|not tax advice/i,
    cites: ["2210(d)(1)", "206(4)-1(a)"], sevByChannel: { ads: "block", social: "block" },
    why: "Tax claims must be accurate and balanced. \"Tax-free\" is rarely unconditionally true, and claims like \"beat the IRS\" are promissory.",
    fix: "\"Potentially tax-advantaged. Consult a tax professional about your situation.\"",
    example: "Tax-free retirement income · avoid taxes forever" },
  { id: "TAX-TLH", cat: "tax", sev: "review", label: "Tax-loss harvesting / tax strategy claim",
    patterns: [W("tax-loss harvesting", "tax loss harvesting", "tax alpha", "save thousands in taxes", "cut your taxes in half", "slash your taxes")],
    cites: ["SEC-2024-36", "206(4)-1(a)"],
    why: "Global Predictions was charged partly for a false tax-loss harvesting claim. Only claim services you actually provide, with the limits stated.",
    fix: "Describe the service accurately, with its limits.", example: "automatic tax-loss harvesting" },

  // ───────────── 13. Insurance & annuities ─────────────
  { id: "INS-INVEST", cat: "insurance", sev: "block", label: "Insurance called an investment or savings plan",
    patterns: [R("\\b(?:annuit(?:y|ies)|life\\s+insurance|iul|indexed\\s+universal\\s+life|whole\\s+life|universal\\s+life|policy|policies)\\b[^.!?\\n]{0,40}?\\b(?:investment(?:\\s+plan)?|savings\\s+(?:plan|account)|deposit|profit(?:s|\\s+sharing)?|interest\\s+plan|private\\s+pension(?:\\s+plan)?|retirement\\s+plan|founder'?s\\s+plan|charter\\s+plan|expansion\\s+plan)\\b"), W("invest in an annuity", "invest in life insurance", "invest in an iul", "life insurance as an investment", "life insurance investment", "annuity investment", "private pension plan", "your own private pension", "be your own bank", "infinite banking")],
    cites: ["NAIC-570"], regimes: ["insurance", "hybrid", "bd", "ria"],
    why: "NAIC Model 570 bars calling insurance an \"investment\", \"savings plan\", \"deposit\", \"profit\" or \"private pension plan\" in a way that misleads buyers.",
    fix: "Name the product for what it is: \"fixed indexed annuity (an insurance contract)\".",
    example: "an annuity is a safe investment plan · IUL: your private pension" },
  { id: "INS-CD", cat: "insurance", sev: "block", label: "Annuity compared to a CD / bank account",
    patterns: [W("cd annuity", "cd-type annuity", "better than a cd", "beats cds", "beats a cd", "like a cd", "cd alternative", "cd rates", "higher than cd rates", "like a savings account", "better than a savings account", "better than the bank", "beat bank rates", "bank-like")],
    cites: ["NAIC-570", "2210(d)(1)"],
    why: "NAIC Model 570 bars \"CD annuity\" and deceptive CD comparisons; FINRA requires every material difference (safety, insurance, liquidity, fees) in any comparison.",
    fix: "A complete comparison that notes surrender charges, liquidity limits and no FDIC insurance, or no comparison.",
    example: "a CD alternative that pays more" },
  { id: "INS-BONUS", cat: "insurance", sev: "fix", label: "Annuity \"bonus\"",
    patterns: [W("bonus annuity", "premium bonus", "signing bonus", "upfront bonus", "instant bonus", "bonus rate", "10% bonus", "bonus on your deposit", "free money from the insurer")],
    cites: ["NAIC-23", "NAIC-570"],
    why: "Examiners are told to review \"bonus\" carefully. Bonuses usually come with longer surrender periods, recapture or lower caps.",
    fix: "State the amount, conditions, recapture and surrender charges next to it.", example: "Get a 10% bonus on your deposit" },
  { id: "INS-GUAR-LIFE", cat: "insurance", sev: "fix", label: "\"Guaranteed income for life\"",
    patterns: [W("guaranteed income for life", "guaranteed lifetime income", "lifetime income guaranteed", "guaranteed for life", "income you can't outlive", "income you cannot outlive", "paycheck for life", "guaranteed paycheck")],
    unlessText: /claims[\s-]paying ability/i,
    cites: ["NAIC-570"],
    why: "Insurer guarantees are allowed but must say they depend on the insurer's claims-paying ability and the contract terms, fees and riders.",
    fix: "\"Guarantees are backed by the claims-paying ability of [insurer] and subject to the contract's terms, fees and surrender charges.\"",
    example: "Guaranteed income for life" },
  { id: "INS-NOLOSS", cat: "insurance", sev: "fix", label: "\"No market risk\" (indexed products)",
    patterns: [W("no market risk", "zero market risk", "never lose principal", "never lose your principal", "principal is never at risk", "market upside with no downside", "all the upside none of the downside", "upside without the downside", "gains locked in forever", "0% floor so you never lose")],
    cites: ["NAIC-570", "2210(d)(1)"],
    why: "Indexed products have caps, participation rates, fees and surrender charges, and aren't FDIC-insured.",
    fix: "Add caps, participation rates, surrender charges and \"not FDIC-insured\".", example: "market upside with no downside" },
  { id: "INS-MEDICARE-COLD", cat: "insurance", sev: "review", label: "Medicare / Medicare Advantage marketing",
    patterns: [W("medicare advantage", "medicare supplement", "medigap", "part d plan", "aep", "annual enrollment period", "turning 65")],
    regimes: ["insurance"], cites: ["1320b-10", "NAIC-23"],
    why: "Medicare marketing has its own CMS rules (no cold contact, required disclaimers, 48-hour scope-of-appointment). Make sure the CMS marketing rules are followed.",
    fix: "Include the CMS-required disclaimer and route to a compliance officer.", example: "Turning 65? Get the best Medicare Advantage plan" },

  // ───────────── 14. Retirement & seniors ─────────────
  { id: "RET-WORRY", cat: "retirement", sev: "block", label: "\"Retire worry-free\" promises",
    patterns: [W("retire worry-free", "retire worry free", "worry-free retirement", "worry free retirement", "stress-free retirement", "retirement guaranteed", "guaranteed retirement", "secure retirement guaranteed", "never worry about money again", "never worry again", "financial freedom guaranteed", "retire early guaranteed", "retire rich")],
    cites: ["2210(d)(1)", "206(4)-1(a)"],
    why: "Promises an outcome nobody can guarantee.", fix: "\"Help you plan for the retirement you want.\"",
    example: "Retire worry-free" },
  { id: "RET-SS", cat: "retirement", sev: "review", label: "Social Security / Medicare \"maximization\"",
    patterns: [W("social security maximization", "maximize your social security", "maximize your benefits", "maximize social security", "unlock hidden benefits", "social security secrets", "claim the benefits you deserve", "medicare experts", "medicare expert")],
    unlessText: /not affiliated with or endorsed by/i,
    cites: ["1320b-10", "NASAA-senior"],
    why: "Can imply government affiliation or expertise. Needs educational framing and a non-affiliation disclaimer.",
    fix: "Educational framing plus: \"Not affiliated with or endorsed by the Social Security Administration or any government agency.\"",
    example: "Maximize your Social Security: free workshop" },
  { id: "RET-SENIOR-TARGET", cat: "retirement", sev: "review", label: "Senior-targeted seminar / free meal",
    patterns: [W("retiree seminar", "senior seminar", "free dinner seminar", "free lunch seminar", "steak dinner", "dinner seminar", "lunch and learn for retirees", "seniors only", "for seniors over 65")],
    cites: ["NASAA-senior", "2210(d)(1)"],
    why: "Free-meal seminars aimed at seniors are a long-standing exam focus for misleading sales tactics.",
    fix: "Make sure materials are educational, balanced and compliance-approved, and avoid product pitches.", example: "Free steak dinner seminar for retirees" },

  // ───────────── 15. AI, crypto & ESG ─────────────
  { id: "AI-PREDICT", cat: "ai-crypto-esg", sev: "block", label: "AI that predicts / picks winners",
    patterns: [R("\\b(?:ai|a\\.i\\.|artificial\\s+intelligence|machine\\s+learning|algorithm|algorithms|our\\s+model|neural\\s+network)\\b[^.!?\\n]{0,40}?\\b(?:predicts?|forecasts?|picks?|selects?\\s+winning|knows|beats?|outperforms?|finds?\\s+the\\s+next|identif(?:y|ies)\\s+winners?)\\b"), W("ai-powered returns", "ai beats the market", "expert ai forecasts", "ai-driven forecasts", "ai driven forecasts", "first regulated ai", "ai financial advisor that", "robo that beats")],
    cites: ["SEC-2024-36", "FINRA-2026", "206(4)-1(a)"],
    why: "AI-washing: Delphia ($225k) and Global Predictions ($175k) were fined in Mar 2024 for AI claims they couldn't back up. FINRA's 2026 report asks firms to accurately describe how they use AI.",
    fix: "\"We use software tools to help with [specific task]; our advisors make the final decisions.\"",
    example: "Our AI predicts which stocks will rise" },
  { id: "AI-CLAIM", cat: "ai-crypto-esg", sev: "review", label: "AI capability claim",
    patterns: [W("ai-powered", "ai powered", "ai-driven", "ai driven", "powered by ai", "powered by artificial intelligence", "machine learning", "our algorithm", "proprietary algorithm", "smart algorithm", "robo-advisor", "robo advisor")],
    cites: ["SEC-2024-36", "FINRA-2026"],
    why: "Any AI claim must match what the firm actually uses today, documented.",
    fix: "Describe the specific, current use and keep the documentation on file.", example: "AI-powered portfolios" },
  { id: "CRYPTO-SAFE", cat: "ai-crypto-esg", sev: "block", label: "Crypto called safe / insured / regulated",
    patterns: [R("\\b(?:crypto(?:currency|currencies)?|bitcoin|btc|ethereum|eth|digital\\s+assets?|tokens?|stablecoins?)\\b[^.!?\\n]{0,40}?\\b(?:safe|insured|sipc|fdic|guaranteed|risk[\\s\\-]*free|regulated\\s+like\\s+stocks|protected|can't\\s+lose|no\\s+risk)\\b")],
    cites: ["FINRA-2026", "2210(d)(1)"],
    why: "FINRA found possible 2210 violations in 70% of crypto communications it reviewed, and the 2026 report flags misleading SIPC-coverage claims for crypto.",
    fix: "Balanced risk disclosure: crypto is highly volatile, may lose all value and isn't protected by SIPC or the FDIC.",
    example: "Bitcoin is a safe hedge, protected in your account" },
  { id: "CRYPTO-ANY", cat: "ai-crypto-esg", sev: "review", label: "Crypto content",
    patterns: [W("crypto", "cryptocurrency", "bitcoin", "ethereum", "digital assets", "blockchain investing", "nft", "nfts", "defi")],
    cites: ["FINRA-2026"],
    why: "Crypto communications need prominent risk disclosure and a principal's review.", fix: "Route to compliance with a full risk disclosure.",
    example: "Add bitcoin to your retirement" },
  { id: "ESG", cat: "ai-crypto-esg", sev: "fix", label: "ESG / sustainable / impact claim",
    patterns: [W("esg", "sustainable investing", "sustainable portfolios", "socially responsible", "impact investing", "green investing", "green portfolio", "fossil-free", "fossil free", "carbon-neutral portfolio", "climate-friendly portfolio", "values-based investing", "ethical investing", "faith-based investing", "biblically responsible")],
    cites: ["RA-2024", "NamesRule"],
    why: "The April 2024 risk alert cited ESG mandates that didn't exist. Claims must match the actual mandate and screens.",
    fix: "Describe the actual criteria and screens, and keep the documentation.", example: "100% sustainable, fossil-free portfolios" },

  // ───────────── 16. Comparisons, hype, case studies ─────────────
  { id: "CMP-BETTER", cat: "comparisons", sev: "review", label: "Comparison with competitors",
    patterns: [R("\\b(?:better|smarter|cheaper|safer|faster)\\s+than\\s+(?:other|most|your\\s+current|traditional|typical|big|wall\\s+street|a\\s+robo|robo|the\\s+bank|banks|brokers|edward\\s+jones|merrill|morgan\\s+stanley|fidelity|vanguard|schwab)\\b"), W("why we're better", "why we are better", "the smarter choice", "fire your advisor", "fire your broker", "ditch your advisor", "your current advisor is costing you")],
    cites: ["2210(d)(1)", "206(4)-1(a)"],
    why: "Comparisons must disclose all material differences (fees, safety, guarantees, insurance, taxes) and be fair (FINRA 2210(d)(2)).",
    fix: "A balanced, documented comparison, or none.", example: "Better than a robo-advisor · fire your broker" },
  { id: "CMP-HYPE", cat: "comparisons", sev: "review", label: "Hype words",
    patterns: [W("amazing", "incredible", "unbelievable", "revolutionary", "game-changing", "game changer", "life-changing", "life changing", "jaw-dropping", "mind-blowing", "insane returns", "magic", "miracle", "breakthrough strategy", "no-brainer", "no brainer")],
    cites: ["2210(d)(1)"], sevByChannel: { ads: "fix" },
    why: "Exaggerated language (2210(d)(1)(B)) that isn't fair and balanced.", fix: "Use neutral, specific descriptions.",
    example: "a revolutionary, life-changing strategy" },
  { id: "CMP-CASE", cat: "comparisons", sev: "block", label: "Client success story with dollar results",
    patterns: [R("\\b(?:client|couple|family|retiree|widow|doctor|business\\s+owner|customer)s?\\b[^.!?\\n]{0,60}?\\b(?:grew|went|turned|increased|built)\\b[^.!?\\n]{0,30}?\\$\\s?\\d[\\d,.]*\\s*(?:k|m|mm|million|thousand)?(?:\\s+to\\s+\\$\\s?\\d[\\d,.]*\\s*(?:k|m|mm|million|thousand)?)?"), R("\\bfrom\\s+\\$\\s?\\d[\\d,.]*\\s*(?:k|m|million|thousand)?\\s+to\\s+\\$\\s?\\d")],
    cites: ["206(4)-1(a)", "206(4)-1(b)", "RegSP"],
    why: "Cherry-picks a winning outcome (206(4)-1(a)(5)), works as a testimonial, and can expose client information (Reg S-P).",
    fix: "A process-focused, anonymized case study with no outcomes, with the client's written consent.",
    example: "Our client grew from $500k to $2M in 6 years" },

  // ───────────── 17. Privacy ─────────────
  { id: "PRIV-NAMED", cat: "privacy", sev: "review", label: "Names or details a client",
    patterns: [R("\\b(?:our\\s+client|client)\\s+(?:[A-Z][a-z]+\\s+[A-Z][a-z]+|[A-Z][a-z]+\\s+[A-Z]\\.)"), W("account number", "account balance", "portfolio balance", "their portfolio", "his portfolio", "her portfolio", "their net worth", "net worth of")],
    cites: ["RegSP"], why: "Identifying a client or their finances needs written consent (Reg S-P), and may be a testimonial.",
    fix: "Remove identifying details, or get written consent and add testimonial disclosures.", example: "Our client John Smith…" },
];

// ───────────── Required-disclosure checks (whole-text) ─────────────
export interface DisclosureCheck {
  id: string; sev: Severity; label: string; cites: string[]; why: string; fix: string;
  /** Snippet to insert with one click. {firm}/{bd} placeholders are filled from the firm's profile. */
  insert: string;
  regimes?: Regime[]; channels?: Channel[];
  /** Only applies when the text matches this (e.g. there's a performance number). */
  when?: RegExp;
  /** Satisfied when the text matches this. */
  present: RegExp;
}

export const DISCLOSURES: DisclosureCheck[] = [
  { id: "DISC-PERF", sev: "fix", label: "Missing \"past performance\" disclosure", cites: ["206(4)-1(d)", "2210(d)(1)"],
    when: /\d\s?%|return(?:s|ed)?\b|performance|outperform|track record|grew|growth of/i,
    present: /past performance (?:is|does) not (?:a )?(?:guarantee|indicat)/i,
    why: "Any content mentioning performance needs the risk-of-loss and past-performance statements.",
    fix: "Add the performance disclosure.", insert: "Past performance does not guarantee future results. Investing involves risk, including possible loss of principal." },
  { id: "DISC-TEST", sev: "fix", label: "Missing testimonial disclosure", cites: ["206(4)-1(b)", "2210(d)(6)", "RA-2025"],
    when: /★{3,}|⭐{3,}|\btestimonial|\bclient (?:says|said|review)|what our clients say|\b(?:5|five)[\s-]stars\b|["“][^"”]{15,}["”]\s*[-–—]\s*[A-Z]/i,
    present: /(?:current|former)\s+client|non-?client|not\s+a\s+client/i,
    why: "Testimonials need client status, compensation and conflicts disclosed in the same place, at least as prominent as the quote (a hyperlink isn't enough).",
    fix: "Add the testimonial disclosure next to each quote.",
    insert: "Current client. No compensation was provided for this statement. This may not be representative of the experience of other clients and is not a guarantee of future performance or success." },
  { id: "DISC-RATING", sev: "fix", label: "Missing award / rating disclosure", cites: ["206(4)-1(c)", "RA-2025"],
    when: /award|five star|forbes|barron|best[\s-]in[\s-]state|top[\s-]rated|ranked|named (?:to|one of)|recognized by|hall of fame|voted/i,
    present: /(?:paid|fee|compensation|no (?:fee|compensation))[^.]{0,80}(?:award|rating|ranking|recognition|consider|participat|licens)|(?:award|rating|ranking)[^.]{0,120}(?:paid|fee|compensation)/i,
    why: "Ratings need the date, period covered, rater and any fees paid, shown with the rating.",
    fix: "Add the full rating disclosure.",
    insert: "[Award name] by [rater], published [date], covering [period]. [No fee was paid / $X was paid] to be considered for or to use this recognition. Based on [criteria]; not indicative of future performance or client experience." },
  { id: "DISC-RIA", sev: "fix", label: "Missing SEC-registration disclosure", cites: ["208", "206(4)-1"], regimes: ["ria", "hybrid"],
    channels: ["website", "landing", "seo", "email"],
    present: /registered investment advis[eo]r|registered with the (?:u\.?s\.? )?(?:securities and exchange commission|sec)\b|sec[\s-]registered|form adv/i,
    why: "Advertisements should identify the adviser's registration, with the skill-or-training statement and a Form ADV link.",
    fix: "Add the RIA disclosure.", insert: "{firm} is an investment adviser registered with the U.S. Securities and Exchange Commission. Registration does not imply a certain level of skill or training. See our Form ADV Part 2A for more information." },
  { id: "DISC-BD", sev: "fix", label: "Missing \"Member FINRA/SIPC\"", cites: ["2210", "2210(e)"], regimes: ["bd", "hybrid"],
    channels: ["website", "landing", "seo", "email", "ads", "social", "linkedin", "video"],
    present: /member\s+finra\s*\/?\s*(?:and\s+)?sipc/i,
    why: "Broker-dealer communications must identify the member firm and its FINRA/SIPC membership.",
    fix: "Add the securities disclosure.", insert: "Securities offered through {bd}, Member FINRA/SIPC." },
  { id: "DISC-BROKERCHECK", sev: "fix", label: "Missing BrokerCheck link", cites: ["2210(d)(8)"], regimes: ["bd", "hybrid"],
    channels: ["website", "landing", "seo", "linkedin"],
    present: /brokercheck/i,
    why: "Every member website, and every page with a rep's profile, needs a readily apparent BrokerCheck link.",
    fix: "Add the BrokerCheck link.", insert: "Check the background of this firm and its financial professionals on FINRA's BrokerCheck: https://brokercheck.finra.org" },
  { id: "DISC-CRS", sev: "review", label: "No Form CRS link", cites: ["RegBI"], regimes: ["bd", "hybrid", "ria"],
    channels: ["website", "landing"],
    present: /form\s+crs|client relationship summary|relationship summary/i,
    why: "Firms serving retail investors must post their Form CRS prominently on their website.",
    fix: "Add a Form CRS link.", insert: "Form CRS (Client Relationship Summary): [link]" },
  { id: "DISC-INS", sev: "fix", label: "Missing insurer / license disclosure", cites: ["NAIC-570"], regimes: ["insurance"],
    when: /annuit|life insurance|policy|iul|guarantee/i,
    present: /claims[\s-]paying ability|license\s*(?:#|no\.?|number)/i,
    why: "Insurance ads must name the insurer, say guarantees depend on its claims-paying ability, and give the agent's license.",
    fix: "Add the insurance disclosure.", insert: "Guarantees are backed by the claims-paying ability of the issuing insurance company. Annuities are not FDIC-insured, may lose value and have surrender charges. License #[number]." },
  { id: "DISC-GOV", sev: "fix", label: "Missing government non-affiliation disclaimer", cites: ["1320b-10"],
    when: /social security|medicare|\bssa\b|\bcms\b/i,
    present: /not affiliated with or endorsed by/i,
    why: "Content mentioning Social Security or Medicare should say it isn't affiliated with the government.",
    fix: "Add the disclaimer.", insert: "Not affiliated with or endorsed by the Social Security Administration, the Centers for Medicare & Medicaid Services or any government agency." },
  { id: "DISC-TAX", sev: "review", label: "Tax content without \"not tax advice\"", cites: ["2210(d)(1)"],
    when: /\btax(?:es|-free| free| advantaged| savings| strateg)/i,
    present: /consult (?:a|your) (?:tax|qualified)|not (?:tax|legal) advice|tax professional/i,
    why: "Tax statements should be balanced and point people to a tax professional.",
    fix: "Add the tax disclaimer.", insert: "This is not tax advice. Consult a qualified tax professional about your situation." },
];

/** Approval-queue kind (+ free-text "where it runs") → checker channel. */
export function channelForKind(kind: string, where?: string | null): Channel {
  const w = (where || "").toLowerCase();
  if (/linkedin/.test(w)) return "linkedin";
  if (/google business|gbp|google review|review reply|yelp/.test(w)) return "gbp";
  if (/google ads|facebook ads|meta ads|\bads?\b|ppc|paid/.test(w)) return "ads";
  if (/text|sms/.test(w)) return "text";
  if (/email|newsletter/.test(w)) return "email";
  if (/landing/.test(w)) return "landing";
  if (/facebook|instagram|twitter|\bx\b|tiktok|youtube|social/.test(w)) return "social";
  const map: Record<string, Channel> = { ad: "ads", page: "website", post: "social", email: "email", text: "text", script: "other", review: "gbp", content: "other" };
  return map[kind] || "other";
}
