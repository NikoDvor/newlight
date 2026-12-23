/**
 * Lead Organization — every touch on a lead, merged into one timeline from data the app already keeps:
 *   calls     → lead.outcome_history (My Leads / Dialer outcomes) + bdr_call_outcomes + nl_bdr_dial_log (dialed, no outcome)
 *   texts     → nl_lead_texts (texted from the Dialer) + nl_text_leads.text_sent_at (Text & LinkedIn page)
 *   LinkedIn  → nl_text_leads.li_sent_at / li_accepted_at
 *   meetings  → bdr_calendar_events (non-dialer)
 *   manual    → crm_activities (related_type 'bdr_lead'): texts/emails/LinkedIn sent by hand, "they replied", notes
 */

export type Channel = "call" | "text" | "linkedin" | "email" | "meeting" | "reply" | "note" | "form";
export interface Touch { at: string; channel: Channel; label: string; reached?: boolean; outbound: boolean }

/** Call outcomes where nobody was actually spoken to. Everything else on a call counts as a real conversation. */
const NO_CONTACT = [
  "didn't answer", "owner wasn't there", "left owner a message", "gatekeeper", "gatekeeper blocked", "didn't get past gatekeeper",
  "bad number / no answer", "business closed", "called", "mark dialed", "dialed", "no answer", "voicemail", "left a voicemail",
];
export const isConversation = (label: string) => !NO_CONTACT.includes(label.trim().toLowerCase());

/** Outcomes that make a lead "dead" (lost / closed / unreachable). */
// Keep in step with nl_is_dead_label() in the database (drizzle/migrations/0085_dead_lead_stage.sql).
export const DEAD_LABELS = [
  "lost", "not interested", "wasn't interested — firm no", "didn't see the value", "don't see the value",
  "already has a marketing company", "already have someone", "in-house team", "business closed",
  "bad number / no answer", "wrong contact — not decision maker",
  // recruiter accounts (Dec 23 2026)
  "not hiring", "already use a recruiter", "hire in-house", "fee too high",
];
/** Dead because the data is wrong — fix the record instead of reviving. */
export const REPAIR_LABELS = ["business closed", "bad number / no answer", "wrong contact — not decision maker"];

/** When a dead lead should come back, by why it died (days after it died). null = don't revive (fix data). */
export function reviveAfterDays(reason: string): { days: number | null; angle: string } {
  const r = reason.toLowerCase();
  if (REPAIR_LABELS.includes(r)) return { days: null, angle: "Fix the contact details instead of reviving" };
  if (/already use a recruiter/.test(r)) return { days: 75, angle: "Ask for the role their current recruiter hasn't filled" };
  if (/hire in-house/.test(r)) return { days: 75, angle: "Offer help on the hardest-to-fill role only" };
  if (/not hiring/.test(r)) return { days: 90, angle: "Ask what roles next quarter's hiring plan has" };
  if (/fee too high/.test(r)) return { days: 60, angle: "Lead with the cost of the empty seat and the replacement guarantee" };
  if (/think|stall|need to talk|reach out/.test(r)) return { days: 7, angle: "Recap their numbers and ask for a 15-minute decision call" };
  if (/already|in-house|status quo|someone/.test(r)) return { days: 75, angle: "Offer a second-opinion audit before their current contract renews" };
  if (/price|pricing|expensive|cost|value/.test(r)) return { days: 45, angle: "Lead with the commission-based Growth package and their ROI numbers" };
  if (/bad experience|trust|proof/.test(r)) return { days: 21, angle: "Share a case study from a similar firm, offer a reference call" };
  if (/gatekeeper|wall/.test(r)) return { days: 5, angle: "Different time of day; ask the gatekeeper for the owner's direct line" };
  if (/not interested|firm no|lost/.test(r)) return { days: 75, angle: "New angle on a new channel — one revive only" };
  return { days: 30, angle: "Fresh touch on a channel you haven't used yet" };
}

const minutes = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 60_000;

export interface TouchSources {
  outcomeHistory: { label: string; timestamp: string }[] | null;
  callOutcomes: { outcome: string | null; logged_at: string }[];
  dials: { dialed_at: string }[];
  dialerTexts: { created_at: string }[];
  outreach: { text_sent_at: string | null; li_sent_at: string | null; li_accepted_at: string | null; outcome: string | null; outcome_at: string | null; outcome_channel: string | null }[];
  meetings: { starts_at: string; meeting_kind: string | null; attendance: string | null }[];
  manual: { activity_type: string; activity_note: string | null; created_at: string }[];
}

