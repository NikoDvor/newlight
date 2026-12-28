// Firm dialer compliance (Dec 14 2026). Pure; tested in src/test/firmDialRules.test.ts.
// Federal: calls 8am–9pm in the called person's local time; consumers must be scrubbed against the national
// registry (copy no older than 31 days) and the firm's own DNC list; no cold contact with Medicare beneficiaries.
// Stricter states: see supabase/functions/_shared/stateCallRules.ts (hours, Sunday/holiday bans, 3 per 24h everywhere).
// Not legal advice: firms' compliance teams can tighten these.

export const STATE_TZ: Record<string, string> = {
  AL: "America/Chicago", AK: "America/Anchorage", AZ: "America/Phoenix", AR: "America/Chicago", CA: "America/Los_Angeles",
  CO: "America/Denver", CT: "America/New_York", DE: "America/New_York", DC: "America/New_York", FL: "America/New_York",
  GA: "America/New_York", HI: "Pacific/Honolulu", ID: "America/Boise", IL: "America/Chicago", IN: "America/Indiana/Indianapolis",
  IA: "America/Chicago", KS: "America/Chicago", KY: "America/New_York", LA: "America/Chicago", ME: "America/New_York",
  MD: "America/New_York", MA: "America/New_York", MI: "America/Detroit", MN: "America/Chicago", MS: "America/Chicago",
  MO: "America/Chicago", MT: "America/Denver", NE: "America/Chicago", NV: "America/Los_Angeles", NH: "America/New_York",
  NJ: "America/New_York", NM: "America/Denver", NY: "America/New_York", NC: "America/New_York", ND: "America/Chicago",
  OH: "America/New_York", OK: "America/Chicago", OR: "America/Los_Angeles", PA: "America/New_York", RI: "America/New_York",
  SC: "America/New_York", SD: "America/Chicago", TN: "America/Chicago", TX: "America/Chicago", UT: "America/Denver",
  VT: "America/New_York", VA: "America/New_York", WA: "America/Los_Angeles", WV: "America/New_York", WI: "America/Chicago", WY: "America/Denver",
};
// Dec 28 2026: hours, Sunday/holiday bans and caps come from the one state table (stateCallRules.ts).
import { stateDayWindow, stateCap } from "../../supabase/functions/_shared/stateCallRules";
const clock = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h >= 12 ? "PM" : "AM"}`; };

export const normalizePhone = (p?: string | null) => {
  const d = (p || "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
};

/** Hour (0–23, with fraction) in the state's main time zone. */
export function localHour(state: string | null | undefined, now: Date): number | null {
  const tz = STATE_TZ[(state || "").toUpperCase()];
  if (!tz) return null;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value); const m = Number(parts.find((p) => p.type === "minute")?.value);
  return h + m / 60;
}

export interface DialCheckInput {
  phone?: string | null; state?: string | null; isBusiness: boolean; medicare: boolean; onFirmDnc: boolean;
  dncCheckedAt?: string | null; callsLast24h: number; consentSource?: string | null; now?: Date;
}
export interface DialCheck { ok: boolean; reasons: string[]; window: string }

export function canDial(x: DialCheckInput): DialCheck {
  const now = x.now || new Date();
  const st = (x.state || "").toUpperCase();
  const reasons: string[] = [];
  const tz = STATE_TZ[st];
  const ymd = tz ? new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now) : now.toISOString().slice(0, 10);
  const wd = tz ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now)) : now.getDay();
  const span = stateDayWindow(st, wd, ymd, now);
  const window = span ? `${clock(span[0])} – ${clock(span[1])} their time` : "no sales calls today in their state";
  if (normalizePhone(x.phone).length !== 10) reasons.push("No valid phone number");
  if (x.onFirmDnc) reasons.push("On your do-not-call list");
  if (x.medicare && !x.consentSource) reasons.push("Medicare: no cold calls without their request");
  if (!x.isBusiness && !x.consentSource) {
    const fresh = x.dncCheckedAt && (now.getTime() - new Date(x.dncCheckedAt + "T00:00:00Z").getTime()) / 86400000 <= 31;
    if (!fresh) reasons.push("Consumer number needs a Do Not Call registry check (within 31 days)");
  }
  const h = localHour(st, now);
  if (h == null) reasons.push("Unknown state: can't confirm their local time");
  else if (!span) reasons.push(`${st} allows no sales calls today (Sunday or holiday)`);
  else if (h * 60 < span[0] || h * 60 >= span[1]) reasons.push(`Outside calling hours (${window})`);
  if (x.callsLast24h >= stateCap(st)) reasons.push(`Limit of ${stateCap(st)} calls in 24 hours`);
  return { ok: reasons.length === 0, reasons, window };
}

export const OUTCOMES: { k: string; l: string; tone: string; status: string }[] = [
  { k: "talked", l: "Talked", tone: "sky", status: "working" },
  { k: "no_answer", l: "No answer", tone: "slate", status: "working" },
  { k: "voicemail", l: "Left voicemail", tone: "slate", status: "working" },
  { k: "callback", l: "Call back", tone: "amber", status: "callback" },
  { k: "booked", l: "Booked meeting", tone: "emerald", status: "booked" },
  { k: "not_interested", l: "Not interested", tone: "rose", status: "not_interested" },
  { k: "wrong_number", l: "Wrong number", tone: "rose", status: "dead" },
  { k: "do_not_call", l: "Do not call", tone: "rose", status: "dnc" },
];

export interface CallRow { rep_id: string | null; outcome: string; called_at: string; objection?: string | null }
export interface MeetingRow { rep_id: string | null; starts_at: string; outcome: string | null; next_stage?: string | null }

/** Scoreboard numbers for a period. Won = a meeting whose next stage is the pipeline's last stage. */
export function scoreboard(calls: CallRow[], meetings: MeetingRow[], wonStage: string, since: Date) {
  const c = calls.filter((x) => new Date(x.called_at) >= since);
  const m = meetings.filter((x) => new Date(x.starts_at) >= since);
  const held = m.filter((x) => x.outcome === "attended").length;
  const resolved = m.filter((x) => x.outcome === "attended" || x.outcome === "no_show").length;
  const won = m.filter((x) => x.outcome === "attended" && x.next_stage === wonStage).length;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
  return {
    dials: c.length,
    conversations: c.filter((x) => ["talked", "callback", "booked", "not_interested"].includes(x.outcome)).length,
    booked: c.filter((x) => x.outcome === "booked").length,
    held, won,
    showRate: pct(held, resolved),
    closeRate: pct(won, held),
  };
}

export function objectionCounts(calls: CallRow[], meetingObjections: string[][]) {
  const m = new Map<string, number>();
  for (const c of calls) if (c.objection) m.set(c.objection, (m.get(c.objection) || 0) + 1);
  for (const list of meetingObjections) for (const o of list) m.set(o, (m.get(o) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
