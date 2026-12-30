// Signal-lead rules (Dec 23 2026, Niko). Pure, with no imports, so the signal-import edge function and the browser
// (src/lib/signalLeads.ts re-exports it) share one copy. Tested in src/test/signalRules.test.ts.
//
// One firm or person = one lead. Every signal on them stacks on that lead, strongest first; the strongest sets the tier.
// Tiers: A (an advisor left, a job post, an acquisition, a breakaway team) → B (fast growth, team moves, new advisors)
// → C (timing: tenure milestones, succession) → best fit → candidate match → rested. Each signal carries a plain
// "why now" line with its date and source. No opening lines are written. Age, gender and birth dates are never kept.

export type SignalTier = "A" | "B" | "C" | "best_fit" | "match" | "rested";
export const TIER_RANK: Record<SignalTier, number> = { A: 1, B: 2, C: 3, best_fit: 4, match: 5, rested: 6 };
export const TIER_LABEL: Record<SignalTier, string> = { A: "A", B: "B", C: "C", best_fit: "Best fit", match: "Candidate match", rested: "Rested" };

const TYPE_TIER: Record<string, SignalTier> = {
  advisor_left: "A", job_post: "A", acquisition: "A", breakaway: "A", ma: "A",
  // Dec 23 2026 (Mike meeting): M&A targets — an owner with 75%+ (Form ADV Schedule A code E). A until Mike tunes it.
  ma_target: "A", owner_75: "A",
  fast_growth: "B", aum_growth: "B", team_move: "B", new_advisor: "B", new_ria: "B", website_visit: "B", followed_change: "B", linkedin_match: "B",
  tenure_milestone: "C", succession: "C", timing: "C", firm_shrinking: "C", leadership_change: "C", teammates_left: "B",
  best_fit: "best_fit", search_match: "match", match: "match", rested: "rested",
};
export const tierForType = (type: string): SignalTier => TYPE_TIER[String(type || "").toLowerCase()] || "C";

export interface RawSignal { type: string; label?: string; date?: string; source?: string; url?: string }
export interface Signal { type: string; label: string; date: string | null; source: string | null; url: string | null; tier: SignalTier; rank: number; line: string }
export interface RawSignalLead {
  list?: string; name?: string; firm?: string; contact_name?: string; title?: string; crd?: string | number;
  email?: string; phone?: string; city?: string; state?: string; linkedin?: string; fit_score?: number | string;
  signals?: RawSignal[]; columns?: Record<string, unknown>;
  /** salary | ma | candidate (Dec 23 2026); inferred when missing. */
  lane?: string; search_id?: string;
  /** Firm details and every decision maker, shown in the dialer's lead view (same shape as NewLight's pool leads). */
  firm_detail?: Record<string, unknown>; contacts?: Record<string, unknown>[];
}
export type SignalLane = "salary" | "ma" | "candidate";
export const MA_TYPES = new Set(["ma_target", "owner_75", "succession"]);
export const LANE_LABEL: Record<SignalLane, string> = { salary: "Salary roles", ma: "M&A", candidate: "Candidates" };
export interface SignalLead {
  list: "firm" | "candidate"; name: string; contact_name: string | null; title: string | null; crd: string | null;
  email: string | null; phone: string | null; phone10: string | null; city: string | null; state: string | null;
  fit_score: number | null; signals: Signal[]; tier: SignalTier; tier_rank: number; why_now: string; last_signal_at: string | null;
  columns: Record<string, unknown>;
  lane: SignalLane; search_id: string | null;
}

