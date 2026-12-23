// Shared availability slot computation.
// Generates concrete future booking slots given weekly availability windows,
// existing bookings, blackout ranges, and a minimum notice window.
import { fromZonedTime, toZonedTime } from "date-fns-tz";

export type WeeklyAvailabilityMap = Record<
  string,
  { enabled?: boolean; start?: string; end?: string } | undefined
>;

export interface DowAvailabilityRow {
  day_of_week: number; // 0=Sun..6=Sat
  start_time: string;
  end_time: string;
  enabled?: boolean;
  is_active?: boolean;
  slot_interval_minutes?: number | null;
  /** Dec 23 2026: whole days the calendar owner turned off ("YYYY-MM-DD" in the calendar's time zone). */
  days_off?: string[];
}

/**
 * Days off (Dec 23 2026, Niko): stored on the calendar's availability JSON under "_days_off" (unknown keys survive
 * an hours edit). weeklyMapToRows carries them onto every row, so every slot picker built from availability skips
 * them without extra wiring; firm_public_book and bdr-book refuse them server-side.
 */
export const DAYS_OFF_KEY = "_days_off";
export function daysOffOf(availability: unknown): string[] {
  const v = (availability as any)?.[DAYS_OFF_KEY];
  return Array.isArray(v) ? v.filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
}
/** Add or remove one day off; returns the new availability object (sorted, no past days kept). */
export function toggleDayOff(availability: unknown, day: string, today = new Date().toISOString().slice(0, 10)): Record<string, any> {
  const cur = new Set(daysOffOf(availability));
  if (cur.has(day)) cur.delete(day); else cur.add(day);
  return { ...((availability as any) || {}), [DAYS_OFF_KEY]: [...cur].filter((d) => d >= today).sort() };
}

export interface BookedRange {
  start: Date;
  end: Date;
}

export interface BlackoutRange {
  start: Date;
  end: Date;
}

export interface ComputeSlotOptions {
  durationMinutes: number;
  slotIntervalMinutes?: number; // step between slot starts; defaults to durationMinutes
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  minNoticeMinutes: number; // must be >= (now + this) to be bookable
  daysAhead: number; // scan this many days starting today
  /** Whole days off ("YYYY-MM-DD", calendar time zone). Also read from rows' days_off. */
  daysOff?: string[];
  timeZone: string; // IANA timezone the availability windows are expressed in
  booked?: BookedRange[];
  blackouts?: BlackoutRange[];
  /** Sales calendars: skip US federal / market holidays (Christmas, Thanksgiving…). */
  skipUsHolidays?: boolean;
  now?: Date;
}

/** nth weekday (0=Sun) of a month; n=-1 means last. */
function nthWeekday(year: number, month: number, dow: number, n: number): number {
  if (n > 0) {
    const first = new Date(year, month, 1).getDay();
    return 1 + ((dow - first + 7) % 7) + (n - 1) * 7;
  }
  const last = new Date(year, month + 1, 0);
  return last.getDate() - ((last.getDay() - dow + 7) % 7);
}

