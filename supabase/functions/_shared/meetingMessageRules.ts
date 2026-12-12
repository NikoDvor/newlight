// Rules and wording for the automated texts + emails a prospect gets about a NewLight sales meeting.
// Pure (no network, no database) so the app's tests can import it: src/test/meetingMessages.test.ts.
//
// One schedule per meeting: booked → 48h → 24h → 5h → 2h (first time the Zoom link is sent) → 15 min.
// A step exists only if the meeting was booked (or last moved) before that step's time.
// Texts are never sent between 11 PM and 4 AM in the prospect's local time: they wait until 4 AM, and are dropped
// if that is after the meeting or a later step would go out at the same moment.

export const HELP_PHONE = "(805) 836-3557";
export const HELP_EMAIL = "team@newlightgen.com";
export const SIGN = "– NewLight";
export const STOP_LINE = "Reply STOP to opt out.";

export type StepKey = "booked" | "h48" | "h24" | "h5" | "h2" | "m15";
export type OutcomeKind = "no_show" | "lost" | "thanks";

export const REMINDERS: Array<{ key: Exclude<StepKey, "booked">; minutes: number }> = [
  { key: "h48", minutes: 48 * 60 }, { key: "h24", minutes: 24 * 60 }, { key: "h5", minutes: 5 * 60 },
  { key: "h2", minutes: 2 * 60 }, { key: "m15", minutes: 15 },
];
/** The Zoom join link is given to the prospect only from this step on. */
export const LINK_STEPS: StepKey[] = ["h2", "m15"];
export const STEP_LABEL: Record<string, string> = {
  booked: "Confirmation", h48: "48 hours before", h24: "24 hours before", h5: "5 hours before", h2: "2 hours before (Zoom link)",
  m15: "15 minutes before", no_show: "No-show", lost: "Lost", thanks: "Thank you + next meeting", rep_15m: "Salesman 15-minute heads-up",
};

// ─── time zones ─────────────────────────────────────────────────────────────
const TZ: Record<string, string[]> = {
  "America/New_York": ["CT", "DE", "DC", "FL", "GA", "IN", "KY", "ME", "MD", "MA", "MI", "NH", "NJ", "NY", "NC", "OH", "PA", "RI", "SC", "VT", "VA", "WV"],
  "America/Chicago": ["AL", "AR", "IL", "IA", "KS", "LA", "MN", "MS", "MO", "NE", "ND", "OK", "SD", "TN", "TX", "WI"],
  "America/Denver": ["CO", "ID", "MT", "NM", "UT", "WY"],
  "America/Phoenix": ["AZ"],
  "America/Los_Angeles": ["CA", "NV", "OR", "WA"],
  "America/Anchorage": ["AK"],
  "Pacific/Honolulu": ["HI"],
};
const STATE_TZ: Record<string, string> = {};
for (const [tz, states] of Object.entries(TZ)) for (const s of states) STATE_TZ[s] = tz;

/** The prospect's time zone from their state (two-letter code); otherwise the meeting calendar's zone. */
export function tzFor(state: string | null | undefined, fallback?: string | null): string {
  return STATE_TZ[String(state || "").trim().toUpperCase()] || fallback || "America/Los_Angeles";
}

function localParts(ms: number, tz: string): { y: number; mo: number; d: number; h: number; mi: number } {
  const p: Record<string, number> = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(ms))) {
    if (x.type !== "literal") p[x.type] = Number(x.value);
  }
  return { y: p.year, mo: p.month, d: p.day, h: p.hour % 24, mi: p.minute };
}

export const QUIET_FROM = 23;
export const QUIET_TO = 4;
export function isQuiet(ms: number, tz: string): boolean {
  const { h } = localParts(ms, tz);
  return h >= QUIET_FROM || h < QUIET_TO;
}
/** When a text planned for `ms` may really go: the same moment, or 4 AM local if it falls in quiet hours. Null = never (after the meeting). */
export function quietAdjust(ms: number, tz: string, startMs: number): number | null {
  let at = ms;
  if (isQuiet(ms, tz)) {
    const { h, mi } = localParts(ms, tz);
    const wait = (h >= QUIET_FROM ? 24 - h + QUIET_TO : QUIET_TO - h) * 60 - mi;
    at = Math.floor(ms / 60000) * 60000 + wait * 60000;
  }
  return at < startMs ? at : null;
}

// ─── schedule ───────────────────────────────────────────────────────────────
export interface Planned { step: StepKey; emailAt: number | null; smsAt: number | null; lateMs: number }
const MIN = 60000;

