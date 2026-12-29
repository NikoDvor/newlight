// Dec 26 2026 (Niko): one Dialer core, one compliance profile per niche. Which feature applies where, the
// lead facts per niche (incl. each insurance line), the opener from the lead's own words, Book Scan reasons,
// hand-raisers, callback promises and the weekly wins card. Pure and tested (src/test/firmNiche.test.ts).
// Source: the Dec 26 niche-by-niche research (feature × niche matrix). Not legal advice.
import { columnsFor, modeOf, type ColLead, type DialerColumn } from "./firmLeadColumns";

export type Niche = "ria" | "advisor" | "hybrid" | "life" | "final_expense" | "medicare" | "annuity_fixed" | "annuity_variable" | "pc" | "insurance" | "recruiter";
export type Fit = "on" | "changed" | "approval" | "off";   // approval = off until the CCO approves and archiving is connected

/** The firm's niche, sharpened by the lead's product line for insurance firms. */
export function nicheOf(firmType: string | null | undefined, lead?: ColLead | null): Niche {
  const t = String(firmType || "ria");
  if (t === "agency") return "ria";
  if (t !== "insurance") return (["ria", "advisor", "hybrid", "recruiter"].includes(t) ? t : "ria") as Niche;
  const p = String(lead?.intake?.product_line || lead?.niche || "").toLowerCase();
  if (/medicare|medigap|part d|\bma\b|advantage|aca|health/.test(p)) return "medicare";
  if (/final expense|burial|funeral/.test(p)) return "final_expense";
  if (/variable|rila|vul|registered index/.test(p)) return "annuity_variable";
  if (/annuit|myga|fixed index/.test(p)) return "annuity_fixed";
  if (/auto|home|renters|umbrella|p&c|p & c|property|casualty|commercial|bop|workers/.test(p)) return "pc";
  if (/life|term|whole|universal|iul/.test(p)) return "life";
  return "insurance";
}

const SECURITIES: Niche[] = ["advisor", "hybrid", "annuity_variable"];
export const isSecurities = (n: Niche) => SECURITIES.includes(n);

export type Feature = "clientMatch" | "estimatedWealth" | "moneyMentioned" | "opener" | "texting" | "bookScanCall" | "aiSummary" | "voicemailDrop" | "multiLine" | "aiVoice";

/** The research matrix, for the features the screens switch on and off. */
export function fit(feature: Feature, n: Niche): Fit {
  const med = n === "medicare", fe = n === "final_expense";
  switch (feature) {
    case "aiVoice": return "off";                                       // AI voices are "artificial" under the TCPA
    case "clientMatch": return med || fe ? "off" : "changed";           // internal only; never reveal who the client is
    case "estimatedWealth": return med || fe ? "off" : n === "ria" ? "on" : "changed";
    case "moneyMentioned": return med ? "off" : n === "ria" || n === "annuity_fixed" ? "on" : "changed";
    case "opener": return n === "recruiter" ? "off" : med ? "changed" : "on";   // Mike asked for no opening lines; Medicare stays in scope
    case "texting": return isSecurities(n) ? "approval" : "changed";    // always needs consent; securities also need archiving + CCO
    case "bookScanCall": return med ? "changed" : "on";                 // Medicare: plan business only; "turns 65" becomes mail, not a call
    case "aiSummary": return isSecurities(n) ? "approval" : med || n === "ria" || n === "annuity_fixed" ? "changed" : "on";
    case "voicemailDrop": return med ? "off" : isSecurities(n) ? "approval" : "changed";
    case "multiLine": return fe || n === "life" || n === "pc" ? "changed" : "off";
  }
}
export const allowed = (feature: Feature, n: Niche, approved = false) => { const f = fit(feature, n); return f === "on" || f === "changed" || (f === "approval" && approved); };

