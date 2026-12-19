/**
 * Conversion engine (Dec 18 2026, Niko: "close rates and conversion rates for cold outreach, much more detailed, advanced
 * but simplified by category, at every stage and outcome, by salesman, team or company").
 *
 * One cohort: the leads whose FIRST touch (a dial, a logged call, a text, a LinkedIn request or a booked meeting) falls in
 * the period. Everything after that counts whenever it happened, so a period's numbers settle as its leads play out.
 *
 * The path, grouped Cold → Warm → Hot → Won:
 *   Cold  Touched · Reached (a real conversation or a reply) · Interested (callback set, "will reach out", a text/LinkedIn reply marked interested, or a meeting booked)
 *   Warm  Meeting 1 booked · Meeting 1 held
 *   Hot   Meeting 2 held · Meeting 3 held · … as many as any lead in the cohort had (flexible, no fixed "final")
 *   Won   Paid + signed
 * Meetings are a lead's sales meetings in date order, cancelled and rescheduled copies left out, numbered 1, 2, 3 …
 * The main close rate stays first booked meeting → won (NewLight's definition).
 * Pure; tested in src/test/conversion.test.ts. Loader: loadConversionData() at the bottom.
 */
import { dealWonAt, WON_COLS } from "@/lib/dealWon";
import { supabase } from "@/integrations/supabase/client";
import { NO_CONNECT } from "@/lib/bdrOutcomes";

export interface CLead { id: string; user_id: string | null; crm_deal_id: string | null; created_at: string }
export interface CCall { lead_id: string | null; user: string | null; outcome: string; at: string; direction?: string | null }
export interface CDial { lead_id: string | null; user: string | null; at: string }
export interface CText { lead_id: string | null; user: string | null; text_at: string | null; li_at: string | null; li_accepted_at: string | null; result: string | null; outcome: string | null; outcome_channel: string | null }
export interface CEvent { lead_id: string | null; user: string | null; kind: string | null; attendance: string | null; starts_at: string; created_at: string }
export interface CData { leads: CLead[]; calls: CCall[]; dials: CDial[]; texts: CText[]; events: CEvent[]; wonAt: Record<string, string | null> }

export type Category = "cold" | "warm" | "hot" | "won";
export const CATEGORY_LABEL: Record<Category, string> = { cold: "Cold", warm: "Warm", hot: "Hot", won: "Won" };
export type Channel = "dialer" | "text" | "linkedin";
export const CHANNEL_LABEL: Record<Channel, string> = { dialer: "Dialer", text: "Text", linkedin: "LinkedIn" };

export interface Rate { num: number; den: number; pct: number | null }
export const rate = (num: number, den: number): Rate => ({ num, den, pct: den ? num / den : null });

const POSITIVE_CALL = new Set(["Schedule Callback", "Said They Would Reach Out"]);
const isTalkCall = (c: CCall) => c.direction !== "inbound" && !NO_CONNECT.has(c.outcome);
const replied = (t: CText) => t.result === "replied" || t.result === "booked";

/** What happened to one lead, from all of its activity. */
export interface LeadPath {
  id: string; user: string | null; firstTouch: string | null; firstChannel: Channel | "meeting" | null;
  touched: Set<Channel>; reachedVia: Set<Channel>; interested: boolean;
  meetings: { n: number; held: boolean; noShow: boolean }[]; won: boolean; outcomes: Set<string>;
}

