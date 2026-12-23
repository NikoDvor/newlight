// DOL Form 5500 plan sponsors (Dec 23 2026, Niko · plan Phase 5, pool autopilot). Pure — tested in src/test/dol5500.test.ts.
// Used by scripts/load-dol-5500.ts (monthly GitHub Action → nl_plan_sponsors) and by the firm autopilot settings UI.
// Public-domain data published by the DOL (askebsa.dol.gov/FOIA Files/<year>/Latest/). Business contact data only.

export interface Sponsor {
  plan_key: string; ack_id: string; form: "5500" | "5500-SF"; plan_year: number;
  sponsor_name: string; dba_name: string | null; ein: string | null; plan_num: string | null; plan_name: string | null;
  address: string | null; city: string | null; state: string | null; zip: string | null; phone: string | null;
  contact_name: string | null; participants: number | null; plan_assets: number | null; business_code: string | null;
  plan_type: string | null; admin_name: string | null; filed_at: string | null;
}

/** One CSV line → fields (double-quote qualified, "" escapes). */
export function parseCsvLine(line: string): string[] {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out;
}
/** True when the line ends inside an open quote (the record continues on the next line). */
export const openQuote = (line: string) => (line.match(/"/g)?.length || 0) % 2 === 1;

// Column names per form (DOL file layouts; first match wins so small layout changes don't break the load).
const COLS: Record<"5500" | "5500-SF", Record<string, string[]>> = {
  "5500-SF": {
    ack: ["ACK_ID"], year: ["SF_PLAN_YEAR_BEGIN_DATE", "FORM_PLAN_YEAR_BEGIN_DATE"], name: ["SF_SPONSOR_NAME"], dba: ["SF_SPONSOR_DFE_DBA_NAME", "SF_SPONS_DBA_NAME"],
    ein: ["SF_SPONS_EIN"], pn: ["SF_PLAN_NUM"], plan: ["SF_PLAN_NAME"], addr: ["SF_SPONS_US_ADDRESS1"], city: ["SF_SPONS_US_CITY"], state: ["SF_SPONS_US_STATE"],
    zip: ["SF_SPONS_US_ZIP"], phone: ["SF_SPONS_PHONE_NUM"], contact: ["SF_SPONS_SIGNED_NAME", "SF_ADMIN_SIGNED_NAME"],
    part: ["SF_TOT_PARTCP_BOY_CNT", "SF_PARTCP_ACCOUNT_BAL_CNT", "SF_TOT_ACT_PARTCP_BOY_CNT"], assets: ["SF_NET_ASSETS_EOY_AMT", "SF_TOT_ASSETS_EOY_AMT"],
    code: ["SF_BUSINESS_CODE"], type: ["SF_TYPE_PENSION_BNFT_CODE"], admin: ["SF_ADMIN_NAME"], filed: ["DATE_RECEIVED"],
  },
  "5500": {
    ack: ["ACK_ID"], year: ["FORM_PLAN_YEAR_BEGIN_DATE"], name: ["SPONSOR_DFE_NAME"], dba: ["SPONS_DFE_DBA_NAME"],
    ein: ["SPONS_DFE_EIN"], pn: ["SPONS_DFE_PN"], plan: ["PLAN_NAME"], addr: ["SPONS_DFE_MAIL_US_ADDRESS1"], city: ["SPONS_DFE_MAIL_US_CITY"], state: ["SPONS_DFE_MAIL_US_STATE"],
    zip: ["SPONS_DFE_MAIL_US_ZIP"], phone: ["SPONS_DFE_PHONE_NUM"], contact: ["SPONS_SIGNED_NAME", "ADMIN_SIGNED_NAME"],
    part: ["TOT_PARTCP_BOY_CNT", "TOT_ACTIVE_PARTCP_CNT"], assets: [],
    code: ["BUSINESS_CODE"], type: ["TYPE_PENSION_BNFT_CODE"], admin: ["ADMIN_NAME"], filed: ["DATE_RECEIVED"],
  },
};

export type ColIndex = Record<string, number>;
/** Header → index of each field we use. Throws if the must-have columns are missing (layout changed). */
export function indexColumns(header: string[], form: "5500" | "5500-SF"): ColIndex {
  const h = header.map((x) => x.trim().toUpperCase());
  const idx: ColIndex = {};
  for (const [k, names] of Object.entries(COLS[form])) { const i = names.map((n) => h.indexOf(n)).find((x) => x >= 0); idx[k] = i ?? -1; }
  const missing = ["ack", "name", "state"].filter((k) => idx[k] < 0);
  if (missing.length) throw new Error(`Form ${form} layout is missing ${missing.join(", ")} — check the DOL file layout`);
  return idx;
}

const num = (s?: string) => { const n = Number(String(s ?? "").replace(/[^0-9.-]/g, "")); return s != null && s !== "" && Number.isFinite(n) ? n : null; };
const txt = (s?: string) => { const t = String(s ?? "").trim(); return t ? t.replace(/\s+/g, " ") : null; };
const title = (s: string | null) => s && s === s.toUpperCase() ? s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Llc|Inc|Lp|Llp|Pc|Pllc|Dba|Usa|Us)\b/g, (m) => m.toUpperCase()) : s;

