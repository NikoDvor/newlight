/**
 * Weekly client review (Dec 23 2026, Niko): a 10-section report for every live sub-account, any firm type, built from
 * live data before each weekly check-in so Jordan can walk the client through it. Shown in AI Growth Advisor → Reports
 * ("This week's reviews"). The period follows the client's recurring weekly check-in (bdr_calendar_events with
 * client_id + meeting_kind 'service'): from the check-in before to the next one, so moving the meeting moves the report.
 * No check-in set → last Monday–Sunday.
 *
 *  1 Week at a glance · 2 What NewLight did · 3 What NewLight brought · 4 Their own prospecting · 5 Meetings
 *  6 Pipeline & wins · 7 Clients & service · 8 Compliance · 9 Team & account health · 10 Next week's agenda
 *
 * "What NewLight brought" uses src/lib/contribution.ts only (strict rules). Signal leads (source "signal") and the
 * firm's own cold calls are THEIR prospecting, never NewLight-brought. reviewPeriod / buildReview / reviewDoc are pure
 * (tested in src/test/weeklyReview.test.ts); loadReview fetches.
 */
import { whiteLabel } from "@/lib/firmBrand";
import { supabase } from "@/integrations/supabase/client";
import { moduleTitle } from "@/lib/serviceOps";
import { firmWords } from "@/lib/firmWorkspace";
import { contribution, forClient, loadContribution, type Contribution } from "@/lib/contribution";
import { NO_CONNECT } from "@/lib/bdrOutcomes";
import { diedAtStage } from "@/lib/deadStage";
import { DAY_NAMES } from "@/lib/recruiterSettings";

const db = supabase as any;
const DAY = 86400_000;

/* ---------------- period ---------------- */
export interface ReviewPeriod { start: string; end: string; label: string; checkinAt: string | null }
const fmt = (iso: string, tz?: string | null) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: tz || undefined });

/** The review window ending at the next weekly check-in (or the one happening today). */
export function reviewPeriod(checkins: { starts_at: string; attendance?: string | null }[], now = new Date(), tz?: string | null): ReviewPeriod {
  const live = checkins.filter((c) => !["cancelled", "rescheduled"].includes(c.attendance || "")).map((c) => c.starts_at).sort();
  const cut = now.getTime() - 12 * 3600_000; // the meeting still counts as "this week's" on its own day
  const next = live.find((s) => new Date(s).getTime() >= cut);
  if (next) {
    const prev = [...live].reverse().find((s) => s < next && new Date(next).getTime() - new Date(s).getTime() <= 14 * DAY);
    const start = prev || new Date(new Date(next).getTime() - 7 * DAY).toISOString();
    return { start, end: next, label: `${fmt(start, tz)} – ${fmt(next, tz)} · check-in ${new Date(next).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: tz || undefined })}`, checkinAt: next };
  }
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  const monday = new Date(d.getTime() - ((d.getDay() + 6) % 7) * DAY);
  const start = new Date(monday.getTime() - 7 * DAY).toISOString(), end = monday.toISOString();
  return { start, end, label: `${fmt(start, tz)} – ${fmt(new Date(monday.getTime() - DAY).toISOString(), tz)} · no weekly check-in set`, checkinAt: null };
}

/* ---------------- input ---------------- */
/** Recruiter wins this period, split into hiring firms won and candidates placed, plus open stages per list. */
export function recruiterWins(leads: { pipeline_stage: string | null; signal_lane?: string | null; updated_at?: string | null; created_at: string; dead_at?: string | null }[], inP: (iso: string | null | undefined) => boolean) {
  const byStage = { firm: { cold: 0, warm: 0, hot: 0 }, candidate: { cold: 0, warm: 0, hot: 0 } };
  let firms = 0, placed = 0;
  for (const l of leads) {
    const side = l.signal_lane === "candidate" ? "candidate" : "firm";
    const st = l.pipeline_stage || "cold";
    if (st === "won") { if (inP(l.updated_at || l.created_at)) { if (side === "candidate") placed++; else firms++; } continue; }
    if (!l.dead_at && (st === "cold" || st === "warm" || st === "hot")) byStage[side][st]++;
  }
  return { firms, placed, byStage };
}

