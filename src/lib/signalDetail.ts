/**
 * Recruiter signal leads in the dialer (Dec 23 2026, Mike meeting): the pull sends firm facts and every decision maker
 * (signalRules cleanFirmDetail / cleanContact, kept on firm_lead_pool.data). This turns them into what the dialer row
 * shows: AUM, employees, decision makers with their own numbers, and one lane line (role & pay for salary-role firms,
 * ownership for M&A firms, the job for candidates). Tested in src/test/signalDetail.test.ts.
 */
export interface SignalContact {
  full_name: string; title?: string; is_owner?: boolean; mobile_phone?: string; office_phone?: string; email?: string; linkedin_url?: string;
  years_experience?: number; designations?: string[]; licenses?: string[]; prior_firm?: string; current_firm_since?: string;
  /** Dec 29 2026: career timeline (most recent first or any order) and an estimated book, when the pull sends them. */
  career?: { firm: string; title?: string | null; from?: string | null; to?: string | null }[]; book_aum?: number;
}
export interface SignalFirm {
  firm_type?: string; aum?: number; aum_growth_1y_pct?: number; aum_growth_3y_pct?: number; aum_growth_5y_pct?: number; employees?: number; total_reps?: number;
  advisory_clients?: number; avg_account_size?: number; main_phone?: string; website?: string; linkedin_url?: string; facebook_url?: string;
  custodians?: string[]; fee_structures?: string[]; ownership?: string; owner_75_pct?: boolean; advisors_lost_12m?: number;
  role_posted?: string; role_pay?: string; role_posted_on?: string; role_source?: string; description?: string; year_founded?: number;
}
export interface SignalDetail { firm: SignalFirm | null; contacts: SignalContact[]; currentFirm: string | null; linkedin: string | null }

export function signalDetail(data: Record<string, unknown> | null | undefined): SignalDetail {
  const d = data || {};
  const firm = d.firm_detail && typeof d.firm_detail === "object" ? (d.firm_detail as SignalFirm) : null;
  const contacts = (Array.isArray(d.contacts) ? d.contacts : []).filter((c: any) => c && c.full_name) as SignalContact[];
  // owners first, then by title
  contacts.sort((a, b) => Number(!!b.is_owner) - Number(!!a.is_owner));
  return { firm, contacts, currentFirm: typeof d.current_firm === "string" ? d.current_firm : null, linkedin: typeof d.linkedin === "string" ? d.linkedin : null };
}

export function daysSince(iso: string | null | undefined, now = new Date()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return isNaN(t) ? null : Math.max(0, Math.floor((now.getTime() - t) / 86400_000));
}

const pct = (n?: number) => (typeof n === "number" ? `${n > 0 ? "+" : ""}${Math.round(n)}%` : null);
/** The one line under the lead's name that says why this lane: what's being hired, why it's M&A, or which job. */
export function laneLine(lane: string | null | undefined, det: SignalDetail, searchTitle?: string | null, now = new Date()): string | null {
  const f = det.firm;
  if (lane === "candidate") {
    const top = det.contacts[0];
    const yrs = top?.current_firm_since ? daysSince(top.current_firm_since, now) : null;
    return [searchTitle ? `For: ${searchTitle}` : null, det.currentFirm ? `${det.currentFirm}${yrs !== null ? ` · ${Math.floor(yrs / 365)} yrs there` : ""}` : null,
      top?.years_experience ? `${top.years_experience} yrs experience` : null, top?.designations?.length ? top.designations.join(", ") : null].filter(Boolean).join(" · ") || null;
  }
  if (!f) return null;
  if (lane === "ma") {
    return [f.owner_75_pct ? "Owner holds 75%+" : f.ownership || null, pct(f.aum_growth_3y_pct) ? `AUM ${pct(f.aum_growth_3y_pct)} in 3 yrs` : null,
      f.advisory_clients ? `${f.advisory_clients} clients` : null].filter(Boolean).join(" · ") || null;
  }
  const d = daysSince(f.role_posted_on, now);
  return [f.role_posted ? `Hiring: ${f.role_posted}` : null, f.role_pay || null, d !== null ? (d === 0 ? "posted today" : `posted ${d}d ago`) : null,
    f.advisors_lost_12m ? `lost ${f.advisors_lost_12m} advisor${f.advisors_lost_12m === 1 ? "" : "s"} in 12 mo` : null].filter(Boolean).join(" · ") || null;
}

/** "Find on Facebook" (a people search; Facebook doesn't allow automated messages) and the filled-in draft. */
export function facebookSearchUrl(name: string, area?: string | null): string {
  return `https://www.facebook.com/search/people/?q=${encodeURIComponent([name, area].filter(Boolean).join(" "))}`;
}
export function fillDm(template: string, v: { first_name?: string | null; sender?: string | null; role?: string | null; area?: string | null; current_firm?: string | null }): string {
  const map: Record<string, string> = { first_name: v.first_name || "there", sender: v.sender || "", role: v.role || "advisor", area: v.area || "your area", current_firm: v.current_firm || "your firm" };
  return template.replace(/\{(first_name|sender|role|area|current_firm)\}/g, (_, k) => map[k]).replace(/\s+/g, " ").trim();
}

