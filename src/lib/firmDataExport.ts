// "Download all our data" (Dec 28 2026, Niko · Day 1): a firm's managers (or NewLight staff inside the firm) get every
// table the firm can see, one CSV each, plus a README, in one zip. Row-level security and the firm scope decide what's
// in it, so NewLight-only rows never appear. Pure helpers here; the screen is FirmDataExport. Tested in
// src/test/firmDataExport.test.ts.
import { TENANT_TABLES } from "@/lib/tenantTables.generated";

/** Firm data tables: everything firm_* plus the shared tables that hold the firm's own records. */
const SHARED = ["lead_notes", "svc_records", "svc_assets", "svc_work_items", "calendars", "calendar_appointment_types", "calendar_booking_links",
  "client_branding", "support_requests", "voice_calls", "notifications", "attribution_revenue_links", "ad_campaigns", "ad_performance_records",
  "website_sites", "website_pages", "nl_sales_teams", "nl_sales_team_members"];
/** Never exported: security material and internal plumbing. */
const SKIP = new Set(["firm_two_step_codes", "firm_two_step_sessions", "firm_crm_connections", "crm_sync_queue", "crm_sync_log", "crm_sync_links"]);

export function exportTables(extra: Iterable<string> = []): string[] {
  const all = new Set<string>([...TENANT_TABLES, ...extra, ...SHARED]);
  return [...all].filter((t) => !SKIP.has(t) && (t.startsWith("firm_") || SHARED.includes(t))).sort();
}

/** CSV with every column that appears in any row (objects as JSON). */
export function rowsCsv(rows: Record<string, unknown>[]): string {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown) => {
    const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}

export function readme(firm: string, at: Date, counts: Record<string, number>, failed: string[]): string {
  const lines = [`${firm}: full data export`, `Made ${at.toISOString()}`, "",
    "One CSV per table. Dates are UTC. Lists and settings are JSON inside the cell.",
    "Call recordings and uploaded files are listed in their tables (paths); ask your marketing team for the audio files themselves.", "",
    "Rows per table:", ...Object.entries(counts).sort().map(([t, n]) => `  ${t}: ${n}`)];
  if (failed.length) lines.push("", "Couldn't be read (ask your marketing team):", ...failed.map((t) => `  ${t}`));
  return lines.join("\n");
}
