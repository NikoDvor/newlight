// Firm lead pool (Dec 16 2026): uploading lists and summarizing the pool. Pure; tested in src/test/firmLeadPool.test.ts.
import { parseCsv } from "@/lib/firmWorkspace";

export const POOL_FIELDS = ["business_name", "contact_name", "title", "phone", "email", "address", "city", "state", "zip"] as const;
export type PoolField = (typeof POOL_FIELDS)[number];
export const POOL_LABELS: Record<PoolField, string> = {
  business_name: "Business or household", contact_name: "Contact name", title: "Title", phone: "Phone", email: "Email",
  address: "Street address", city: "City", state: "State", zip: "ZIP",
};
const HINTS: Record<PoolField, RegExp> = {
  business_name: /^(business|company|organization|org|firm|household|account)(\s*name)?$|^name$/i,
  contact_name: /contact|full\s*name|owner|first.*last|^person/i,
  title: /title|role|position|specialty/i,
  phone: /phone|mobile|cell|tel/i,
  email: /e-?mail/i,
  address: /address|street/i,
  city: /^city|town/i,
  state: /^state|province|^st$/i,
  zip: /zip|postal/i,
};

/** Best guess of which CSV column feeds each pool field. */
export function guessPoolMapping(headers: string[]): Partial<Record<PoolField, string>> {
  const out: Partial<Record<PoolField, string>> = {};
  const used = new Set<string>();
  for (const f of POOL_FIELDS) {
    const h = headers.find((x) => !used.has(x) && HINTS[f].test(x.trim()));
    if (h) { out[f] = h; used.add(h); }
  }
  return out;
}

export const digits10 = (p?: string | null) => {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d.length === 10 ? d : "";
};

export interface PoolInsert {
  business_name: string; contact_name: string | null; title: string | null; phone: string | null; phone_normalized: string | null;
  email: string | null; address: string | null; city: string | null; state: string | null; zip: string | null;
  source: string; external_id: string; consent_source: string; is_business: boolean;
}

/** CSV text → rows for firm_lead_pool. Rows without a name and without a phone are dropped; duplicates (same phone or name+city) once. */
export function csvToPool(text: string, map: Partial<Record<PoolField, string>>, opts: { consent: string; isBusiness: boolean; listName: string }): { rows: PoolInsert[]; skipped: number } {
  const grid = parseCsv(text);
  if (grid.length < 2) return { rows: [], skipped: 0 };
  const headers = grid[0].map((h) => h.trim());
  const col = (f: PoolField) => (map[f] ? headers.indexOf(map[f]!) : -1);
  const val = (r: string[], f: PoolField) => { const i = col(f); return i >= 0 ? String(r[i] ?? "").trim() : ""; };
  const seen = new Set<string>();
  const rows: PoolInsert[] = [];
  let skipped = 0;
  for (const r of grid.slice(1)) {
    const name = val(r, "business_name") || val(r, "contact_name");
    const phone = val(r, "phone");
    const d = digits10(phone);
    if (!name && !d) { skipped++; continue; }
    const key = d || `${name.toLowerCase()}|${val(r, "city").toLowerCase()}`;
    if (seen.has(key)) { skipped++; continue; }
    seen.add(key);
    rows.push({
      business_name: name || phone, contact_name: val(r, "contact_name") || null, title: val(r, "title") || null,
      phone: phone || null, phone_normalized: d || null, email: val(r, "email") || null, address: val(r, "address") || null,
      city: val(r, "city") || null, state: val(r, "state").toUpperCase().slice(0, 2) || null, zip: val(r, "zip").slice(0, 5) || null,
      source: `csv:${opts.listName.trim().slice(0, 40) || "upload"}`, external_id: key, consent_source: opts.consent.trim(), is_business: opts.isBusiness,
    });
  }
  return { rows, skipped };
}

export interface PoolRow { state: string | null; city: string | null; status: string; assigned_to: string | null }
/** Pool totals and the cities with the most leads still available. */
export function poolSummary(rows: PoolRow[]) {
  const available = rows.filter((r) => !r.assigned_to && r.status === "new");
  const byCity = new Map<string, number>();
  for (const r of available) {
    const k = [r.city || "Unknown city", r.state || ""].filter(Boolean).join(", ");
    byCity.set(k, (byCity.get(k) || 0) + 1);
  }
  return {
    total: rows.length,
    available: available.length,
    assigned: rows.filter((r) => !!r.assigned_to).length,
    dnc: rows.filter((r) => r.status === "dnc").length,
    cities: [...byCity.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([city, count]) => ({ city, count })),
    states: [...new Set(available.map((r) => (r.state || "").toUpperCase()).filter(Boolean))].sort(),
  };
}
