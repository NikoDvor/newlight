// Firm workspace (new sub-account build, Dec 14 2026): pure rules, tested in src/test/firmWorkspace.test.ts.
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export type TemplateKind = "pipeline_stages" | "booking_questions" | "meeting_types" | "meeting_agendas" | "objections" | "scripts";
export const TEMPLATE_KINDS: { k: TemplateKind; l: string; hint: string }[] = [
  { k: "pipeline_stages", l: "Pipeline stages", hint: "The steps a prospect moves through, in order. The last stage means won." },
  { k: "meeting_types", l: "Meeting types", hint: "The meetings your team holds, with their usual length." },
  { k: "meeting_agendas", l: "Meeting agendas", hint: "What happens in each meeting. Format: Meeting name: agenda." },
  { k: "objections", l: "Objections", hint: "What prospects push back with, logged after calls." },
  { k: "scripts", l: "Scripts", hint: "Talk tracks for responding to each objection or moment." },
  { k: "booking_questions", l: "Quick qualifying questions", hint: "Asked on the phone before booking a first meeting." },
];

/** won/wonOne: what the sales pipeline wins, when it differs from the people the firm serves (recruiters: hiring firms). */
/** What a firm calls its salespeople (Dec 22 2026, Niko): NewLight's "Salesman" reads as this in firm accounts. */
export interface RepWords { one: string; many: string; oneLower: string; manyLower: string }
export const REP_WORDS: Record<FirmTypeKey, RepWords> = {
  ria: { one: "Sales rep", many: "Sales reps", oneLower: "sales rep", manyLower: "sales reps" },
  advisor: { one: "Sales rep", many: "Sales reps", oneLower: "sales rep", manyLower: "sales reps" },
  hybrid: { one: "Sales rep", many: "Sales reps", oneLower: "sales rep", manyLower: "sales reps" },
  insurance: { one: "Agent", many: "Agents", oneLower: "agent", manyLower: "agents" },
  recruiter: { one: "BD rep", many: "BD reps", oneLower: "BD rep", manyLower: "BD reps" },
  agency: { one: "Salesman", many: "Salesmen", oneLower: "salesman", manyLower: "salesmen" },
};
export const repWords = (t?: string | null): RepWords => REP_WORDS[(t as FirmTypeKey) in REP_WORDS ? (t as FirmTypeKey) : "ria"];
/** "Salesman / Salesmen" → the firm's word, keeping capitals and possessives. */
export function withRepWords(text: string, w: RepWords): string {
  if (!/alesm[ae]n/.test(text)) return text;
  return text
    .replace(/\bSalesmen\b/g, w.many).replace(/\bSalesman\b/g, w.one)
    .replace(/\bsalesmen\b/g, w.manyLower).replace(/\bsalesman\b/g, w.oneLower);
}

export const FIRM_WORDS: Record<FirmTypeKey, { clients: string; client: string; value: string; holdings: string; won?: string; wonOne?: string }> = {
  ria: { clients: "Households", client: "Household", value: "AUM", holdings: "Accounts" },
  advisor: { clients: "Households", client: "Household", value: "Assets", holdings: "Accounts" },
  hybrid: { clients: "Households", client: "Household", value: "AUM", holdings: "Accounts & policies" },
  insurance: { clients: "Policyholders", client: "Policyholder", value: "Annual premium", holdings: "Policies" },
  // Recruiting agencies (Dec 22 2026): candidates are the people; hiring firms are who the salespeople win and who pay.
  recruiter: { clients: "Candidates", client: "Candidate", value: "Placement fee", holdings: "Placements", won: "Hiring Firms", wonOne: "Hiring Firm" },
  // NewLight's own showcase account (NewLight Account): a marketing agency, in NewLight's own words.
  agency: { clients: "Clients", client: "Client", value: "Contract value", holdings: "Services" },
};
export const firmWords = (t?: string | null) => FIRM_WORDS[(t as FirmTypeKey) in FIRM_WORDS ? (t as FirmTypeKey) : "ria"];

