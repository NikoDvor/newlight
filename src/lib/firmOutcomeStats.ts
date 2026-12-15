// Firm Outcome Stats (Dec 15 2026): the numbers behind the firm's Outcome Stats page and the Pipeline stage stats.
// Mirrors NewLight's outcome statistics: funnel, outcome mix, trend, best time to call, objections, lead sources,
// meeting outcomes, salesmen, stage stats. Pure; tested in src/test/firmOutcomeStats.test.ts.
import { OUTCOMES } from "@/lib/firmDialRules";

export interface SCall { id?: string; rep_id: string | null; outcome: string; called_at: string; objection?: string | null; lead_id?: string | null; notes?: string | null }
export interface SMeeting { id?: string; rep_id: string | null; household_id?: string | null; kind: string; starts_at: string; outcome: string | null; next_stage?: string | null; objections?: string[] }
export interface SLead { id: string; source: string; status: string; created_at?: string }
export interface SHousehold { id: string; status: string; stage: string | null; value_amount: number | null; created_at: string; last_contact_at?: string | null }

export const CONVERSATION = ["talked", "callback", "booked", "not_interested"];
const DAY = 86_400_000;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
export const between = (iso: string | null | undefined, start: Date, end: Date) => !!iso && new Date(iso) >= start && new Date(iso) < end;

export function funnel(calls: SCall[], meetings: SMeeting[], wonStage: string) {
  const dials = calls.length;
  const conversations = calls.filter((c) => CONVERSATION.includes(c.outcome)).length;
  const booked = calls.filter((c) => c.outcome === "booked").length;
  const resolved = meetings.filter((m) => m.outcome === "attended" || m.outcome === "no_show");
  const held = resolved.filter((m) => m.outcome === "attended").length;
  const won = meetings.filter((m) => m.outcome === "attended" && m.next_stage === wonStage).length;
  return {
    dials, conversations, booked, held, won, noShows: resolved.length - held,
    connectRate: pct(conversations, dials), bookRate: pct(booked, conversations), showRate: pct(held, resolved.length), closeRate: pct(won, held),
    dialsPerBooking: booked ? Math.round((dials / booked) * 10) / 10 : null,
  };
}

/** Percent change, or null when there's nothing to compare with. */
export const delta = (now: number | null, before: number | null) => (now == null || before == null || before === 0 ? null : Math.round(((now - before) / before) * 100));

export function outcomeMix(calls: SCall[]) {
  const total = calls.length;
  return OUTCOMES.map((o) => { const count = calls.filter((c) => c.outcome === o.k).length; return { k: o.k, l: o.l, tone: o.tone, count, pct: pct(count, total) ?? 0 }; }).filter((x) => x.count > 0);
}

/** Buckets for the trend chart: by day up to 35 days, by week up to ~6 months, else by month. */
export function trend(calls: SCall[], meetings: SMeeting[], start: Date, end: Date) {
  const span = Math.max(1, Math.round((Math.min(end.getTime(), Date.now() + DAY) - start.getTime()) / DAY));
  const first = calls.reduce((m, c) => Math.min(m, new Date(c.called_at).getTime()), Infinity);
  const from = new Date(Math.max(start.getTime(), isFinite(first) ? first : start.getTime()));
  const realSpan = span > 3000 ? Math.max(1, Math.round((Date.now() - from.getTime()) / DAY)) : span;
  const grain = realSpan <= 35 ? "day" : realSpan <= 190 ? "week" : "month";
  const key = (iso: string) => {
    const d = new Date(iso);
    if (grain === "day") return d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
    if (grain === "month") return d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }).slice(0, 7);
    const local = new Date(d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) + "T00:00:00Z");
    local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
    return local.toISOString().slice(0, 10);
  };
  const map = new Map<string, { key: string; dials: number; conversations: number; booked: number; held: number }>();
  const get = (k: string) => { if (!map.has(k)) map.set(k, { key: k, dials: 0, conversations: 0, booked: 0, held: 0 }); return map.get(k)!; };
  for (const c of calls) { const b = get(key(c.called_at)); b.dials++; if (CONVERSATION.includes(c.outcome)) b.conversations++; if (c.outcome === "booked") b.booked++; }
  for (const m of meetings) if (m.outcome === "attended") get(key(m.starts_at)).held++;
  return { grain, rows: [...map.values()].sort((a, b) => a.key.localeCompare(b.key)) };
}

