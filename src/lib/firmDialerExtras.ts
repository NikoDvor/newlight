// Firm Dialer extras (Dec 23 2026, Niko · claude/sub-account-dialer-build-plan-2026-12-23.md features #1, #2, #4, #7, #9, #10, map).
// Pure — tested in src/test/firmDialerExtras.test.ts. Nothing here sends anything or invents a fact.

/* ───────────── #10 Team speed board ───────────── */
export interface SbLead { id: string; user_id: string; created_at: string; received_at?: string | null; lead_source?: string | null; source_type?: string | null; contact_basis?: string | null; released_at?: string | null }
export interface SbOutcome { lead_id: string | null; bdr_user_id: string; outcome: string; logged_at: string | null }
export interface SbMeeting { user_id: string; created_at: string; lead_id?: string | null; reschedule_count?: number | null; meeting_kind?: string | null }
export interface SpeedRow { userId: string; leads: number; inbound: number; touched: number; untouched: number; medianFirstMin: number | null; within5: number | null; dials: number; contacts: number; contactRate: number | null; meetings: number }

const NO_CONTACT = /didn.?t answer|no answer|voicemail|left a voicemail|wrong number|busy|disconnected|gatekeeper/i;
const isInboundLead = (l: SbLead) => l.contact_basis === "inquiry" || l.contact_basis === "consented" || /form|inbound|webhook|vendor|website|campaign|referral|ads?\b|google|meta|facebook/i.test(`${l.lead_source || ""} ${l.source_type || ""}`);
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** One row per salesperson for leads that arrived in [from, to). Speed counts inbound leads only (that's what speed-to-lead means). */
export function speedBoard(leads: SbLead[], outcomes: SbOutcome[], meetings: SbMeeting[], from: Date, to: Date, goal = 5): SpeedRow[] {
  const inRange = (iso?: string | null) => !!iso && Date.parse(iso) >= from.getTime() && Date.parse(iso) < to.getTime();
  const first = new Map<string, number>();
  for (const o of outcomes) if (o.lead_id && o.logged_at) { const t = Date.parse(o.logged_at); const p = first.get(o.lead_id); if (p == null || t < p) first.set(o.lead_id, t); }
  const users = new Set<string>([...leads.map((l) => l.user_id), ...outcomes.map((o) => o.bdr_user_id)]);
  return [...users].map((u) => {
    const mine = leads.filter((l) => l.user_id === u && inRange(l.received_at || l.created_at));
    const inbound = mine.filter(isInboundLead);
    const mins = inbound.map((l) => { const f = first.get(l.id); return f == null ? null : Math.max(0, (f - Date.parse(l.received_at || l.created_at)) / 60000); }).filter((x): x is number => x != null);
    const dials = outcomes.filter((o) => o.bdr_user_id === u && inRange(o.logged_at));
    const contacts = dials.filter((o) => !NO_CONTACT.test(o.outcome)).length;
    const touched = mine.filter((l) => first.has(l.id)).length;
    return {
      userId: u, leads: mine.length, inbound: inbound.length, touched, untouched: mine.filter((l) => !l.released_at && !first.has(l.id)).length,
      medianFirstMin: median(mins), within5: inbound.length ? mins.filter((m) => m <= goal).length / inbound.length : null,
      dials: dials.length, contacts, contactRate: dials.length ? contacts / dials.length : null,
      meetings: meetings.filter((m) => m.user_id === u && !m.reschedule_count && inRange(m.created_at)).length,
    };
  }).filter((r) => r.leads || r.dials || r.meetings).sort((a, b) => (a.medianFirstMin ?? 1e9) - (b.medianFirstMin ?? 1e9) || b.dials - a.dials);
}
export const fmtMinutes = (m: number | null) => m == null ? "—" : m < 1 ? "<1 min" : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} d`;

/* ───────────── #1 "Your client works there" ───────────── */
export interface MHousehold { id: string; name: string; kind?: string | null; status?: string | null; primary_email?: string | null; city?: string | null; state?: string | null; notes?: string | null; tags?: string[] | null; advisor_user_id?: string | null }
export interface MMember { household_id: string; full_name?: string | null; email?: string | null }
export interface ClientMatch { householdId: string; name: string; status?: string | null; why: string; strength: "strong" | "medium" }

const FREE_MAIL = /^(gmail|yahoo|hotmail|outlook|aol|icloud|me|msn|live|comcast|verizon|att|sbcglobal|protonmail|proton|ymail|mail|gmx)\./i;
export const emailDomain = (e?: string | null) => { const d = String(e || "").toLowerCase().split("@")[1]?.trim(); return d && !FREE_MAIL.test(d) ? d : null; };
const STOP = /\b(inc|llc|ltd|co|corp|corporation|company|group|the|of|plc|lp|llp|pc|pllc|holdings)\b/g;
export const companyKey = (s?: string | null) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").replace(STOP, " ").replace(/\s+/g, " ").trim();

/** Which of the firm's own clients are tied to this lead's company. Inside one firm only. */
export function matchClients(lead: { business_name?: string | null; owner_name?: string | null; email?: string | null; website?: string | null; intake?: any }, households: MHousehold[], members: MMember[]): ClientMatch[] {
  const company = companyKey(lead.intake?.company || lead.business_name);
  const personLead = companyKey(lead.business_name) === companyKey(lead.owner_name);
  const dom = emailDomain(lead.email) || (lead.website ? String(lead.website).toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0] : null);
  const out = new Map<string, ClientMatch>();
  const put = (h: MHousehold, why: string, strength: ClientMatch["strength"]) => { const p = out.get(h.id); if (!p || (p.strength === "medium" && strength === "strong")) out.set(h.id, { householdId: h.id, name: h.name, status: h.status, why, strength }); };
  const byId = new Map(households.map((h) => [h.id, h]));
  if (dom) {
    for (const h of households) if (emailDomain(h.primary_email) === dom) put(h, `Uses @${dom}`, "strong");
    for (const m of members) { const h = byId.get(m.household_id); if (h && emailDomain(m.email) === dom) put(h, `${m.full_name || "A member"} uses @${dom}`, "strong"); }
  }
  if (company.length >= 4 && !personLead) {
    const re = new RegExp(`\\b${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    for (const h of households) {
      if (h.kind === "business" && companyKey(h.name) === company) put(h, "Same company is your client", "strong");
      else if (re.test(companyKey(`${h.notes || ""} ${(h.tags || []).join(" ")}`))) put(h, `"${lead.intake?.company || lead.business_name}" in their notes`, "medium");
    }
  }
  return [...out.values()].sort((a, b) => (a.strength === b.strength ? 0 : a.strength === "strong" ? -1 : 1)).slice(0, 5);
}

