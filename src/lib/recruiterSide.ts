// Recruiter numbers by list (Dec 30 2026, Niko): a recruiter account's Statistics and AI Insights can show hiring
// firms, candidates or both. While a list is picked on those pages, the firm-scoped client (accountScope.ts)
// narrows lead reads to that list and drops rows of lead-linked tables (meetings, calls, outcomes, texts, deals)
// that belong to the other list. Rules here are pure; tested in src/test/recruiterSide.test.ts.
import { useSyncExternalStore } from "react";

export type LeadSide = "both" | "firm" | "candidate";
const KEY = "nl-recruiter-side";
let side: LeadSide = (() => { try { return (sessionStorage.getItem(KEY) as LeadSide) || "both"; } catch { return "both"; } })();
let active = false; // only on the pages that show the switch
let ids: { leads: Set<string>; deals: Set<string> } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export const getLeadSide = () => side;
export function setLeadSide(s: LeadSide) { side = s; ids = null; try { sessionStorage.setItem(KEY, s); } catch { /* storage off */ } emit(); }
export function useLeadSide(): LeadSide { return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => side, () => "both"); }
export function setLeadSideActive(on: boolean) { active = on; }
export function setLeadSideIds(v: { leads: Set<string>; deals: Set<string> } | null) { ids = v; emit(); }
export const leadSideIdsReady = () => !!ids || side === "both";
/** The list filter that applies right now, or null (no filter). */
export const currentSideFilter = (): { side: Exclude<LeadSide, "both">; ids: typeof ids } | null =>
  active && side !== "both" ? { side, ids } : null;

/** Does a lead with this lane belong to the list? */
export const laneOnSide = (lane: string | null | undefined, s: LeadSide) =>
  s === "both" ? true : s === "candidate" ? lane === "candidate" : lane !== "candidate";

/** Tables whose rows belong to a lead: the column that links them. */
export const LEAD_LINKED: Readonly<Record<string, "lead_id" | "deal">> = {
  bdr_calendar_events: "lead_id", bdr_call_outcomes: "lead_id", bdr_meeting_outcomes: "lead_id", nl_bdr_dial_log: "lead_id",
  nl_text_leads: "lead_id", lead_notes: "lead_id", crm_deals: "deal",
};

/** Keep only rows of the picked list. Rows with no lead keep showing only under "both". */
export function keepRows<T extends Record<string, any>>(rows: T[], kind: "lead_id" | "deal", sets: { leads: Set<string>; deals: Set<string> }): T[] {
  return rows.filter((r) => (kind === "deal" ? !!r.id && sets.deals.has(r.id) : !!r.lead_id && sets.leads.has(r.lead_id)));
}