/** Every message this meeting gets, with the moment the email and the text go out. `baseMs` = when it was booked or last moved. */
export function planSchedule(startMs: number, baseMs: number, tz: string): Planned[] {
  const out: Planned[] = [];
  if (baseMs < startMs) out.push({ step: "booked", emailAt: baseMs, smsAt: quietAdjust(baseMs, tz, startMs), lateMs: 15 * MIN });
  for (const r of REMINDERS) {
    const at = startMs - r.minutes * MIN;
    if (at <= baseMs) continue; // booked (or moved) too late for this step
    out.push({ step: r.key, emailAt: at, smsAt: quietAdjust(at, tz, startMs), lateMs: Math.max(10 * MIN, r.minutes * MIN * 0.1) });
  }
  // A step never goes out late into the next one, and a text pushed to 4 AM is dropped when a later text goes at the same time.
  for (let i = 0; i < out.length; i++) {
    const next = out[i + 1];
    const cur = out[i];
    const limit = next?.emailAt ?? startMs;
    if (cur.emailAt != null) cur.lateMs = Math.min(cur.lateMs, Math.max(MIN, limit - cur.emailAt));
    const laterSms = out.slice(i + 1).map((p) => p.smsAt).find((v) => v != null);
    if (cur.smsAt != null && laterSms != null && cur.smsAt >= laterSms) cur.smsAt = null;
  }
  return out;
}

/** What is due right now. A step missed by more than its tolerance is skipped, never sent late. */
export function dueSteps(plan: Planned[], nowMs: number): Array<{ step: StepKey; email: boolean; sms: boolean }> {
  const due = (at: number | null, late: number) => at != null && nowMs >= at && nowMs < at + late;
  return plan.map((p) => ({ step: p.step, email: due(p.emailAt, p.lateMs), sms: due(p.smsAt, p.lateMs) })).filter((d) => d.email || d.sms);
}