const DROP = /^(age|estimated_age|gender|sex|birth|birth_?date|dob|date_of_birth|race|ethnicity|religion|marital)/i;
const clean = (v: unknown, max = 300) => { const s = String(v ?? "").trim().replace(/\s+/g, " "); return s ? s.slice(0, max) : null; };
export const phone10 = (p: unknown) => { const d = String(p ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? d : null; };
const isoDay = (d: unknown) => { const s = String(d ?? "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(`${s}T12:00:00Z`).getTime()) ? s : null; };
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** "Lost Jane Doe ($420M book) to Pacific Crest on Dec 18. Source: AdvizorPro advisor moves." */
export function whyNowLine(s: { label: string; date: string | null; source: string | null }): string {
  const label = s.label.replace(/[.\s]+$/, "");
  return `${label}${s.date ? ` on ${fmtDay(s.date)}` : ""}.${s.source ? ` Source: ${s.source}.` : ""}`;
}

export function normalizeSignal(r: RawSignal): Signal | null {
  const type = clean(r?.type, 40)?.toLowerCase().replace(/[^a-z_]/g, "_");
  const label = clean(r?.label, 240) || (type ? type.replace(/_/g, " ") : null);
  if (!type || !label) return null;
  const tier = tierForType(type);
  const date = isoDay(r.date), source = clean(r.source, 120), url = /^https?:\/\//i.test(String(r.url || "")) ? String(r.url).slice(0, 500) : null;
  return { type, label, date, source, url, tier, rank: TIER_RANK[tier], line: whyNowLine({ label, date, source }) };
}

/** Strongest tier first, then newest; the same signal (type + date) only once. */
export function stackSignals(list: Signal[]): Signal[] {
  const seen = new Set<string>(); const out: Signal[] = [];
  for (const s of [...list].sort((a, b) => a.rank - b.rank || String(b.date || "").localeCompare(String(a.date || "")))) {
    const k = `${s.type}|${s.date || ""}`; if (seen.has(k)) continue; seen.add(k); out.push(s);
  }
  return out;
}

/** A raw lead from the Claude pull → the row the database takes, or null if it has no name. */
export function normalizeSignalLead(r: RawSignalLead): SignalLead | null {
  const name = clean(r?.name || r?.firm, 200);
  if (!name) return null;
  const list: "firm" | "candidate" = String(r.list || "").toLowerCase().startsWith("cand") ? "candidate" : "firm";
  const signals = stackSignals((r.signals || []).map(normalizeSignal).filter((x): x is Signal => !!x));
  if (!signals.length) signals.push(normalizeSignal({ type: "best_fit", label: "Best fit for your target market" })!);
  const top = signals[0];
  const columns: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r.columns || {})) if (!DROP.test(k) && v !== null && v !== undefined && v !== "") columns[k.slice(0, 60)] = typeof v === "string" ? v.slice(0, 2000) : v;
  if (r.linkedin && /^https?:\/\//i.test(r.linkedin)) columns.linkedin = r.linkedin.slice(0, 300);
  if (r.firm && list === "candidate") columns.current_firm = clean(r.firm, 200);
  const fd = cleanFirmDetail(r.firm_detail);
  if (fd) columns.firm_detail = fd;
  const cs = (Array.isArray(r.contacts) ? r.contacts : []).map(cleanContact).filter(Boolean).slice(0, 10);
  if (cs.length) columns.contacts = cs;
  const fit = Number(r.fit_score);
  const dates = signals.map((s) => s.date).filter(Boolean).sort() as string[];
  return {
    list, name, contact_name: clean(r.contact_name, 120), title: clean(r.title, 160), crd: clean(r.crd, 20)?.replace(/\D/g, "") || null,
    email: clean(r.email, 200)?.toLowerCase() || null, phone: clean(r.phone, 40), phone10: phone10(r.phone),
    city: clean(r.city, 80), state: clean(r.state, 2)?.toUpperCase() || null, fit_score: Number.isFinite(fit) ? Math.max(0, Math.min(100, fit)) : null,
    signals, tier: top.tier, tier_rank: top.rank, why_now: signals.map((s) => s.line).join("\n"), last_signal_at: dates.length ? dates[dates.length - 1] : null, columns,
    lane: laneFor(list, r.lane, signals), search_id: /^[0-9a-f-]{36}$/i.test(String(r.search_id || "")) ? String(r.search_id).toLowerCase() : null,
  };
}

/** Candidates are always the candidate lane; a firm is M&A when asked or when an M&A signal is on it, else salary roles. */
export function laneFor(list: "firm" | "candidate", asked: unknown, signals: { type: string }[]): SignalLane {
  if (list === "candidate") return "candidate";
  const a = String(asked || "").toLowerCase();
  if (a === "ma" || a === "m&a" || a === "salary") return a === "salary" ? "salary" : "ma";
  return signals.some((s) => MA_TYPES.has(s.type)) ? "ma" : "salary";
}

const NUM = (v: unknown) => { const t = String(v ?? "").replace(/[$,%\s]/g, ""); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };
const STRS = (v: unknown, n = 12) => Array.isArray(v) ? v.map((x) => clean(x, 80)).filter(Boolean).slice(0, n) as string[] : null;
const URL_ = (v: unknown) => { const s = clean(v, 300); return s && /^https:\/\//i.test(s) ? s : null; };
/** Firm facts for the lead view. Unknown keys and anything about age are dropped. */
export function cleanFirmDetail(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== "object") return null;
  const f = v as Record<string, unknown>;
  const out: Record<string, unknown> = {
    firm_type: clean(f.firm_type, 40), aum: NUM(f.aum), aum_growth_1y_pct: NUM(f.aum_growth_1y_pct), aum_growth_3y_pct: NUM(f.aum_growth_3y_pct),
    aum_growth_5y_pct: NUM(f.aum_growth_5y_pct), employees: NUM(f.employees), total_reps: NUM(f.total_reps), advisory_clients: NUM(f.advisory_clients),
    avg_account_size: NUM(f.avg_account_size), main_phone: clean(f.main_phone, 40), website: clean(f.website, 200), linkedin_url: URL_(f.linkedin_url),
    facebook_url: URL_(f.facebook_url), fee_structures: STRS(f.fee_structures), custodians: STRS(f.custodians), crm_tags: STRS(f.crm_tags),
    technology_tags: STRS(f.technology_tags), services: STRS(f.services), year_founded: NUM(f.year_founded), description: clean(f.description, 1500),
    ownership: clean(f.ownership, 200), owner_75_pct: f.owner_75_pct === true, advisors_lost_12m: NUM(f.advisors_lost_12m),
    role_posted: clean(f.role_posted, 160), role_pay: clean(f.role_pay, 80), role_posted_on: clean(f.role_posted_on, 20), role_source: clean(f.role_source, 40),
  };
  for (const k of Object.keys(out)) if (out[k] === null || out[k] === false || (Array.isArray(out[k]) && !(out[k] as unknown[]).length)) delete out[k];
  return Object.keys(out).length ? out : null;
}
/** One decision maker. Estimated age, gender and birth date are never kept. */
export function cleanContact(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const full_name = clean(c.full_name ?? c.name, 120);
  if (!full_name) return null;
  const out: Record<string, unknown> = {
    full_name, title: clean(c.title, 160), is_owner: c.is_owner === true, mobile_phone: clean(c.mobile_phone ?? c.mobile, 40), office_phone: clean(c.office_phone ?? c.office, 40),
    email: clean(c.email, 200)?.toLowerCase() || null, linkedin_url: URL_(c.linkedin_url ?? c.linkedin), years_experience: NUM(c.years_experience),
    designations: STRS(c.designations), licenses: STRS(c.licenses), prior_firm: clean(c.prior_firm, 160), breakaway_date: clean(c.breakaway_date, 20),
    current_firm_since: clean(c.current_firm_since, 20), crd: clean(c.crd, 20)?.replace(/\D/g, "") || null,
    // Dec 29 2026: the candidate's career timeline (firm, title, from/to dates) and an estimated book, when the pull has them.
    career: Array.isArray(c.career) ? (c.career as unknown[]).slice(0, 15).map((x) => {
      const r = (x || {}) as Record<string, unknown>; const firm = clean(r.firm ?? r.firm_name, 160);
      return firm ? { firm, title: clean(r.title, 160), from: clean(r.from ?? r.start, 20), to: clean(r.to ?? r.end, 20) } : null;
    }).filter(Boolean) : null,
    book_aum: NUM(c.book_aum),
  };
  for (const k of Object.keys(out)) if (out[k] === null || (Array.isArray(out[k]) && !(out[k] as unknown[]).length)) delete out[k];
  return out;
}

export type ClosureKind = "position_filled" | "candidate_moved" | "firm_gone" | "job_removed";
export interface RawClosure { kind?: string; crd?: string | number; email?: string; phone?: string; detail?: string; date?: string; source?: string }
export function normalizeClosure(r: RawClosure) {
  const kind = String(r?.kind || "") as ClosureKind;
  if (!["position_filled", "candidate_moved", "firm_gone", "job_removed"].includes(kind)) return null;
  const crd = clean(r.crd, 20)?.replace(/\D/g, "") || null, email = clean(r.email, 200)?.toLowerCase() || null, p = phone10(r.phone);
  if (!crd && !email && !p) return null;
  return { kind, crd, email, phone10: p, detail: clean(r.detail, 240), date: isoDay(r.date), source: clean(r.source, 120) };
}

/** Limits for one import call. */
export const MAX_LEADS_PER_CALL = 1000;
export const MAX_CLOSURES_PER_CALL = 1000;
