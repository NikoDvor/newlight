// Dec 26 2026 (Niko): the firm Dialer's cold-calling rules and the niche kits, all in one pure, tested file
// (src/test/firmCold.test.ts). Plan: claude/dialer-final-plan (cold-calling wave, Wave 2, Wave 4).
// Not legal advice; the defaults follow the Dec 26 niche research (TCPA, FL/OK/MD mini-TCPAs, FINRA 3230, CMS, NAIC 275).
import { nicheOf, isSecurities, type Niche } from "./firmNiche";

type L = Record<string, any> & { intake?: Record<string, any> | null };
const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString();

// ── Cold-call outcomes (added to the person-mode list) ──
export const COLD_OUTCOMES = ["Gatekeeper", "Didn't Get Past Gatekeeper", "Not the Decision Maker", "Disconnected Number", "Asked Not to Be Called"] as const;
export const NO_ANSWER = new Set(["Didn't Answer", "Left a Voicemail", "Gatekeeper", "Didn't Get Past Gatekeeper", "Not the Decision Maker"]);
export const REST_OUTCOMES = new Set(["Not Now", "Not Interested", "Already Have Someone"]);

// ── Automatic attempts: person leads 6 tries over ~14 days, business leads 4 tries over 10 business days. ──
const PERSON_GAPS_H = [4, 20, 48, 72, 96];        // after try 1..5 (the 6th try is the last)
const BUSINESS_GAPS_BD = [2, 3, 2];                // business days after try 1..3 (the 4th is the last)
export const REST_DAYS = 90;

function addBusinessDays(d: Date, n: number): Date {
  const x = new Date(d);
  while (n > 0) { x.setUTCDate(x.getUTCDate() + 1); const w = x.getUTCDay(); if (w !== 0 && w !== 6) n--; }
  return x;
}

/** What happens to a cold lead after an outcome: try again at a time, rest until a date, or nothing. */
export function nextStep(outcome: string, triesSoFar: number, business: boolean, now = new Date()): { next_try_at?: string; rest_until?: string; done?: boolean; label: string } {
  if (outcome === "Asked Not to Be Called" || outcome === "Disconnected Number" || outcome === "Wrong Number") return { done: true, label: outcome === "Asked Not to Be Called" ? "On Do Not Call" : "Number no good" };
  if (REST_OUTCOMES.has(outcome)) return { rest_until: iso(new Date(now.getTime() + REST_DAYS * DAY)), label: `Resting ${REST_DAYS} days` };
  if (!NO_ANSWER.has(outcome)) return { label: "" };
  const gaps = business ? BUSINESS_GAPS_BD : PERSON_GAPS_H;
  const max = gaps.length + 1;
  if (triesSoFar >= max) return { rest_until: iso(new Date(now.getTime() + REST_DAYS * DAY)), label: `${max} tries done · resting ${REST_DAYS} days` };
  const gap = gaps[Math.max(0, triesSoFar - 1)];
  const at = business ? addBusinessDays(now, gap) : new Date(now.getTime() + gap * 3_600_000);
  return { next_try_at: iso(at), label: `Try ${triesSoFar + 1} of ${max}` };
}
export const isResting = (l: L, now = new Date()) => !!l.intake?.rest_until && Date.parse(l.intake.rest_until) > now.getTime();
export const notYet = (l: L, now = new Date()) => !!l.intake?.next_try_at && Date.parse(l.intake.next_try_at) > now.getTime();

// ── Gatekeepers ──
export interface Gatekeeper { name?: string; decision_maker?: string; best_time?: string; note?: string; updated_at?: string }
export const gatekeeperOf = (l: L): Gatekeeper | null => (l.intake?.gatekeeper && Object.values(l.intake.gatekeeper).some(Boolean) ? l.intake.gatekeeper : null);
export function gatekeeperLine(g: Gatekeeper | null): string {
  if (!g) return "";
  return [g.name && `Front desk: ${g.name}`, g.decision_maker && `Ask for ${g.decision_maker}`, g.best_time && `Best time: ${g.best_time}`].filter(Boolean).join(" · ");
}