/* ───────────── #4 Lead journey ───────────── */
export interface WebEvent { event_type: string; path?: string | null; referrer_host?: string | null; utm_source?: string | null; utm_medium?: string | null; utm_campaign?: string | null; channel?: string | null; visitor_id?: string | null; form_name?: string | null; created_at: string }
export interface JourneyStep { at?: string; label: string; detail?: string }

/** Steps from what the lead itself carries (vendor, ad ids, UTM tags) plus, when matched, the website visitor's pages. */
export function leadJourney(lead: { lead_source?: string | null; vendor?: string | null; source_type?: string | null; received_at?: string | null; created_at?: string | null; intake?: any }, visit: WebEvent[] = []): JourneyStep[] {
  const x = lead.intake || {}; const ex = x.extra || {};
  const steps: JourneyStep[] = [];
  const utm = [ex.utm_source || x.utm_source, ex.utm_medium || x.utm_medium, ex.utm_campaign || x.utm_campaign].filter(Boolean).join(" / ");
  if (x.gclid || x.campaign_id || ex.gclid) steps.push({ label: "Clicked a Google ad", detail: x.campaign_id ? `Campaign ${x.campaign_id}` : undefined });
  else if (utm) steps.push({ label: "Came from a campaign", detail: utm });
  const ordered = [...visit].sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (ordered.length) {
    const firstEv = ordered[0];
    if (!steps.length && (firstEv.utm_source || firstEv.referrer_host)) steps.push({ at: firstEv.created_at, label: firstEv.utm_source ? "Came from a campaign" : "Arrived from", detail: [firstEv.utm_source, firstEv.utm_medium, firstEv.utm_campaign].filter(Boolean).join(" / ") || firstEv.referrer_host || undefined });
    const pages = ordered.filter((e) => e.event_type === "pageview" || e.event_type === "page_view").map((e) => e.path).filter(Boolean) as string[];
    const uniq = [...new Set(pages)];
    if (uniq.length) steps.push({ at: firstEv.created_at, label: `Viewed ${uniq.length} page${uniq.length === 1 ? "" : "s"}`, detail: uniq.slice(0, 6).join(" → ") + (uniq.length > 6 ? " …" : "") });
  }
  const formEv = ordered.find((e) => /form/.test(e.event_type));
  const formName = formEv?.form_name || x.form_name || ex.form_name;
  const via = lead.vendor || lead.lead_source;
  steps.push({ at: lead.received_at || formEv?.created_at || lead.created_at || undefined, label: formName ? `Filled in "${formName}"` : via ? `Sent by ${via}` : "Became a lead", detail: x.pipe ? `Arrived by ${x.pipe}` : lead.source_type || undefined });
  if (x.their_words) steps.push({ label: "Said", detail: `"${String(x.their_words).slice(0, 160)}"` });
  return steps;
}
/** The one website visitor whose form submit was within 3 minutes of the lead arriving — only when exactly one matches. */
export function pickVisitor(events: WebEvent[], arrivedAt: string): string | null {
  const t = Date.parse(arrivedAt);
  const hits = events.filter((e) => /form/.test(e.event_type) && e.visitor_id && Math.abs(Date.parse(e.created_at) - t) <= 180_000);
  const ids = [...new Set(hits.map((e) => e.visitor_id!))];
  return ids.length === 1 ? ids[0] : null;
}