export interface ReviewInput {
  clientName: string; firmType: string | null; period: ReviewPeriod; now?: Date;
  work: { module: string; title: string; done_at: string | null; status: string; due_on?: string | null }[];
  brought: Contribution | null; broughtPrev?: Contribution | null;
  leads: { created_at: string; lead_source: string | null; source_type: string | null; pipeline_stage: string | null; status: string | null; signal_lane?: string | null; updated_at?: string | null; dead_at?: string | null; dead_stage?: string | null; dead_reason?: string | null; callback_at?: string | null }[];
  dials: { dialed_at: string }[];
  outcomes: { outcome: string; logged_at: string }[];
  meetings: { starts_at: string; meeting_kind: string | null; attendance: string | null; source?: string | null }[];
  deals: { paid_signed_at: string | null; pay_sign_status: string | null; close_date: string | null; initial_fee: number | null; recurring_fee: number | null; lost_at: string | null; status: string | null }[];
  households: { kind: string | null; created_at: string; status: string | null }[];
  holdings: { kind: string | null; opened_at: string | null; renewal_at: string | null; premium_amount: number | null; value_amount: number | null; status: string | null }[];
  scans: { verdict: string; created_at: string }[];
  approvals: { status: string | null; submitted_at: string | null; approved_at: string | null; compliance_verdict: string | null }[];
  team: { status: string | null; sells: boolean | null }[];
  daysOff: { day: string }[];
  tasks: { title: string; due_date: string | null; status: string | null }[];
  dialingDays?: number[] | null;
}

export interface ReviewStat { label: string; value: number | string; prev?: number | null }
export interface ReviewSection { n: number; key: string; title: string; stats: ReviewStat[]; lines: string[] }
export interface Review { title: string; period: ReviewPeriod; sections: ReviewSection[]; empty: boolean }

