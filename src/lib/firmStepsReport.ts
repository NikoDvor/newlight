// Reports by the firm's own pipeline steps (Dec 23 2026, Niko). Built from firm_change_log: every time a lead's
// firm_step changes, the log keeps before/after with the time, so we know when each lead entered each step.
// Pure; tested in src/test/firmStepsReport.test.ts.

export interface StepChange { row_id: string | null; changed_at: string; before: any; after: any }
export interface StepEntry { lead: string; step: string; at: string }

/** When each lead entered each step, oldest first. Leads without their own step count by their Cold/Warm/Hot/Won
 *  stage, through `implied` (the first firm step inside that stage). */
export function stepEntries(log: StepChange[], implied?: (core: string) => string | null): StepEntry[] {
  const out: StepEntry[] = [];
  for (const r of log) {
    const own = (x: any) => x?.firm_step || (implied && x?.pipeline_stage ? implied(String(x.pipeline_stage)) : null);
    const to = own(r.after), from = own(r.before);
    if (!r.row_id || !to || to === from) continue;
    out.push({ lead: r.row_id, step: String(to), at: r.changed_at });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

export interface StepRow { step: string; entered: number; movedOn: number; conversion: number | null; medianDays: number | null }
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Per step, for leads that entered it in [from, to): how many moved to a LATER step, and the median days it took. */
export function stepsReport(stages: string[], entries: StepEntry[], from: Date, to: Date): StepRow[] {
  const idx = new Map(stages.map((s, i) => [s, i]));
  const byLead = new Map<string, StepEntry[]>();
  for (const e of entries) byLead.set(e.lead, [...(byLead.get(e.lead) || []), e]);
  return stages.map((step) => {
    let entered = 0, movedOn = 0;
    const days: number[] = [];
    for (const list of byLead.values()) {
      const i = list.findIndex((e) => e.step === step && new Date(e.at) >= from && new Date(e.at) < to);
      if (i < 0) continue;
      entered++;
      const next = list.slice(i + 1).find((e) => (idx.get(e.step) ?? -1) > (idx.get(step) ?? -1));
      if (next) { movedOn++; days.push((new Date(next.at).getTime() - new Date(list[i].at).getTime()) / 86400000); }
    }
    const last = idx.get(step) === stages.length - 1;
    return { step, entered, movedOn: last ? 0 : movedOn, conversion: last || !entered ? null : movedOn / entered, medianDays: last ? null : median(days) };
  });
}