/** Best time to call: Pacific weekday × hour (7am–8pm) → dials and conversation rate. */
export function heatmap(calls: SCall[]) {
  const hours = Array.from({ length: 14 }, (_, i) => 7 + i);
  const grid = Array.from({ length: 7 }, () => hours.map(() => ({ dials: 0, conv: 0 })));
  for (const c of calls) {
    const d = new Date(c.called_at);
    const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(d);
    const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.find((x) => x.type === "weekday")!.value);
    const h = Number(p.find((x) => x.type === "hour")!.value) - 7;
    if (wd < 0 || h < 0 || h >= hours.length) continue;
    grid[wd][h].dials++; if (CONVERSATION.includes(c.outcome)) grid[wd][h].conv++;
  }
  let best: { wd: number; h: number; rate: number } | null = null;
  grid.forEach((row, wd) => row.forEach((cell, h) => { const r = cell.dials >= 5 ? cell.conv / cell.dials : -1; if (r >= 0 && (!best || r > best.rate)) best = { wd, h: hours[h], rate: r }; }));
  return { hours, grid, best: best as { wd: number; h: number; rate: number } | null };
}

/** Each objection: how often, and how often the call still ended in a booking or callback. */
export function objectionImpact(calls: SCall[], meetings: SMeeting[]) {
  const m = new Map<string, { objection: string; calls: number; meetings: number; saved: number; lost: number }>();
  const get = (o: string) => { if (!m.has(o)) m.set(o, { objection: o, calls: 0, meetings: 0, saved: 0, lost: 0 }); return m.get(o)!; };
  for (const c of calls) if (c.objection) { const r = get(c.objection); r.calls++; if (c.outcome === "booked" || c.outcome === "callback") r.saved++; if (c.outcome === "not_interested") r.lost++; }
  for (const x of meetings) for (const o of x.objections || []) get(o).meetings++;
  return [...m.values()].map((r) => ({ ...r, total: r.calls + r.meetings, saveRate: pct(r.saved, r.calls) })).sort((a, b) => b.total - a.total);
}

/** Lead source performance over the calls in range. */
export function sourcePerf(leads: SLead[], calls: SCall[]) {
  const byLead = new Map(leads.map((l) => [l.id, l]));
  const m = new Map<string, { source: string; leads: number; dialed: Set<string>; dials: number; conversations: number; booked: number }>();
  const get = (s: string) => { if (!m.has(s)) m.set(s, { source: s, leads: 0, dialed: new Set(), dials: 0, conversations: 0, booked: 0 }); return m.get(s)!; };
  for (const l of leads) get(l.source || "other").leads++;
  for (const c of calls) {
    const l = c.lead_id ? byLead.get(c.lead_id) : null; const r = get(l?.source || "other");
    r.dials++; if (c.lead_id) r.dialed.add(c.lead_id); if (CONVERSATION.includes(c.outcome)) r.conversations++; if (c.outcome === "booked") r.booked++;
  }
  return [...m.values()].map((r) => ({ source: r.source, leads: r.leads, dialed: r.dialed.size, dials: r.dials, conversations: r.conversations, booked: r.booked, bookRate: pct(r.booked, r.dials) })).sort((a, b) => b.booked - a.booked || b.dials - a.dials);
}

export function meetingsByType(meetings: SMeeting[], wonStage: string) {
  const m = new Map<string, { kind: string; total: number; attended: number; no_show: number; rescheduled: number; cancelled: number; upcoming: number; won: number }>();
  for (const x of meetings) {
    const k = x.kind || "Meeting";
    if (!m.has(k)) m.set(k, { kind: k, total: 0, attended: 0, no_show: 0, rescheduled: 0, cancelled: 0, upcoming: 0, won: 0 });
    const r = m.get(k)!; r.total++;
    if (x.outcome === "attended") { r.attended++; if (x.next_stage === wonStage) r.won++; }
    else if (x.outcome === "no_show") r.no_show++; else if (x.outcome === "rescheduled") r.rescheduled++; else if (x.outcome === "cancelled") r.cancelled++; else r.upcoming++;
  }
  return [...m.values()].map((r) => ({ ...r, showRate: pct(r.attended, r.attended + r.no_show) })).sort((a, b) => b.total - a.total);
}

/** Pipeline stage stats: households in each stage, their value, average days in pipeline, and reach-through rate. */
export function stageStats(households: SHousehold[], stages: string[], now = Date.now()) {
  const pros = households.filter((h) => h.status === "prospect" || h.status === "client");
  const idx = (h: SHousehold) => (h.status === "client" ? stages.length - 1 : Math.max(0, stages.indexOf(h.stage || stages[0])));
  return stages.map((s, i) => {
    const here = pros.filter((h) => idx(h) === i && (h.status === "prospect" || i === stages.length - 1));
    const reached = pros.filter((h) => idx(h) >= i).length;
    const prevReached = i === 0 ? reached : pros.filter((h) => idx(h) >= i - 1).length;
    const ages = here.map((h) => (now - new Date(h.last_contact_at || h.created_at).getTime()) / DAY);
    return {
      stage: s, count: here.length, value: here.reduce((t, h) => t + (h.value_amount || 0), 0),
      avgDays: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
      stale: ages.filter((a) => a > 30).length,
      reachRate: i === 0 ? null : pct(reached, prevReached),
    };
  });
}