export function leadPaths(d: CData): LeadPath[] {
  const by = <T extends { lead_id: string | null }>(xs: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of xs) if (x.lead_id) { const a = m.get(x.lead_id); if (a) a.push(x); else m.set(x.lead_id, [x]); }
    return m;
  };
  const calls = by(d.calls), dials = by(d.dials), texts = by(d.texts), events = by(d.events);
  return d.leads.map((l) => {
    const touches: [string, Channel | "meeting"][] = [];
    const touched = new Set<Channel>(), reachedVia = new Set<Channel>();
    const cs = calls.get(l.id) || [];
    for (const x of dials.get(l.id) || []) { touches.push([x.at, "dialer"]); touched.add("dialer"); }
    for (const c of cs) {
      if (c.direction !== "inbound") { touches.push([c.at, "dialer"]); touched.add("dialer"); }
      if (isTalkCall(c) || c.direction === "inbound") reachedVia.add("dialer");
    }
    let textInterested = false;
    for (const t of texts.get(l.id) || []) {
      if (t.text_at) { touches.push([t.text_at, "text"]); touched.add("text"); }
      if (t.li_at) { touches.push([t.li_at, "linkedin"]); touched.add("linkedin"); }
      if (replied(t)) reachedVia.add(t.outcome_channel === "linkedin" ? "linkedin" : t.outcome_channel === "text" ? "text" : t.li_at && !t.text_at ? "linkedin" : "text");
      if (t.result === "booked" || /interest|callback|book/i.test(t.outcome || "")) textInterested = true;
    }
    const evs = (events.get(l.id) || []).filter((e) => e.attendance !== "cancelled" && e.attendance !== "rescheduled").sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    for (const e of evs) touches.push([e.created_at, "meeting"]);
    touches.sort((a, b) => a[0].localeCompare(b[0]));
    const meetings = evs.map((e, i) => ({ n: i + 1, held: e.attendance === "attended", noShow: e.attendance === "no_show" }));
    const won = !!(l.crm_deal_id && d.wonAt[l.crm_deal_id]);
    return {
      id: l.id, user: l.user_id, firstTouch: touches[0]?.[0] ?? null, firstChannel: touches[0]?.[1] ?? null,
      touched, reachedVia, outcomes: new Set(cs.map((c) => c.outcome)),
      interested: cs.some((c) => POSITIVE_CALL.has(c.outcome)) || textInterested || meetings.length > 0,
      meetings, won,
    };
  });
}

export interface Step { key: string; label: string; category: Category; count: number; step: Rate; fromStart: Rate }
export interface ChannelRow { channel: Channel; touched: number; reached: Rate; booked: Rate; won: Rate }
export interface OutcomeRow { outcome: string; leads: number; booked: Rate; won: Rate }
export interface MeetingRow { n: number; booked: number; held: number; showUp: Rate; advanced: Rate; closedHere: Rate }
export interface Conversion {
  cohort: number;
  steps: Step[];
  headline: { coldToWarm: Rate; warmToHot: Rate; hotToWon: Rate; closeRate: Rate; overall: Rate };
  channels: ChannelRow[]; outcomes: OutcomeRow[]; meetings: MeetingRow[];
}

/** The cohort: leads first touched in [start, end) (ISO), optionally only these salesmen. */
export function cohortOf(paths: LeadPath[], start: string | null, end: string | null, users?: Set<string> | null): LeadPath[] {
  return paths.filter((p) => p.firstTouch && (!start || p.firstTouch >= start) && (!end || p.firstTouch < end) && (!users || (p.user != null && users.has(p.user))));
}

