// Decisions for meetings a salesman adds, moves or removes by hand, and for the 15-minute salesman alert.
// Pure (no network, no database) so the rules are unit-tested in src/test/meetingSync.test.ts.

export interface MeetingRow {
  id: string;
  user_id: string | null;
  client_id?: string | null;
  lead_id?: string | null;
  source?: string | null;
  starts_at: string;
  ends_at?: string | null;
  attendance?: string | null;
  metadata?: Record<string, unknown> | null;
  zoom_meeting_id?: string | null;
  is_external?: boolean | null;
  recurrence_series_id?: string | null;
  rep_alert_15m_sent_at?: string | null;
  meeting_kind?: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validEmail(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return EMAIL_RE.test(s) ? s : null;
}
/** The client's email: what the salesman typed on the event, else the lead's. */
export function clientEmailFor(row: MeetingRow, leadEmail?: string | null): string | null {
  return validEmail(row.metadata?.email) ?? validEmail(leadEmail);
}
/** A meeting with a prospect = linked to a lead, or an attendee email was typed. "Lunch" has neither. */
export function isProspectMeeting(row: MeetingRow): boolean {
  return !!row.lead_id || !!validEmail(row.metadata?.email);
}
const inactive = (row: MeetingRow) => row.attendance === "cancelled" || row.attendance === "rescheduled";
/** The checkbox "Email the client a Zoom invite": only an explicit OFF (false) stops client emails. */
export function clientEmailsAllowed(meta: Record<string, unknown> | null | undefined): boolean {
  return meta?.notify_client !== false;
}

export type CreatePlan =
  | { act: false; reason: string }
  | { act: true; emailClient: boolean; clientEmail: string | null };

/** A hand-added meeting just saved: does it get a Zoom meeting, and is the client emailed? */
export function planCreate(row: MeetingRow, leadEmail: string | null | undefined, nowMs: number): CreatePlan {
  if (row.client_id) return { act: false, reason: "client_workspace" };
  if (row.source !== "manual") return { act: false, reason: "not_manual" };
  // A public meeting-link booking is confirmed by the booking flow itself (its own Zoom + emails).
  if ((row.metadata as Record<string, unknown> | null | undefined)?.via === "meeting_link") return { act: false, reason: "booked_by_link" };
  if (row.zoom_meeting_id) return { act: false, reason: "already_has_zoom" };
  if (row.is_external) return { act: false, reason: "away_from_zoom" };
  if (row.recurrence_series_id) return { act: false, reason: "recurring" };
  if (inactive(row)) return { act: false, reason: "cancelled" };
  if (!(new Date(row.starts_at).getTime() > nowMs)) return { act: false, reason: "in_the_past" };
  if (!isProspectMeeting(row)) return { act: false, reason: "internal_event" };
  const clientEmail = clientEmailFor(row, leadEmail);
  return { act: true, clientEmail, emailClient: !!clientEmail && clientEmailsAllowed(row.metadata) };
}

export type UpdatePlan =
  | { act: false; reason: string }
  | { act: true; updateZoom: boolean; emailClient: boolean; clientEmail: string | null };

/** A meeting's time changed in place. The client hears about it only if we invited them (hand-added + box ticked). */
export function planUpdate(row: MeetingRow, leadEmail: string | null | undefined, nowMs: number): UpdatePlan {
  if (row.client_id) return { act: false, reason: "client_workspace" };
  if (inactive(row)) return { act: false, reason: "cancelled" };
  if (!(new Date(row.starts_at).getTime() > nowMs)) return { act: false, reason: "in_the_past" };
  const clientEmail = clientEmailFor(row, leadEmail);
  const invited = row.source === "manual" && !!row.metadata?.client_invited_at;
  return { act: true, updateZoom: !!row.zoom_meeting_id, clientEmail, emailClient: invited && !!clientEmail && clientEmailsAllowed(row.metadata) };
}

/**
 * A meeting was cancelled or deleted. The Zoom meeting goes too — unless another live meeting still uses the same
 * Zoom link (a rescheduled copy keeps the old link until its new one is ready) or the time has already passed.
 */
export function planCancel(snap: MeetingRow, otherLiveMeetingUsesZoom: boolean, nowMs: number): { deleteZoom: boolean; emailRep: boolean } {
  const future = new Date(snap.starts_at).getTime() > nowMs;
  return { deleteZoom: future && !!snap.zoom_meeting_id && !otherLiveMeetingUsesZoom, emailRep: future && !!snap.user_id };
}

export const REP_ALERT_WINDOW_MIN = 15.5;
/** "Starting in 15 min" email to the salesman: NewLight sales meetings with a prospect, once. */
export function shouldAlertRep(row: MeetingRow, nowMs: number): boolean {
  if (row.client_id || row.rep_alert_15m_sent_at || !row.user_id) return false;
  if (row.source === "dialer" || inactive(row) || !isProspectMeeting(row)) return false;
  const mins = (new Date(row.starts_at).getTime() - nowMs) / 60000;
  return mins > 0 && mins <= REP_ALERT_WINDOW_MIN;
}
export function minutesUntil(startsAt: string, nowMs: number): number {
  return Math.max(1, Math.round((new Date(startsAt).getTime() - nowMs) / 60000));
}

/** How many times a queue item is tried before we carry on without Zoom / give up. */
export const MAX_SYNC_ATTEMPTS = 3;

// ── Client check-ins (Dec 18 2026, Niko) ──
// NewLight's service check-ins with a live client (bdr_calendar_events with client_id + meeting_kind 'service', made
// by the Recurring Meetings tab or Pay & Sign). Each gets its own Zoom meeting. The client is emailed a confirmation
// with the Zoom link and a calendar invite for the first upcoming meeting of a series (one email, not twelve; each
// reminder carries that meeting's link), and is always told when a check-in moves or is cancelled.
export const isServiceCheckin = (row: MeetingRow) => !!row.client_id && row.meeting_kind === "service";

export type ServiceCreatePlan = { act: false; reason: string } | { act: true; emailClient: boolean; clientEmail: string | null };
/** `firstOfSeries`: this row is the earliest upcoming, still-pending meeting of its series (true when not in a series). */
export function planServiceCreate(row: MeetingRow, firstOfSeries: boolean, nowMs: number): ServiceCreatePlan {
  if (!isServiceCheckin(row)) return { act: false, reason: "not_checkin" };
  if (row.zoom_meeting_id) return { act: false, reason: "already_has_zoom" };
  if (row.is_external) return { act: false, reason: "away_from_zoom" };
  if (inactive(row)) return { act: false, reason: "cancelled" };
  if (!(new Date(row.starts_at).getTime() > nowMs)) return { act: false, reason: "in_the_past" };
  const clientEmail = validEmail(row.metadata?.email);
  return { act: true, clientEmail, emailClient: firstOfSeries && !!clientEmail && clientEmailsAllowed(row.metadata) };
}
export function planServiceUpdate(row: MeetingRow, nowMs: number): { act: false; reason: string } | { act: true; updateZoom: boolean; emailClient: boolean; clientEmail: string | null } {
  if (!isServiceCheckin(row)) return { act: false, reason: "not_checkin" };
  if (inactive(row)) return { act: false, reason: "cancelled" };
  if (!(new Date(row.starts_at).getTime() > nowMs)) return { act: false, reason: "in_the_past" };
  const clientEmail = validEmail(row.metadata?.email);
  return { act: true, updateZoom: !!row.zoom_meeting_id, clientEmail, emailClient: !!clientEmail && clientEmailsAllowed(row.metadata) };
}
export function planServiceCancel(snap: MeetingRow, nowMs: number): { deleteZoom: boolean; emailClient: boolean; clientEmail: string | null } {
  const future = new Date(snap.starts_at).getTime() > nowMs;
  const clientEmail = validEmail(snap.metadata?.email);
  return { deleteZoom: future && !!snap.zoom_meeting_id, emailClient: future && !!clientEmail && clientEmailsAllowed(snap.metadata), clientEmail };
}

/** Renew a check-in series when its newest meeting is under 21 days away (12 more, same spacing). Pure; tested. */
export function renewPlan(last: { starts_at: string; ends_at?: string | null; recurrence_frequency?: string | null; metadata?: Record<string, unknown> | null }, nowMs: number, count = 12) {
  const start = new Date(last.starts_at).getTime();
  if (last.metadata?.series_renewed_at || start - nowMs > 21 * 86400_000 || start < nowMs - 30 * 86400_000) return { plan: false, next: [] as { starts_at: string; ends_at: string }[] };
  const len = last.ends_at ? new Date(last.ends_at).getTime() - start : 30 * 60000;
  const step = (last.recurrence_frequency === "biweekly" ? 14 : 7) * 86400_000;
  const next: { starts_at: string; ends_at: string }[] = [];
  let t = start;
  while (next.length < count) { t += step; if (t > nowMs) next.push({ starts_at: new Date(t).toISOString(), ends_at: new Date(t + len).toISOString() }); }
  return { plan: true, next };
}
