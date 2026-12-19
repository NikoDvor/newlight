import { supabase } from "@/integrations/supabase/client";
import { dealWonAt } from "@/lib/dealWon";
import { periodAt, stepPeriod, type Period } from "@/lib/periods";

/**
 * Real close rates (Statistics → Close Rates, Dec 9 2026). No starting values: a rate shows "—" until
 * there's something to divide (Niko: real rates only; the $51,500 ticket placeholder is only for pipeline value).
 *
 * Definitions (sales meetings = bdr_calendar_events with a meeting_kind; Dialer call entries have none):
 *  - Booked      = a lead's FIRST booked meeting (its created_at = when it was booked). One per lead.
 *  - Won         = the lead's deal is paid + signed (crm_deals.paid_signed_at, or pay_sign_status paid_signed), or won with no charge (src/lib/dealWon.ts).
 *  - Close rate  = of the leads first booked in the period, how many are won (whenever they closed).
 *  - Per meeting = wins in the period ÷ meetings held (attended) in the period.
 *  - Show-up     = attended ÷ (attended + no-show) for meetings that started in the period.
 *  - Discovery → Onboarding Prep (2): leads whose discovery was held in the period that have Onboarding Prep (2) done.
 *  - Onboarding Prep (2) → won: deals with Onboarding Prep (2) done in the period that are paid + signed.
 *  - Days to close: first booking → paid + signed, median, for wins in the period.
 */
const db = supabase as any;

export interface CRLead { id: string; user_id: string | null; crm_deal_id: string | null }
export interface CREvent { lead_id: string | null; user_id: string | null; meeting_kind: string; attendance: string | null; starts_at: string; created_at: string }
export interface CRDeal { id: string; paid_signed_at: string | null; pay_sign_status: string | null; close_prep_completed_at: string | null; updated_at: string | null; close_date?: string | null }
export interface CRData { leads: CRLead[]; events: CREvent[]; deals: Record<string, CRDeal> }

async function paged(make: (from: number) => any) {
  const out: any[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await make(from);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function loadCloseRateData(): Promise<CRData> {
  const [leads, events] = await Promise.all([
    paged((f) => db.from("nl_bdr_leads").select("id,user_id,crm_deal_id").order("id").range(f, f + 999)),
    paged((f) => db.from("bdr_calendar_events").select("lead_id,user_id,meeting_kind,attendance,starts_at,created_at")
      .not("meeting_kind", "is", null).not("lead_id", "is", null).order("id").range(f, f + 999)),
  ]);
  const ids = Array.from(new Set(leads.map((l: CRLead) => l.crm_deal_id).filter(Boolean))) as string[];
  const deals: Record<string, CRDeal> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from("crm_deals").select("id,paid_signed_at,pay_sign_status,close_prep_completed_at,updated_at,close_date").in("id", ids.slice(i, i + 200));
    if (error) throw error;
    (data || []).forEach((d: CRDeal) => { deals[d.id] = d; });
  }
  return { leads, events, deals };
}

const t = (s: string | null | undefined) => (s ? Date.parse(s) : NaN);
const inWin = (s: string | null | undefined, p: Period) => { const x = t(s); return x >= p.start.getTime() && x < p.end.getTime(); };
const wonAt = (d?: CRDeal) => dealWonAt(d); // Dec 18 2026: no-charge wins count too (src/lib/dealWon.ts)

export interface Rate { num: number; den: number; pct: number | null }
const rate = (num: number, den: number): Rate => ({ num, den, pct: den ? num / den : null });

export interface CloseRates {
  booked: number; wonOfBooked: Rate; openOfBooked: number;
  wins: number; held: number; perMeeting: Rate; showUp: Rate;
  discToForm2: Rate; form2ToWon: Rate; medianDays: number | null;
}

/** Everything on the Close Rates page for one period (rep = one salesman's leads, or "" for all). */
export function computeCloseRates(d: CRData, p: Period, rep = ""): CloseRates {
  const leads = rep ? d.leads.filter((l) => l.user_id === rep) : d.leads;
  const leadIds = new Set(leads.map((l) => l.id));
  const ev = d.events.filter((e) => e.lead_id && leadIds.has(e.lead_id) && e.attendance !== "cancelled");
  const byLead = new Map<string, CREvent[]>();
  ev.forEach((e) => { const a = byLead.get(e.lead_id!) || []; a.push(e); byLead.set(e.lead_id!, a); });
  const firstBooked = (id: string) => (byLead.get(id) || []).reduce<string | null>((m, e) => (!m || e.created_at < m ? e.created_at : m), null);
  const dealOf = (l: CRLead) => (l.crm_deal_id ? d.deals[l.crm_deal_id] : undefined);

  const cohort = leads.filter((l) => inWin(firstBooked(l.id), p));
  const cohortWon = cohort.filter((l) => wonAt(dealOf(l))).length;

  const winsHere = leads.filter((l) => inWin(wonAt(dealOf(l)), p));
  const started = ev.filter((e) => inWin(e.starts_at, p));
  const held = started.filter((e) => e.attendance === "attended").length;
  const noShow = started.filter((e) => e.attendance === "no_show").length;

  const discHeldLeads = new Set(started.filter((e) => e.meeting_kind === "discovery" && e.attendance === "attended").map((e) => e.lead_id!));
  const discToForm2 = rate(leads.filter((l) => discHeldLeads.has(l.id) && dealOf(l)?.close_prep_completed_at).length, discHeldLeads.size);
  const form2Here = leads.filter((l) => inWin(dealOf(l)?.close_prep_completed_at, p));
  const form2ToWon = rate(form2Here.filter((l) => wonAt(dealOf(l))).length, form2Here.length);

  const days = winsHere.map((l) => { const b = firstBooked(l.id); const w = wonAt(dealOf(l)); return b && w ? (t(w) - t(b)) / 86400_000 : null; })
    .filter((x): x is number => x != null && x >= 0).sort((a, b) => a - b);
  const medianDays = days.length ? Math.round(days[Math.floor((days.length - 1) / 2)] * 10) / 10 : null;

  return {
    booked: cohort.length, wonOfBooked: rate(cohortWon, cohort.length), openOfBooked: cohort.length - cohortWon,
    wins: winsHere.length, held, perMeeting: rate(winsHere.length, held), showUp: rate(held, held + noShow),
    discToForm2, form2ToWon, medianDays,
  };
}

/** The last n periods of a grain ending with p (oldest first). "All time" trends by month. */
export function trendPeriods(p: Period, n = 12): Period[] {
  let cur = p.grain === "all" ? periodAt("month") : p;
  const out: Period[] = [cur];
  for (let i = 1; i < n; i++) { cur = stepPeriod(cur, -1); out.unshift(cur); }
  return out;
}