/**
 * Dec 29 2026 (Niko: "that's not what I wanted out of the dialer columns"): the recruiter Dialer's "Role & fit" column,
 * per lane, from the plan's job and candidate columns. Salary-role firms: the role, pay, when and where it was posted,
 * advisors lost. M&A firms: ownership, growth, clients, account size, founded. Candidates: current firm and years
 * there, title, experience, designations and licenses, prior firm, which search. Plus firm type and custodians.
 * Nothing is invented: a missing fact is left out. Age and gender never appear.
 */
export interface FitView { lane: "salary" | "ma" | "candidate"; headline: string | null; facts: string[]; chips: string[] }
const money = (n?: number) => typeof n === "number" ? (n >= 1e9 ? `$${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B` : n >= 1e6 ? `$${Math.round(n / 1e6)}M` : `$${Math.round(n / 1e3)}K`) : null;
const FIRM_TYPES: Record<string, string> = { ria: "RIA", hybrid: "Hybrid RIA", bd: "Broker-dealer", ibd: "Independent BD", wirehouse: "Wirehouse", family_office: "Family office", mfo: "Multi-family office" };

export function recruiterFit(lane: string | null | undefined, det: SignalDetail | null | undefined, searchTitle?: string | null, now = new Date()): FitView {
  const l = (lane === "ma" || lane === "candidate" ? lane : "salary") as FitView["lane"];
  const f = det?.firm || null;
  const chips: string[] = [];
  if (f?.firm_type) chips.push(FIRM_TYPES[f.firm_type] || f.firm_type);
  for (const c of (f?.custodians || []).slice(0, 2)) chips.push(c);
  if (l === "candidate") {
    const p = det?.contacts?.[0];
    const since = p?.current_firm_since ? daysSince(p.current_firm_since, now) : null;
    const headline = [p?.title, det?.currentFirm].filter(Boolean).join(" at ") || null;
    const facts = [
      since !== null ? `${Math.floor(since / 365)} yrs at current firm` : null,
      p?.years_experience ? `${p.years_experience} yrs in the industry` : null,
      p?.designations?.length ? p.designations.join(", ") : null,
      p?.licenses?.length ? `Licenses: ${p.licenses.join(", ")}` : null,
      p?.prior_firm ? `Before: ${p.prior_firm}` : null,
      searchTitle ? `For your search: ${searchTitle}` : null,
    ].filter(Boolean) as string[];
    return { lane: l, headline, facts, chips };
  }
  if (l === "ma") {
    const facts = [
      f?.owner_75_pct ? "Owner holds 75%+" : f?.ownership || null,
      pct(f?.aum_growth_1y_pct) ? `AUM ${pct(f?.aum_growth_1y_pct)} in 1 yr` : null,
      pct(f?.aum_growth_3y_pct) ? `AUM ${pct(f?.aum_growth_3y_pct)} in 3 yrs` : null,
      f?.advisory_clients ? `${f.advisory_clients} clients` : null,
      money(f?.avg_account_size) ? `${money(f?.avg_account_size)} avg account` : null,
      f?.year_founded ? `Founded ${f.year_founded}` : null,
    ].filter(Boolean) as string[];
    return { lane: l, headline: "M&A target", facts, chips };
  }
  const d = daysSince(f?.role_posted_on, now);
  const facts = [
    f?.role_pay || null,
    d !== null ? `Posted ${d === 0 ? "today" : `${d}d ago`}${f?.role_source ? ` on ${f.role_source}` : ""}` : f?.role_source ? `From ${f.role_source}` : null,
    f?.advisors_lost_12m ? `Lost ${f.advisors_lost_12m} advisor${f.advisors_lost_12m === 1 ? "" : "s"} in 12 mo` : null,
    pct(f?.aum_growth_1y_pct) ? `AUM ${pct(f?.aum_growth_1y_pct)} in 1 yr` : null,
  ].filter(Boolean) as string[];
  return { lane: l, headline: f?.role_posted ? `Hiring: ${f.role_posted}` : null, facts, chips };
}

export const LANE_LABEL: Record<FitView["lane"], string> = { salary: "Hiring · salary role", ma: "M&A target", candidate: "Candidate" };

/** Dec 29 2026: a candidate's career, current firm on top, each with its years. Built from career[] or, failing that,
 *  current firm + start date and the prior firm. */
export function careerTimeline(det: SignalDetail | null | undefined, now = new Date()): { firm: string; title: string | null; when: string; current: boolean }[] {
  const p = det?.contacts?.[0];
  const yr = (d?: string | null) => (d ? d.slice(0, 4) : null);
  const span = (from?: string | null, to?: string | null) => {
    const a = daysSince(from || null, now), b = to ? daysSince(to, now) : 0;
    const yrs = a !== null && b !== null ? Math.max(0, Math.round(((a - b) / 365) * 10) / 10) : null;
    return [yr(from) && `${yr(from)}–${to ? yr(to) : "now"}`, yrs !== null ? `${yrs} yrs` : null].filter(Boolean).join(" · ");
  };
  if (p?.career?.length) {
    return [...p.career].sort((x, y) => String(y.from || "").localeCompare(String(x.from || "")))
      .map((c) => ({ firm: c.firm, title: c.title || null, when: span(c.from, c.to), current: !c.to }));
  }
  const out: { firm: string; title: string | null; when: string; current: boolean }[] = [];
  if (det?.currentFirm) out.push({ firm: det.currentFirm, title: p?.title || null, when: span(p?.current_firm_since, null), current: true });
  if (p?.prior_firm) out.push({ firm: p.prior_firm, title: null, when: "", current: false });
  return out;
}
