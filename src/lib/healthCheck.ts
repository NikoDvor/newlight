// Dec 28 2026 (Niko): the daily 7 AM Eastern app check (a Claude scheduled task reading Better Stack and the app's own
// error log). It writes problems as app_errors rows whose fingerprint starts with "health:" — so they also show on
// App Health and go out in the ops email — and a heartbeat in nl_contractor_settings (key daily_health_check).
// NewLight admin only: AdminHealthAlerts (red/amber bar under the admin header) and HealthCheckTodo (Growth Advisor
// to-do list, when the morning check didn't run). Pure rules here; tested in src/test/healthCheck.test.ts.
export const HEALTH_PREFIX = "health:";
export const HEARTBEAT_KEY = "daily_health_check";

export interface HealthAlert { id: string; severity: "critical" | "warning"; title: string; what: string; steps: string[]; ask: string; link: string | null; seen: string; count: number }
export interface Heartbeat { last_run_at: string | null; ok: boolean; note: string }

/** An app_errors row written by the check → what the admin sees. `stack` holds the JSON details. */
export function readAlert(row: { id: string; message: string; stack: string | null; url: string | null; last_seen: string; count?: number | null }): HealthAlert {
  let d: any = {};
  try { d = JSON.parse(row.stack || "{}"); } catch { d = {}; }
  return {
    id: row.id, severity: d.severity === "warning" ? "warning" : "critical", title: String(row.message || "Something went wrong").slice(0, 160),
    what: String(d.what || "").slice(0, 800), steps: Array.isArray(d.steps) ? d.steps.map(String).slice(0, 8) : [],
    ask: String(d.ask || `Fix this NewLight app problem: ${row.message}`).slice(0, 500), link: row.url || null, seen: row.last_seen, count: Number(row.count) || 1,
  };
}

export function readHeartbeat(value: string | null | undefined): Heartbeat {
  try { const j = JSON.parse(value || "{}"); return { last_run_at: j.last_run_at || null, ok: j.ok !== false, note: String(j.note || "") }; }
  catch { return { last_run_at: null, ok: false, note: "" }; }
}

/** Today's 7:00 AM Eastern as a Date (handles daylight saving). */
export function todaysRunTime(now: Date, hour = 7, tz = "America/New_York"): Date {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now).map((p) => [p.type, p.value]));
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute);
  const offset = wall - Math.floor(now.getTime() / 60000) * 60000; // tz wall clock minus UTC
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day, hour, 0) - offset);
}

/** "missed" once it's 45 minutes past 7 AM Eastern and no run happened since 6 AM Eastern today. */
export function checkState(now: Date, hb: Heartbeat): "ok" | "missed" | "failed" | "waiting" {
  const run = todaysRunTime(now);
  const ranToday = hb.last_run_at && new Date(hb.last_run_at).getTime() >= run.getTime() - 60 * 60_000;
  if (ranToday) return hb.ok ? "ok" : "failed";
  return now.getTime() >= run.getTime() + 45 * 60_000 ? "missed" : "waiting";
}

export const RUN_NOW_PROMPT = "Run the NewLight daily app check now (Better Stack + the app's error log) and post anything wrong to the admin header.";