// ── Texting: call first, consent on the call unlocks it; STOP on every text. ──
export interface TextState { allowed: boolean; reason: string }
export function textState(l: L, firmType: string | null | undefined, opts: { firmApproved?: boolean; optedOut?: boolean } = {}): TextState {
  const n = nicheOf(firmType, l);
  if (opts.optedOut) return { allowed: false, reason: "Replied STOP" };
  if (isSecurities(n) && !opts.firmApproved) return { allowed: false, reason: "Waiting on your compliance officer and message archiving" };
  if (l.intake?.text_consent?.at) return { allowed: true, reason: `Said yes ${new Date(l.intake.text_consent.at).toLocaleDateString()} (${l.intake.text_consent.how || "on a call"})` };
  if (l.intake?.sms_consent || l.intake?.texted_first) return { allowed: true, reason: l.intake?.texted_first ? "They texted first" : "Agreed to texts on the form" };
  if (l.contact_basis === "firm_customer") return { allowed: true, reason: "Existing client" };
  if (n === "medicare") return { allowed: false, reason: "Medicare: only people who asked to be contacted" };
  return { allowed: false, reason: "Call first — ask \"Can I text you the details?\"" };
}
export const STOP_LINE = "Reply STOP to opt out.";
export const withStop = (text: string) => (/\bstop\b/i.test(text) ? text : `${text.trim()} ${STOP_LINE}`);

// ── "Stop calling me": Do Not Call at once, honored within 10 business days (FCC). ──
export function optOutDeadline(at: string | Date): Date { return addBusinessDays(new Date(at), 10); }

// ── Licensed / registered states: hand-offs and backups go only to someone who can take the lead. ──
export interface Member { user_id?: string | null; full_name: string; states?: string[] | null; license?: string | null; position?: string | null; status?: string | null }
export function licensedFor(m: Member, state: string | null | undefined): boolean {
  if (!state) return true;
  const s = (m.states || []).map((x) => String(x).toUpperCase().trim()).filter(Boolean);
  return s.length === 0 || s.includes("ALL") || s.includes(String(state).toUpperCase());   // no states on file = not limited
}
export function backups(team: Member[], lead: L, exceptUser?: string | null): Member[] {
  return team.filter((m) => m.user_id && m.user_id !== exceptUser && m.status !== "removed" && licensedFor(m, lead.state));
}
/** Variable annuities / RILAs are securities: the agent needs a FINRA registration too. */
export function annuityFlag(l: L, firmType: string | null | undefined, m?: Member | null): string | null {
  if (nicheOf(firmType, l) !== "annuity_variable") return null;
  return /series ?(6|7)|finra|registered rep/i.test(String(m?.license || "")) ? null : "Variable annuities are securities: hand this lead to a FINRA-registered rep.";
}

// ── Lead return assistant (bought leads): flag bad leads before the vendor's window closes. ──
export const VENDOR_WINDOWS: { match: RegExp; name: string; days: number; note: string }[] = [
  { match: /everquote/i, name: "EverQuote", days: 15, note: "Returns within 15 days" },
  { match: /mediaalpha/i, name: "MediaAlpha", days: 30, note: "Up to 20% of a month's leads" },
  { match: /quotewizard|lendingtree/i, name: "QuoteWizard", days: 7, note: "Report quickly" },
  { match: /smartasset/i, name: "SmartAsset", days: 30, note: "Ask your SmartAsset rep for a credit" },
  { match: /final expense|fe lead|aged|facebook|lead form|vendor/i, name: "Your lead vendor", days: 7, note: "Most vendors: within 7 days, with the call recording" },
];
const BAD = /wrong number|disconnected|not the person|never filled|duplicate|out of state|over 85|didn't request/i;
export function refundFlag(l: L, lastOutcome: string | null | undefined, now = new Date()): { vendor: string; reason: string; deadline: string; daysLeft: number } | null {
  const src = `${l.vendor || ""} ${l.lead_source || ""} ${l.intake?.vendor || ""}`;
  const v = VENDOR_WINDOWS.find((w) => w.match.test(src));
  if (!v || !lastOutcome || !BAD.test(lastOutcome)) return null;
  const got = Date.parse(l.received_at || l.created_at || "");
  if (!Number.isFinite(got)) return null;
  const deadline = new Date(got + v.days * DAY);
  const daysLeft = Math.ceil((deadline.getTime() - now.getTime()) / DAY);
  if (daysLeft < 0) return null;
  return { vendor: v.name, reason: lastOutcome, deadline: deadline.toISOString().slice(0, 10), daysLeft };
}
export function refundEmail(l: L, f: { vendor: string; reason: string }, firm: string | null): { subject: string; body: string } {
  const who = l.owner_name || l.business_name || "this lead";
  return {
    subject: `Lead return request: ${who}${l.vendor_lead_id ? ` (${l.vendor_lead_id})` : ""}`,
    body: `Hello,\n\nWe'd like to return this lead for credit.\n\nLead: ${who}\nLead ID: ${l.vendor_lead_id || "—"}\nReceived: ${String(l.received_at || l.created_at || "").slice(0, 10)}\nPhone: ${l.phone || "—"}\nReason: ${f.reason}\n\nThe call recording is available on request.\n\nThank you,\n${firm || ""}`,
  };
}