// ── Lead facts per niche (Wave 1: shown on every row). Insurance lines get their own columns. ──
const ix = (l: ColLead, ...keys: string[]) => { for (const k of keys) { const v = l.intake?.[k] ?? l[k]; if (v != null && v !== "") return String(v); } return ""; };
const col = (key: string, label: string, ...keys: string[]): DialerColumn => ({ key, label, value: (l) => ix(l, ...(keys.length ? keys : [key])) });
const LINE_COLS: Partial<Record<Niche, DialerColumn[]>> = {
  life: [col("product_line", "Product"), col("coverage", "Coverage", "coverage", "face_amount"), col("reason", "Reason", "reason", "trigger", "why_now"), col("age_band", "Age band"), col("state", "State")],
  final_expense: [col("age_band", "Age band", "age_band", "age"), col("coverage", "Face amount", "face_amount", "coverage", "budget"), col("vendor", "Lead vendor", "vendor", "lead_vendor"), col("lead_age", "Fresh or aged", "lead_age"), col("state", "State")],
  medicare: [col("ptc", "Permission to contact", "ptc_source", "permission_to_contact"), col("soa", "SOA products", "soa_products", "soa"), col("current_plan", "Current plan"), col("county", "County / ZIP", "county", "zip"), col("window", "Enrollment window", "enrollment_window", "trigger")],
  annuity_fixed: [col("product_line", "Product"), col("amount", "Amount to move", "amount", "assets"), col("source_of_funds", "Source of funds", "source_of_funds", "trigger"), col("surrender_end", "Surrender ends", "surrender_end"), col("state", "State")],
  annuity_variable: [col("product_line", "Product"), col("amount", "Amount", "amount", "assets"), col("source_of_funds", "Source of funds", "source_of_funds", "trigger"), col("rep_registered", "Registered rep?", "rep_registered"), col("state", "State")],
  pc: [col("lines", "Lines", "lines", "product_line"), col("x_date", "Renews (X-date)", "x_date", "renewal_date"), col("carrier", "Current carrier", "carrier", "current_carrier"), col("premium", "Premium", "premium", "coverage"), col("state", "State")],
};
/** The facts shown under each name: the niche's columns with values, at most `max`. */
export function rowFacts(l: ColLead, firmType: string | null | undefined, max = 3): { label: string; value: string }[] {
  const n = nicheOf(firmType, l);
  const cols = modeOf(l) === "business" ? columnsFor(firmType, "business") : (LINE_COLS[n] || columnsFor(firmType, "person"));
  return cols.map((c) => ({ label: c.label, value: c.value(l) })).filter((f) => f.value && f.value !== "—").slice(0, max);
}

// ── Opener from the lead's own words (no AI; facts only, never invented). ──
export function openerFrom(l: ColLead, firmType: string | null | undefined): string | null {
  const n = nicheOf(firmType, l);
  if (!allowed("opener", n)) return null;
  const words = ix(l, "their_words", "message", "answers") || String(l.customer_notes || "");
  const first = String(l.owner_name || "").trim().split(/\s+/)[0] || "there";
  const clean = words.replace(/\s+/g, " ").trim().replace(/^["“]|["”]$/g, "");
  if (n === "medicare") {
    const scope = ix(l, "soa_products", "soa", "product_line") || "Medicare options";
    return `Hi ${first}, thanks for asking us to reach out about ${scope}. Before we talk about any plan details, I need to read you a short required notice. Is now still a good time?`;
  }
  if (!clean) return null;
  const quote = clean.length > 90 ? clean.slice(0, 87).replace(/\s+\S*$/, "") + "…" : clean;
  return `Hi ${first}, you mentioned "${quote}" Is that still what's on your mind? I'd like to understand what a good outcome looks like for you.`;
}

// ── Hand-raisers: someone who just booked, replied or came back to the site jumps the line. ──
export function raisedHandAt(l: ColLead, visits: { created_at: string }[] = []): string | null {
  const keys = [ix(l, "hand_raised_at"), ix(l, "last_reply_at"), ix(l, "booked_at"), ...visits.map((v) => v.created_at)].filter(Boolean);
  return keys.length ? keys.sort().slice(-1)[0] : null;
}
export const isHandRaised = (at: string | null | undefined, touchedAt: string | null | undefined, now = new Date(), hours = 24) =>
  !!at && now.getTime() - Date.parse(at) < hours * 3_600_000 && (!touchedAt || Date.parse(touchedAt) < Date.parse(at));