export function conversion(cohort: LeadPath[]): Conversion {
  const n = cohort.length;
  const reached = cohort.filter((p) => p.reachedVia.size > 0 || p.meetings.length > 0);
  const interested = cohort.filter((p) => p.interested);
  const maxMeet = Math.max(2, ...cohort.map((p) => p.meetings.length));
  const bookedN = (k: number) => cohort.filter((p) => p.meetings.length >= k);
  const heldN = (k: number) => cohort.filter((p) => p.meetings[k - 1]?.held);
  const won = cohort.filter((p) => p.won);

  const raw: { key: string; label: string; category: Category; count: number }[] = [
    { key: "touched", label: "Touched", category: "cold", count: n },
    { key: "reached", label: "Reached", category: "cold", count: reached.length },
    { key: "interested", label: "Interested", category: "cold", count: interested.length },
    { key: "m1-booked", label: "Meeting 1 booked", category: "warm", count: bookedN(1).length },
    { key: "m1-held", label: "Meeting 1 held", category: "warm", count: heldN(1).length },
  ];
  for (let k = 2; k <= maxMeet; k++) raw.push({ key: `m${k}-held`, label: `Meeting ${k} held`, category: "hot", count: heldN(k).length });
  raw.push({ key: "won", label: "Won (paid + signed, or no charge)", category: "won", count: won.length });
  const steps: Step[] = raw.map((s, i) => ({ ...s, step: rate(s.count, i ? raw[i - 1].count : n), fromStart: rate(s.count, n) }));

  const channels: ChannelRow[] = (["dialer", "text", "linkedin"] as Channel[]).map((ch) => {
    const t = cohort.filter((p) => p.touched.has(ch));
    return { channel: ch, touched: t.length, reached: rate(t.filter((p) => p.reachedVia.has(ch)).length, t.length),
      booked: rate(t.filter((p) => p.meetings.length > 0).length, t.length), won: rate(t.filter((p) => p.won).length, t.length) };
  });

  const outs = new Map<string, LeadPath[]>();
  for (const p of cohort) for (const o of p.outcomes) { const a = outs.get(o); if (a) a.push(p); else outs.set(o, [p]); }
  const outcomes: OutcomeRow[] = [...outs.entries()].map(([outcome, ps]) => ({
    outcome, leads: ps.length, booked: rate(ps.filter((p) => p.meetings.length > 0).length, ps.length), won: rate(ps.filter((p) => p.won).length, ps.length),
  })).sort((a, b) => b.leads - a.leads);

  const meetings: MeetingRow[] = [];
  for (let k = 1; k <= Math.max(1, ...cohort.map((p) => p.meetings.length)); k++) {
    const b = bookedN(k), h = heldN(k);
    const ns = cohort.filter((p) => p.meetings[k - 1]?.noShow).length;
    meetings.push({ n: k, booked: b.length, held: h.length, showUp: rate(h.length, h.length + ns),
      advanced: rate(h.filter((p) => p.meetings.length > k).length, h.length),
      closedHere: rate(h.filter((p) => p.won && p.meetings.length === k).length, h.length) });
  }

  const b1 = bookedN(1), b2 = bookedN(2);
  return {
    cohort: n, steps, channels, outcomes, meetings,
    headline: {
      coldToWarm: rate(b1.length, n),
      warmToHot: rate(b2.length, b1.length),
      hotToWon: rate(b2.filter((p) => p.won).length, b2.length),
      closeRate: rate(b1.filter((p) => p.won).length, b1.length),
      overall: rate(won.length, n),
    },
  };
}

/* ---------------- loader ---------------- */
const db = supabase as any;
async function paged(make: (from: number) => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const { data, error } = await make(from);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
export async function loadConversionData(): Promise<CData> {
  const [leads, calls, dials, texts, events] = await Promise.all([
    paged((f) => db.from("nl_bdr_leads").select("id,user_id,crm_deal_id,created_at").order("id").range(f, f + 999)),
    paged((f) => db.from("bdr_call_outcomes").select("lead_id,bdr_user_id,outcome,logged_at,direction").order("id").range(f, f + 999)),
    paged((f) => db.from("nl_bdr_dial_log").select("lead_id,bdr_user_id,dialed_at").order("id").range(f, f + 999)),
    paged((f) => db.from("nl_text_leads").select("lead_id,rep_user_id,text_sent_at,li_sent_at,li_accepted_at,result,outcome,outcome_channel").not("lead_id", "is", null).order("id").range(f, f + 999)).catch(() => []),
    paged((f) => db.from("bdr_calendar_events").select("lead_id,user_id,meeting_kind,attendance,starts_at,created_at").not("meeting_kind", "is", null).not("lead_id", "is", null).order("id").range(f, f + 999)),
  ]);
  const ids = [...new Set(leads.map((l: any) => l.crm_deal_id).filter(Boolean))] as string[];
  const wonAt: Record<string, string | null> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("crm_deals").select("id," + WON_COLS).in("id", ids.slice(i, i + 200));
    for (const x of (data || []) as any[]) wonAt[x.id] = dealWonAt(x); // Dec 18 2026: no-charge wins count
  }
  return {
    leads,
    calls: calls.map((c: any) => ({ lead_id: c.lead_id, user: c.bdr_user_id, outcome: c.outcome, at: c.logged_at, direction: c.direction })),
    dials: dials.map((x: any) => ({ lead_id: x.lead_id, user: x.bdr_user_id, at: x.dialed_at })),
    texts: texts.map((t: any) => ({ lead_id: t.lead_id, user: t.rep_user_id, text_at: t.text_sent_at, li_at: t.li_sent_at, li_accepted_at: t.li_accepted_at, result: t.result, outcome: t.outcome, outcome_channel: t.outcome_channel })),
    events: events.map((e: any) => ({ lead_id: e.lead_id, user: e.user_id, kind: e.meeting_kind, attendance: e.attendance, starts_at: e.starts_at, created_at: e.created_at })),
    wonAt,
  };
}