// Researched Dec 14 2026: most advisors run 2–4 prospect meetings (intro/"learn more" call, discovery, plan presentation,
// implementation); insurance runs fact-finder → quote → application → underwriting → delivery. Firms edit their own copy.
const ADVISORY_OBJECTIONS = ["The fee seems high / I can do it myself or use a robo", "I already have an advisor", "I need to think about it", "Now isn't a good time with the markets", "I need to talk to my spouse first", "Moving accounts sounds like a hassle (or a tax hit)"];
const ADVISORY_SCRIPTS = [
  "Already have an advisor: \"That's great, it means you take this seriously. What do you like most about working with them? ... Many people we meet just want a second set of eyes on the plan.\"",
  "Fees: \"Let's put the fee in dollars and compare it with what the plan is designed to do for you: taxes, income, and avoiding costly mistakes. Does that seem like a fair trade?\" (Match Form CRS / ADV wording.)",
  "Think about it: \"Of course. So I can help, what part are you still weighing: the fit, the cost, or the timing?\"",
  "Spouse: \"That makes sense. Should we set a short call with both of you so all the questions get answered at once?\"",
];
// Recruiting (researched Dec 22 2026): business development with hiring managers → job order (intake) → fee agreement
// signed → shortlist → interviews → offer → start → guarantee period. Contingency fees commonly 15–25% of first-year base.
const RECRUITER_TEMPLATES: Record<TemplateKind, string[]> = {
  // Dec 23 2026 (Niko): recruiter steps sit inside Cold / Warm / Hot / Won (recruiterCoreStage).
  pipeline_stages: ["Lead", "Trilogy Active", "Quarterly Touch", "Intro booked", "Job intake done", "Proposal sent", "Engaged"],
  meeting_types: ["Intro call (15 min)", "Job intake (30–45 min)", "Shortlist review (30 min)", "Offer and start check (15 min)", "Quarterly hiring plan (30 min)"],
  meeting_agendas: [
    "Intro call: what they hire for, what's open now, how they find people today; book the job intake.",
    "Job intake: the role, must-haves vs nice-to-haves, salary range, interview steps and who decides, timeline; agree the fee and guarantee.",
    "Shortlist review: walk through each candidate, collect feedback, set interviews.",
    "Offer and start: offer terms, counter-offer risk, start date, first-week check-in plan.",
    "Quarterly hiring plan: roles coming up, what worked last quarter, any replacements under guarantee.",
  ],
  objections: ["We're not hiring right now", "Your fee is too high", "We use other agencies already", "We hire through job boards and LinkedIn", "Send me some information", "HR handles that"],
  scripts: [
    "Not hiring: \"Understood. Most clients come to us before a role opens. When do you plan next quarter's hiring?\"",
    "Fee: \"Compare it with the cost of the empty seat and your managers' screening time, and you only pay when someone starts.\"",
    "Other agencies: \"Most companies use a few. Give us the role that's been hardest to fill and judge us on that.\"",
    "Send info: \"Happy to. What's the role and salary range, so it's useful?\"",
  ],
  booking_questions: ["What roles are you hiring for now?", "How long has the hardest one been open?", "What's the salary range?", "Who decides on the hire?"],
};
export const DEFAULT_TEMPLATES_BASE: Record<"ria" | "advisor" | "hybrid" | "insurance", Record<TemplateKind, string[]>> = {
  ria: {
    pipeline_stages: ["Inquiry", "Intro call", "Discovery", "Plan presented", "Agreement signed", "Accounts transferred"],
    meeting_types: ["Intro call (15–20 min)", "Discovery (60–90 min)", "Plan presentation (60 min)", "Implementation / onboarding (45 min)", "90-day check-in", "Annual review"],
    meeting_agendas: [
      "Intro call: confirm what prompted them, explain how the firm works and how it's paid (Form CRS), check fit, book discovery.",
      "Discovery: goals and values, what success looks like, family, accounts, taxes, estate, risk comfort; list documents needed; book plan meeting.",
      "Plan presentation: recap goals, recommendations, fee in dollars, questions; ask for the decision; deliver ADV Part 2 if not yet.",
      "Implementation: sign agreement, open accounts, start transfers, trusted contact, beneficiaries, set the review schedule.",
      "Annual review: progress vs plan, life changes, beneficiaries, tax moves, next year's priorities.",
    ],
    objections: ADVISORY_OBJECTIONS,
    scripts: ADVISORY_SCRIPTS,
    booking_questions: ["Roughly how much are you looking to have managed?", "What's prompting you to look now?", "Do you work with an advisor today?", "What matters most: retirement, taxes, estate, or something else?"],
  },
  advisor: {
    pipeline_stages: ["Inquiry", "Intro call", "Fact-find", "Recommendation", "Account opened", "Funded"],
    meeting_types: ["Intro call (15 min)", "Fact-find (60 min)", "Recommendation (45 min)", "Account opening (30 min)", "Annual review"],
    meeting_agendas: [
      "Intro call: what prompted the call, how the advisor and broker-dealer work, book the fact-find.",
      "Fact-find: accounts, income, goals, time horizon, risk tolerance, liquidity needs, life events.",
      "Recommendation: options, costs and conflicts (Form CRS, Reg BI), why it fits; ask for the decision.",
      "Account opening: paperwork, ID, trusted contact (FINRA 4512), beneficiaries, funding.",
      "Annual review: performance, suitability update, life changes, beneficiaries.",
    ],
    objections: ["Costs and commissions", "Just looking / gathering information", "Not sure the product fits me", "Never met you before (trust)", "I need to talk to my spouse", "I already have an advisor"],
    scripts: ADVISORY_SCRIPTS,
    booking_questions: ["What accounts do you have today?", "Any recent life events (retirement, inheritance, new job)?", "What would you like help with first?"],
  },
  hybrid: {
    pipeline_stages: ["Inquiry", "Discovery", "Plan + recommendations", "Paperwork", "Funded / policy issued", "Onboarded"],
    meeting_types: ["Intro call (15–20 min)", "Discovery (60–90 min)", "Plan + product review (60 min)", "Paperwork (30–45 min)", "Annual review"],
    meeting_agendas: [
      "Intro call: what prompted them; explain fee-based vs commission plainly (Form CRS); book discovery.",
      "Discovery: goals, assets, income, protection gaps (life, disability, long-term care), risk comfort.",
      "Plan + products: advisory recommendations and any insurance/annuity, total cost, conflicts, decision.",
      "Paperwork: advisory agreement and/or applications, trusted contact, beneficiaries, transfers.",
      "Annual review: plan progress, coverage check, beneficiaries, life changes.",
    ],
    objections: ["How exactly are you paid?", "Conflicts of interest", "Fees and commissions", "I already have an advisor", "I'll think about it", "I need to talk to my spouse"],
    scripts: [...ADVISORY_SCRIPTS, "How you're paid: \"Great question. For planning and investments we charge X; if insurance makes sense, the carrier pays a commission. We'll always show you both before you decide.\""],
    booking_questions: ["Do you prefer an ongoing fee or paying per product?", "Roughly how much are you investing?", "Any insurance needs (life, disability, long-term care)?"],
  },
  insurance: {
    pipeline_stages: ["Lead", "Needs analysis", "Quote", "Application", "Underwriting", "Policy issued"],
    meeting_types: ["Needs analysis (30–45 min)", "Quote review (30 min)", "Application (30 min)", "Policy delivery (20 min)", "Annual review"],
    meeting_agendas: [
      "Needs analysis: family, income to replace, debts and mortgage, current coverage (work vs personal), health basics, budget.",
      "Quote review: options side by side, premium, what's covered and what isn't; for annuities, best-interest disclosures.",
      "Application: complete application, beneficiaries, payment mode, schedule exam if needed.",
      "Policy delivery: walk through the policy, confirm beneficiaries, set next review, ask for referrals.",
      "Annual review: life changes, coverage gaps, beneficiaries, conversions or renewals.",
    ],
    objections: ["It's too expensive", "I have coverage through work", "I'm young and healthy", "I need to think about it", "I need to talk to my spouse", "I'm not interested"],
    scripts: [
      "Coverage through work: \"Good that you have something. Work coverage is often around one or two times salary and usually ends if you leave the job. Want to see whether that would be enough?\"",
      "Too expensive: \"Let's find a number that fits. What monthly amount would feel comfortable, and we'll see how much protection that buys.\"",
      "Young and healthy: \"That's exactly when coverage costs the least and is easiest to qualify for.\"",
      "Think about it: \"Of course. What part would you like to think over: the amount, the cost, or the company?\"",
    ],
    booking_questions: ["What coverage do you have today?", "Who depends on your income?", "What's prompting you to look now?", "What monthly budget feels comfortable?"],
  },
};
export const DEFAULT_TEMPLATES: Record<FirmTypeKey, Record<TemplateKind, string[]>> = { ...DEFAULT_TEMPLATES_BASE, recruiter: RECRUITER_TEMPLATES, agency: DEFAULT_TEMPLATES_BASE.ria };
export const defaultTemplate = (firmType: string | null | undefined, kind: TemplateKind) =>
  DEFAULT_TEMPLATES[(firmType as FirmTypeKey) in DEFAULT_TEMPLATES ? (firmType as FirmTypeKey) : "ria"][kind];

