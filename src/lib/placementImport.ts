// Placement import (Dec 30 2026, Niko): a recruiter uploads past and current placements from a spreadsheet (Loxo
// export or his own). Each row links a candidate and a hiring firm by name (missing ones are created) and becomes a
// firm_holdings kind 'placement' (label = role, provider = hiring firm, value_amount = salary, premium_amount = fee,
// opened_at = start, renewal_at = guarantee end). Same file twice adds nothing twice. Never birth dates.
// Pure; tested in src/test/placementImport.test.ts.
export type PlacementField = "candidate" | "hiring_firm" | "role" | "salary" | "fee" | "start" | "guarantee_end" | "status" | "notes";
export const PLACEMENT_FIELDS: PlacementField[] = ["candidate", "hiring_firm", "role", "salary", "fee", "start", "guarantee_end", "status", "notes"];
export const PLACEMENT_LABEL: Record<PlacementField, string> = {
  candidate: "Candidate name *", hiring_firm: "Hiring firm *", role: "Role / title", salary: "Fee basis (T12 production or salary)", fee: "Your fee",
  start: "Start date", guarantee_end: "Guarantee ends", status: "Status (placed, fell through…)", notes: "Notes",
};
const GUESS: Record<PlacementField, RegExp> = {
  candidate: /candidate|advisor|person|placed.*name|^name$|full ?name/i,
  hiring_firm: /hiring|client|company|firm|employer|account/i,
  role: /role|title|position|job|seat/i,
  salary: /t12|trailing|production|salary|base|compensation|^comp$|\bpay\b/i,
  fee: /fee|commission|invoice|billed/i,
  start: /start|placed.*date|placement date|hire date|date placed/i,
  guarantee_end: /guarantee|replacement|warranty/i,
  status: /status|stage|outcome/i,
  notes: /note|comment/i,
};
/** Best guess of which column holds each field (each column used once). */
export function guessPlacementMapping(headers: string[]): Partial<Record<PlacementField, string>> {
  const out: Partial<Record<PlacementField, string>> = {};
  const used = new Set<string>();
  for (const f of ["guarantee_end", "start", "fee", "hiring_firm", "salary", "candidate", "role", "status", "notes"] as PlacementField[]) {
    const h = headers.find((x) => !used.has(x) && GUESS[f].test(x));
    if (h) { out[f] = h; used.add(h); }
  }
  return out;
}
export const money = (v: unknown): number | null => {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  const k = /k$/i.test(s) ? 1000 : 1;
  const n = Number(s.replace(/k$/i, ""));
  return s && Number.isFinite(n) ? Math.round(n * k * 100) / 100 : null;
};
/** "3/15/2026", "2026-03-15", "Mar 15, 2026" → "2026-03-15"; anything else → null. */
export function isoDate(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`; }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export interface PlacementImportRow { candidate: string; hiring_firm: string; role: string; salary: number | null; fee: number | null; start: string | null; guarantee_end: string | null; status: string; notes: string | null }
/** The app's status for a placement: fell through, offer accepted (not started), in guarantee, or placed. */
export function placementStatus(raw: string, start: string | null, guaranteeEnd: string | null, today: string): string {
  if (/fell|cancel|lost|withdr|refund|void|back ?out/i.test(raw)) return "fell_off";
  if (start && start > today) return "offer_accepted";
  if (guaranteeEnd && guaranteeEnd >= today) return "guarantee";
  return "placed";
}
export function toPlacementRow(row: string[], headers: string[], map: Partial<Record<PlacementField, string>>, today: string): PlacementImportRow | null {
  const get = (f: PlacementField) => { const h = map[f]; const i = h ? headers.indexOf(h) : -1; return i >= 0 ? String(row[i] ?? "").trim() : ""; };
  const candidate = get("candidate"), hiring_firm = get("hiring_firm");
  if (!candidate || !hiring_firm) return null;
  const start = isoDate(get("start")), guarantee_end = isoDate(get("guarantee_end"));
  return { candidate, hiring_firm, role: get("role") || "Placement", salary: money(get("salary")), fee: money(get("fee")), start, guarantee_end,
    status: placementStatus(get("status"), start, guarantee_end, today), notes: get("notes") || null };
}
export const nameKey = (s: string | null | undefined) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
/** One placement = same candidate, hiring firm, role and start date. */
export const placementKey = (candidateId: string, firm: string, role: string, start: string | null) => `${candidateId}|${nameKey(firm)}|${nameKey(role)}|${start || ""}`;
