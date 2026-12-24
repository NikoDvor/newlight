/**
 * Recruiter signal leads in the dialer (Dec 23 2026, Mike meeting): the pull sends firm facts and every decision maker
 * (signalRules cleanFirmDetail / cleanContact, kept on firm_lead_pool.data). This turns them into what the dialer row
 * shows: AUM, employees, decision makers with their own numbers, and one lane line (role & pay for salary-role firms,
 * ownership for M&A firms, the job for candidates). Tested in src/test/signalDetail.test.ts.
 */
export interface SignalContact {
  full_name: string; title?: string; is_owner?: boolean; mobile_phone?: string; office_phone?: string; email?: string; linkedin_url?: string;
  years_experience?: number; designations?: string[]; licenses?: string[]; prior_firm?: string; current_firm_since?: string;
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