export const minutesAgo = (at: string, now = new Date()) => { const m = Math.max(0, Math.round((now.getTime() - Date.parse(at)) / 60_000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

// ── Callback promises: "I'll call Thursday at 2" is a promise with a countdown; missed ones go to a backup rep. ──
export function promiseStatus(callbackAt: string | null | undefined, now = new Date(), graceMin = 30): { label: string; missed: boolean; due: boolean } | null {
  if (!callbackAt) return null;
  const d = Date.parse(callbackAt) - now.getTime();
  if (d > 0) { const m = Math.round(d / 60_000); return { label: m < 60 ? `Promised · in ${m} min` : m < 1440 ? `Promised · in ${Math.round(m / 60)} h` : `Promised · in ${Math.round(m / 1440)} d`, missed: false, due: m <= 15 }; }
  const late = Math.round(-d / 60_000);
  return late <= graceMin ? { label: "Promised · due now", missed: false, due: true } : { label: `Missed promise · ${late < 60 ? `${late} min` : `${Math.round(late / 60)} h`} late`, missed: true, due: true };
}

// ── Book Scan: calls (or mail) from the firm's own clients, one reason per row. ──
export interface ScanHousehold { id: string; name: string; status: string; primary_phone?: string | null; state?: string | null; tags?: string[] | null; last_contact_at?: string | null }
export interface ScanMember { household_id: string; full_name: string; birth_date?: string | null; relationship?: string | null }
export interface ScanHolding { household_id: string; label: string; kind: string; status: string; renewal_at?: string | null; provider?: string | null }
export interface ScanItem { key: string; household_id: string; name: string; phone: string | null; reason: string; action: "call" | "mail"; due: string; group: string }

const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
function nextBirthday(b: string, now: Date): { at: Date; age: number; months: number } {
  const bd = new Date(b + "T00:00:00Z");
  let at = new Date(Date.UTC(now.getUTCFullYear(), bd.getUTCMonth(), bd.getUTCDate()));
  if (at.getTime() < now.getTime() - DAY) at = new Date(Date.UTC(now.getUTCFullYear() + 1, bd.getUTCMonth(), bd.getUTCDate()));
  return { at, age: at.getUTCFullYear() - bd.getUTCFullYear(), months: (at.getTime() - now.getTime()) / (30.44 * DAY) };
}

export function bookScan(households: ScanHousehold[], members: ScanMember[], holdings: ScanHolding[], firmType: string | null | undefined, now = new Date()): ScanItem[] {
  const t = String(firmType || "ria");
  const ins = t === "insurance";
  const out: ScanItem[] = [];
  const clients = households.filter((h) => h.status === "client");
  const by = new Map(clients.map((h) => [h.id, h]));
  const add = (h: ScanHousehold, k: string, reason: string, group: string, due: Date | string, action: "call" | "mail" = "call") =>
    out.push({ key: `${k}:${h.id}`, household_id: h.id, name: h.name, phone: h.primary_phone || null, reason, action, due: typeof due === "string" ? due : isoDay(due), group });
  // Age milestones (planning firms) — 59½ is checked by half-birthday.
  for (const m of members) {
    const h = by.get(m.household_id); if (!h || !m.birth_date) continue;
    const nb = nextBirthday(m.birth_date, now);
    const who = m.full_name.split(/\s+/)[0];
    if (!ins) {
      if (nb.age === 73 && nb.months <= 6) add(h, `rmd-${who}`, `${who} turns 73: required withdrawals start`, "Age milestones", nb.at);
      if ((nb.age === 62 || nb.age === 67 || nb.age === 70) && nb.months <= 4) add(h, `ss${nb.age}-${who}`, `${who} turns ${nb.age}: Social Security timing`, "Age milestones", nb.at);
      const half = new Date(new Date(m.birth_date + "T00:00:00Z").getTime() + 59.5 * 365.25 * DAY);
      const hm = (half.getTime() - now.getTime()) / (30.44 * DAY);
      if (hm >= -0.5 && hm <= 3) add(h, `595-${who}`, `${who} turns 59½: penalty-free withdrawals`, "Age milestones", half);
    }
    // Turning 65: for everyone this is Medicare. Planning firms and non-Medicare agencies may only mail about it.
    if (nb.age === 65 && nb.months <= 6) add(h, `t65-${who}`, `${who} turns 65: Medicare window opens`, "Age milestones", nb.at, "mail");
  }
  // Holdings: renewals, surrender periods, policy gaps, beneficiaries.
  const hold = new Map<string, ScanHolding[]>();
  for (const p of holdings) (hold.get(p.household_id) || hold.set(p.household_id, []).get(p.household_id)!).push(p);
  for (const h of clients) {
    const ps = (hold.get(h.id) || []).filter((p) => p.status !== "closed" && p.status !== "lapsed");
    const labels = ps.map((p) => p.label.toLowerCase()).join(" | ");
    for (const p of ps) {
      if (!p.renewal_at) continue;
      const days = Math.round((Date.parse(p.renewal_at + "T00:00:00Z") - now.getTime()) / DAY);
      if (/annuit|myga|cd\b|certificate/i.test(p.label) && days >= -14 && days <= 120) add(h, `sur-${p.label}`, `${p.label}: ${/cd\b|certificate/i.test(p.label) ? "matures" : "surrender period ends"} in ${Math.max(0, days)} days`, "Money about to move", p.renewal_at);
      else if (ins && days >= 0 && days <= 60) add(h, `ren-${p.label}`, `${p.label} renews in ${days} days: review before the X-date`, "Renewals", p.renewal_at);
    }
    if (ins) {
      const auto = /auto|car|vehicle/.test(labels), home = /home|homeowner|condo|renters/.test(labels);
      if ((auto || home) && !/umbrella/.test(labels)) add(h, "umbrella", `${auto && home ? "Auto + home" : auto ? "Auto" : "Home"} but no umbrella policy`, "Coverage gaps", now);
      if (auto && !home) add(h, "bundle", "Auto only: quote home or renters as a bundle", "Coverage gaps", now);
      if ((auto || home) && !/life|term|whole/.test(labels)) add(h, "life", "P&C client with no life policy", "Coverage gaps", now);
    }
    if (!ins && (h.tags || []).some((x) => /held.?away|old 401|outside/i.test(x))) add(h, "heldaway", "Money held at another firm (old 401(k) or account)", "Money about to move", now);
    const hm = members.filter((m) => m.household_id === h.id);
    if (ps.length && !hm.some((m) => /beneficiar/i.test(m.relationship || ""))) add(h, "bene", "No beneficiary on file", "Coverage gaps", now);
    const lc = h.last_contact_at ? Date.parse(h.last_contact_at) : 0;
    if (!lc || now.getTime() - lc > 365 * DAY) add(h, "quiet", lc ? "No contact in 12+ months" : "No contact on record", "Check-ins", now);
  }
  const order = ["Money about to move", "Age milestones", "Renewals", "Coverage gaps", "Check-ins"];
  return out.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.due.localeCompare(b.due));
}

// ── Weekly wins and the end-of-day card: personal bests and team totals, never rankings or product sales. ──
export interface WinOutcome { outcome: string; logged_at?: string | null; user_id?: string | null }
export function weekWins(outcomes: WinOutcome[], now = new Date(), userId?: string | null) {
  const mine = userId ? outcomes.filter((o) => !o.user_id || o.user_id === userId) : outcomes;
  const within = (o: WinOutcome, days: number, from = 0) => { const at = o.logged_at ? Date.parse(o.logged_at) : NaN; const age = (now.getTime() - at) / DAY; return age >= from && age < from + days; };
  const booked = (o: WinOutcome) => /book|meeting set|appointment|scheduled/i.test(o.outcome);
  const talked = (o: WinOutcome) => !/no answer|voicemail|left message|busy|bad number|wrong|disconnected/i.test(o.outcome);
  const rescued = (o: WinOutcome) => /rebook|rescued|no.?show.*book/i.test(o.outcome);
  const wk = mine.filter((o) => within(o, 7)), prev = mine.filter((o) => within(o, 7, 7));
  const today = mine.filter((o) => o.logged_at && isoDay(new Date(o.logged_at)) === isoDay(now));
  const byDay = new Map<string, number>();
  for (const o of mine) if (o.logged_at) { const d = isoDay(new Date(o.logged_at)); byDay.set(d, (byDay.get(d) || 0) + 1); }
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(now.getTime() - i * DAY), k = isoDay(d), wd = d.getUTCDay();
    if (byDay.get(k)) streak++;
    else if (wd === 0 || wd === 6 || i === 0) continue;   // weekends and an unfinished today don't break it
    else break;
  }
  const best = Math.max(0, ...byDay.values());
  return {
    week: { calls: wk.length, talked: wk.filter(talked).length, booked: wk.filter(booked).length, rescued: wk.filter(rescued).length },
    lastWeek: { calls: prev.length, booked: prev.filter(booked).length },
    today: { calls: today.length, talked: today.filter(talked).length, booked: today.filter(booked).length, personalBest: today.length > 0 && today.length >= best },
    streakDays: streak, bestDay: best,
  };
}
