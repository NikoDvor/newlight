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
}
export interface SignalLead {
  list: "firm" | "candidate"; name: string; contact_name: string | null; title: string | null; crd: string | null;
  email: string | null; phone: string | null; phone10: string | null; city: string | null; state: string | null;
  fit_score: number | null; signals: Signal[]; tier: SignalTier; tier_rank: number; why_now: string; last_signal_at: string | null;
  columns: Record<string, unknown>;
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
  const fit = Number(r.fit_score);
  const dates = signals.map((s) => s.date).filter(Boolean).sort() as string[];
  return {
    list, name, contact_name: clean(r.contact_name, 120), title: clean(r.title, 160), crd: clean(r.crd, 20)?.replace(/\D/g, "") || null,
    email: clean(r.email, 200)?.toLowerCase() || null, phone: clean(r.phone, 40), phone10: phone10(r.phone),
    city: clean(r.city, 80), state: clean(r.state, 2)?.toUpperCase() || null, fit_score: Number.isFinite(fit) ? Math.max(0, Math.min(100, fit)) : null,
    signals, tier: top.tier, tier_rank: top.rank, why_now: signals.map((s) => s.line).join("\n"), last_signal_at: dates.length ? dates[dates.length - 1] : null, columns,
  };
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
