// Firm workspace (new sub-account build, Dec 14 2026): pure rules, tested in src/test/firmWorkspace.test.ts.
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export type TemplateKind = "pipeline_stages" | "booking_questions" | "meeting_types" | "objections" | "scripts";
export const TEMPLATE_KINDS: { k: TemplateKind; l: string; hint: string }[] = [
  { k: "pipeline_stages", l: "Pipeline stages", hint: "The steps a prospect moves through, in order." },
  { k: "booking_questions", l: "Booking questions", hint: "Asked when a prospect books a first meeting." },
  { k: "meeting_types", l: "Meeting types", hint: "The meetings your team holds." },
  { k: "objections", l: "Objections", hint: "What prospects push back with, logged after calls." },
  { k: "scripts", l: "Scripts", hint: "Talk tracks your team uses." },
];

export const FIRM_WORDS: Record<FirmTypeKey, { clients: string; client: string; value: string; holdings: string }> = {
  ria: { clients: "Households", client: "Household", value: "AUM", holdings: "Accounts" },
  advisor: { clients: "Households", client: "Household", value: "Assets", holdings: "Accounts" },
  hybrid: { clients: "Households", client: "Household", value: "AUM", holdings: "Accounts & policies" },
  insurance: { clients: "Policyholders", client: "Policyholder", value: "Annual premium", holdings: "Policies" },
};
export const firmWords = (t?: string | null) => FIRM_WORDS[(t as FirmTypeKey) in FIRM_WORDS ? (t as FirmTypeKey) : "ria"];

export const DEFAULT_TEMPLATES: Record<FirmTypeKey, Record<TemplateKind, string[]>> = {
  ria: {
    pipeline_stages: ["Inquiry", "Intro call", "Discovery", "Plan presented", "Agreement signed", "Assets transferred"],
    booking_questions: ["Roughly how much are you looking to have managed?", "What's prompting you to look now?", "Do you work with an advisor today?", "What matters most: retirement, taxes, estate, or something else?"],
    meeting_types: ["Intro call", "Discovery", "Plan presentation", "Onboarding", "Annual review"],
    objections: ["Fees are too high", "I already have an advisor", "Worried about the markets", "Not the right time", "Need to talk to spouse"],
    scripts: ["Intro: thank them, confirm what prompted the call, explain how the firm works and how it's paid (match Form CRS).", "Discovery: goals, timeline, current accounts, taxes, estate, family.", "Close: recap the plan, the fee in dollars, next steps to transfer."],
  },
  advisor: {
    pipeline_stages: ["Inquiry", "Intro call", "Fact-find", "Recommendation", "Account opened", "Funded"],
    booking_questions: ["What accounts do you have today?", "Any recent life events (retirement, inheritance, new job)?", "What would you like help with first?"],
    meeting_types: ["Intro call", "Fact-find", "Recommendation", "Account review"],
    objections: ["Costs", "Just looking", "Not sure the product fits", "Trust / never met before", "Need to talk to spouse"],
    scripts: ["Intro: confirm their situation and what prompted the call.", "Fact-find: accounts, income, goals, risk comfort.", "Recommendation: options, costs, why it fits (approved by the broker-dealer)."],
  },
  hybrid: {
    pipeline_stages: ["Inquiry", "Discovery", "Plan + products", "Paperwork", "Onboarded"],
    booking_questions: ["Do you prefer an ongoing fee or paying per product?", "Roughly how much are you investing?", "Any insurance needs (life, disability, long-term care)?"],
    meeting_types: ["Discovery", "Plan presentation", "Product review", "Annual review"],
    objections: ["How are you paid?", "Conflicts of interest", "Fees", "Already have an advisor"],
    scripts: ["Intro: explain fee vs commission plainly (match Form CRS).", "Discovery: goals, assets, protection gaps.", "Close: plan, products, total cost, next steps."],
  },
  insurance: {
    pipeline_stages: ["Lead", "Needs analysis", "Quote", "Application", "Underwriting", "Policy issued"],
    booking_questions: ["What coverage do you have today?", "Who depends on your income?", "What's prompting you to look now?", "What monthly budget feels comfortable?"],
    meeting_types: ["Needs analysis", "Quote review", "Application", "Policy delivery", "Annual review"],
    objections: ["Too expensive", "Covered through work", "Health concerns", "Need to talk to spouse", "Will think about it"],
    scripts: ["Needs analysis: family, income, debts, current coverage.", "Quote review: options side by side, premium, what's covered.", "Delivery: walk through the policy, beneficiaries, next review date."],
  },
};
export const defaultTemplate = (firmType: string | null | undefined, kind: TemplateKind) =>
  DEFAULT_TEMPLATES[(firmType as FirmTypeKey) in DEFAULT_TEMPLATES ? (firmType as FirmTypeKey) : "ria"][kind];

