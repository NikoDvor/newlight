// Team daily board (Dec 28 2026, Niko · Day 3): what each person on a firm's team did today, for managers.
// Pure; tested in src/test/teamDay.test.ts. Shown by FirmTeamToday on the firm dashboard (managers only).

export interface TdMember { user_id: string | null; full_name: string | null; email?: string | null; status?: string | null; title?: string | null; sells?: boolean | null; position?: string | null }
export interface TdOutcome { bdr_user_id: string; outcome: string; logged_at: string }
export interface TdMeeting { user_id: string; starts_at: string; created_at: string; attendance?: string | null; reschedule_count?: number | null }
export interface TdLead { user_id: string; callback_at?: string | null; created_at: string; called?: boolean | null; released_at?: string | null; pipeline_stage?: string | null }
export interface TdLogin { user_id: string; signed_in_at: string }

export interface TdRow {
  userId: string; name: string; title: string | null;
  signedIn: string | null; dials: number; contacts: number; booked: number; held: number; noShows: number;
  callbacksDue: number; callbacksMissed: number; newUntouched: number; lastActivity: string | null;
  flags: string[];
}

const NO_CONTACT = /didn.?t answer|no answer|voicemail|left a voicemail|wrong number|busy|disconnected|gatekeeper/i;
const HELD = /^(attended|held|showed|completed)$/i;
const NO_SHOW = /no.?show/i;

/** "Today" = [start, end) in the firm's time zone, passed in by the caller. */
export function teamDay(a: { members: TdMember[]; outcomes: TdOutcome[]; meetings: TdMeeting[]; leads: TdLead[]; logins: TdLogin[]; start: Date; end: Date; now?: Date }): TdRow[] {
  const now = a.now || new Date();
  const s = a.start.getTime(), e = a.end.getTime();
  const today = (iso?: string | null) => { if (!iso) return false; const t = Date.parse(iso); return t >= s && t < e; };
  const rows: TdRow[] = [];
  for (const m of a.members) {
    if (!m.user_id || /removed|paused|left/i.test(m.status || "")) continue;
    const u = m.user_id;
    const dialsL = a.outcomes.filter((o) => o.bdr_user_id === u && today(o.logged_at));
    const meets = a.meetings.filter((x) => x.user_id === u);
    const leads = a.leads.filter((l) => l.user_id === u && !l.released_at && !/won|lost/i.test(l.pipeline_stage || ""));
    const due = leads.filter((l) => l.callback_at && Date.parse(l.callback_at) < e);
    const missed = due.filter((l) => Date.parse(l.callback_at!) < now.getTime() - 15 * 60000);
    const signed = a.logins.filter((l) => l.user_id === u && today(l.signed_in_at)).map((l) => l.signed_in_at).sort()[0] || null;
    const acts = [...dialsL.map((o) => o.logged_at), ...meets.filter((x) => today(x.created_at)).map((x) => x.created_at)].sort();
    const row: TdRow = {
      userId: u, name: m.full_name || m.email || "Team member", title: m.title || null,
      signedIn: signed, dials: dialsL.length, contacts: dialsL.filter((o) => !NO_CONTACT.test(o.outcome)).length,
      booked: meets.filter((x) => today(x.created_at) && !x.reschedule_count).length,
      held: meets.filter((x) => today(x.starts_at) && HELD.test(x.attendance || "")).length,
      noShows: meets.filter((x) => today(x.starts_at) && NO_SHOW.test(x.attendance || "")).length,
      callbacksDue: due.length, callbacksMissed: missed.length,
      newUntouched: leads.filter((l) => !l.called && today(l.created_at)).length,
      lastActivity: acts.at(-1) || null, flags: [],
    };
    const seller = m.sells !== false;
    const hourIn = (now.getTime() - s) / 3600000;
    if (seller && !signed && hourIn >= 3 && now.getTime() < e) row.flags.push("Not signed in yet");
    if (row.callbacksMissed) row.flags.push(`${row.callbacksMissed} callback${row.callbacksMissed === 1 ? "" : "s"} overdue`);
    if (row.newUntouched) row.flags.push(`${row.newUntouched} new lead${row.newUntouched === 1 ? "" : "s"} not called`);
    if (seller && signed && !row.dials && hourIn >= 4) row.flags.push("No calls logged");
    rows.push(row);
  }
  return rows.sort((x, y) => y.flags.length - x.flags.length || y.dials - x.dials || x.name.localeCompare(y.name));
}

export function teamTotals(rows: TdRow[]) {
  return rows.reduce((t, r) => ({ dials: t.dials + r.dials, contacts: t.contacts + r.contacts, booked: t.booked + r.booked, held: t.held + r.held, noShows: t.noShows + r.noShows, missed: t.missed + r.callbacksMissed }),
    { dials: 0, contacts: 0, booked: 0, held: 0, noShows: 0, missed: 0 });
}

/** Start/end of "today" in a time zone. */
export function dayBounds(tz: string, now = new Date()): { start: Date; end: Date } {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  const [y, m, d] = ymd.split("-").map(Number);
  const at = (dd: number) => {
    const guess = Date.UTC(y, m - 1, dd);
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    const off = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - guess;
    return new Date(guess - off);
  };
  return { start: at(d), end: at(d + 1) };
}
