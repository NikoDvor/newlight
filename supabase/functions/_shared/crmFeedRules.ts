// Scheduled CRM import (Dec 23 2026, Niko): a firm points NewLight at a CSV its CRM publishes (a Google Sheet
// "publish as CSV" link, a scheduled Redtail/Wealthbox/AgencyBloc export in Dropbox or Drive, a Salesforce report
// link). firm-crm-feed-sync reads it daily and updates the client book: matched on the CRM's id, then email, then
// name, so re-runs never duplicate. Pure; tested in src/test/crmFeedRules.test.ts.
import { guessMapping, parseCsv, toImportRow, type ImportField } from "./crmCsv.ts";

/** Only public https links on real host names (no IP addresses, no local or internal hosts). */
export function feedUrlOk(raw: string | null | undefined): string | null {
  let u: URL;
  try { u = new URL(String(raw || "").trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (!/\.[a-z]{2,}$/.test(h) || /^[\d.]+$/.test(h) || h.includes(":") || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(h)) return null;
  if (/(^|\.)(supabase\.co|newlight-app\.com)$/.test(h)) return null;
  return u.toString();
}

/** Dropbox / Google Drive share links turned into direct downloads. */
export function directLink(url: string): string {
  const u = new URL(url);
  if (/(^|\.)dropbox\.com$/.test(u.hostname)) { u.searchParams.set("dl", "1"); return u.toString(); }
  const m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (m) return `https://drive.google.com/uc?export=download&id=${m[1]}`;
  return url;
}

export interface FeedRow { name: string; email: string | null; phone: string | null; city: string | null; state: string | null; status: string; value_amount: number | null; external_id: string | null; notes: string | null }
/** CSV text → book rows. Birth dates are never taken from a feed (people's dates come in by hand, recruiters never). */
export function feedRows(text: string, mapping?: Partial<Record<ImportField, string>> | null, max = 20000): { rows: FeedRow[]; skipped: number; mapping: Partial<Record<ImportField, string>> } {
  const all = parseCsv(text);
  if (all.length < 2) return { rows: [], skipped: 0, mapping: mapping || {} };
  const [headers, ...data] = all;
  const map = mapping && Object.keys(mapping).length ? mapping : guessMapping(headers);
  const rows: FeedRow[] = [];
  let skipped = 0;
  for (const cells of data.slice(0, max)) {
    const r = toImportRow(cells, headers, map);
    if (!r.name) { skipped++; continue; }
    rows.push({ name: r.name, email: r.email?.toLowerCase() || null, phone: r.phone, city: r.city, state: r.state, status: r.status, value_amount: r.value_amount, external_id: r.external_id, notes: r.notes });
  }
  return { rows, skipped: skipped + Math.max(0, data.length - max), mapping: map };
}
