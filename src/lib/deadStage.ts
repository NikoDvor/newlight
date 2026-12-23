/**
 * Dead leads remember the stage they died at (Dec 23 2026, Niko). The database stamps it:
 * nl_lead_stamp_dead trigger on nl_bdr_leads and firm_nl_bdr_leads sets dead_at / dead_stage / dead_reason / dead_meetings
 * the moment a lead goes dead (closed out, lost, or a dead outcome) and clears them when it's revived or won.
 * These helpers read that stamp, with a fallback for rows the trigger hasn't seen.
 */
export type LiveStage = "cold" | "warm" | "hot";
export const LIVE_STAGES: LiveStage[] = ["cold", "warm", "hot"];
export interface DeadStamp { dead_at?: string | null; dead_stage?: string | null; dead_reason?: string | null; dead_meetings?: number | null; pipeline_stage?: string | null }

/** The stage a dead lead died at. Unknown → cold. */
export function diedAtStage(l: DeadStamp): LiveStage {
  const s = String(l.dead_stage || l.pipeline_stage || "").toLowerCase();
  return (LIVE_STAGES as string[]).includes(s) ? (s as LiveStage) : "cold";
}

/** "Died at Warm · 1 meeting" */
export function diedAtLabel(l: DeadStamp): string {
  const st = diedAtStage(l);
  const n = l.dead_meetings ?? null;
  const name = st[0].toUpperCase() + st.slice(1);
  return n == null ? `Died at ${name}` : `Died at ${name} · ${n} meeting${n === 1 ? "" : "s"}`;
}

/** Counts of dead leads by the stage they died at. */
export function deadByStage<T extends DeadStamp>(rows: T[]): Record<LiveStage, number> {
  const out: Record<LiveStage, number> = { cold: 0, warm: 0, hot: 0 };
  for (const r of rows) out[diedAtStage(r)]++;
  return out;
}
