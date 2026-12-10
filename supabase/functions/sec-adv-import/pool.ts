// Pure helpers for mapping an SEC roster row to a lead-pool firm (no Deno APIs, so they are unit-tested from src/test).
// ---- lead pool mapping ----------------------------------------------------
export const POOL_COLS = {
  street1: "Main Office Street Address 1", street2: "Main Office Street Address 2", city: "Main Office City",
  state: "Main Office State", zip: "Main Office Postal Code", phone: "Main Office Telephone Number",
  website: "Website Address", aum: "5F(2)(c)",
} as const;
// Firms whose ONLY focus is one of these are institutional, not our buyers.
const INSTITUTIONAL = new Set(["Fund Management", "Pension Consulting", "Adviser Selection"]);
export const ZCTA_URL = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/2023_Gaz_zcta_national.zip";

/** Same result as Postgres initcap(): first letter after any non-alphanumeric is capitalised. */
export function initcap(t: string): string {
  return t.toLowerCase().replace(/(^|[^a-z0-9])([a-z])/g, (_m, a, b) => a + b.toUpperCase());
}
export function cleanCity(t: string): string | null {
  // drop a trailing ", CA" and stray punctuation SEC filers leave behind ("RANCHO SANTA FE,")
  const s = (t || "").replace(/,\s*[A-Za-z]{2}\s*$/, "").replace(/\s+/g, " ").replace(/^[\s,.;]+|[\s,.;]+$/g, "");
  return s ? initcap(s) : null;
}
/** Same as public.nl_phone10: last 10 digits. Anything shorter is not a callable US number. */
export function phone10(t: string): string | null {
  const d = (t || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : null;
}
export function parseAum(t: string): number | null {
  const n = Number((t || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
/** SEC lists the first of several addresses; a social profile is not the firm's website. */
export function splitWebsite(t: string): { website: string | null; linkedin: string | null } {
  let u = (t || "").trim();
  if (!u || !/\./.test(u) || /\s/.test(u)) return { website: null, linkedin: null };
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  // scheme + host are case-insensitive; SEC often shouts them
  u = u.replace(/^(https?:\/\/[^/]+)/i, (m) => m.toLowerCase());
  if (/\/\/([^/]*\.)?linkedin\.com/.test(u)) return { website: null, linkedin: u };
  if (/\/\/([^/]*\.)?(facebook|twitter|x|instagram|youtube|tiktok)\.com/.test(u)) return { website: null, linkedin: null };
  return { website: u, linkedin: null };
}
export function isInstitutionalOnly(services: string[]): boolean {
  return services.length > 0 && services.every((s) => INSTITUTIONAL.has(s));
}
