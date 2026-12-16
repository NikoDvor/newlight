// Firm growth modules (Dec 16 2026): rules for Google Business Profile / LinkedIn upkeep, Results (cost per booked
// meeting by source) and Training progress. Pure; tested in src/test/firmGrowth.test.ts.

export interface ChannelProfile { id: string; channel: "gbp" | "linkedin"; kind: string; name: string; status: string; last_post_at: string | null; posts_per_month: number; reviews: number | null; rating: number | null; followers: number | null }

/** What needs doing on a listing or page, most important first. */
export function profileTodo(p: ChannelProfile, today = new Date()): string[] {
  const out: string[] = [];
  if (p.status === "setup") out.push(p.channel === "gbp" ? "Claim and verify the listing" : "Finish the page and connect it");
  else if (p.status === "claimed" && p.channel === "gbp") out.push("Verify the listing with Google");
  if (p.status === "needs_attention") out.push("Fix the flagged issue");
  const gapDays = p.posts_per_month > 0 ? Math.ceil(30 / p.posts_per_month) + 3 : null;
  if (gapDays != null) {
    if (!p.last_post_at) out.push("First post (send it for approval)");
    else if ((today.getTime() - new Date(p.last_post_at + "T12:00:00").getTime()) / 86400000 > gapDays) out.push("Post is overdue (send one for approval)");
  }
  if (p.channel === "gbp" && (p.reviews ?? 0) < 10) out.push("Ask happy clients for reviews (per your reviews policy)");
  return out;
}

export interface LeadRow { lead_source: string | null; source_type: string | null; outreach_channel: string | null; meeting_booked: boolean | null; pipeline_stage: string | null; created_at: string }
export interface SpendRow { month: string; channel: string; amount: number }
export interface ResultRow { source: string; leads: number; booked: number; won: number; spend: number; costPerMeeting: number | null; bookRate: number | null }

const LABEL: Record<string, string> = { npi: "NPI registry", sos: "State business registry", csv: "Uploaded list", referral: "Referrals", gbp: "Google Business Profile", linkedin: "LinkedIn", website: "Website", ads: "Ads", form: "Website form", manual: "Added by hand" };
export const sourceLabel = (s: string) => LABEL[s.toLowerCase()] || s.charAt(0).toUpperCase() + s.slice(1);
/** Which source a lead counts under. */
export function sourceOf(l: LeadRow): string {
  return String(l.lead_source || l.source_type || l.outreach_channel || "manual").toLowerCase().trim() || "manual";
}

/** Leads, meetings booked and wins per source in the window, with spend → cost per booked meeting. */
export function results(leads: LeadRow[], spend: SpendRow[], since: Date): ResultRow[] {
  const m = new Map<string, ResultRow>();
  const row = (s: string) => { if (!m.has(s)) m.set(s, { source: s, leads: 0, booked: 0, won: 0, spend: 0, costPerMeeting: null, bookRate: null }); return m.get(s)!; };
  for (const l of leads) {
    if (new Date(l.created_at) < since) continue;
    const r = row(sourceOf(l));
    r.leads++;
    if (l.meeting_booked) r.booked++;
    if (l.pipeline_stage === "won") r.won++;
  }
  for (const s of spend) {
    if (new Date(s.month + "T12:00:00") < new Date(since.getFullYear(), since.getMonth(), 1)) continue;
    row(String(s.channel).toLowerCase()).spend += Number(s.amount) || 0;
  }
  return [...m.values()].map((r) => ({
    ...r,
    costPerMeeting: r.spend > 0 && r.booked > 0 ? Math.round((r.spend / r.booked) * 100) / 100 : null,
    bookRate: r.leads ? Math.round((r.booked / r.leads) * 1000) / 10 : null,
  })).sort((a, b) => b.booked - a.booked || b.leads - a.leads);
}

export interface TrainingItem { id: string; positions: string[]; required: boolean }
/** Items meant for a position (no positions listed = everyone). */
export function itemsFor(items: TrainingItem[], position: string | null): TrainingItem[] {
  if (!position) return items;
  const p = position.toLowerCase();
  return items.filter((i) => !i.positions.length || i.positions.some((x) => x.toLowerCase() === p));
}
/** Required items done / required items for that position; ready when all are done. */
export function trainingProgress(items: TrainingItem[], position: string | null, done: Set<string>) {
  const req = itemsFor(items, position).filter((i) => i.required);
  const n = req.filter((i) => done.has(i.id)).length;
  return { done: n, total: req.length, ready: n === req.length };
}

export const REFERRAL_STAGES = ["asked", "new", "contacted", "meeting", "won", "lost"] as const;
/** Partners ranked by people sent, then wins. */
export function partnerRanking(sources: { id: string; name: string }[], refs: { source_id: string | null; status: string }[]) {
  return sources.map((s) => {
    const mine = refs.filter((r) => r.source_id === s.id);
    return { ...s, sent: mine.filter((r) => r.status !== "asked").length, won: mine.filter((r) => r.status === "won").length };
  }).sort((a, b) => b.sent - a.sent || b.won - a.won);
}
