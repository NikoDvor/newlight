// Calendar invites (.ics, RFC 5545) for NewLight sales meetings. Pure: no runtime-specific APIs, unit-tested
// from src/test/meetingSync.test.ts.
//
// One meeting keeps ONE UID for its whole life, so a calendar app replaces the entry instead of adding a second:
//   - first invite: SEQUENCE 0, METHOD REQUEST
//   - a new time:   same UID, higher SEQUENCE
//   - cancelled:    same UID, higher SEQUENCE, METHOD CANCEL
// The UID and the last SEQUENCE travel in the event's metadata (ics_uid / ics_seq), which a rescheduled copy inherits.

export type IcsMethod = "REQUEST" | "CANCEL" | "PUBLISH";
export const ICS_ORGANIZER = "team@newlightgen.com";

export interface IcsArgs {
  uid: string;
  method?: IcsMethod;
  sequence?: number;
  title: string;
  startsAt: string;
  endsAt: string;
  description?: string;
  location?: string;
  /** Adds ORGANIZER + ATTENDEE so mail apps treat it as an invitation for this person. */
  attendeeEmail?: string;
  attendeeName?: string;
  /** Minutes before the start for a pop-up reminder (salesman invites). */
  alarmMinutes?: number;
  now?: Date;
  /** White label (Dec 26 2026): a firm's invite is organized by its salesperson under the firm's name. */
  organizerName?: string;
  organizerEmail?: string;
}

export function icsEscape(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
export function icsStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
/** Lines longer than 75 characters continue on the next line after a space (Zoom host links are long). */
export function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) parts.push(" " + line.slice(i, i + 74));
  return parts.join("\r\n");
}

export function buildIcs(a: IcsArgs): string {
  const method = a.method ?? "PUBLISH";
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", a.organizerName ? "PRODID:-//Calendar//Booking//EN" : "PRODID:-//NewLight//Booking//EN", "CALSCALE:GREGORIAN", `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${a.uid}`,
    `SEQUENCE:${Math.max(0, Math.floor(a.sequence ?? 0))}`,
    `DTSTAMP:${icsStamp(a.now ?? new Date())}`,
    `DTSTART:${icsStamp(new Date(a.startsAt))}`,
    `DTEND:${icsStamp(new Date(a.endsAt))}`,
    `SUMMARY:${icsEscape(a.title)}`,
    `STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`,
  ];
  if (a.description) lines.push(`DESCRIPTION:${icsEscape(a.description)}`);
  if (a.location) lines.push(`LOCATION:${icsEscape(a.location)}`);
  if (a.attendeeEmail) {
    lines.push(`ORGANIZER;CN=${icsEscape(a.organizerName || "NewLight")}:mailto:${a.organizerEmail || ICS_ORGANIZER}`);
    lines.push(`ATTENDEE;CN=${icsEscape(a.attendeeName || a.attendeeEmail)};ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${a.attendeeEmail}`);
  }
  if (a.alarmMinutes && method !== "CANCEL") {
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Meeting starting soon", `TRIGGER:-PT${Math.floor(a.alarmMinutes)}M`, "END:VALARM");
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

type Meta = Record<string, unknown> | null | undefined;
export function icsUid(eventId: string, meta: Meta): string {
  const saved = typeof meta?.ics_uid === "string" ? meta.ics_uid.trim() : "";
  return saved || `${eventId}@newlight-app.com`;
}
/** The SEQUENCE the last invite went out with (0 when none was recorded). */
export function icsSeq(meta: Meta): number {
  const n = Number(meta?.ics_seq);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function toBase64Utf8(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export interface MailAttachment { filename: string; content: string; content_type?: string }
export function icsAttachment(ics: string, method: IcsMethod, filename = "invite.ics"): MailAttachment {
  return { filename, content: toBase64Utf8(ics), content_type: `text/calendar; charset=utf-8; method=${method}` };
}

export interface RepInviteArgs {
  eventId: string;
  meta: Meta;
  title: string;
  startsAt: string;
  endsAt: string;
  repEmail: string;
  repName?: string | null;
  joinUrl?: string | null;
  startUrl?: string | null;
  /** Lines shown above the links, e.g. "Prospect: Jane Roe · Acme Wealth", "Phone: …". */
  details?: Array<string | null | undefined | false>;
  /** Defaults to the saved sequence (first invite) — pass icsSeq(meta) + 1 for a moved or cancelled meeting. */
  sequence?: number;
  cancel?: boolean;
  now?: Date;
}

/**
 * The salesman's calendar invite: Zoom host (start) link in the description, the join link as the location.
 * Returns the attachment plus the uid/sequence to save back on the event (ics_uid / ics_seq).
 */
export function repInvite(a: RepInviteArgs): { attachment: MailAttachment; uid: string; sequence: number; ics: string } {
  const uid = icsUid(a.eventId, a.meta);
  const sequence = a.sequence ?? icsSeq(a.meta);
  const method: IcsMethod = a.cancel ? "CANCEL" : "REQUEST";
  const description = [
    ...(a.details ?? []).filter(Boolean) as string[],
    a.startUrl ? `Zoom host link (start the meeting): ${a.startUrl}` : "",
    a.joinUrl ? `Zoom join link (the client's): ${a.joinUrl}` : "",
  ].filter(Boolean).join("\n");
  const ics = buildIcs({
    uid, method, sequence, title: a.title, startsAt: a.startsAt, endsAt: a.endsAt,
    description: description || undefined, location: a.joinUrl || undefined,
    attendeeEmail: a.repEmail, attendeeName: a.repName || undefined, alarmMinutes: 15, now: a.now,
  });
  return { attachment: icsAttachment(ics, method), uid, sequence, ics };
}

/** A firm prospect's calendar invite (Dec 26 2026, white label): organized by the firm's salesperson under the firm's
 *  name, never NewLight's. Sent with the confirm / moved / cancelled emails; one UID per meeting, sequence =
 *  reschedule_count so a move or cancel replaces the entry. Null for reminder steps. */
export function firmProspectInvite(a: {
  eventId: string; step: string; startsAt: string; endsAt?: string | null; firm: string; repName?: string | null; repEmail?: string | null;
  prospectEmail: string; prospectName?: string | null; joinUrl?: string | null; sequence?: number | null; now?: Date;
}): MailAttachment | null {
  if (!["confirm", "moved", "cancelled"].includes(a.step) || !a.repEmail) return null;
  const method: IcsMethod = a.step === "cancelled" ? "CANCEL" : "REQUEST";
  const end = a.endsAt || new Date(new Date(a.startsAt).getTime() + 30 * 60000).toISOString();
  const ics = buildIcs({
    uid: `firm-${a.eventId}@calendar`, method, sequence: Math.max(0, a.sequence || 0) + (a.step === "cancelled" ? 1 : 0),
    title: `${a.firm}${a.repName ? ` · Meeting with ${a.repName}` : " · Meeting"}`, startsAt: a.startsAt, endsAt: end,
    description: a.joinUrl ? `Join: ${a.joinUrl}` : undefined, location: a.joinUrl || undefined,
    attendeeEmail: a.prospectEmail, attendeeName: a.prospectName || undefined, alarmMinutes: 30, now: a.now,
    organizerName: a.repName ? `${a.repName} · ${a.firm}` : a.firm, organizerEmail: a.repEmail,
  });
  return icsAttachment(ics, method);
}
