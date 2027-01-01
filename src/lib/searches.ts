/**
 * Job searches (Dec 23 2026, Mike meeting): each client job becomes a search with "what they want from that client".
 * The nightly pull finds candidates for open searches on the weekly run day (urgent ones every day) and sends them
 * with the search's id; they land on that search's candidate list. Opening, closing or filling a search puts a
 * LinkedIn post to-do on Jordan's list (firm_searches_events). Tested in src/test/searches.test.ts.
 */
export type SearchStatus = "open" | "on_hold" | "filled" | "closed";
export interface SearchRequirements {
  licenses?: string[]; designations?: string[]; min_years?: number | null; firm_types?: string[]; states?: string[];
  aum_per_rep_min?: number | null; must_haves?: string; nice_to_haves?: string; avoid?: string;
}
export interface SearchDraft {
  // Dec 31 2026 (Niko): hiring_firm_lead_id = the hiring firm picked from his own firm leads (null = typed new firm or
  // Talent pool); target = candidates wanted for this search (starts at 10, "Get 10 more" adds 10).
  hiring_firm: string; hiring_firm_lead_id: string | null; target: number; title: string; location: string; remote: boolean; comp_min: string; comp_max: string; weight: number;
  urgent_until: string; confidential: boolean; can_name_client: boolean; req: { licenses: string; designations: string; min_years: string; firm_types: string; states: string; aum_per_rep_min: string; must_haves: string; nice_to_haves: string; avoid: string };
}
export const LICENSE_HINT = "Series 7, 65, 66, Life & Health";
export const DESIGNATION_HINT = "CFP®, CFA, ChFC, CPA";
export const FIRM_TYPE_HINT = "Wirehouse, Independent BD, RIA, Bank, Insurance BD";

export const START_TARGET = 10;
export const MORE_STEP = 10;
export const emptySearch = (): SearchDraft => ({
  hiring_firm: "", hiring_firm_lead_id: null, target: START_TARGET, title: "", location: "", remote: false, comp_min: "", comp_max: "", weight: 1, urgent_until: "", confidential: true, can_name_client: false,
  req: { licenses: "", designations: "", min_years: "", firm_types: "", states: "", aum_per_rep_min: "", must_haves: "", nice_to_haves: "", avoid: "" },
});
const list = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 20);
const num = (s: string) => { const n = Number(String(s).replace(/[$,\s]/g, "")); return s.trim() && Number.isFinite(n) ? n : null; };

/** Problems that block saving, in plain words. California and Illinois job posts need a pay range. */
export function searchProblems(d: SearchDraft): string[] {
  const out: string[] = [];
  // Dec 31 2026 (Niko): the hiring firm is optional: a role + city with no client yet is a talent-pool search.
  if (!d.title.trim()) out.push("Add the role title.");
  if (!Number.isFinite(d.target) || d.target < 1 || d.target > 1000) out.push("Candidates wanted must be between 1 and 1,000.");
  const lo = num(d.comp_min), hi = num(d.comp_max);
  if (lo !== null && hi !== null && hi < lo) out.push("Top of the pay range is below the bottom.");
  if (d.hiring_firm.trim() && /\b(CA|California|IL|Illinois)\b/i.test(d.location) && (lo === null || hi === null)) out.push("California and Illinois roles need a pay range before anything is posted.");
  if (d.can_name_client && d.confidential) out.push("A confidential search can't be named in posts; untick one.");
  return out;
}

/** Stored as the hiring firm when a candidate search has no client yet. */
export const TALENT_POOL = "Talent pool (no client yet)";
/** Row for firm_searches. */
export function searchRow(clientId: string, d: SearchDraft) {
  return {
    client_id: clientId, hiring_firm: d.hiring_firm.trim() || TALENT_POOL, hiring_firm_lead_id: d.hiring_firm.trim() ? d.hiring_firm_lead_id || null : null,
    target: Math.min(1000, Math.max(1, Math.round(d.target || START_TARGET))), title: d.title.trim(), location: d.location.trim() || null, remote: d.remote,
    comp_min: num(d.comp_min), comp_max: num(d.comp_max), weight: Math.min(5, Math.max(1, Math.round(d.weight || 1))), urgent_until: d.urgent_until || null,
    confidential: d.hiring_firm.trim() ? d.confidential : true, can_name_client: !!d.hiring_firm.trim() && d.can_name_client && !d.confidential,
    requirements: {
      licenses: list(d.req.licenses), designations: list(d.req.designations), min_years: num(d.req.min_years), firm_types: list(d.req.firm_types),
      states: list(d.req.states).map((s) => s.toUpperCase().slice(0, 2)), aum_per_rep_min: num(d.req.aum_per_rep_min),
      must_haves: d.req.must_haves.trim() || undefined, nice_to_haves: d.req.nice_to_haves.trim() || undefined, avoid: d.req.avoid.trim() || undefined,
    } as SearchRequirements,
  };
}