// ─── wording ────────────────────────────────────────────────────────────────
export function firstName(name: string | null | undefined): string {
  return String(name || "").trim().split(/\s+/)[0] || "there";
}
export function e164(phone: string | null | undefined): string | null {
  const d = String(phone || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return d.length === 10 && !/^[01]/.test(d) ? `+1${d}` : null;
}
export function fmtTime(ms: number, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" }).format(new Date(ms));
}
export function fmtDate(ms: number, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(new Date(ms));
}
/** "today", "tomorrow" or "Tue, Dec 15" — relative to when the message is sent, in the prospect's time zone. */
export function dayLabel(startMs: number, nowMs: number, tz: string): string {
  const a = localParts(startMs, tz), b = localParts(nowMs, tz);
  const days = Math.round((Date.UTC(a.y, a.mo - 1, a.d) - Date.UTC(b.y, b.mo - 1, b.d)) / 86400000);
  return days === 0 ? "today" : days === 1 ? "tomorrow" : fmtDate(startMs, tz);
}
const on = (day: string) => (day === "today" || day === "tomorrow" ? day : `on ${day}`);

export interface Vars {
  first: string; rep: string; startMs: number; nowMs: number; tz: string;
  zoom?: string | null; rebook?: string | null; moved?: boolean;
  /** For "thanks": the next meeting. */
  nextStartMs?: number | null;
}
const withRep = (rep: string) => (rep ? `with ${rep}` : "with NewLight");

/** The text for one step of the schedule (signed, without the STOP line). */
export function stepText(step: StepKey, v: Vars): string {
  const day = dayLabel(v.startMs, v.nowMs, v.tz), time = fmtTime(v.startMs, v.tz), who = withRep(v.rep);
  const join = v.zoom ? ` Join on Zoom: ${v.zoom}` : "";
  switch (step) {
    case "booked": return v.moved
      ? `Hi ${v.first}, your NewLight meeting ${who} has moved to ${day} at ${time}. Your Zoom link comes 2 hours before. ${SIGN}`
      : `Hi ${v.first}, you're booked ${who} ${on(day)} at ${time}. Your Zoom link comes 2 hours before. ${SIGN}`;
    case "h48": return `Hi ${v.first}, a quick reminder: your meeting ${who} is ${on(day)} at ${time}. Looking forward to it. ${SIGN}`;
    case "h24": return `Hi ${v.first}, your meeting ${who} is ${on(day)} at ${time}.${v.rebook ? ` Need a different time? ${v.rebook}` : ""} ${SIGN}`;
    case "h5": return `Hi ${v.first}, your meeting ${who} is ${on(day)} at ${time}. Your Zoom link arrives 2 hours before. ${SIGN}`;
    case "h2": return `Hi ${v.first}, your meeting ${who} is ${on(day)} at ${time}.${join} ${SIGN}`;
    case "m15": return `Starting soon: your meeting ${who} begins at ${time}.${join} ${SIGN}`;
  }
}

/** The text sent when the salesman logs an outcome. */
export function outcomeText(kind: OutcomeKind, v: Vars): string {
  const rep = v.rep || "our team";
  if (kind === "no_show") return `Hi ${v.first}, sorry we missed you today. Pick a new time that works: ${v.rebook || ""}. Or reach us at ${HELP_PHONE} or ${HELP_EMAIL}. ${SIGN}`.replace(": . Or reach", ". Reach");
  if (kind === "lost") return `Hi ${v.first}, thanks for taking the time to meet with ${rep}. Totally understand if now isn't the right time. If anything changes or you have questions, we're here: ${HELP_PHONE} or ${HELP_EMAIL}. Wishing you a strong year. ${SIGN}`;
  const next = v.nextStartMs ?? v.startMs;
  return `Thanks for your time today, ${v.first}! Hope it was helpful. Your next meeting with ${rep} is ${dayLabel(next, v.nowMs, v.tz)} at ${fmtTime(next, v.tz)}. Questions? ${HELP_PHONE} or ${HELP_EMAIL}. ${SIGN}`;
}

/** The first text a number ever gets from us carries the opt-out line. */
export function withStop(body: string, firstTextToNumber: boolean): string {
  return firstTextToNumber && !/reply\s+stop/i.test(body) ? `${body} ${STOP_LINE}` : body;
}

export interface EmailCopy { subject: string; heading: string; lines: string[]; button?: { label: string; url: string } }
export function stepEmail(step: StepKey, v: Vars): EmailCopy {
  const day = dayLabel(v.startMs, v.nowMs, v.tz), time = fmtTime(v.startMs, v.tz), who = withRep(v.rep);
  const when = `${fmtDate(v.startMs, v.tz)} at ${time}`;
  const linkLater = "Your Zoom link will arrive by text and email 2 hours before the meeting.";
  const join = v.zoom ? { label: "Join Zoom meeting", url: v.zoom } : undefined;
  switch (step) {
    case "booked": return v.moved
      ? { subject: "Your NewLight meeting has moved", heading: "Your meeting has moved", lines: [`Your meeting ${who} is now ${when}.`, linkLater, "A calendar file is attached so it lands in your calendar."] }
      : { subject: `You're booked: ${when}`, heading: "Your meeting is confirmed", lines: [`You're booked ${who} for ${when}.`, linkLater, "A calendar file is attached so it lands in your calendar."] };
    case "h48": return { subject: `Reminder: your NewLight meeting ${on(day)} at ${time}`, heading: "Your meeting is coming up", lines: [`A quick reminder that your meeting ${who} is ${when}.`, linkLater] };
    case "h24": return { subject: `Your NewLight meeting is ${day} at ${time}`, heading: `See you ${day}`, lines: [`Your meeting ${who} is ${when}.`, v.rebook ? "If the time no longer works, pick a new one with the button below." : linkLater],
      button: v.rebook ? { label: "Pick a different time", url: v.rebook } : undefined };
    case "h5": return { subject: `Your NewLight meeting is ${day} at ${time}`, heading: `Your meeting is ${day}`, lines: [`Your meeting ${who} is ${day} at ${time}.`, linkLater] };
    case "h2": return { subject: `Your Zoom link: meeting ${day} at ${time}`, heading: "Here is your Zoom link", lines: [`Your meeting ${who} is ${day} at ${time}.`, v.zoom ? "Use the button below to join when it's time." : "Your salesman will share the meeting link with you directly."], button: join };
    case "m15": return { subject: `Starting soon: your NewLight meeting at ${time}`, heading: "Starting in a few minutes", lines: [`Your meeting ${who} begins at ${time}.`], button: join };
  }
}
export function outcomeEmail(kind: OutcomeKind, v: Vars): EmailCopy {
  const rep = v.rep || "our team";
  if (kind === "no_show") return { subject: "Sorry we missed you: pick a new time", heading: "Sorry we missed you today", lines: ["No problem at all. Pick a new time that works for you and we'll be ready.", `Or reach us at ${HELP_PHONE} or ${HELP_EMAIL}.`], button: v.rebook ? { label: "Pick a new time", url: v.rebook } : undefined };
  if (kind === "lost") return { subject: "Thank you for your time", heading: "Thank you for your time", lines: [`Thanks for taking the time to meet with ${rep}. We completely understand if now isn't the right time.`, `If anything changes or you have questions, we're here: ${HELP_PHONE} or ${HELP_EMAIL}.`, "Wishing you a strong year."] };
  const next = v.nextStartMs ?? v.startMs;
  return { subject: "Thanks for your time today", heading: "Thanks for your time today", lines: ["We hope it was helpful.", `Your next meeting with ${rep} is ${fmtDate(next, v.tz)} at ${fmtTime(next, v.tz)}.`, `Questions? ${HELP_PHONE} or ${HELP_EMAIL}.`] };
}

/** Which message a logged outcome triggers (null = none). */
export function outcomeKind(o: { attendance?: string | null; result?: string | null; next_event_id?: string | null }, hasNextMeeting: boolean): OutcomeKind | null {
  if (o.result === "lost") return o.attendance === "no_show" ? null : "lost";
  // A no-show with a new time already picked gets the "meeting moved" notice instead.
  if (o.attendance === "no_show") return o.next_event_id ? null : "no_show";
  if (o.attendance === "attended" && hasNextMeeting) return "thanks";
  return null;
}

/** Text to the salesman 15 minutes before: the Zoom host link, or the join link when the host link is too long for a text. */
export function repAlertText(who: string, mins: number, startUrl: string | null | undefined, joinUrl: string | null | undefined): string {
  const link = startUrl && startUrl.length <= 320 ? ` Start Zoom: ${startUrl}` : joinUrl ? ` Zoom: ${joinUrl}` : startUrl ? ` Start Zoom: ${startUrl}` : "";
  return `NewLight: ${who} starts in ${mins} min.${link}`;
}