/* ───────────── #7 Book on the call + #2 follow-up draft ───────────── */
export const bookingUrl = (origin: string, cal?: { booking_slug?: string | null; id?: string | null } | null) => cal && (cal.booking_slug || cal.id) ? `${origin.replace(/\/$/, "")}/meet/${encodeURIComponent(cal.booking_slug || cal.id!)}` : null;

export interface Draft { key: string; label: string; subject: string; body: string; starter: boolean }
const firstName = (n?: string | null) => String(n || "").trim().split(/\s+/)[0] || "there";

/** Starter follow-ups per outcome. Plain, factual, no performance or guarantee language; the compliance scan still runs on every draft. */
export function followUpDrafts(firmType: string, outcome: string | null, v: { name?: string | null; rep?: string | null; firm?: string | null; link?: string | null }): Draft[] {
  const hi = `Hi ${firstName(v.name)},`;
  const sig = `\n\n${v.rep || ""}${v.firm ? `\n${v.firm}` : ""}`.trimEnd();
  const book = v.link ? `\n\nIf it's easier, you can pick a time here: ${v.link}` : "";
  const what = firmType === "insurance" ? "your coverage questions" : firmType === "recruiter" ? "the role" : "your planning questions";
  const out: Draft[] = [];
  const o = String(outcome || "");
  if (/booked|meeting/i.test(o)) out.push({ key: "confirm", label: "Meeting recap", subject: "Our upcoming conversation", body: `${hi}\n\nThanks for your time today. I'm looking forward to our conversation about ${what}. You'll get a calendar invite with the details.${sig}`, starter: true });
  if (/voicemail|didn.?t answer|no answer/i.test(o) || !o) out.push({ key: "missed", label: "Sorry I missed you", subject: "Following up on your request", body: `${hi}\n\nI tried you by phone a moment ago about ${what}. I'm happy to talk whenever suits you.${book}${sig}`, starter: true });
  if (/send info|interested/i.test(o)) out.push({ key: "info", label: "Information you asked for", subject: "The information you asked for", body: `${hi}\n\nAs promised, here's a little about how we work. [Attach or paste your firm's approved overview here.]\n\nHappy to answer any questions.${book}${sig}`, starter: true });
  if (/callback|not now|think|talk to someone/i.test(o)) out.push({ key: "later", label: "Talk soon", subject: "Talk soon", body: `${hi}\n\nThanks for taking my call. As discussed, I'll check back with you then. If anything comes up before, just reply here.${book}${sig}`, starter: true });
  out.push({ key: "book", label: "Booking link", subject: "Picking a time", body: `${hi}\n\nGood speaking with you.${v.link ? ` Here's my calendar to pick a time that works: ${v.link}` : " Let me know a couple of times that work for you."}${sig}`, starter: true });
  return out;
}
/** Approved library wording with {first_name} {name} {rep} {firm} {booking_link} filled in. Unknown placeholders stay visible. */
export function fillTemplate(text: string, v: { name?: string | null; rep?: string | null; firm?: string | null; link?: string | null }) {
  return text.replace(/\{(first_name|name|rep|firm|booking_link|meeting_link)\}/g, (_, k) => ({ first_name: firstName(v.name), name: v.name || "", rep: v.rep || "", firm: v.firm || "", booking_link: v.link || "", meeting_link: v.link || "" } as Record<string, string>)[k] ?? `{${k}}`);
}
/** mailto: with subject and body (no personal data in our own URLs — this opens the rep's own mail app). */
export const mailtoHref = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/* ───────────── #9 Dialer compliance export ───────────── */
export const csvCell = (v: unknown) => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (head: string[], rows: unknown[][]) => [head.join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");
export interface ExpIntake { received_at: string; pipe: string; vendor?: string | null; vendor_lead_id?: string | null; status: string; note?: string | null; is_test: boolean; normalized?: any }
/** Consent evidence per arrival: what the lead said they agreed to, the cert, and how it came in. */
export function consentCsv(rows: ExpIntake[]) {
  return toCsv(["received_at", "pipe", "vendor", "vendor_lead_id", "name", "phone", "email", "contact_basis", "consent_text", "consent_cert", "sms_consent", "status", "note", "test"],
    rows.map((r) => { const n = r.normalized || {}; const i = n.intake || {}; return [r.received_at, r.pipe, r.vendor, r.vendor_lead_id, n.name, n.phone, n.email, n.contact_basis, i.consent_text, i.consent_cert, i.sms_consent, r.status, r.note, r.is_test ? "yes" : ""]; }));
}

/* ───────────── Map view (state tiles; no geocoding, no outside service) ───────────── */
export const STATE_TILES: [string, number, number][] = [
  ["AK", 0, 0], ["ME", 0, 10], ["VT", 1, 9], ["NH", 1, 10], ["WA", 2, 0], ["ID", 2, 1], ["MT", 2, 2], ["ND", 2, 3], ["MN", 2, 4], ["IL", 2, 5], ["WI", 2, 6], ["MI", 2, 7], ["NY", 2, 8], ["RI", 2, 9], ["MA", 2, 10],
  ["OR", 3, 0], ["NV", 3, 1], ["WY", 3, 2], ["SD", 3, 3], ["IA", 3, 4], ["IN", 3, 5], ["OH", 3, 6], ["PA", 3, 7], ["NJ", 3, 8], ["CT", 3, 9],
  ["CA", 4, 0], ["UT", 4, 1], ["CO", 4, 2], ["NE", 4, 3], ["MO", 4, 4], ["KY", 4, 5], ["WV", 4, 6], ["VA", 4, 7], ["MD", 4, 8], ["DE", 4, 9],
  ["AZ", 5, 1], ["NM", 5, 2], ["KS", 5, 3], ["AR", 5, 4], ["TN", 5, 5], ["NC", 5, 6], ["SC", 5, 7], ["DC", 5, 8],
  ["HI", 6, 0], ["OK", 6, 3], ["LA", 6, 4], ["MS", 6, 5], ["AL", 6, 6], ["GA", 6, 7], ["TX", 7, 3], ["FL", 7, 7],
];
export function stateCounts<T extends { state?: string | null }>(rows: T[]) { const m: Record<string, number> = {}; for (const r of rows) { const s = String(r.state || "").trim().toUpperCase(); if (s.length === 2) m[s] = (m[s] || 0) + 1; } return m; }

/* ───────────── Power session (single line, tel: links; Phase 4 without a softphone) ───────────── */
/** The next lead in the session after `from` that can be called now, or -1 when the list is done. */
export function nextInSession(queue: string[], from: number, callable: (id: string) => boolean): number {
  for (let i = from + 1; i < queue.length; i++) if (callable(queue[i])) return i;
  return -1;
}
/** True once the lead has a new outcome logged since the session reached it (auto-advance). */
export const outcomeLoggedSince = (countNow: number, countAtStart: number) => countNow > countAtStart;
