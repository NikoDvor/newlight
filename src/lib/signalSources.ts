/**
 * Where a signal lead came from (Dec 23 2026, Niko). AdvizorPro is the core, mandatory system: the overnight pulls
 * from Mike's own Claude + AdvizorPro fill the list every dialing day. CFP Board, Indeed and LinkedIn are added by
 * pasting their job lists (or LinkedIn searches) into Get Leads. Every lead keeps every platform that found it
 * (`origins`); the dialer has one list per platform, any of which can be combined, and a lead found on more than one
 * platform shows once, flagged. Ordering inside any mix: strongest tier first, then AdvizorPro-confirmed, then leads
 * more platforms agree on, then newest signal. Pure (tested in src/test/signalSources.test.ts); the database mirrors
 * the order in private.firm_signal_claim.
 */
export type Platform = "advizorpro" | "cfp_board" | "indeed" | "linkedin";
export const PLATFORMS: { k: Platform; l: string; how: string; core?: boolean }[] = [
  { k: "advizorpro", l: "AdvizorPro", how: "Overnight pulls from Mike's own Claude + AdvizorPro (his license). The core list, every dialing day.", core: true },
  { k: "cfp_board", l: "CFP Board", how: "Jobs pasted from the CFP Board job board (careers.cfp.net)." },
  { k: "indeed", l: "Indeed", how: "Jobs pasted from Indeed searches with Mike's filters." },
  { k: "linkedin", l: "LinkedIn", how: "Jobs or people pasted from LinkedIn / Recruiter searches, and saved-search alerts. Never scraped." },
];
export const platformLabel = (k: string) => PLATFORMS.find((p) => p.k === k)?.l || k;

export interface SourcedLead { signal_origins?: string[] | null; signal_tier?: string | null; why_now?: string | null; lead_source?: string | null }
/** A signal lead's platforms (older AdvizorPro leads without origins count as AdvizorPro). */
export function platformsOf(l: SourcedLead): Platform[] {
  const o = (l.signal_origins || []).filter((x): x is Platform => PLATFORMS.some((p) => p.k === x));
  if (o.length) return o;
  return l.signal_tier || l.lead_source === "signal" ? ["advizorpro"] : [];
}
export const isMultiPlatform = (l: SourcedLead) => platformsOf(l).length > 1;

/** Keep leads found on any of the chosen platforms (empty choice = every lead, signal or not). */
export function filterByPlatforms<T extends SourcedLead>(rows: T[], chosen: Platform[]): T[] {
  if (!chosen.length) return rows;
  return rows.filter((l) => platformsOf(l).some((p) => chosen.includes(p)));
}

const TIER_ORDER: Record<string, number> = { A: 1, B: 2, C: 3, best_fit: 4, match: 5, rested: 6 };
/** Order inside any combination of lists. Non-signal leads keep their place after signal leads. */
export function compareSignalLeads(a: SourcedLead & { last_signal_at?: string | null }, b: SourcedLead & { last_signal_at?: string | null }): number {
  const ta = a.signal_tier ? TIER_ORDER[a.signal_tier] ?? 9 : 99, tb = b.signal_tier ? TIER_ORDER[b.signal_tier] ?? 9 : 99;
  if (ta !== tb) return ta - tb;
  const pa = platformsOf(a), pb = platformsOf(b);
  const aa = pa.includes("advizorpro") ? 0 : 1, ab = pb.includes("advizorpro") ? 0 : 1;
  if (aa !== ab) return aa - ab;
  if (pa.length !== pb.length) return pb.length - pa.length;
  return String(b.last_signal_at || "").localeCompare(String(a.last_signal_at || ""));
}