export function buildTouches(s: TouchSources): Touch[] {
  const out: Touch[] = [];
  const calls: Touch[] = [];
  for (const h of s.outcomeHistory || []) {
    if (!h?.timestamp || !h.label) continue;
    if (/^(form|stage|lost at)/i.test(h.label)) continue;
    calls.push({ at: h.timestamp, channel: "call", label: h.label, reached: isConversation(h.label), outbound: true });
  }
  for (const c of s.callOutcomes) {
    const label = c.outcome || "Called";
    if (calls.some((x) => x.label.toLowerCase() === label.toLowerCase() && minutes(x.at, c.logged_at) < 3)) continue;
    calls.push({ at: c.logged_at, channel: "call", label, reached: isConversation(label), outbound: true });
  }
  for (const d of s.dials) {
    if (calls.some((x) => minutes(x.at, d.dialed_at) < 10)) continue;
    calls.push({ at: d.dialed_at, channel: "call", label: "Dialed", reached: false, outbound: true });
  }
  out.push(...calls);
  for (const t of s.dialerTexts) out.push({ at: t.created_at, channel: "text", label: "Texted from the Dialer", outbound: true });
  for (const o of s.outreach) {
    if (o.text_sent_at) out.push({ at: o.text_sent_at, channel: "text", label: "Text sent", outbound: true });
    if (o.li_sent_at) out.push({ at: o.li_sent_at, channel: "linkedin", label: "LinkedIn request / message sent", outbound: true });
    if (o.li_accepted_at) out.push({ at: o.li_accepted_at, channel: "reply", label: "Accepted on LinkedIn", reached: true, outbound: false });
    if (o.outcome && o.outcome_at) out.push({ at: o.outcome_at, channel: "reply", label: `Replied (${o.outcome_channel || "message"}): ${o.outcome}`, reached: true, outbound: false });
  }
  for (const m of s.meetings) {
    const kind = m.meeting_kind ? m.meeting_kind.replace("_", "-") : "meeting";
    const att = m.attendance && m.attendance !== "pending" ? ` · ${m.attendance.replace("_", " ")}` : "";
    out.push({ at: m.starts_at, channel: "meeting", label: `${kind[0].toUpperCase()}${kind.slice(1)} meeting${att}`, reached: m.attendance === "attended", outbound: true });
  }
  for (const a of s.manual) {
    const t = a.activity_type;
    const ch: Channel = t === "reply" ? "reply" : (["text", "linkedin", "email", "call", "note"].includes(t) ? t : "note") as Channel;
    out.push({ at: a.created_at, channel: ch, label: a.activity_note || ch, reached: ch === "reply" || undefined, outbound: ch !== "reply" && ch !== "note" });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export interface TouchSummary {
  total: number; calls: number; texts: number; linkedin: number; emails: number; meetings: number; replies: number;
  reached: boolean; lastTouch: Touch | null; lastOutbound: Touch | null; lastReply: Touch | null; killedEarly: boolean;
}
export function summarize(t: Touch[]): TouchSummary {
  const c = (ch: Channel) => t.filter((x) => x.channel === ch).length;
  const outbound = t.filter((x) => x.outbound);
  const calls = c("call");
  const lastReply = t.find((x) => x.channel === "reply") || null;
  return {
    total: outbound.length, calls, texts: c("text"), linkedin: c("linkedin"), emails: c("email"), meetings: c("meeting"), replies: c("reply"),
    reached: t.some((x) => x.reached), lastTouch: t[0] || null, lastOutbound: outbound[0] || null, lastReply,
    killedEarly: calls < 6 && outbound.length < 8,
  };
}

export const CHANNEL_LABEL: Record<Channel, string> = {
  call: "Call", text: "Text", linkedin: "LinkedIn", email: "Email", meeting: "Meeting", reply: "Reply", note: "Note", form: "Form",
};
export const ago = (iso: string | null | undefined, now = Date.now()) => {
  if (!iso) return "never";
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
};
