// Firm admin insights (Dec 14 2026): plain-language findings from the firm's own data. Pure; tested in
// src/test/firmInsights.test.ts. Each insight says what's happening, why it matters and what to do.

export interface InsightInput {
  now?: Date;
  calls: { rep_id: string | null; outcome: string; called_at: string; objection?: string | null }[];
  meetings: { starts_at: string; outcome: string | null; objections?: string[] }[];
  households: { status: string; stage: string | null; value_amount: number | null; last_contact_at: string | null; created_at: string }[];
  poolNew: number;
  alerts: number;
  stages: string[];
}
export interface Insight { key: string; tone: "good" | "warn" | "bad" | "info"; title: string; body: string; action: string; to: string }

const DAY = 86400000;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function firmInsights(x: InputLike): Insight[] {
  const now = x.now || new Date();
  const out: Insight[] = [];
  const within = (iso: string, days: number) => now.getTime() - new Date(iso).getTime() <= days * DAY;
  const thisWeek = x.calls.filter((c) => within(c.called_at, 7));
  const lastWeek = x.calls.filter((c) => !within(c.called_at, 7) && within(c.called_at, 14));
  const booked = (l: typeof x.calls) => l.filter((c) => c.outcome === "booked").length;

  // Activity trend
  if (thisWeek.length || lastWeek.length) {
    const d = thisWeek.length - lastWeek.length;
    if (lastWeek.length && d / lastWeek.length <= -0.25) out.push({ key: "dials-down", tone: "warn", title: `Dials down ${Math.abs(pct(d, lastWeek.length))}% this week`, body: `${thisWeek.length} dials vs ${lastWeek.length} last week.`, action: "Check rep activity", to: "/firm/scoreboard" });
    else if (lastWeek.length && d / lastWeek.length >= 0.25) out.push({ key: "dials-up", tone: "good", title: `Dials up ${pct(d, lastWeek.length)}% this week`, body: `${thisWeek.length} dials vs ${lastWeek.length} last week.`, action: "See scoreboard", to: "/firm/scoreboard" });
  } else {
    out.push({ key: "no-dials", tone: "info", title: "No calls logged yet", body: "Once salesmen start dialing, activity and conversion trends show here.", action: "Set up Lead Organization", to: "/firm/lead-organization" });
  }

  // Booking rate
  const talks = thisWeek.filter((c) => ["talked", "callback", "booked", "not_interested"].includes(c.outcome)).length;
  if (talks >= 10 && pct(booked(thisWeek), talks) < 10) out.push({ key: "book-rate", tone: "warn", title: `Only ${pct(booked(thisWeek), talks)}% of conversations book a meeting`, body: "Below a healthy 10–20% range for warm outreach.", action: "Review talk tracks", to: "/firm/templates" });

  // Show rate
  const resolved = x.meetings.filter((m) => within(m.starts_at, 30) && (m.outcome === "attended" || m.outcome === "no_show"));
  const held = resolved.filter((m) => m.outcome === "attended").length;
  if (resolved.length >= 5 && pct(held, resolved.length) < 70) out.push({ key: "show-rate", tone: "bad", title: `Show rate is ${pct(held, resolved.length)}% (30 days)`, body: `${resolved.length - held} no-shows. Same-day reminders and confirming the day before usually help.`, action: "See meetings", to: "/firm/meetings" });

  // Outcomes not logged
  const unlogged = x.meetings.filter((m) => !m.outcome && new Date(m.starts_at).getTime() < now.getTime()).length;
  if (unlogged) out.push({ key: "unlogged", tone: "warn", title: `${unlogged} meeting${unlogged > 1 ? "s" : ""} need an outcome`, body: "Pipeline and close rates are off until these are logged.", action: "Log outcomes", to: "/firm/meetings" });

  // Top objection
  const objs = new Map<string, number>();
  x.calls.filter((c) => within(c.called_at, 30) && c.objection).forEach((c) => objs.set(c.objection!, (objs.get(c.objection!) || 0) + 1));
  x.meetings.filter((m) => within(m.starts_at, 30)).forEach((m) => (m.objections || []).forEach((o) => objs.set(o, (objs.get(o) || 0) + 1)));
  const top = [...objs.entries()].sort((a, b) => b[1] - a[1])[0];
  const totalObj = [...objs.values()].reduce((a, b) => a + b, 0);
  if (top && totalObj >= 5) out.push({ key: "objection", tone: "info", title: `"${top[0]}" is ${pct(top[1], totalObj)}% of objections`, body: "The most common pushback in the last 30 days.", action: "Sharpen that script", to: "/firm/templates" });

  // Pipeline stuck
  const stale = x.households.filter((h) => h.status === "prospect" && (!h.last_contact_at || !within(h.last_contact_at, 21))).length;
  if (stale) out.push({ key: "stale", tone: "warn", title: `${stale} prospect${stale > 1 ? "s" : ""} untouched for 3+ weeks`, body: "Deals cool off fast without a next step.", action: "Open pipeline", to: "/firm/pipeline" });

  // Client health
  if (x.alerts) out.push({ key: "alerts", tone: x.alerts > 10 ? "warn" : "info", title: `${x.alerts} client${x.alerts > 1 ? "s" : ""} need attention`, body: "Reviews due, quiet clients, milestones and renewals.", action: "Open monitoring", to: "/firm/monitoring" });

  // Lead supply
  if (x.poolNew < 50) out.push({ key: "pool-low", tone: x.poolNew < 10 ? "bad" : "warn", title: `Only ${x.poolNew} fresh leads in the pool`, body: "Salesmen run out within days at normal pace.", action: "Widen territories", to: "/firm/lead-organization" });

  // Wins
  const won = x.households.filter((h) => h.status === "client" && within(h.created_at, 30)).length;
  if (won) out.push({ key: "wins", tone: "good", title: `${won} new client${won > 1 ? "s" : ""} in 30 days`, body: "Ask each for a review (if compliance allows) and a referral at 90 days.", action: "See clients", to: "/firm/clients" });

  const order = { bad: 0, warn: 1, info: 2, good: 3 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
type InputLike = InsightInput;
