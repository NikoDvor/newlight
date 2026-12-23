/**
 * Job-alert emails (Dec 23 2026, Niko). The firm's own Claude, in its nightly scheduled pull, reads new saved-search
 * alert emails (LinkedIn, Indeed, CFP Board) through its own Gmail/Outlook connector and posts the rows to
 * signal-import as { action: "alerts", alerts: [...] }. Nothing is scraped; NewLight never holds the email password.
 * Rows go through firm_signal_paste, so they're stacked on existing leads, flagged as duplicates, and firms without a
 * phone are looked up by the AdvizorPro pull. Pure (tested in src/test/alertRows.test.ts).
 */
export const ALERT_PLATFORMS = ["linkedin", "indeed", "cfp_board"] as const;
export type AlertPlatform = typeof ALERT_PLATFORMS[number];
export const MAX_ALERTS_PER_CALL = 300;
const NAME: Record<AlertPlatform, string> = { linkedin: "LinkedIn", indeed: "Indeed", cfp_board: "CFP Board" };
const STATES = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const clip = (v: unknown, n = 200) => { const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""; return s ? s.slice(0, n) : null; };

export interface AlertRow {
  platform: AlertPlatform; kind: "jobs" | "people"; name: string; title: string | null; contact_name: string | null;
  city: string | null; state: string | null; remote: boolean; pay: string | null; posted: string | null; url: string | null;
  phone: string | null; email: string | null; why_now: string;
}

/** One alert row, cleaned; null when it can't be used. Age, gender and birth date are never kept. */
export function normalizeAlertRow(raw: unknown, receivedAt = new Date()): AlertRow | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const platform = String(r.platform || "").toLowerCase().replace(/[\s-]/g, "_") as AlertPlatform;
  if (!ALERT_PLATFORMS.includes(platform)) return null;
  const kind = r.kind === "people" ? "people" : "jobs";
  const name = clip(r.name, 160);
  if (!name) return null;
  const st = clip(r.state, 20)?.toUpperCase() || null;
  const url = clip(r.url, 500);
  const row = {
    platform, kind, name, title: clip(r.title), contact_name: clip(r.contact_name ?? r.firm, 160), city: clip(r.city, 80),
    state: st && STATES.has(st) ? st : null, remote: r.remote === true, pay: clip(r.pay, 80), posted: clip(r.posted, 60),
    url: url && /^https:\/\//i.test(url) ? url : null, phone: clip(r.phone, 40), email: clip(r.email, 160)?.toLowerCase() || null,
  } as Omit<AlertRow, "why_now">;
  const d = new Date(typeof r.received_at === "string" ? r.received_at : receivedAt);
  return { ...row, why_now: alertWhyNow(row, isNaN(+d) ? receivedAt : d) };
}

/** "Posted 'Lead Advisor' (Irvine, CA), 2 days ago, $150k. Source: LinkedIn job alert, Dec 23." No opening lines. */
export function alertWhyNow(r: Omit<AlertRow, "why_now">, received: Date): string {
  const where = [r.city, r.state].filter(Boolean).join(", ") || (r.remote ? "Remote" : "");
  const day = received.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  if (r.kind === "jobs") return `Posted '${r.title || "Advisor role"}'${where ? ` (${where})` : ""}${r.posted ? `, ${r.posted}` : ""}${r.pay ? `, ${r.pay}` : ""}. Source: ${NAME[r.platform]} job alert, ${day}${r.url ? ` (${r.url})` : ""}.`;
  return `${r.title || "Advisor"}${r.contact_name ? ` at ${r.contact_name}` : ""}${where ? ` (${where})` : ""} matched a ${NAME[r.platform]} saved search. Source: ${NAME[r.platform]} alert, ${day}.`;
}
