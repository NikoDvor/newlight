/**
 * Mike's email drip (Dec 23 2026 meeting): 4 emails in week 1, 3 in week 2, 2 in week 3, 1 in week 4, then one every
 * quarter. Business leads only; CFP Board job-post firms first, then Indeed / LinkedIn, then AdvizorPro; up to the daily
 * cap (800). Stops when they reply, book, unsubscribe or bounce; a lead he's talking to (warm, hot, won) is skipped; a
 * dead lead gets only the quarterly touch. Mirrors private.firm_drip_offset and firm_email_plan. Nothing sends until a
 * route (Loxo sequences or sending inboxes) is connected. Tested in src/test/emailDrip.test.ts.
 */
export const DRIP_OFFSETS = [0, 1, 3, 5, 7, 9, 11, 14, 17, 21];
export const QUARTER_DAYS = 91;
export function dripOffset(step: number): number { return step < DRIP_OFFSETS.length ? DRIP_OFFSETS[step] : 21 + QUARTER_DAYS * (step - 9); }
export function emailsInWeek(week: 1 | 2 | 3 | 4): number { return DRIP_OFFSETS.filter((d) => Math.floor(d / 7) + 1 === week).length; }

/** How many new leads a day a daily cap supports once the drip is full (each lead gets 10 emails in 4 weeks). */
export function newLeadsPerDay(dailyCap = 800, sendDaysPerWeek = 7): number {
  const sendsPerLead = DRIP_OFFSETS.length;
  return Math.floor((dailyCap * sendDaysPerWeek / 7) / sendsPerLead);
}

export interface Enrollment { id: string; step: number; priority: number; next_due: string; status: string; dead?: boolean; talking?: boolean }
/** Today's plan: follow-ups first, then new starts by priority (1 CFP Board, 2 Indeed/LinkedIn, 3 AdvizorPro), up to the cap. */
export function planDay(rows: Enrollment[], day: string, cap = 800): { send: Enrollment[]; waiting: number } {
  const due = rows.filter((r) => (r.status === "active" || r.status === "quarterly") && r.next_due <= day && !r.talking && (!r.dead || r.step >= 10));
  due.sort((a, b) => Number(a.step === 0) - Number(b.step === 0) || a.priority - b.priority || a.next_due.localeCompare(b.next_due));
  return { send: due.slice(0, cap), waiting: Math.max(0, due.length - cap) };
}
