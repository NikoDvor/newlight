// CRM CSV import rules (moved here Dec 23 2026 so the browser import and the scheduled feed share them).
// Dependency-free: used by src/lib/firmWorkspace.ts (re-export) and supabase/functions/firm-crm-feed-sync.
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