/** One CSV row → a Sponsor, or null when it isn't a callable US business plan sponsor. */
export function toSponsor(f: string[], idx: ColIndex, form: "5500" | "5500-SF"): Sponsor | null {
  const g = (k: string) => (idx[k] >= 0 ? f[idx[k]] : undefined);
  const name = txt(g("name")); const state = txt(g("state"))?.toUpperCase() || null;
  if (!name || !state || state.length !== 2) return null;
  const ein = txt(g("ein"))?.replace(/\D/g, "") || null; const pn = txt(g("pn"));
  const year = Number(String(g("year") || "").slice(0, 4)) || null;
  const phone = txt(g("phone"))?.replace(/\D/g, "").slice(-10) || null;
  return {
    plan_key: ein ? `${ein}-${pn || "001"}` : `ack-${txt(g("ack"))}`, ack_id: txt(g("ack")) || "", form, plan_year: year || 0,
    sponsor_name: title(name)!, dba_name: title(txt(g("dba"))), ein, plan_num: pn, plan_name: title(txt(g("plan"))),
    address: title(txt(g("addr"))), city: title(txt(g("city"))), state, zip: txt(g("zip"))?.slice(0, 5) || null,
    phone: phone && phone.length === 10 ? phone : null, contact_name: title(txt(g("contact"))),
    participants: num(g("part")), plan_assets: num(g("assets")), business_code: txt(g("code")), plan_type: txt(g("type")),
    admin_name: title(txt(g("admin"))), filed_at: txt(g("filed"))?.slice(0, 10) || null,
  };
}
/** Keep plans worth a call: a phone number and at least 5 participants (or $100k in assets). */
export const keepSponsor = (s: Sponsor) => !!s.phone && ((s.participants ?? 0) >= 5 || (s.plan_assets ?? 0) >= 100_000);

/** The why-now line for a new pool row. */
export function sponsorWhyNow(s: Pick<Sponsor, "participants" | "plan_assets" | "plan_year">) {
  const bits: string[] = [];
  if (s.participants != null) bits.push(`${s.participants} participants`);
  if (s.plan_assets != null) bits.push(`$${s.plan_assets >= 1e6 ? `${(s.plan_assets / 1e6).toFixed(1)}M` : `${Math.round(s.plan_assets / 1e3)}k`} in the plan`);
  return `${bits.join(", ") || "Retirement plan"}${s.plan_year ? ` (${s.plan_year} filing)` : ""}`;
}
/** Re-alert reasons when a newer filing replaces an older one (same rules as private.nl_sponsor_change in migration 0095). */
export function sponsorChange(prev: { participants: number | null; plan_assets: number | null }, cur: { participants: number | null; plan_assets: number | null }): string | null {
  const out: string[] = [];
  if ((prev.participants ?? 0) < 100 && (cur.participants ?? 0) >= 100) out.push("crossed 100 participants (audit now required)");
  if (prev.plan_assets && cur.plan_assets && Math.abs(cur.plan_assets - prev.plan_assets) / prev.plan_assets >= 0.25) out.push(`plan assets ${cur.plan_assets > prev.plan_assets ? "up" : "down"} ${Math.round(Math.abs(cur.plan_assets - prev.plan_assets) / prev.plan_assets * 100)}%`);
  if (prev.participants && cur.participants && Math.abs(cur.participants - prev.participants) / prev.participants >= 0.3) out.push(`participants ${cur.participants > prev.participants ? "up" : "down"} to ${cur.participants}`);
  return out.length ? `New filing: ${out.join("; ")}` : null;
}

/** Firm autopilot settings (firm_compliance_settings.dialer_settings.autopilot). */
export interface Autopilot { on: boolean; states: string[]; min_participants: number; max_participants: number; daily: number }
export const defaultAutopilot = (states: string[] = []): Autopilot => ({ on: false, states, min_participants: 10, max_participants: 500, daily: 25 });
export const AUTOPILOT_TYPES = new Set(["ria", "advisor", "hybrid", "insurance"]);