/** US holidays NewLight doesn't book sales meetings on, as YYYY-MM-DD keys (calendar days). */
export function usHolidayKeys(year: number): Set<string> {
  const k = (m: number, d: number) => `${year}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const thanksgiving = nthWeekday(year, 10, 4, 4);
  return new Set([
    k(0, 1),                       // New Year's Day
    k(0, nthWeekday(year, 0, 1, 3)), // MLK Day
    k(1, nthWeekday(year, 1, 1, 3)), // Presidents Day
    k(4, nthWeekday(year, 4, 1, -1)), // Memorial Day
    k(5, 19),                      // Juneteenth
    k(6, 4),                       // Independence Day
    k(8, nthWeekday(year, 8, 1, 1)), // Labor Day
    k(10, thanksgiving), k(10, thanksgiving + 1), // Thanksgiving + Friday after
    k(11, 24), k(11, 25), k(11, 31), // Christmas Eve, Christmas, New Year's Eve
  ]);
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function parseHM(s: string | undefined | null, fallback: [number, number]): [number, number] {
  if (!s) return fallback;
  const [h, m] = s.split(":").map(Number);
  return [Number.isFinite(h) ? h : fallback[0], Number.isFinite(m) ? m : fallback[1]];
}

/** Normalize a weekly-map (mon/tue/...) into per-DOW rows. */
export function weeklyMapToRows(availability: WeeklyAvailabilityMap | null | undefined): DowAvailabilityRow[] {
  if (!availability) return [];
  const off = daysOffOf(availability);
  const rows: DowAvailabilityRow[] = [];
  WEEKDAY_KEYS.forEach((key, dow) => {
    const cfg = availability[key];
    if (!cfg || cfg.enabled === false) return;
    rows.push({
      day_of_week: dow,
      start_time: cfg.start || "09:00",
      end_time: cfg.end || "17:00",
      enabled: true,
      ...(off.length ? { days_off: off } : {}),
    });
  });
  return rows;
}

function isInBlackout(d: Date, blackouts: BlackoutRange[]): boolean {
  for (const b of blackouts) {
    if (d >= b.start && d <= b.end) return true;
  }
  return false;
}

function overlapsBooked(slotStart: Date, slotEnd: Date, booked: BookedRange[]): boolean {
  for (const b of booked) {
    if (slotStart < b.end && slotEnd > b.start) return true;
  }
  return false;
}

/**
 * Compute future bookable slots. Always includes today. Filters everything
 * before `now + minNoticeMinutes`, everything overlapping existing bookings,
 * everything falling inside a blackout range.
 */
export function computeAvailableSlots(
  rows: DowAvailabilityRow[],
  opts: ComputeSlotOptions,
): Date[] {
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() + (opts.minNoticeMinutes || 0) * 60_000);
  const duration = opts.durationMinutes;
  const step = opts.slotIntervalMinutes || duration || 30;
  const bufBefore = opts.bufferBeforeMinutes || 0;
  const bufAfter = opts.bufferAfterMinutes || 0;
  const booked = opts.booked || [];
  const blackouts = opts.blackouts || [];
  const daysAhead = Math.max(1, opts.daysAhead);
  const timeZone = opts.timeZone;
  const daysOff = new Set<string>([...(opts.daysOff || []), ...rows.flatMap((r) => r.days_off || [])]);

  const enabledRows = rows.filter(r => r.enabled !== false && (r.is_active !== false));
  const byDow = new Map<number, DowAvailabilityRow>();
  for (const r of enabledRows) if (!byDow.has(r.day_of_week)) byDow.set(r.day_of_week, r);

  const out: Date[] = [];
  // "Today" as wall-clock time in the target timezone. toZonedTime returns a
  // Date whose local fields represent the wall time in `timeZone`, so all the
  // calendar math below (midnight anchoring, day-of-week, date increments)
  // happens in the configured timezone, not the runtime's local timezone.
  const base = toZonedTime(now, timeZone);
  base.setHours(0, 0, 0, 0);

  for (let i = 0; i < daysAhead; i++) {
    const day = new Date(base);
    day.setDate(base.getDate() + i);
    const dow = day.getDay();
    const row = byDow.get(dow);
    if (!row) continue;
    if (opts.skipUsHolidays && usHolidayKeys(day.getFullYear()).has(dayKey(day))) continue;
    if (daysOff.has(dayKey(day))) continue;
    if (isInBlackout(
      fromZonedTime(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12), timeZone),
      blackouts,
    )) continue;

    const [sh, sm] = parseHM(row.start_time, [9, 0]);
    const [eh, em] = parseHM(row.end_time, [17, 0]);
    const startMin = sh * 60 + sm;
    let endMin = eh * 60 + em;
    // Treat "23:59" or "24:00" as end-of-day (1440) so 24/7 windows include
    // the final slot without rolling slotStart into the next calendar day.
    if (endMin === 1439 || endMin >= 1440) endMin = 1440;
    const stepMin = row.slot_interval_minutes || step;

    for (let m = startMin; m + duration + bufAfter <= endMin; m += stepMin) {
      if (m - bufBefore < startMin && bufBefore > 0) continue;
      const slotWall = new Date(day);
      // Cap slotStart's hour at 23 so we never roll to next day; final slot
      // (e.g. 23:30 with 30-min duration) still ends at 24:00 on slotEnd.
      const hh = Math.min(23, Math.floor(m / 60));
      const mm = Math.floor(m / 60) >= 24 ? 59 : (m % 60);
      slotWall.setHours(hh, mm, 0, 0);
      // Convert the wall-clock time in the configured timezone to the true
      // UTC instant. Done per-date so DST transitions are handled correctly.
      const slotStart = fromZonedTime(slotWall, timeZone);
      if (slotStart < cutoff) continue;
      const slotEnd = new Date(slotStart.getTime() + duration * 60_000);
      if (overlapsBooked(slotStart, slotEnd, booked)) continue;
      out.push(slotStart);
    }
  }
  return out;
}

export const DEFAULT_MIN_NOTICE_MINUTES = 60;
