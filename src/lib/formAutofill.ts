// Forms filled from the lead (Dec 30 2026, Mike meeting): when a recruiter opens a form on a lead, the answers the
// cold-outreach data already knows are filled in — the role being hired, why the seat is open, when the last person
// left, firm name, location, firm type, AUM, custodians, and for candidates their firm, title and book. They become one
// more "earlier answers" source for carryAnswers (src/lib/firmForms.ts), after anything a person already typed.
// Pure; nothing is invented: a fact the lead doesn't have stays blank. Tested in src/test/formAutofill.test.ts.
import type { SignalDetail } from "@/lib/signalDetail";

export interface AutofillLead { business_name?: string | null; owner_name?: string | null; city?: string | null; state?: string | null; signal_lane?: string | null; why_now?: string | null }
export interface AutofillSignal { type: string; label?: string | null; date?: string | null; source?: string | null }

const FIRM_TYPE: Record<string, string> = { ria: "RIA", hybrid: "Hybrid RIA", family_office: "Multi-family office", mfo: "Multi-family office", bd: "Broker-dealer / IBD", ibd: "Broker-dealer / IBD", wirehouse: "Wirehouse", bank: "Bank or trust" };
// Dec 31 2026: AdvizorPro sends "RIA", "Hybrid RIA", "Broker-Dealer"… (any case); map to the form's choices.
export function firmTypeChoice(v?: string | null): string | null {
  if (!v) return null;
  const t = String(v).trim();
  const k = t.toLowerCase();
  if (FIRM_TYPE[k.replace(/[^a-z]+/g, "_")]) return FIRM_TYPE[k.replace(/[^a-z]+/g, "_")];
  if (/hybrid/.test(k)) return "Hybrid RIA";
  if (/family/.test(k)) return "Multi-family office";
  if (/wire/.test(k)) return "Wirehouse";
  if (/broker|\bibd\b|\bbd\b|dealer/.test(k)) return "Broker-dealer / IBD";
  if (/bank|trust/.test(k)) return "Bank or trust";
  if (/\bria\b|adviser|advisor/.test(k)) return "RIA";
  return null;
}
/** "How long has the seat been open?" from the date the last person left. */
export function openFor(leftOn?: string | null, now = new Date()): string | null {
  if (!leftOn) return null;
  const days = (now.getTime() - new Date(`${leftOn}T12:00:00`).getTime()) / 86400000;
  if (!(days >= 0)) return null;
  return days < 30 ? "Under 30 days" : days <= 92 ? "1–3 months" : "Over 3 months";
}
const aumRange = (n?: number) => (typeof n !== "number" ? null : n < 250e6 ? "Under $250M" : n < 1e9 ? "$250M–$1B" : n < 5e9 ? "$1B–$5B" : n < 25e9 ? "$5B–$25B" : "Over $25B");
const bookRange = (n?: number) => (typeof n !== "number" ? null : n < 50e6 ? "Under $50M" : n < 100e6 ? "$50M–$100M" : n < 250e6 ? "$100M–$250M" : n < 500e6 ? "$250M–$500M" : n < 1e9 ? "$500M–$1B" : "Over $1B");
const day = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null);

/** Why the seat is open, in the booking form's own choices, from the strongest matching signal. */
export function whyOpen(signals: AutofillSignal[]): { choice: string; detail: string | null; leftOn: string | null } | null {
  // Newest matching signal first, so "when did the last person leave" is the latest departure.
  const sorted = [...signals].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const by = (t: string[]) => sorted.find((s) => t.includes(String(s.type || "").toLowerCase()));
  const left = by(["advisor_left", "teammates_left", "breakaway"]);
  if (left) return { choice: "Someone left", detail: left.label || null, leftOn: day(left.date) };
  const succ = by(["succession", "leadership_change"]);
  if (succ) return { choice: "Succession / retirement", detail: succ.label || null, leftOn: null };
  const grow = by(["growth", "fast_growth", "new_office", "acquisition", "new_advisors", "job_post"]);
  if (grow) return { choice: grow.type === "job_post" ? "New seat (growth)" : "New seat (growth)", detail: grow.label || null, leftOn: null };
  return null;
}