// ── Client monitoring: items worked out from the client list (not stored), plus manual items. ──
export interface MonitorHousehold {
  id: string; name: string; status: string; last_contact_at?: string | null; last_review_at?: string | null;
  review_every_months?: number | null; created_at?: string | null;
}
export interface MonitorMember { household_id: string; full_name: string; birth_date?: string | null }
export interface MonitorHolding { household_id: string; label: string; kind: string; status: string; renewal_at?: string | null; conversion_by?: string | null; beneficiary_checked_at?: string | null }
export interface MonitorAlert { key: string; household_id: string; household: string; kind: string; title: string; due: string; tone: "red" | "amber" | "blue" }

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addMonths = (d: Date, m: number) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + m); return x; };

export function monitorAlerts(households: MonitorHousehold[], members: MonitorMember[], holdings: MonitorHolding[], now = new Date()): MonitorAlert[] {
  const out: MonitorAlert[] = [];
  const name = new Map(households.map((h) => [h.id, h.name]));
  const clients = households.filter((h) => h.status === "client");
  for (const h of clients) {
    const base = h.last_review_at || h.created_at;
    if (base) {
      const due = addMonths(new Date(base), h.review_every_months || 12);
      const days = Math.floor((due.getTime() - now.getTime()) / DAY);
      if (days <= 30) out.push({ key: `review:${h.id}`, household_id: h.id, household: h.name, kind: "review_due", title: days < 0 ? "Review overdue" : "Review due soon", due: iso(due), tone: days < 0 ? "red" : "amber" });
    }
    const contact = h.last_contact_at ? new Date(h.last_contact_at) : null;
    if (!contact || now.getTime() - contact.getTime() > 90 * DAY) {
      out.push({ key: `contact:${h.id}`, household_id: h.id, household: h.name, kind: "no_contact", title: contact ? "No contact in 90+ days" : "No contact logged", due: iso(now), tone: "amber" });
    }
  }
  const isClient = new Set(clients.map((h) => h.id));
  for (const m of members) {
    if (!m.birth_date || !isClient.has(m.household_id)) continue;
    const b = new Date(m.birth_date + "T00:00:00Z");
    let next = new Date(Date.UTC(now.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()));
    if (next.getTime() < now.getTime() - DAY) next = new Date(Date.UTC(now.getUTCFullYear() + 1, b.getUTCMonth(), b.getUTCDate()));
    const days = Math.floor((next.getTime() - now.getTime()) / DAY);
    const age = next.getUTCFullYear() - b.getUTCFullYear();
    if (days <= 14) out.push({ key: `bday:${m.household_id}:${m.full_name}`, household_id: m.household_id, household: name.get(m.household_id) || "", kind: "birthday", title: `${m.full_name} turns ${age}`, due: iso(next), tone: "blue" });
    if (age === 73 && days <= 120) out.push({ key: `rmd:${m.household_id}:${m.full_name}`, household_id: m.household_id, household: name.get(m.household_id) || "", kind: "rmd_age", title: `${m.full_name} reaches RMD age (73)`, due: iso(next), tone: "amber" });
    if (age === 65 && days <= 120) out.push({ key: `medicare:${m.household_id}:${m.full_name}`, household_id: m.household_id, household: name.get(m.household_id) || "", kind: "medicare", title: `${m.full_name} turns 65 (Medicare)`, due: iso(next), tone: "amber" });
  }
  for (const p of holdings) {
    const hn = name.get(p.household_id) || "";
    // Insurance (Dec 23 2026, Phase 4): lapses, term conversion deadlines and yearly beneficiary checks.
    if (p.status === "lapsed" || p.status === "grace") {
      out.push({ key: `lapse:${p.household_id}:${p.label}`, household_id: p.household_id, household: hn, kind: "lapse", title: `${p.label} ${p.status === "grace" ? "is in its grace period" : "lapsed: check reinstatement"}`, due: iso(now), tone: "red" });
      continue;
    }
    if (p.conversion_by) {
      const cd = Math.floor((new Date(p.conversion_by + "T00:00:00Z").getTime() - now.getTime()) / DAY);
      if (cd >= -1 && cd <= 90) out.push({ key: `convert:${p.household_id}:${p.label}`, household_id: p.household_id, household: hn, kind: "conversion", title: `${p.label}: conversion deadline ${cd <= 30 ? "close" : "coming"}`, due: p.conversion_by, tone: cd <= 30 ? "red" : "amber" });
    }
    if (/policy|annuity|life|insurance/i.test(p.kind) && p.status !== "closed") {
      const last = p.beneficiary_checked_at ? new Date(p.beneficiary_checked_at + "T00:00:00Z") : null;
      if (!last || now.getTime() - last.getTime() > 365 * DAY) out.push({ key: `bene:${p.household_id}:${p.label}`, household_id: p.household_id, household: hn, kind: "beneficiary", title: `${p.label}: ${last ? "beneficiary check due (yearly)" : "beneficiaries never checked"}`, due: iso(now), tone: "amber" });
    }
    if (!p.renewal_at) continue;
    const days = Math.floor((new Date(p.renewal_at + "T00:00:00Z").getTime() - now.getTime()) / DAY);
    // Recruiters (Dec 22 2026): a placement's renewal date is the end of its replacement guarantee.
    if (p.kind === "placement") {
      if (days <= 30) out.push({ key: `guarantee:${p.household_id}:${p.label}`, household_id: p.household_id, household: name.get(p.household_id) || "", kind: "guarantee", title: `${p.label}: guarantee ${days < 0 ? "ended" : "ends soon"}`, due: p.renewal_at, tone: days < 0 ? "blue" : "amber" });
      continue;
    }
    if (days <= 60) out.push({ key: `renew:${p.household_id}:${p.label}`, household_id: p.household_id, household: name.get(p.household_id) || "", kind: "renewal", title: `${p.label} ${days < 0 ? "renewal passed" : "renews soon"}`, due: p.renewal_at, tone: days < 0 ? "red" : "amber" });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

// ── CRM import: header matching for CSV exports (Redtail, Wealthbox, Salesforce, AgencyBloc, HubSpot, any CSV). ──
export const IMPORT_FIELDS = ["name", "first_name", "last_name", "email", "phone", "city", "state", "status", "value_amount", "birth_date", "external_id", "company", "title"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
const SYNONYMS: Record<ImportField, string[]> = {
  name: ["household", "household name", "name", "full name", "contact name", "account name", "client name", "candidate", "candidate name"],
  first_name: ["first name", "firstname", "first"],
  last_name: ["last name", "lastname", "last", "surname"],
  email: ["email", "email address", "primary email", "e-mail"],
  phone: ["phone", "phone number", "mobile", "cell", "primary phone", "home phone"],
  city: ["city", "mailing city"],
  state: ["state", "mailing state", "province"],
  status: ["status", "type", "contact type", "client type", "stage"],
  value_amount: ["aum", "assets", "total assets", "premium", "annual premium", "value", "net worth", "fee", "placement fee", "salary", "desired salary"],
  birth_date: ["birthday", "birth date", "date of birth", "dob", "birthdate"],
  external_id: ["id", "contact id", "record id", "redtail id", "wealthbox id", "crm id", "candidate id", "bullhorn id", "crd", "crd number", "individual crd", "rep crd", "person crd"],
  // Dec 22 2026: AdvizorPro exports (recruiters): the advisor's current firm and title go into the notes.
  company: ["company", "company name", "firm", "firm name", "current firm", "current firm name", "employer", "current employer", "organization"],
  title: ["title", "job title", "current title", "position"],
};
export function guessMapping(headers: string[]): Partial<Record<ImportField, string>> {
  const out: Partial<Record<ImportField, string>> = {};
  const norm = (s: string) => s.toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  for (const f of IMPORT_FIELDS) {
    const hit = headers.find((h) => SYNONYMS[f].includes(norm(h)));
    if (hit) out[f] = hit;
  }
  return out;
}

/** Minimal CSV parser (quotes, commas, newlines in quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const CLIENT_WORDS = ["client", "active", "customer", "in force", "inforce", "policyholder", "placed"];
const FORMER_WORDS = ["former", "inactive", "lost", "closed", "lapsed"];
export function importStatus(v?: string): "prospect" | "client" | "former" {
  const s = (v || "").toLowerCase();
  if (FORMER_WORDS.some((w) => s.includes(w))) return "former";
  if (CLIENT_WORDS.some((w) => s.includes(w))) return "client";
  return "prospect";
}

export function toImportRow(cells: string[], headers: string[], map: Partial<Record<ImportField, string>>) {
  const get = (f: ImportField) => { const h = map[f]; if (!h) return ""; const i = headers.indexOf(h); return i < 0 ? "" : (cells[i] || "").trim(); };
  const name = get("name") || [get("first_name"), get("last_name")].filter(Boolean).join(" ");
  const raw = get("value_amount").replace(/[$,\s]/g, "");
  const dob = get("birth_date");
  const d = dob ? new Date(dob) : null;
  const company = get("company"), title = get("title");
  return {
    name, company: company || null, title: title || null,
    notes: [title && `Title: ${title}`, company && `Current firm: ${company}`, map.external_id && /crd/i.test(map.external_id) && get("external_id") && `CRD ${get("external_id")}`].filter(Boolean).join(" · ") || null,
    email: get("email") || null, phone: get("phone") || null, city: get("city") || null, state: get("state") || null,
    status: importStatus(get("status")), value_amount: raw && !isNaN(Number(raw)) ? Number(raw) : null,
    birth_date: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null, external_id: get("external_id") || null,
  };
}

export const CRM_PROVIDERS: { k: string; l: string; for: string; how: string }[] = [
  { k: "redtail", l: "Redtail", for: "RIA · Advisor · Hybrid", how: "Reports → Contact Reports → export to CSV, or ask Redtail support for a full contact export." },
  { k: "wealthbox", l: "Wealthbox", for: "RIA · Advisor · Hybrid", how: "Settings → Export Data → Contacts (CSV)." },
  { k: "salesforce", l: "Salesforce / Financial Services Cloud", for: "RIA · Hybrid · larger firms", how: "Data Export, or a Households/Contacts report exported as CSV." },
  { k: "agencybloc", l: "AgencyBloc", for: "Financial Insurance", how: "Reports → Individuals or Policies → export CSV." },
  { k: "bullhorn", l: "Bullhorn", for: "Recruiter", how: "Candidates or Contacts list → select all → Export (CSV). Admins can export everything." },
  { k: "loxo", l: "Loxo / Recruit CRM / JobAdder / Crelate", for: "Recruiter", how: "People or Candidates list → Export to CSV." },
  { k: "advizorpro", l: "AdvizorPro", for: "Recruiter · any", how: "In AdvizorPro, run your search (advisors by state, assets or firm, or Advisor Moves for people who just changed firms) → select the rows → Export to CSV. CRD, current firm and title come across." },
  { k: "hubspot", l: "HubSpot", for: "Any", how: "Contacts → Export → CSV." },
  { k: "csv", l: "Spreadsheet / other CRM", for: "Any", how: "Any CSV with a name column. Excel: File → Save As → CSV." },
];

/**
 * Recruiter pipeline steps → the core stage every report and close rate uses (Dec 23 2026, Niko).
 * Cold: Lead, Trilogy Active, Quarterly Touch · Warm: Intro booked · Hot: Job intake done, Proposal sent · Won: Engaged.
 * Unknown steps (a firm's own wording) fall back to cold.
 */
export function recruiterCoreStage(step: string | null | undefined): "cold" | "warm" | "hot" | "won" {
  const s = String(step || "").trim().toLowerCase();
  if (/^engaged|fee agreement signed|first placement/.test(s)) return "won";
  if (/job intake|search scoped|proposal/.test(s)) return "hot";
  if (/intro/.test(s)) return "warm";
  return "cold";
}