// ── Cost per client by source (the firm enters what it spends per source each month). ──
export function sourceOf(l: L): string { return String(l.vendor || l.intake?.vendor || l.lead_source || "Other").trim() || "Other"; }
export function costBySource(leads: L[], spend: Record<string, number>): { source: string; leads: number; booked: number; won: number; spend: number; perLead: number | null; perClient: number | null }[] {
  const m = new Map<string, { leads: number; booked: number; won: number }>();
  for (const l of leads) {
    const s = sourceOf(l); const r = m.get(s) || { leads: 0, booked: 0, won: 0 };
    r.leads++; if (l.meeting_booked || ["hot", "won"].includes(l.pipeline_stage)) r.booked++; if (l.pipeline_stage === "won") r.won++;
    m.set(s, r);
  }
  for (const s of Object.keys(spend)) if (!m.has(s)) m.set(s, { leads: 0, booked: 0, won: 0 });
  return [...m.entries()].map(([source, r]) => { const sp = Number(spend[source]) || 0; return { source, ...r, spend: sp, perLead: sp && r.leads ? Math.round(sp / r.leads) : null, perClient: sp && r.won ? Math.round(sp / r.won) : null }; })
    .sort((a, b) => b.leads - a.leads);
}

// ── Number health (in-app calls): answer rate and very short calls per caller ID. ──
export function numberHealth(calls: { from_number?: string | null; status?: string | null; duration_sec?: number | null; created_at?: string | null }[], now = new Date(), days = 14) {
  const m = new Map<string, { dials: number; answered: number; short: number }>();
  for (const c of calls) {
    if (!c.from_number || (c.created_at && now.getTime() - Date.parse(c.created_at) > days * DAY)) continue;
    const r = m.get(c.from_number) || { dials: 0, answered: 0, short: 0 };
    r.dials++; const d = Number(c.duration_sec) || 0;
    if (c.status === "completed" && d > 0) { r.answered++; if (d < 10) r.short++; }
    m.set(c.from_number, r);
  }
  return [...m.entries()].map(([number, r]) => {
    const answerRate = r.dials ? r.answered / r.dials : 0;
    const health = r.dials < 20 ? "warming up" : answerRate < 0.08 || r.short / Math.max(1, r.answered) > 0.5 ? "check for spam label" : "healthy";
    return { number, ...r, answerRate: Math.round(answerRate * 100), health };
  });
}

