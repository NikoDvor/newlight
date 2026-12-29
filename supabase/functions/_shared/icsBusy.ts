// Calendar links (Dec 28 2026, Niko · Day 3). Pure; tested in src/test/icsBusy.test.ts.
//  busyBlocks: a pasted iCal file (Google "secret address", Outlook "publish", Apple) → busy times in the next N days.
//    Handles UTC, TZID and all-day dates, cancelled / free events, and simple repeats (DAILY / WEEKLY with BYDAY,
//    INTERVAL, COUNT, UNTIL, EXDATE). Titles are never kept — only start and end.
//  feedIcs: a person's meetings → a calendar file they subscribe to.

export interface Block { s: string; e: string }

const unfold = (t: string) => t.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");

/** Wall-clock time in a zone → UTC instant. */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const off = (t: number) => {
      const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - t;
    };
    const o1 = off(guess);
    const o2 = off(guess - o1);
    return new Date(guess - o2);
  } catch { return new Date(guess); }
}

/** One DTSTART/DTEND line → { at, allDay }. */
export function parseIcsDate(params: string, value: string, fallbackTz = "UTC"): { at: Date; allDay: boolean } | null {
  const v = value.trim();
  const tz = /TZID=("?)([^;:"]+)\1/i.exec(params)?.[2] || fallbackTz;
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m || /VALUE=DATE(?!-)/i.test(params)) {
    m = m || /^(\d{4})(\d{2})(\d{2})/.exec(v);
    if (!m) return null;
    return { at: zonedToUtc(+m[1], +m[2], +m[3], 0, 0, 0, tz), allDay: true };
  }
  m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) return null;
  if (m[7] === "Z") return { at: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])), allDay: false };
  return { at: zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6], tz), allDay: false };
}

