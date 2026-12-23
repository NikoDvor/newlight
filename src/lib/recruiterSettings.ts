/**
 * Recruiter connections and add-ons (Dec 23 2026, Niko). Set in Activation Meeting (4) → Business & compliance,
 * saved to firm_recruiter_settings (one row per recruiter account). The dialer, the calendar's dialing-day toggles,
 * the weekly report and the Claude lead pull read it. Never holds passwords or API keys: an ATS key goes into
 * Supabase secrets, and nobody signs in to the firm's data provider or LinkedIn as them.
 */
export type RecruiterAddon = "signal_leads" | "in_app_calling" | "ats_sync" | "signing_billing" | "weekly_report";
export const RECRUITER_ADDONS: { k: RecruiterAddon; l: string; d: string; on: boolean }[] = [
  { k: "signal_leads", l: "Daily signal leads", d: "Hiring firms and advisors who just moved, pulled through their own Claude + AdvizorPro on dialing days.", on: true },
  { k: "in_app_calling", l: "In-app calling", d: "Click-to-call from the dialer, recorded with an announcement at the start, within calling hours (8 AM–9 PM their time). No auto-dialing.", on: false },
  { k: "ats_sync", l: "ATS sync", d: "All ATS history brought over once; new calls and notes pushed back to the ATS.", on: true },
  { k: "signing_billing", l: "Signing & billing", d: "Fee agreements, retainer billing and placement invoices. Turn on, then pick who runs it: NewLight runs it from the app, or the firm runs it in its own tools and the app tracks it.", on: false },
  { k: "weekly_report", l: "Weekly report", d: "10-section report built before each weekly check-in.", on: true },
];
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface RecruiterSetup {
  ats: string; ats_history_import: boolean; push_calls_to_ats: boolean;
  claude_pull_enabled: boolean; dialing_days: number[];
  daily_min: number; daily_max: number; firm_share: number; candidate_share: number;
  /** Overnight plan (Dec 23 2026): pulls per night × fully enriched leads per pull; the floor is usually their product. */
  pulls_per_night?: number; leads_per_pull?: number;
  linkedin_url: string; data_provider_ack: boolean; recording_announcement_ok: boolean;
  addons: Record<RecruiterAddon, boolean>;
  /** Who runs signing & billing when that add-on is on (src/lib/form4Help.ts BILLING_MODES). */
  billing_mode?: "newlight" | "firm";
  /** Job-alert emails (LinkedIn, Indeed, CFP Board) read nightly by the firm's own Claude through its email connector. */
  alert_inbox?: AlertInbox;
}
export type AlertPlatformKey = "linkedin" | "indeed" | "cfp_board";
export const ALERT_SOURCES: { k: AlertPlatformKey; l: string; how: string }[] = [
  { k: "linkedin", l: "LinkedIn", how: "Saved job searches and Recruiter saved searches → alerts on, sent to this email." },
  { k: "indeed", l: "Indeed", how: "Job alerts for his searches (titles, places), sent daily to this email." },
  { k: "cfp_board", l: "CFP Board", how: "CFP Board Career Center job alerts, sent to this email." },
];
export interface AlertInbox { provider: "gmail" | "outlook" | "unsure"; address: string; platforms: AlertPlatformKey[]; connector_on: boolean; read_through?: string | null }
export const emptyAlertInbox = (): AlertInbox => ({ provider: "unsure", address: "", platforms: [], connector_on: false });

export function emptyRecruiterSetup(): RecruiterSetup {
  return {
    ats: "Loxo", ats_history_import: true, push_calls_to_ats: true,
    claude_pull_enabled: false, dialing_days: [1, 2, 3, 4, 5],
    daily_min: 200, daily_max: 350, firm_share: 120, candidate_share: 80, pulls_per_night: 4, leads_per_pull: 50,
    linkedin_url: "", data_provider_ack: false, recording_announcement_ok: false,
    addons: Object.fromEntries(RECRUITER_ADDONS.map((a) => [a.k, a.on])) as Record<RecruiterAddon, boolean>,
  };
}

