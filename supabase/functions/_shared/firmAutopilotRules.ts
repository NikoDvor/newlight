// Firm lead autopilot rules (Dec 15 2026). Pure; tested in src/test/firmAutopilot.test.ts.
// Each night, every active salesman's list is topped back up to their pull size: first from unclaimed leads already
// in the firm's pool that match their territory, then from public registries for their sources.

export interface AutoRule {
  rep_user_id: string | null; rep_name: string | null; active: boolean;
  sources: string[] | null; states: string[] | null; cities: string[] | null; zips: string[] | null; specialties: string[] | null;
  daily_dials: number | null; pull_size: number | null; auto_refill?: boolean | null; refill_below?: number | null;
}

/** Registries the autopilot can pull from today, by state (new business filings). */
export const SOS_STATES = ["CO", "CT"];

/** How many leads a salesman needs tonight. 0 = leave them alone. */
export function refillNeed(rule: AutoRule, freshInList: number): number {
  if (!rule.active || !rule.rep_user_id || rule.auto_refill === false) return 0;
  const target = Math.max(10, Math.min(rule.pull_size || 100, 500));
  // Top up once the list falls below the threshold (default: about two days of dialing, never above the target).
  const below = rule.refill_below ?? Math.min(target, Math.max(20, (rule.daily_dials || 60) * 2));
  if (freshInList >= below) return 0;
  return Math.max(0, target - freshInList);
}

export interface PullPlan { source: "npi" | "sos"; filters: Record<string, unknown> }

/** Registry pulls for a salesman's rules (capped so one night stays light). Empty when the rules can't be searched. */
export function pullPlans(rule: AutoRule, need: number): PullPlan[] {
  const out: PullPlan[] = [];
  const src = rule.sources?.length ? rule.sources : ["npi"];
  const states = (rule.states || []).map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z]{2}$/.test(s));
  const max = Math.min(Math.max(need, 50), 500);
  if (src.includes("npi") && states.length) {
    const specialties = rule.specialties?.length ? rule.specialties.slice(0, 3) : [""];
    for (const state of states.slice(0, 2)) {
      for (const specialty of specialties) {
        if (rule.zips?.length) out.push({ source: "npi", filters: { state, zips: rule.zips.slice(0, 10).join(","), specialty, org_only: true, max } });
        else for (const city of (rule.cities?.length ? rule.cities.slice(0, 3) : [""])) out.push({ source: "npi", filters: { state, city, specialty, org_only: true, max } });
      }
    }
  }
  if (src.includes("sos")) {
    for (const st of states.filter((s) => SOS_STATES.includes(s)).slice(0, 2)) {
      for (const city of (rule.cities?.length ? rule.cities.slice(0, 3) : [""])) out.push({ source: "sos", filters: { sos_state: st, city, max } });
    }
  }
  return out.slice(0, 6);
}
