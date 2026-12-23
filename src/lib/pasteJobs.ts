/**
 * Reads a pasted job list (CFP Board, Indeed, LinkedIn Jobs) or a pasted LinkedIn people search into rows, with no
 * AI and no usage (Dec 23 2026, Niko). People copy the results page by hand, with their own filters on; nothing is
 * scraped. Each row is one firm (jobs) or one person (people). The preview lets them drop rows before importing.
 * Pure (tested in src/test/pasteJobs.test.ts).
 */
import type { Platform } from "@/lib/signalSources";

export type PasteKind = "jobs" | "people";
export interface PastedRow {
  kind: PasteKind; name: string; title: string | null; contact_name: string | null; city: string | null; state: string | null;
  remote: boolean; pay: string | null; posted: string | null; url: string | null; phone: string | null; email: string | null;
}

const STATES = "AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY";
const LOC = new RegExp(`^(?:(Remote|Hybrid|On-?site)(?: in)?\\s*[,·-]?\\s*)?(?:([A-Za-z .'-]+),\\s*(${STATES})\\b)?`, "i");
const PAY = /\$\s?\d[\d,.]*\s*[kK]?(?:\s*(?:-|–|to)\s*\$?\s?\d[\d,.]*\s*[kK]?)?(?:\s*(?:a year|per year|\/yr|\/year|an hour|per hour|\/hr))?/;
const POSTED = /\b(?:posted\s+)?(\d+\+?\s*(?:minutes?|hours?|days?|weeks?|months?)\s+ago|just posted|today|yesterday|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,\s*\d{4})?)\b/i;
const URL = /https?:\/\/[^\s)]+/i;
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
// lines that are page chrome, not data
const NOISE = /^(?:apply|easy apply|save|saved|promoted|new|actively recruiting|be an early applicant|view job|show more|see more|\d+ applicants?|\d(?:\.\d)?(?:\s*★|\s*out of 5)?|full-time|part-time|contract|internship|temporary|benefits|job details|reviews?|\d+ reviews?|responded to \d+%.*|urgently hiring|hiring multiple candidates|message|connect|follow|\d+(?:st|nd|rd|th)\+?|·|•)$/i;

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/[•·]\s*$/, "").trim();

function blocks(text: string): string[][] {
  const lines = text.replace(/\r/g, "").split("\n").map(clean);
  const out: string[][] = []; let cur: string[] = [];
  for (const l of lines) {
    if (!l) { if (cur.length) { out.push(cur); cur = []; } continue; }
    cur.push(l);
  }
  if (cur.length) out.push(cur);
  // A paste with no blank lines: split before every line that follows a "posted …" or URL line.
  if (out.length === 1 && out[0].length > 8) {
    const one = out[0]; const split: string[][] = []; let b: string[] = [];
    for (const l of one) { b.push(l); if (POSTED.test(l) || URL.test(l)) { split.push(b); b = []; } }
    if (b.length) split.push(b);
    if (split.length > 1) return split;
  }
  return out;
}

function location(lines: string[]) {
  for (const l of lines) {
    const m = l.match(LOC);
    if (m && (m[2] || m[1])) return { city: m[2] ? clean(m[2]) : null, state: m[3] ? m[3].toUpperCase() : null, remote: !!m[1] && /remote/i.test(m[1]), line: l };
  }
  return { city: null, state: null, remote: false, line: null as string | null };
}

/** Pasted text → rows. Jobs: title, company, location, pay, posted, link. People: name, "title at firm", location. */
export function parsePaste(text: string, kind: PasteKind): PastedRow[] {
  const rows: PastedRow[] = [];
  const seen = new Set<string>();
  for (const b of blocks(text)) {
    const data = b.filter((l) => !NOISE.test(l));
    if (data.length < 2) continue;
    const loc = location(data);
    const pay = (data.find((l) => PAY.test(l))?.match(PAY) || [null])[0];
    const posted = (data.find((l) => POSTED.test(l))?.match(POSTED) || [null])[0];
    const url = (b.join(" ").match(URL) || [null])[0];
    const phone = (b.join(" ").match(PHONE) || [null])[0];
    const email = (b.join(" ").match(EMAIL) || [null])[0];
    const text2 = data.filter((l) => l !== loc.line && !PAY.test(l) && !POSTED.test(l) && !URL.test(l));
    let row: PastedRow | null = null;
    if (kind === "jobs") {
      const [title, company] = text2;
      if (!title || !company) continue;
      row = { kind, name: company.replace(/\s+\d(?:\.\d)?\s*★?$/, ""), title, contact_name: null, ...pick(loc), pay, posted, url, phone, email };
    } else {
      const [person, headline] = text2;
      if (!person || !headline) continue;
      const at = headline.match(/^(.*?)\s+(?:at|@)\s+(.+)$/i);
      row = { kind, name: person.replace(/\s*\((?:he|she|they)\/\w+\)\s*/i, "").replace(/\s*[·•].*$/, ""), title: at ? at[1] : headline, contact_name: at ? at[2] : null, ...pick(loc), pay: null, posted: null, url, phone, email };
    }
    const k = `${row.name}|${row.title}|${row.city}`.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k); rows.push(row);
  }
  return rows;
}
const pick = (l: ReturnType<typeof location>) => ({ city: l.city, state: l.state, remote: l.remote });

const SOURCE_NAME: Record<Platform, string> = { advizorpro: "AdvizorPro", cfp_board: "CFP Board job board", indeed: "Indeed", linkedin: "LinkedIn" };
/** The why-now line for a pasted row. No opening lines. */
export function pasteWhyNow(r: PastedRow, platform: Platform, today = new Date()): string {
  const where = [r.city, r.state].filter(Boolean).join(", ") || (r.remote ? "Remote" : "");
  if (r.kind === "jobs") return `Posted '${r.title}'${where ? ` (${where})` : ""}${r.posted ? `, ${r.posted}` : ` by ${today.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}${r.pay ? `, ${r.pay}` : ""}. Source: ${SOURCE_NAME[platform]}${r.url ? ` (${r.url})` : ""}.`;
  return `${r.title || "Advisor"}${r.contact_name ? ` at ${r.contact_name}` : ""}${where ? ` (${where})` : ""} matched your ${SOURCE_NAME[platform]} search. Source: ${SOURCE_NAME[platform]}.`;
}