/** Back from a saved row into the form. */
export function draftFromRow(r: any): SearchDraft {
  const q = (r.requirements || {}) as SearchRequirements;
  const j = (a?: string[]) => (a || []).join(", ");
  return {
    hiring_firm: r.hiring_firm === TALENT_POOL ? "" : r.hiring_firm || "", hiring_firm_lead_id: r.hiring_firm_lead_id || null, target: Number(r.target) || START_TARGET, title: r.title || "", location: r.location || "", remote: !!r.remote, comp_min: r.comp_min != null ? String(r.comp_min) : "",
    comp_max: r.comp_max != null ? String(r.comp_max) : "", weight: r.weight || 1, urgent_until: r.urgent_until || "", confidential: r.confidential !== false, can_name_client: !!r.can_name_client,
    req: { licenses: j(q.licenses), designations: j(q.designations), min_years: q.min_years != null ? String(q.min_years) : "", firm_types: j(q.firm_types), states: j(q.states),
      aum_per_rep_min: q.aum_per_rep_min != null ? String(q.aum_per_rep_min) : "", must_haves: q.must_haves || "", nice_to_haves: q.nice_to_haves || "", avoid: q.avoid || "" },
  };
}

export const STATUS_LABEL: Record<SearchStatus, string> = { open: "Open", on_hold: "On hold", filled: "Filled", closed: "Closed" };

/** How many candidates a search still needs (what the nightly pull is asked for; same maths as firm_search_runs). */
export const stillNeeded = (target: number | null | undefined, found: number | null | undefined) => Math.max(0, Math.round(Number(target) || START_TARGET) - Math.max(0, Number(found) || 0));
/** Dialer label for a candidate's search: "Lead Advisor for Harbor Wealth · Dallas, TX" (Mike always sees the firm). */
export function searchLabel(s: { title?: string | null; hiring_firm?: string | null; location?: string | null }): string {
  const firm = s.hiring_firm && s.hiring_firm !== TALENT_POOL ? ` for ${s.hiring_firm}` : s.hiring_firm === TALENT_POOL ? " (talent pool)" : "";
  return [`${s.title || "Search"}${firm}`, s.location || null].filter(Boolean).join(" · ");
}

// Start a role from the hiring firm (Dec 31 2026, Niko): once a firm says "go find people for this role", Mike starts a
// search from the firm's own lead. The form is pre-filled from the firm's Job intake answers (newest first).
type Answers = Record<string, unknown>;
const LICENSE_RE = /series|life|health|\b(6|7|24|63|65|66)\b|insurance|license/i;
/** Labeled answers ({ q, a }) or plain question → answer, as one question-text map. Earlier entries win (pass newest first). */
export function answerMap(subs: Answers[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const a of subs) for (const [k, v] of Object.entries(a || {})) {
    const q = v && typeof v === "object" && !Array.isArray(v) && "q" in (v as any) ? String((v as any).q) : k;
    const val = v && typeof v === "object" && !Array.isArray(v) && "a" in (v as any) ? (v as any).a : v;
    const key = q.trim().toLowerCase();
    if (!(key in out) && val != null && val !== "" && !(Array.isArray(val) && !val.length)) out[key] = val;
  }
  return out;
}
const txt = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v)).trim();
/** A search draft for this hiring firm from its Job intake (nothing invented: blanks stay blank). */
export function searchFromJobIntake(firm: { id: string; name: string }, subs: Answers[]): SearchDraft {
  const m = answerMap(subs);
  const get = (...qs: string[]) => { for (const q of qs) { const v = m[q.toLowerCase()]; if (txt(v)) return v; } return null; };
  const location = txt(get("Office location(s)", "Office location or remote", "Location"));
  const musts = get("Must-have licenses and designations");
  const mustList = (Array.isArray(musts) ? musts.map(String) : txt(musts).split(/[,;\n]/)).map((x) => x.trim()).filter(Boolean);
  const state = location.match(/,\s*([A-Z]{2})\b/)?.[1] || "";
  const book = txt(get("Minimum book the advisor should bring", "Book size you're hiring for"));
  const exp = txt(get("Must-have experience"));
  const d = emptySearch();
  return {
    ...d, hiring_firm: firm.name, hiring_firm_lead_id: firm.id,
    title: txt(get("Title of the role they're filling", "Role", "Role you're hiring for")),
    location, remote: /remote|hybrid/i.test(txt(get("Work setting"))) || /remote/i.test(location),
    comp_min: txt(get("Base salary range (low)")), comp_max: txt(get("Base salary range (high)")),
    req: { ...d.req, licenses: mustList.filter((x) => LICENSE_RE.test(x)).join(", "), designations: mustList.filter((x) => !LICENSE_RE.test(x)).join(", "),
      states: state, must_haves: [exp, book ? `Book of ${book}` : ""].filter(Boolean).join("\n"), nice_to_haves: txt(get("Nice-to-haves")) },
  };
}
