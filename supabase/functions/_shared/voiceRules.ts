// Dec 23 2026 (Niko): one place decides whether a lead may be called (or texted) right now.
// Used by NewLight's own Dialer (soft warnings) and the firm Dialer (warn or block by firm setting).
// Sources: claude/research-4-calling-texting-infrastructure-2026-12-23.md and
// claude/advizorpro-compliance-build-strategy-2026-12-23.md. Not legal advice; the strictest common rule wins.

import { stateDayWindow } from "./stateCallRules.ts";

/** Main time zone per state (first-pass; area code or ZIP can refine later). */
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
  VT: "America/New_York", VA: "America/New_York", WA: "America/Los_Angeles", WV: "America/New_York", WI: "America/Chicago",
  WY: "America/Denver", PR: "America/Puerto_Rico",
};

/** Max contact attempts per number per 24 hours across calls and texts (FL/OK/MD/AZ/NY/OR rule, used everywhere). */
export const MAX_ATTEMPTS_24H = 3;
export { STATE_RULES, stateDayWindow, federalHolidays } from "./stateCallRules.ts";

export interface Window { start: number; end: number } // minutes after local midnight
const H = (h: number, m = 0) => h * 60 + m;
/** Default window: 8am–8pm the lead's local time (strictest common state rule). */
export const DEFAULT_WINDOW: Window = { start: H(8), end: H(20) };

/** The strictest window for a state on a given day (0 = Sunday; ymd = their local date, for holiday bans).
 *  State table: _shared/stateCallRules.ts (Dec 28 2026). A closed day returns start === end. */
export function stateWindow(state: string | null | undefined, weekday: number, base: Window = DEFAULT_WINDOW, ymd?: string, now = new Date()): Window {
  const span = stateDayWindow(state, weekday, ymd, now);
  if (!span) return { start: base.start, end: base.start };
  return { start: Math.max(base.start, span[0]), end: Math.min(base.end, span[1]) };
}

/** Parse "09:00" / "9:00 AM" style text into minutes; null if unreadable. */
export function parseClock(t: string | null | undefined): number | null {
  if (!t) return null;
  const m = String(t).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] || 0); const ap = (m[3] || "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Local time parts for a state (falls back to the browser's zone). */
export function localParts(state: string | null | undefined, now: Date) {
  const tz = STATE_TZ[(state || "").toUpperCase()];
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: false, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit" });
    const parts = Object.fromEntries(f.formatToParts(now).map((p) => [p.type, p.value]));
    const hour = Number(parts.hour) % 24; const minute = Number(parts.minute);
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
    const label = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(now);
    return { minutes: hour * 60 + minute, weekday: wd < 0 ? now.getDay() : wd, label, known: !!tz, ymd: `${parts.year}-${parts.month}-${parts.day}` };
  } catch {
    return { minutes: now.getHours() * 60 + now.getMinutes(), weekday: now.getDay(), label: now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), known: false, ymd: now.toISOString().slice(0, 10) };
  }
}

export type ContactLevel = "ok" | "warn" | "block";
export interface ContactCheck { level: ContactLevel; reasons: string[]; localLabel: string; nextOpen?: string }

export interface ContactInput {
  channel: "call" | "text";
  state?: string | null;
  now?: Date;
  /** Calls + texts to this number in the last 24 hours. */
  attempts24h?: number;
  dnc?: boolean;
  optedOut?: boolean;
  /** Medicare lead without permission to contact (cold) — never callable. */
  medicareCold?: boolean;
  /** Rep isn't licensed/registered in the lead's state. */
  unlicensed?: boolean;
  /** Text needs a consent record (the lead said yes to texts). */
  textConsent?: boolean;
  /** Firm calling window (e.g. firm_compliance_settings.calling_start/end). Strictest of this and the state wins. */
  firmStart?: string | null; firmEnd?: string | null;
  /** "warn": NewLight's own Dialer (business calls) — outside-hours and caps warn, never block. "enforce": firm Dialer. */
  mode?: "warn" | "enforce";
  /** Recruiter accounts (Dec 23 2026, Niko for Mike): calling until 9pm their time where the state allows, and no
   *  repeat-attempt cap. State laws (the state table) still apply. */
  recruiter?: boolean;
}
/** Recruiter calling window: 8am–9pm the lead's local time. */
export const RECRUITER_WINDOW: Window = { start: H(8), end: H(21) };

const fmt = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; const ap = h >= 12 ? "pm" : "am"; return `${((h + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, "0")}` : ""}${ap}`; };

/** May this lead be contacted now, on this channel? Hard stops always block; timing/caps warn or block by mode. */
export function canContact(i: ContactInput): ContactCheck {
  const now = i.now || new Date();
  const lp = localParts(i.state, now);
  // Dec 31 2026 (Niko): firm calls (enforce mode) have no restrictions: no do-not-call, hours, holiday, licensing or
  // attempt limits. NewLight's own Dialer (warn mode) still shows its timing warnings.
  if (i.channel === "call" && i.mode !== "warn") return { level: "ok", reasons: [], localLabel: lp.label };
  const reasons: string[] = [];
  let level: ContactLevel = "ok";
  const hard = (r: string) => { reasons.push(r); level = "block"; };
  const soft = (r: string) => { reasons.push(r); if (level === "ok") level = i.mode === "warn" ? "warn" : "block"; };

  if (i.dnc) hard("Do not call");
  if (i.optedOut) hard("Opted out");
  if (i.medicareCold) hard("Medicare: no permission to contact");
  if (i.unlicensed) hard("Not licensed in their state");
  if (i.channel === "text" && !i.textConsent) hard("No texting consent yet");

  const fs = parseClock(i.firmStart), fe = parseClock(i.firmEnd);
  const dw = i.recruiter ? RECRUITER_WINDOW : DEFAULT_WINDOW;
  const base: Window = { start: Math.max(dw.start, fs ?? 0), end: Math.min(dw.end, fe ?? 24 * 60) };
  const w = stateWindow(i.state, lp.weekday, base, lp.ymd, now);
  let nextOpen: string | undefined;
  if (w.start >= w.end) {
    nextOpen = "the next allowed day";
    soft(`${(i.state || "").toUpperCase()} allows no sales calls today (Sunday or holiday)`);
  } else if (lp.minutes < w.start || lp.minutes >= w.end) {
    nextOpen = `${fmt(w.start)} their time`;
    soft(`Outside calling hours (${fmt(w.start)}–${fmt(w.end)} their time)`);
  }
  if (!i.recruiter && (i.attempts24h || 0) >= MAX_ATTEMPTS_24H) soft(`${MAX_ATTEMPTS_24H} attempts in 24h already`);
  if (!lp.known) reasons.push("State unknown: using your local time");
  return { level, reasons, localLabel: lp.label, nextOpen };
}

/** Mobile numbers: prefer office/main lines first (mobiles may count as residential for Do-Not-Call). */
export const isMobile = (phoneType: string | null | undefined) => /mobile|cell|wireless/i.test(phoneType || "");