// ── Client monitoring: items worked out from the client list (not stored), plus manual items. ──
export interface MonitorHousehold {
  id: string; name: string; status: string; last_contact_at?: string | null; last_review_at?: string | null;
  review_every_months?: number | null; created_at?: string | null;
}
export interface MonitorMember { household_id: string; full_name: string; birth_date?: string | null }
export interface MonitorHolding { household_id: string; label: string; kind: string; status: string; renewal_at?: string | null }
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
    if (!p.renewal_at || p.status === "lapsed") continue;
    const days = Math.floor((new Date(p.renewal_at + "T00:00:00Z").getTime() - now.getTime()) / DAY);
    if (days <= 60) out.push({ key: `renew:${p.household_id}:${p.label}`, household_id: p.household_id, household: name.get(p.household_id) || "", kind: "renewal", title: `${p.label} ${days < 0 ? "renewal passed" : "renews soon"}`, due: p.renewal_at, tone: days < 0 ? "red" : "amber" });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

// ── CRM import: header matching for CSV exports (Redtail, Wealthbox, Salesforce, AgencyBloc, HubSpot, any CSV). ──
export const IMPORT_FIELDS = ["name", "first_name", "last_name", "email", "phone", "city", "state", "status", "value_amount", "birth_date", "external_id"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
const SYNONYMS: Record<ImportField, string[]> = {
  name: ["household", "household name", "name", "full name", "contact name", "account name", "client name"],
  first_name: ["first name", "firstname", "first"],
  last_name: ["last name", "lastname", "last", "surname"],
  email: ["email", "email address", "primary email", "e-mail"],
  phone: ["phone", "phone number", "mobile", "cell", "primary phone", "home phone"],
  city: ["city", "mailing city"],
  state: ["state", "mailing state", "province"],
  status: ["status", "type", "contact type", "client type", "stage"],
  value_amount: ["aum", "assets", "total assets", "premium", "annual premium", "value", "net worth"],
  birth_date: ["birthday", "birth date", "date of birth", "dob", "birthdate"],
  external_id: ["id", "contact id", "record id", "redtail id", "wealthbox id", "crm id"],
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

const CLIENT_WORDS = ["client", "active", "customer", "in force", "inforce", "policyholder"];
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
  return {
    name, email: get("email") || null, phone: get("phone") || null, city: get("city") || null, state: get("state") || null,
    status: importStatus(get("status")), value_amount: raw && !isNaN(Number(raw)) ? Number(raw) : null,
    birth_date: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null, external_id: get("external_id") || null,
  };
}

export const CRM_PROVIDERS: { k: string; l: string; for: string; how: string }[] = [
  { k: "redtail", l: "Redtail", for: "RIA · Advisor · Hybrid", how: "Reports → Contact Reports → export to CSV, or ask Redtail support for a full contact export." },
  { k: "wealthbox", l: "Wealthbox", for: "RIA · Advisor · Hybrid", how: "Settings → Export Data → Contacts (CSV)." },
  { k: "salesforce", l: "Salesforce / Financial Services Cloud", for: "RIA · Hybrid · larger firms", how: "Data Export, or a Households/Contacts report exported as CSV." },
  { k: "agencybloc", l: "AgencyBloc", for: "Financial Insurance", how: "Reports → Individuals or Policies → export CSV." },
  { k: "hubspot", l: "HubSpot", for: "Any", how: "Contacts → Export → CSV." },
  { k: "csv", l: "Spreadsheet / other CRM", for: "Any", how: "Any CSV with a name column. Excel: File → Save As → CSV." },
];