/** Problems that block saving, in plain words. */
export function recruiterSetupProblems(s: RecruiterSetup): string[] {
  const out: string[] = [];
  if (s.daily_max < s.daily_min) out.push("The daily cap can't be below the daily floor.");
  if (s.firm_share + s.candidate_share > s.daily_max) out.push("Firms + candidates is more than the daily cap.");
  if (s.addons.signal_leads && s.claude_pull_enabled && !s.data_provider_ack) out.push("Confirm their data-provider terms allow the daily pull before turning it on.");
  if (s.addons.in_app_calling && !s.recording_announcement_ok) out.push("In-app calling needs the recording announcement confirmed.");
  if (s.dialing_days.some((d) => d < 0 || d > 6)) out.push("Dialing days must be Sunday–Saturday.");
  if ((s.pulls_per_night ?? 4) < 1 || (s.pulls_per_night ?? 4) > 6) out.push("Pulls per night must be 1 to 6.");
  if (s.alert_inbox?.address && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.alert_inbox.address.trim())) out.push("The job-alert email doesn't look like an email address.");
  if (s.alert_inbox?.connector_on && !s.alert_inbox.address.trim()) out.push("Add the email that gets the job alerts before turning on alert reading.");
  if ((s.leads_per_pull ?? 50) < 10 || (s.leads_per_pull ?? 50) > 200) out.push("Leads per pull must be 10 to 200.");
  return out;
}

/** Setup items still owed (added to the firm's waiting list). */
export function recruiterWaiting(s: RecruiterSetup): string[] {
  const out: string[] = [];
  if (s.addons.ats_sync && s.ats && s.ats !== "None") out.push(`Give NewLight admin access to ${s.ats} (API key goes into our secure settings, never chat)`);
  if (s.addons.signal_leads && !s.claude_pull_enabled) out.push("Connect AdvizorPro to their Claude account and turn on the daily pull");
  if (s.addons.signal_leads && !s.data_provider_ack) out.push("Confirm their AdvizorPro terms allow the daily pull");
  if (s.addons.in_app_calling && !s.recording_announcement_ok) out.push("Confirm the call-recording announcement");
  if (s.addons.signal_leads) {
    const a = s.alert_inbox || emptyAlertInbox();
    if (a.provider === "unsure" || !a.address.trim()) out.push("Find out which email (Gmail or Outlook) gets their LinkedIn, Indeed and CFP Board job alerts");
    const missing = ALERT_SOURCES.filter((x) => !a.platforms.includes(x.k)).map((x) => x.l);
    if (missing.length) out.push(`Set up saved-search job alerts on ${missing.join(", ")}, sent to that email`);
    if (!a.connector_on) out.push("Connect that email to their Claude (read-only) so the nightly pull reads the job alerts");
  }
  return out;
}

/** Row for firm_recruiter_settings. */
export function recruiterRow(clientId: string, s: RecruiterSetup, userId: string | null, nowIso = new Date().toISOString()) {
  return {
    client_id: clientId, ats: s.ats || null, ats_history_import: s.ats_history_import, push_calls_to_ats: s.push_calls_to_ats,
    claude_pull_enabled: s.claude_pull_enabled, dialing_days: [...new Set(s.dialing_days)].sort(),
    daily_min: s.daily_min, daily_max: s.daily_max, firm_share: s.firm_share, candidate_share: s.candidate_share,
    pulls_per_night: s.pulls_per_night ?? 4, leads_per_pull: s.leads_per_pull ?? 50,
    linkedin_url: s.linkedin_url.trim() || null, data_provider_ack_at: s.data_provider_ack ? nowIso : null,
    recording_announcement_ok: s.recording_announcement_ok, addons: { ...s.addons, billing_mode: s.addons.signing_billing ? (s.billing_mode || "newlight") : null,
      alert_inbox: s.addons.signal_leads && s.alert_inbox ? { ...s.alert_inbox, address: s.alert_inbox.address.trim().toLowerCase() } : null }, updated_by: userId, updated_at: nowIso,
  };
}

/** Is this a dialing day in the account's time zone? The Claude pull checks this before pulling. */
export function isDialingDay(days: number[], tz: string | null | undefined, at = new Date()): boolean {
  const wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz || "America/Los_Angeles" }).format(at);
  return days.includes(DAY_NAMES.indexOf(wd));
}

/**
 * Overnight pull times (Dec 23 2026, Niko): spaced one Claude usage window (5 hours) apart and finished before the
 * 7:45 AM release, so the list is ready at 8. Four pulls → about 2:30 PM, 7:30 PM, 12:30 AM, 5:30 AM account time.
 */
export const USAGE_WINDOW_HOURS = 5;
export const RELEASE_AT = "07:45";
export function pullTimes(pulls = 4, lastStart = "05:30"): string[] {
  const [h, m] = lastStart.split(":").map(Number);
  const out: string[] = [];
  for (let i = pulls - 1; i >= 0; i--) {
    const mins = (((h * 60 + m - i * USAGE_WINDOW_HOURS * 60) % 1440) + 1440) % 1440;
    out.push(`${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`);
  }
  return out;
}