/* ---------------- build ---------------- */
const isSignal = (l: { lead_source: string | null; source_type: string | null }) => /^signal/i.test(String(l.lead_source || l.source_type || ""));
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function buildReview(i: ReviewInput): Review {
  const now = i.now || new Date();
  const s = i.period.start, e = i.period.end;
  const len = new Date(e).getTime() - new Date(s).getTime();
  const ps = new Date(new Date(s).getTime() - len).toISOString();
  const inP = (iso: string | null | undefined, a = s, b = e) => !!iso && iso >= a && iso < b;
  const words = firmWords(i.firmType);
  const recruiter = i.firmType === "recruiter";
  const won = (words.won || words.clients).toLowerCase();

  // 2 · What NewLight did
  const done = i.work.filter((w) => w.status === "done" && inP(w.done_at));
  const donePrev = i.work.filter((w) => w.status === "done" && inP(w.done_at, ps, s)).length;
  const byMod = new Map<string, number>(); done.forEach((w) => byMod.set(moduleTitle(w.module as any), (byMod.get(moduleTitle(w.module as any)) || 0) + 1));
  const s2: ReviewSection = { n: 2, key: "did", title: "What NewLight did", stats: [{ label: "Work finished", value: done.length, prev: donePrev }, ...[...byMod.entries()].map(([m, c]) => ({ label: m, value: c }))],
    lines: done.slice(0, 12).map((w) => `${w.title} (${moduleTitle(w.module as any)})`) };

  // 3 · What NewLight brought (contribution.ts rules only)
  const b = i.brought;
  const s3: ReviewSection = { n: 3, key: "brought", title: "What NewLight brought",
    stats: b ? [{ label: "Website visitors", value: b.visitors, prev: i.broughtPrev?.visitors ?? null }, { label: "Leads from NewLight channels", value: b.leads.ours, prev: i.broughtPrev?.leads.ours ?? null }, { label: "Meetings from NewLight channels", value: b.meetings.ours }, { label: `${words.wonOne || words.client}s won from NewLight channels`, value: b.won.ours }, { label: "Confirmed revenue", value: money(b.revenue) }] : [],
    lines: b ? b.channels.filter((c) => c.leads || c.meetings || c.won).slice(0, 6).map((c) => `${c.channel}: ${plural(c.leads, "lead")}, ${plural(c.meetings, "meeting")}, ${c.won} won`) : ["Tracking isn't set up yet for this account."] };
  if (b && b.leads.all) s3.lines.push(`NewLight channels were ${Math.round((b.leads.pct || 0) * 100)}% of all ${b.leads.all} new leads.`);

  // 4 · Their own prospecting (dialer, signal leads, their own lists)
  const dials = i.dials.filter((d) => inP(d.dialed_at)).length, dialsPrev = i.dials.filter((d) => inP(d.dialed_at, ps, s)).length;
  const outs = i.outcomes.filter((o) => inP(o.logged_at));
  const connects = outs.filter((o) => !NO_CONNECT.has(o.outcome)).length;
  const newLeads = i.leads.filter((l) => inP(l.created_at));
  const signal = newLeads.filter(isSignal).length;
  const ob = new Map<string, number>(); outs.forEach((o) => ob.set(o.outcome, (ob.get(o.outcome) || 0) + 1));
  const s4: ReviewSection = { n: 4, key: "prospecting", title: "Their own prospecting",
    stats: [{ label: "Dials", value: dials, prev: dialsPrev }, { label: "Conversations", value: connects }, { label: "Connect rate", value: outs.length ? `${Math.round((connects / outs.length) * 100)}%` : "—" },
      ...(recruiter || signal ? [{ label: "Signal leads loaded", value: signal }] : []), { label: "New leads added", value: newLeads.length }],
    lines: [...ob.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}: ${v}`) };

  // 5 · Meetings
  const mtg = i.meetings.filter((m) => m.meeting_kind && m.source !== "dialer" && m.meeting_kind !== "service" && inP(m.starts_at));
  const att = (a: string) => mtg.filter((m) => (m.attendance || "pending") === a).length;
  const s5: ReviewSection = { n: 5, key: "meetings", title: "Meetings",
    stats: [{ label: "Held / scheduled", value: mtg.filter((m) => !["cancelled", "rescheduled"].includes(m.attendance || "")).length }, { label: "Attended", value: att("attended") }, { label: "No-shows", value: att("no_show") }, { label: "Cancelled", value: att("cancelled") }],
    lines: [] };
  const kinds = new Map<string, number>(); mtg.forEach((m) => kinds.set(m.meeting_kind!, (kinds.get(m.meeting_kind!) || 0) + 1));
  s5.lines = [...kinds.entries()].map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1).replace(/_/g, " ")}: ${v}`);

  // 6 · Pipeline & wins
  const stage = (st: string) => i.leads.filter((l) => !l.dead_at && (l.pipeline_stage || "cold") === st).length;
  const wins = i.deals.filter((d) => inP(d.paid_signed_at) || (d.pay_sign_status === "no_charge" && inP(d.close_date)));
  const winValue = wins.reduce((n, d) => n + (Number(d.initial_fee) || 0), 0);
  const died = i.leads.filter((l) => inP(l.dead_at));
  const diedBy = { cold: 0, warm: 0, hot: 0 }; died.forEach((l) => diedBy[diedAtStage(l)]++);
  // Dec 30 2026 (Niko): recruiters count hiring firms won and candidates placed separately (recruiterLists.ts).
  const rec = recruiterWins(i.leads, inP);
  const s6: ReviewSection = { n: 6, key: "pipeline", title: "Pipeline & wins",
    stats: recruiter
      ? [{ label: "Cold", value: stage("cold") }, { label: "Warm", value: stage("warm") }, { label: "Hot", value: stage("hot") }, { label: "Hiring firms won", value: rec.firms }, { label: "Candidates placed", value: rec.placed }, { label: "Went dead", value: died.length }]
      : [{ label: "Cold", value: stage("cold") }, { label: "Warm", value: stage("warm") }, { label: "Hot", value: stage("hot") }, { label: `New ${won} won`, value: wins.length }, { label: "Won value (first payment)", value: money(winValue) }, { label: "Went dead", value: died.length }],
    lines: [
      ...(died.length ? [`Dead this week by stage: ${diedBy.cold} at Cold, ${diedBy.warm} at Warm, ${diedBy.hot} at Hot.`, ...topReasons(died)] : []),
      ...(recruiter ? [`Hiring firms: ${rec.byStage.firm.cold} Cold, ${rec.byStage.firm.warm} Warm, ${rec.byStage.firm.hot} Hot. Candidates: ${rec.byStage.candidate.cold} Cold, ${rec.byStage.candidate.warm} Warm, ${rec.byStage.candidate.hot} Hot.`] : []),
    ] };

  // Statistics (Dec 31 2026, Niko: "statistics should be in the weekly report") — this week vs the week before.
  const inPrev = (iso: string | null | undefined) => inP(iso, ps, s);
  const mtgIn = (f: (iso: string) => boolean) => i.meetings.filter((m) => m.meeting_kind && m.meeting_kind !== "service" && (m.source || "") !== "dialer" && f(m.starts_at) && m.starts_at < nowIsoStat);
  const nowIsoStat = now.toISOString();
  const statOf = (f: (iso: string | null | undefined) => boolean) => {
    const ms = mtgIn((x) => f(x));
    const held = ms.filter((m) => m.attendance === "attended").length, ns = ms.filter((m) => m.attendance === "no_show").length;
    const resched = ms.filter((m) => m.attendance === "rescheduled").length;
    const wonN = recruiter ? (() => { const r = recruiterWins(i.leads, f); return r.firms + r.placed; })() : i.deals.filter((d) => f(d.paid_signed_at) || (d.pay_sign_status === "no_charge" && f(d.close_date))).length;
    const dead = i.leads.filter((l) => f(l.dead_at)).length;
    return {
      dials: i.dials.filter((d) => f(d.dialed_at)).length, outcomes: i.outcomes.filter((o) => f(o.logged_at)).length,
      held, ns, resched, show: held + ns ? Math.round((held / (held + ns)) * 100) : null,
      reschedRate: ms.length ? Math.round((resched / ms.length) * 100) : null,
      won: wonN, dead, winRate: wonN + dead ? Math.round((wonN / (wonN + dead)) * 100) : null,
    };
  };
  const cur = statOf((x) => inP(x)), was = statOf(inPrev);
  const pctTxt = (v: number | null) => (v == null ? "—" : `${v}%`);
  const sStats: ReviewSection = { n: 0, key: "stats", title: "Statistics",
    stats: [
      { label: "Dials", value: cur.dials, prev: was.dials },
      { label: "Call outcomes logged", value: cur.outcomes, prev: was.outcomes },
      { label: "Meetings held", value: cur.held, prev: was.held },
      { label: "No-shows", value: cur.ns, prev: was.ns },
      { label: "Show-up rate", value: pctTxt(cur.show), prev: was.show },
      { label: "Reschedule rate", value: pctTxt(cur.reschedRate), prev: was.reschedRate },
      { label: recruiter ? "Won (firms + placements)" : "Won", value: cur.won, prev: was.won },
      { label: "Lost", value: cur.dead, prev: was.dead },
      { label: "Win rate (won ÷ won + lost)", value: pctTxt(cur.winRate), prev: was.winRate },
    ],
    lines: ["\"Before\" is the week before. Trends by day, week, month, quarter, year or any dates are in Statistics."] };

  // 7 · Clients & service
  const newPeople = i.households.filter((h) => inP(h.created_at));
  const placements = i.holdings.filter((h) => h.kind === "placement");
  const started = placements.filter((p) => inP(p.opened_at));
  const in30 = new Date(now.getTime() + 30 * DAY).toISOString(), nowIso = now.toISOString();
  const guaranteeSoon = placements.filter((p) => p.renewal_at && p.renewal_at >= nowIso && p.renewal_at < in30);
  const renewSoon = i.holdings.filter((h) => h.kind !== "placement" && h.renewal_at && h.renewal_at >= nowIso && h.renewal_at < in30);
  const s7: ReviewSection = { n: 7, key: "clients", title: recruiter ? "Candidates, hiring firms & placements" : `${words.clients} & service`,
    stats: recruiter
      ? [{ label: "New candidates", value: newPeople.filter((h) => h.kind === "individual").length }, { label: "New hiring firms", value: newPeople.filter((h) => h.kind === "business").length }, { label: "Placements started", value: started.length }, { label: "Placement fees", value: money(started.reduce((n, p) => n + (Number(p.premium_amount) || 0), 0)) }, { label: "Guarantees ending in 30 days", value: guaranteeSoon.length }]
      : [{ label: `New ${words.clients.toLowerCase()}`, value: newPeople.length }, { label: `${words.holdings} renewing in 30 days`, value: renewSoon.length }, { label: `Total ${words.clients.toLowerCase()}`, value: i.households.length }],
    lines: recruiter && guaranteeSoon.length ? [`Check in with ${plural(guaranteeSoon.length, "placed candidate")} before the guarantee ends.`] : [] };

  // 8 · Compliance
  const sc = i.scans.filter((x) => inP(x.created_at));
  const waiting = i.approvals.filter((a) => a.status && /pending|submitted|review/i.test(a.status));
  const approved = i.approvals.filter((a) => inP(a.approved_at));
  const s8: ReviewSection = { n: 8, key: "compliance", title: "Compliance",
    stats: [{ label: "Content checked", value: sc.length }, { label: "Blocked", value: sc.filter((x) => x.verdict === "blocked").length }, { label: "Needs changes", value: sc.filter((x) => /warn|review|changes/i.test(x.verdict)).length }, { label: "Approved this week", value: approved.length }, { label: "Waiting on approval", value: waiting.length }],
    lines: waiting.length ? [`${plural(waiting.length, "item")} waiting on the firm's approval.`] : [] };

  // 9 · Team & account health
  const active = i.team.filter((t) => (t.status || "active") === "active");
  const off = i.daysOff.filter((d) => d.day >= s.slice(0, 10) && d.day < e.slice(0, 10)).length;
  const overdue = i.tasks.filter((t) => t.status !== "completed" && t.status !== "done" && t.due_date && t.due_date < nowIso.slice(0, 10));
  const lateWork = i.work.filter((w) => w.status !== "done" && w.due_on && w.due_on < nowIso.slice(0, 10));
  const s9: ReviewSection = { n: 9, key: "health", title: "Team & account health",
    stats: [{ label: "Active team", value: active.length }, { label: "Selling", value: active.filter((t) => t.sells).length }, { label: "Days off", value: off }, { label: "Overdue tasks", value: overdue.length }, { label: "NewLight work overdue", value: lateWork.length }],
    lines: [...overdue.slice(0, 5).map((t) => `Overdue: ${t.title}`), ...lateWork.slice(0, 3).map((w) => `NewLight overdue: ${w.title}`)] };

  // 10 · Next week's agenda
  const nEnd = new Date(new Date(e).getTime() + 7 * DAY).toISOString();
  const upcoming = i.meetings.filter((m) => m.meeting_kind && m.meeting_kind !== "service" && m.source !== "dialer" && m.starts_at >= e && m.starts_at < nEnd && !["cancelled", "rescheduled"].includes(m.attendance || ""));
  const callbacks = i.leads.filter((l) => !l.dead_at && l.callback_at && l.callback_at >= e && l.callback_at < nEnd);
  const dueWork = i.work.filter((w) => w.status !== "done" && w.due_on && w.due_on >= e.slice(0, 10) && w.due_on < nEnd.slice(0, 10));
  const agenda: string[] = [];
  if (i.dialingDays && (recruiter || i.dialingDays.length)) agenda.push(`Confirm dialing days for next week (now: ${i.dialingDays.length ? i.dialingDays.map((d) => DAY_NAMES[d]).join(", ") : "none"}) — signal leads load only on these days.`);
  if (waiting.length) agenda.push(`Approve ${plural(waiting.length, "waiting item")}.`);
  if (s6.stats[2].value) agenda.push(`Plan next steps for ${plural(Number(s6.stats[2].value), "Hot lead")}.`);
  if (guaranteeSoon.length) agenda.push(`Guarantee check-ins: ${guaranteeSoon.length}.`);
  dueWork.slice(0, 5).forEach((w) => agenda.push(`NewLight: ${w.title}`));
  const s10: ReviewSection = { n: 10, key: "agenda", title: "Next week's agenda",
    stats: [{ label: "Meetings booked", value: upcoming.length }, { label: "Callbacks due", value: callbacks.length }, { label: "NewLight work due", value: dueWork.length }], lines: agenda };

  // 1 · Week at a glance
  const glance: string[] = [];
  if (done.length) glance.push(`NewLight finished ${plural(done.length, "piece")} of work.`);
  if (b?.leads.ours) glance.push(`${plural(b.leads.ours, "lead")} came from NewLight channels.`);
  if (dials) glance.push(`${plural(dials, "dial")}, ${plural(connects, "conversation")}${signal ? `, ${signal} signal leads loaded` : ""}.`);
  if (recruiter) { if (rec.firms) glance.push(`${rec.firms} hiring firm${rec.firms === 1 ? "" : "s"} won.`); if (rec.placed) glance.push(`${rec.placed} candidate${rec.placed === 1 ? "" : "s"} placed.`); }
  else if (wins.length) glance.push(`${wins.length} new ${won} won.`);
  if (started.length) glance.push(`${plural(started.length, "placement")} started.`);
  if (waiting.length) glance.push(`${plural(waiting.length, "item")} waiting on approval.`);
  const s1: ReviewSection = { n: 1, key: "glance", title: "Week at a glance",
    stats: [{ label: "Work finished", value: done.length, prev: donePrev }, { label: "Leads from NewLight", value: b?.leads.ours ?? "—" }, { label: "Dials", value: dials, prev: dialsPrev }, { label: "Meetings", value: s5.stats[0].value }, ...(recruiter ? [{ label: "Hiring firms won", value: rec.firms }, { label: "Candidates placed", value: rec.placed }] : [{ label: `New ${won} won`, value: wins.length }])],
    lines: glance.length ? glance : ["A quiet week — nothing logged in the app yet."] };

  const sections = [s1, s2, s3, s4, s5, s6, sStats, s7, s8, s9, s10].map((x, k) => ({ ...x, n: k + 1 }));
  const empty = !done.length && !dials && !mtg.length && !newLeads.length && !(b && (b.visitors || b.leads.all));
  return { title: `${i.clientName} · Weekly review`, period: i.period, sections, empty };
}