function localParts(at: Date, tz: string) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
    return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
  } catch { return { y: at.getUTCFullYear(), mo: at.getUTCMonth() + 1, d: at.getUTCDate(), h: at.getUTCHours(), mi: at.getUTCMinutes(), s: at.getUTCSeconds() }; }
}

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export function busyBlocks(ics: string, opts: { now?: Date; days?: number; tz?: string; max?: number } = {}): Block[] {
  const now = opts.now || new Date();
  const until = new Date(now.getTime() + (opts.days ?? 60) * 86400000);
  const from = new Date(now.getTime() - 86400000);
  const calTz = /^X-WR-TIMEZONE:(.+)$/m.exec(unfold(ics))?.[1]?.trim() || opts.tz || "UTC";
  const out: Block[] = [];
  const max = opts.max ?? 3000;
  for (const raw of unfold(ics).split("BEGIN:VEVENT").slice(1)) {
    const ev = raw.split("END:VEVENT")[0];
    const lines = ev.split("\n");
    const get = (k: string) => lines.find((l) => new RegExp(`^${k}[;:]`, "i").test(l));
    const split = (l?: string) => { if (!l) return null; const i = l.indexOf(":"); return { p: l.slice(0, i), v: l.slice(i + 1) }; };
    if (/^STATUS:CANCELLED/im.test(ev) || /^TRANSP:TRANSPARENT/im.test(ev)) continue;
    const ds = split(get("DTSTART")); if (!ds) continue;
    const start = parseIcsDate(ds.p, ds.v, calTz); if (!start) continue;
    const de = split(get("DTEND"));
    let end = de ? parseIcsDate(de.p, de.v, calTz)?.at : null;
    if (!end) {
      const dur = /^DURATION:P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/im.exec(ev);
      const ms = dur ? ((+(dur[1] || 0)) * 86400 + (+(dur[2] || 0)) * 3600 + (+(dur[3] || 0)) * 60) * 1000 : (start.allDay ? 86400000 : 3600000);
      end = new Date(start.at.getTime() + ms);
    }
    const len = Math.max(0, end.getTime() - start.at.getTime());
    if (!len) continue;
    const ex = new Set(lines.filter((l) => /^EXDATE/i.test(l)).flatMap((l) => { const x = split(l)!; return x.v.split(",").map((v) => parseIcsDate(x.p, v, calTz)?.at.getTime()).filter(Boolean) as number[]; }));
    const push = (at: Date) => {
      if (ex.has(at.getTime())) return;
      const e = new Date(at.getTime() + len);
      if (e > from && at < until && out.length < max) out.push({ s: at.toISOString(), e: e.toISOString() });
    };
    const rr = /^RRULE:(.+)$/im.exec(ev)?.[1];
    if (!rr) { push(start.at); continue; }
    const r = Object.fromEntries(rr.split(";").map((kv) => kv.split("=") as [string, string]));
    const freq = (r.FREQ || "").toUpperCase();
    const step = Math.max(1, +(r.INTERVAL || 1));
    const count = r.COUNT ? +r.COUNT : Infinity;
    const endBy = r.UNTIL ? parseIcsDate("", r.UNTIL, calTz)?.at ?? until : until;
    const stop = endBy < until ? endBy : until;
    if (freq !== "DAILY" && freq !== "WEEKLY") { push(start.at); continue; } // monthly/yearly: first one only
    const byday = (r.BYDAY || "").split(",").map((d) => DAYS.indexOf(d.replace(/^[+-]?\d+/, "").toUpperCase())).filter((d) => d >= 0);
    // Repeat on the event's own wall clock (so 9 AM stays 9 AM across daylight-saving changes).
    const evTz = /TZID=("?)([^;:"]+)\1/i.exec(ds.p)?.[2] || (/Z$/.test(ds.v.trim()) ? "UTC" : calTz);
    const lp = localParts(start.at, evTz);
    const dayMs = 86400000;
    const base0 = Date.UTC(lp.y, lp.mo - 1, lp.d);
    const wd0 = new Date(base0).getUTCDay();
    const occ = (dayOffset: number) => {
      const d = new Date(base0 + dayOffset * dayMs);
      return start.allDay ? zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0, 0, evTz)
        : zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), lp.h, lp.mi, lp.s, evTz);
    };
    let n = 0;
    for (let i = 0; i < 3000 && n < count; i++) {
      if (freq === "DAILY") {
        const at = occ(i * step);
        if (at > stop) break;
        n++; push(at); continue;
      }
      const weekOff = i * step * 7;
      if (occ(weekOff).getTime() - 7 * dayMs > stop.getTime()) break;
      const list = [...new Set(byday.length ? byday : [wd0])].sort((a, b) => ((a - wd0 + 7) % 7) - ((b - wd0 + 7) % 7));
      for (const d of list) {
        const at = occ(weekOff + ((d - wd0 + 7) % 7));
        if (at < start.at) continue;
        if (at > stop || n >= count) break;
        n++; push(at);
      }
    }
  }
  return out.sort((a, b) => a.s.localeCompare(b.s));
}

const icsTime = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (l: string) => { const out: string[] = []; let s = l; while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); } out.push(s); return out.join("\r\n"); };

export interface FeedEvent { id: string; title: string | null; starts_at: string; ends_at: string | null; join_url: string | null; updated_at?: string | null }
export function feedIcs(name: string, events: FeedEvent[], now = new Date()): string {
  const stamp = icsTime(now.toISOString());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Calendar feed//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for (const e of events) {
    const end = e.ends_at || new Date(new Date(e.starts_at).getTime() + 3600000).toISOString();
    lines.push("BEGIN:VEVENT", `UID:${e.id}@calendar-feed`, `DTSTAMP:${stamp}`,
      `LAST-MODIFIED:${icsTime(new Date(e.updated_at || now.toISOString()).toISOString())}`,
      `DTSTART:${icsTime(new Date(e.starts_at).toISOString())}`, `DTEND:${icsTime(new Date(end).toISOString())}`,
      `SUMMARY:${esc(e.title || "Meeting")}`);
    if (e.join_url && /^https:\/\//.test(e.join_url)) lines.push(`LOCATION:${esc(e.join_url)}`, `URL:${e.join_url}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