// ── Medicare call kit: permission to contact (12 months), Scope of Appointment, disclaimer before benefits. ──
export function medicareKit(l: L, firmType: string | null | undefined, now = new Date()): { applies: boolean; ptcOk: boolean; soaOk: boolean; steps: string[] } {
  const applies = nicheOf(firmType, l) === "medicare";
  if (!applies) return { applies, ptcOk: true, soaOk: true, steps: [] };
  const ptcAt = l.intake?.ptc_at || l.intake?.permission_to_contact_at || l.received_at;
  const ptcOk = !!(l.intake?.permission_to_contact || l.intake?.ptc_source) && (!ptcAt || now.getTime() - Date.parse(ptcAt) < 365 * DAY);
  const soaOk = !!(l.intake?.soa_signed || l.close_record?.soa_signed);
  const steps = [
    ptcOk ? "Permission to contact on file" : "No valid permission to contact — don't call; send a reply card",
    soaOk ? "Scope of Appointment captured" : "Capture the Scope of Appointment (Fill a form → SOA) before discussing plans",
    "Read the TPMO disclaimer before talking about any plan benefits",
    "This call is recorded and kept 6 years",
    "Stay inside the products on the SOA — no life or annuity cross-sell",
  ];
  return { applies, ptcOk, soaOk, steps };
}
export function medicareSeason(now = new Date()): { name: string; start: string; end: string; daysTo: number; active: boolean }[] {
  const y = now.getUTCFullYear();
  const win = (name: string, s: [number, number, number], e: [number, number, number]) => {
    let st = new Date(Date.UTC(s[0], s[1], s[2])), en = new Date(Date.UTC(e[0], e[1], e[2], 23, 59));
    if (en < now) { st = new Date(Date.UTC(s[0] + 1, s[1], s[2])); en = new Date(Date.UTC(e[0] + 1, e[1], e[2], 23, 59)); }
    return { name, start: st.toISOString().slice(0, 10), end: en.toISOString().slice(0, 10), daysTo: Math.max(0, Math.ceil((st.getTime() - now.getTime()) / DAY)), active: st <= now && now <= en };
  };
  return [win("Medicare Advantage Open Enrollment (MA OEP)", [y, 0, 1], [y, 2, 31]), win("Annual Enrollment (AEP)", [y, 9, 15], [y, 11, 7])].sort((a, b) => a.daysTo - b.daysTo);
}

// ── Setter → advisor hand-off: a setter can't book until the key facts are in. ──
const SETTER_FACTS: Partial<Record<Niche, [string, string][]>> = {
  ria: [["assets", "Investable assets"], ["trigger", "What's prompting it"], ["has_advisor", "Has an advisor?"]],
  advisor: [["product_interest", "What they're interested in"], ["assets", "Investable assets"]],
  hybrid: [["advisory_need", "Advisory or brokerage?"], ["assets", "Investable assets"]],
  life: [["coverage", "Coverage wanted"], ["reason", "Why now"]],
  final_expense: [["face_amount", "Face amount"], ["age_band", "Age band"]],
  medicare: [["soa_products", "SOA products"], ["current_plan", "Current plan"]],
  annuity_fixed: [["amount", "Amount to move"], ["source_of_funds", "Source of funds"]],
  annuity_variable: [["amount", "Amount"], ["source_of_funds", "Source of funds"]],
  pc: [["lines", "Lines"], ["x_date", "Renewal date"]],
};
export const isSetter = (position?: string | null) => /setter|booker|assistant|appointment/i.test(String(position || ""));
export function setterMissing(l: L, firmType: string | null | undefined): string[] {
  const need = SETTER_FACTS[nicheOf(firmType, l)] || [];
  return need.filter(([k]) => !(l.intake?.[k] ?? l[k])).map(([, label]) => label);
}

// ── State auto-IRA mandates + SECURE 2.0 startup credit (business leads with no retirement plan). ──
// Confirm the live list before relying on it; secondary source, Dec 2026.
export const AUTO_IRA_STATES: Record<string, string> = { CA: "CalSavers", CO: "SecureSavings", CT: "MyCTSavings", IL: "Illinois Secure Choice", ME: "MERIT", MD: "MarylandSaves", NY: "NY Secure Choice", OR: "OregonSaves", VA: "RetirePath Virginia", NJ: "RetireReady NJ", VT: "Vermont Saves", DE: "Delaware EARNS", MN: "Minnesota Secure Choice", NV: "Nevada Employee Savings Trust", RI: "RI Saves" };
export function autoIra(l: L): { program: string; line: string } | null {
  const biz = l.intake?.kind === "business" || l.intake?.participants != null || /llc|inc|corp|group|partners|consulting|dental|roofing|architects/i.test(String(l.business_name || ""));
  const st = String(l.state || l.intake?.state || "").toUpperCase();
  if (!biz || !AUTO_IRA_STATES[st]) return null;
  const hasPlan = l.intake?.plan_assets != null || l.intake?.recordkeeper;
  return {
    program: AUTO_IRA_STATES[st],
    line: hasPlan ? `${st} runs ${AUTO_IRA_STATES[st]}, but this company already files a plan.` : `${st} requires employers without a plan to join ${AUTO_IRA_STATES[st]}. A 401(k) instead can earn the SECURE 2.0 startup credit: up to $5,000 a year for 3 years (50 or fewer employees), plus up to $1,000 per employee in contribution credits.`,
  };
}