/** The lead's known facts as labeled answers ({ q, a }), matched to form questions by carryAnswers. */
/** The candidate search a lead came from (Dec 31 2026): role, city, remote and the hiring firm (Talent pool = none). */
export interface AutofillSearch { title?: string | null; location?: string | null; remote?: boolean | null; hiring_firm?: string | null }
const TALENT_POOL_WORDS = "Talent pool (no client yet)";
/** A search's role title in the advisor forms' own choices ("Role you want"), or null when nothing fits. */
export function roleChoice(title?: string | null): string | null {
  const t = String(title || "").toLowerCase();
  if (!t.trim()) return null;
  if (/para\s*planner/.test(t)) return "Paraplanner";
  if (/portfolio|\bcio\b|investment/.test(t)) return "Portfolio manager / CIO";
  if (/operations|compliance/.test(t)) return "Operations or compliance";
  if (/associate|service|support/.test(t)) return "Associate / service advisor";
  if (/planner|cfp/.test(t)) return "CFP® planner";
  if (/breakaway|team/.test(t)) return "Breakaway team";
  if (/lead|senior|wealth|financial advisor|advisor/.test(t)) return "Lead advisor with a book";
  return null;
}

export function leadAnswers(lead: AutofillLead, sd: SignalDetail | null, signals: AutofillSignal[] = [], search: AutofillSearch | null = null): Record<string, { q: string; a: unknown }> {
  const out: Record<string, { q: string; a: unknown }> = {};
  const put = (q: string, a: unknown) => { if (a != null && a !== "" && !(Array.isArray(a) && !a.length)) out[q] = { q, a }; };
  const loc = [lead.city, lead.state].filter(Boolean).join(", ") || null;
  const f = sd?.firm || null;
  if (lead.signal_lane === "candidate") {
    const p = sd?.contacts?.[0];
    put("Current firm", sd?.currentFirm || null);
    put("Your current firm", sd?.currentFirm || null);
    put("Where you'd like to work (or remote)", loc);
    put("Assets you manage", bookRange(p?.book_aum));
    put("Years in the industry", p?.years_experience ?? null);
    put("Licenses and designations", [...(p?.licenses || []), ...(p?.designations || [])].map((x) => (/^series\s*\d+$/i.test(x) ? x.replace(/^series\s*/i, "Series ") : /cfp/i.test(x) ? "CFP®" : x)));
    // Dec 31 2026 (Niko): the search they came from fills the role, where it is and (on OK to share) the hiring firm.
    // These forms are filled by the firm's own people (Fill a form), never shown to the candidate pre-filled.
    if (search) {
      const where = [search.location || null, search.remote ? "remote OK" : null].filter(Boolean).join(" · ") || null;
      if (where) out["Where you'd like to work (or remote)"] = { q: "Where you'd like to work (or remote)", a: where };
      put("Role you want", roleChoice(search.title));
      const firm = search.hiring_firm && search.hiring_firm !== TALENT_POOL_WORDS ? search.hiring_firm.trim() : null;
      put("Firms you OK us to share your profile with", firm);
    }
    return out;
  }
  put("Firm name", lead.business_name || null);
  put("Office location or remote", loc);
  put("Title of the role they're filling", f?.role_posted || null);
  put("Role you're hiring for", f?.role_posted || null);
  const w = whyOpen(signals);
  if (w) {
    put("Why is it open?", w.choice);
    put("What happened (details)", w.detail);
    put("When did the last person leave?", w.leftOn);
    put("How long has the seat been open?", openFor(w.leftOn));
  }
  // Dec 30 2026 (Niko): "What happened (details)" is archived; the lead's why-now lines go into Additional notes instead.
  put("Additional notes", (lead.why_now || "").trim() || w?.detail || null);
  put("Firm type", firmTypeChoice(f?.firm_type));
  put("Firm AUM", aumRange(f?.aum));
  put("Custodian(s)", (f?.custodians || []).map((c) => c.trim()));
  return out;
}