function topReasons(died: { dead_reason?: string | null }[]): string[] {
  const m = new Map<string, number>(); died.forEach((d) => { const r = d.dead_reason || "Lost"; m.set(r, (m.get(r) || 0) + 1); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([r, n]) => `${r}: ${n}`);
}

/* ---------------- load ---------------- */
export async function loadReview(o: { clientId: string; clientName: string; now?: Date }): Promise<Review> {
  const now = o.now || new Date();
  const back = new Date(now.getTime() - 35 * DAY).toISOString(), ahead = new Date(now.getTime() + 28 * DAY).toISOString();
  const [{ data: client }, { data: checkins }, { data: rec }] = await Promise.all([
    db.from("clients").select("firm_type, timezone").eq("id", o.clientId).maybeSingle(),
    db.from("bdr_calendar_events").select("starts_at, attendance").eq("client_id", o.clientId).eq("meeting_kind", "service").gte("starts_at", back).lt("starts_at", ahead).order("starts_at"),
    db.from("firm_recruiter_settings").select("dialing_days").eq("client_id", o.clientId).maybeSingle(),
  ]);
  const period = reviewPeriod(checkins || [], now, client?.timezone);
  const len = new Date(period.end).getTime() - new Date(period.start).getTime();
  const from = new Date(new Date(period.start).getTime() - len).toISOString(); // previous window too, for "vs before"
  const to = new Date(new Date(period.end).getTime() + 7 * DAY).toISOString();   // next week, for the agenda
  const id = o.clientId;
  const q = (p: Promise<any>) => p.then((r: any) => r.data || []).catch(() => []);
  const [work, leads, dials, outcomes, meetings, deals, households, holdings, scans, approvals, team, daysOff, tasks, contrib] = await Promise.all([
    q(db.from("svc_work_items").select("module, title, done_at, status, due_on").eq("client_id", id).or(`done_at.gte.${from},status.neq.done`).limit(2000)),
    q(db.from("firm_nl_bdr_leads").select("created_at, lead_source, source_type, pipeline_stage, status, signal_lane, updated_at, dead_at, dead_stage, dead_reason, callback_at").eq("client_id", id).is("released_at", null).limit(20000)),
    q(db.from("firm_nl_bdr_dial_log").select("dialed_at").eq("client_id", id).gte("dialed_at", from).lt("dialed_at", period.end).limit(20000)),
    q(db.from("firm_bdr_call_outcomes").select("outcome, logged_at").eq("client_id", id).gte("logged_at", from).lt("logged_at", period.end).limit(20000)),
    q(db.from("firm_bdr_calendar_events").select("starts_at, meeting_kind, attendance, source").eq("client_id", id).gte("starts_at", from).lt("starts_at", to).limit(5000)),
    q(db.from("firm_crm_deals").select("paid_signed_at, pay_sign_status, close_date, initial_fee, recurring_fee, lost_at, status").eq("client_id", id).limit(5000)),
    q(db.from("firm_households").select("kind, created_at, status").eq("client_id", id).limit(20000)),
    q(db.from("firm_holdings").select("kind, opened_at, renewal_at, premium_amount, value_amount, status").eq("client_id", id).limit(20000)),
    q(db.from("compliance_scan_log").select("verdict, created_at").eq("client_id", id).gte("created_at", period.start).lt("created_at", period.end).limit(5000)),
    q(db.from("firm_marketing_approvals").select("status, submitted_at, approved_at, compliance_verdict").eq("client_id", id).eq("archived", false).limit(5000)),
    q(db.from("firm_team_members").select("status, sells").eq("client_id", id)),
    q(db.from("firm_sales_rep_days_off").select("day").eq("client_id", id).gte("day", period.start.slice(0, 10)).lt("day", period.end.slice(0, 10))),
    q(db.from("firm_crm_tasks").select("title, due_date, status").eq("client_id", id).neq("status", "completed").limit(2000)),
    loadContribution([id], from).catch(() => null),
  ]);
  const brought = contrib ? contribution(forClient(contrib.input, id), period.start, period.end) : null;
  const broughtPrev = contrib ? contribution(forClient(contrib.input, id), from, period.start) : null;
  return buildReview({ clientName: o.clientName, firmType: client?.firm_type || null, period, now, work, brought, broughtPrev, leads, dials, outcomes, meetings, deals, households, holdings, scans, approvals, team, daysOff, tasks, dialingDays: rec?.dialing_days ?? null });
}

/* ---------------- the editable file ---------------- */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
/** Dec 26 2026 (white label): the file the client gets never names NewLight. */
export function reviewDoc(r: Review): string { return whiteLabel(reviewDocRaw(r)); }
function reviewDocRaw(r: Review): string {
  const head = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#111}h1{font-size:20pt}h2{font-size:14pt;margin-top:16pt}td{border:1px solid #ccc;padding:4pt 6pt}</style></head><body>`;
  const sec = (s: ReviewSection) => `<h2>${s.n}. ${esc(s.title)}</h2>${s.stats.length ? `<table style="border-collapse:collapse;width:100%;margin:6pt 0">${s.stats.map((x) => `<tr><td>${esc(x.label)}</td><td><b>${esc(String(x.value))}</b></td><td style="color:#666">${x.prev != null ? `before: ${x.prev}` : ""}</td></tr>`).join("")}</table>` : ""}${s.lines.length ? `<ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}`;
  return `${head}<h1>${esc(r.title)}</h1><p style="color:#555">${esc(r.period.label)}</p><p><i>Add a short note for the client here.</i></p>${r.sections.map(sec).join("")}<p style="color:#888;font-size:9pt;margin-top:24pt">Prepared by your marketing team.</p></body></html>`;
}