export function logCsv(rows: { at: string; rep: string; lead: string; outcome: string; objection: string; notes: string }[]) {
  const esc = (v: string) => `"${(v || "").replace(/"/g, '""')}"`;
  return [["When", "Salesman", "Lead", "Outcome", "Objection", "Notes"].map(esc).join(","), ...rows.map((r) => [r.at, r.rep, r.lead, r.outcome, r.objection, r.notes].map(esc).join(","))].join("\n");
}

// ── Statistics tabs (Dec 15 2026): Revenue, Close Rates, Losses, Scorecard, built like NewLight's Statistics. ──
export interface SHouseholdV extends SHousehold { name?: string }

/** Won = an attended meeting that moved the household into the last stage; its value counts on the meeting date. */
export function wonDeals(meetings: SMeeting[], households: SHouseholdV[], wonStage: string) {
  const byId = new Map(households.map((h) => [h.id, h]));
  return meetings.filter((m) => m.outcome === "attended" && m.next_stage === wonStage)
    .map((m) => ({ at: m.starts_at, rep_id: m.rep_id, household_id: m.household_id || null, name: byId.get(m.household_id || "")?.name || "—", value: byId.get(m.household_id || "")?.value_amount || 0 }));
}

export function revenueStats(households: SHouseholdV[], meetings: SMeeting[], wonStage: string, months = 6, now = new Date()) {
  const clients = households.filter((h) => h.status === "client");
  const prospects = households.filter((h) => h.status === "prospect");
  const won = wonDeals(meetings, households, wonStage);
  const key = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }).slice(0, 7);
  const monthsList = Array.from({ length: months }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 15); return key(d); });
  const byMonth = monthsList.map((m) => { const w = won.filter((x) => key(new Date(x.at)) === m); return { month: m, deals: w.length, value: w.reduce((t, x) => t + x.value, 0) }; });
  const total = clients.reduce((t, h) => t + (h.value_amount || 0), 0);
  return {
    clients: clients.length, clientValue: total, avgClient: clients.length ? Math.round(total / clients.length) : 0,
    pipelineValue: prospects.reduce((t, h) => t + (h.value_amount || 0), 0), prospects: prospects.length,
    former: households.filter((h) => h.status === "former").length,
    wonAllTime: won.length, wonValueAllTime: won.reduce((t, x) => t + x.value, 0), byMonth, recentWins: won.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8),
  };
}

/** Close rates by month: meetings held in the month, won, close rate; plus booked from calls. */
export function closeByMonth(calls: SCall[], meetings: SMeeting[], wonStage: string, months = 6, now = new Date()) {
  const key = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }).slice(0, 7);
  const list = Array.from({ length: months }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 15).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }).slice(0, 7));
  return list.map((m) => {
    const C = calls.filter((c) => key(c.called_at) === m); const M = meetings.filter((x) => key(x.starts_at) === m);
    const f = funnel(C, M, wonStage);
    return { month: m, booked: f.booked, held: f.held, won: f.won, closeRate: f.closeRate, showRate: f.showRate };
  });
}

/** Where deals are lost: not-interested calls, no-shows, former clients, dead numbers. */
export function lossStats(calls: SCall[], meetings: SMeeting[], households: SHouseholdV[]) {
  const ni = calls.filter((c) => c.outcome === "not_interested");
  const reasons = new Map<string, number>();
  for (const c of ni) reasons.set(c.objection || "No reason logged", (reasons.get(c.objection || "No reason logged") || 0) + 1);
  const noShows = meetings.filter((m) => m.outcome === "no_show");
  const byType = new Map<string, number>(); for (const m of noShows) byType.set(m.kind, (byType.get(m.kind) || 0) + 1);
  return {
    notInterested: ni.length, reasons: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    noShows: noShows.length, noShowByType: [...byType.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
    cancelled: meetings.filter((m) => m.outcome === "cancelled").length,
    deadNumbers: calls.filter((c) => c.outcome === "wrong_number" || c.outcome === "do_not_call").length,
    formerClients: households.filter((h) => h.status === "former").length,
  };
}

/** Coaching notes for the scorecard, from each salesman's numbers vs the team. */
export function coachNotes(r: ReturnType<typeof funnel>, team: ReturnType<typeof funnel>): string[] {
  const out: string[] = [];
  if (r.dials < 20) out.push("Low activity: not enough dials to judge yet.");
  if (r.connectRate != null && team.connectRate != null && r.connectRate < team.connectRate - 5) out.push("Reaches fewer people than the team: try the best call times on Statistics → Cold Outreach.");
  if (r.bookRate != null && team.bookRate != null && r.bookRate < team.bookRate - 5) out.push("Talks but books less: practice the objection answers in the playbook.");
  if (r.showRate != null && r.showRate < 70) out.push("Under 70% show rate: confirm the day before and send the reminder text.");
  if (r.closeRate != null && team.closeRate != null && r.closeRate < team.closeRate - 10) out.push("Holds meetings but closes less: review the meeting agenda and ask for the decision.");
  if (!out.length && r.booked > 0) out.push("On or above team pace. Keep it up.");
  return out;
}
