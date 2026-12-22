// Firm sales playbook (Dec 14 2026): fill-in templates the firm turns into its own words.
// Stored as one firm_templates row (kind 'playbook'). [Blanks] fill from the company profile;
// [Prospect name] and [Your name] fill at call time. Pure; tested in src/test/firmPlaybook.test.ts.
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export interface ProfileField { k: string; label: string; hint: string; long?: boolean }
export interface ObjectionPlay { objection: string; response: string; followup: string }
export interface ScriptStep { k: string; label: string; text: string }
export type MessageChannel = "text" | "email" | "voicemail" | "linkedin";
/** A follow-up message salesmen copy and send themselves (Dec 15 2026). Texts only with consent; compliance approves wording. */
export interface MessageTemplate { k: string; label: string; channel: MessageChannel; when: string; subject?: string; text: string }
export interface Playbook { profile: Record<string, string>; objections: ObjectionPlay[]; steps: ScriptStep[]; messages: MessageTemplate[]; updated_at?: string }

const COMMON: ProfileField[] = [
  { k: "Firm name", label: "Firm name as you say it on the phone", hint: "e.g. Cedar Point Wealth" },
  { k: "Who we help", label: "Who you help", hint: "e.g. business owners and families within 10 years of retirement" },
  { k: "Problem we solve", label: "The main problem you solve", hint: "e.g. turning savings into reliable income without overpaying in taxes", long: true },
  { k: "What makes us different", label: "What makes you different (2–3 things)", hint: "Facts only: e.g. flat-fee planning, one advisor for life, local office", long: true },
  { k: "Proof", label: "Proof you're allowed to share", hint: "Years in business, credentials, number of families served. No performance or testimonials unless compliance approved them.", long: true },
  { k: "Service area", label: "Where you work", hint: "e.g. Phoenix metro, or nationwide by video" },
  { k: "First meeting", label: "What the first meeting is", hint: "e.g. a 20-minute call, no cost or obligation" },
  { k: "Booking link", label: "Booking link", hint: "Your public booking form link" },
];
const ADVISORY: ProfileField[] = [
  { k: "How we're paid", label: "How you're paid, in plain words", hint: "Match Form CRS / ADV, e.g. a percentage of assets we manage, billed quarterly", long: true },
  { k: "Fee example", label: "Fee in dollars for a typical client", hint: "e.g. about $8,000 a year on $800,000" },
  { k: "Minimum", label: "Minimum to work together", hint: "e.g. $500,000 in investable assets, or none" },
  { k: "Credentials", label: "Credentials", hint: "e.g. CFP®, CFA, fiduciary" },
];
const INSURANCE: ProfileField[] = [
  { k: "Carriers", label: "Carriers you can quote", hint: "e.g. 30+ A-rated carriers" },
  { k: "Products", label: "Main products", hint: "e.g. term life, final expense, Medicare Supplement, annuities" },
  { k: "How we're paid", label: "How you're paid, in plain words", hint: "e.g. the insurance company pays us; there's no extra fee to you", long: true },
  { k: "Licenses", label: "Licenses and states", hint: "e.g. Life & Health, licensed in FL, GA, TX" },
];
// Recruiting agencies (Dec 22 2026): salespeople call hiring managers to win job orders; candidates are the other side.
const RECRUITER: ProfileField[] = [
  { k: "Roles we fill", label: "Roles you fill", hint: "e.g. accounting and finance, IT, sales, nurses, financial advisors" },
  { k: "Industries", label: "Industries you know best", hint: "e.g. wealth management, healthcare, manufacturing" },
  { k: "Fee", label: "Your fee, in plain words", hint: "e.g. 20% of first-year base salary, paid when the hire starts" },
  { k: "Guarantee", label: "Replacement guarantee", hint: "e.g. free replacement if the hire leaves within 90 days" },
  { k: "Time to fill", label: "Typical time to a shortlist", hint: "e.g. qualified candidates within 10 business days" },
];
export const profileFields = (t: FirmTypeKey | "" | null | undefined) => [...COMMON, ...(t === "insurance" ? INSURANCE : t === "recruiter" ? RECRUITER : ADVISORY)];

const ADVISORY_STEPS = (hybrid: boolean): ScriptStep[] => [
  { k: "opener", label: "Opener", text: "Hi [Prospect name], this is [Your name] with [Firm name]. Did I catch you at an okay time for a quick minute?" },
  { k: "reason", label: "Why you're calling", text: "We work with [Who we help], mainly on [Problem we solve]. I'm calling to see if a short conversation would be useful." },
  { k: "gatekeeper", label: "Gatekeeper (business lines)", text: "Hi, this is [Your name] with [Firm name]. Could you point me to the best way to reach [Prospect name]? It's about [Problem we solve]." },
  { k: "qualify", label: "Qualify", text: "Can I ask two quick questions? What's got you thinking about this now, and do you work with anyone on it today?" },
  { k: "value", label: "Why us", text: "What's different about us: [What makes us different]. [Proof]." },
  { k: "paid", label: hybrid ? "How we're paid (say it early)" : "How we're paid", text: hybrid ? "So you know up front: [How we're paid]. On a first call we'll show you both options in dollars." : "So you know up front: [How we're paid]. For someone like you that's roughly [Fee example]." },
  { k: "ask", label: "Ask for the meeting", text: "The next step is [First meeting]. Would [day] at [time] or [day] at [time] work better?" },
  { k: "voicemail", label: "Voicemail", text: "Hi [Prospect name], [Your name] with [Firm name]. We help [Who we help] with [Problem we solve]. I'll try you again, or you can pick a time here: [Booking link]." },
  { k: "text", label: "Follow-up text (only with consent)", text: "Hi [Prospect name], it's [Your name] from [Firm name]. Thanks for your time today. Here's the link to pick a time: [Booking link]. Reply STOP to opt out." },
];
const INSURANCE_STEPS: ScriptStep[] = [
  { k: "opener", label: "Opener", text: "Hi [Prospect name], this is [Your name], a licensed agent with [Firm name]. Did I catch you at an okay time?" },
  { k: "reason", label: "Why you're calling", text: "We help [Who we help] with [Problem we solve]. I'm reaching out to see if a quick coverage review would be useful." },
  { k: "gatekeeper", label: "Gatekeeper (business lines)", text: "Hi, this is [Your name] with [Firm name]. What's the best way to reach [Prospect name]? It's about employee and owner coverage." },
  { k: "qualify", label: "Qualify", text: "Quick questions: what coverage do you have today, through work or your own? And who depends on your income?" },
  { k: "value", label: "Why us", text: "We're independent, so we compare [Carriers] instead of one company's policy. [What makes us different]. [Proof]." },
  { k: "paid", label: "How we're paid", text: "Just so you know: [How we're paid]." },
  { k: "ask", label: "Ask for the meeting", text: "The next step is [First meeting]. Would [day] at [time] or [day] at [time] be better?" },
  { k: "voicemail", label: "Voicemail", text: "Hi [Prospect name], [Your name], a licensed agent with [Firm name]. I'll try you again, or you can book a free coverage review here: [Booking link]." },
  { k: "text", label: "Follow-up text (only with consent)", text: "Hi [Prospect name], it's [Your name] from [Firm name]. Here's the link for your coverage review: [Booking link]. Reply STOP to opt out." },
];

const RECRUITER_STEPS: ScriptStep[] = [
  { k: "opener", label: "Opener", text: "Hi [Prospect name], this is [Your name] with [Firm name]. Did I catch you at an okay time for a quick minute?" },
  { k: "reason", label: "Why you're calling", text: "We place [Roles we fill] for [Who we help]. I'm calling to see if you have any of those roles open, or coming up this quarter." },
  { k: "gatekeeper", label: "Gatekeeper", text: "Hi, this is [Your name] with [Firm name]. Who handles hiring for [Roles we fill] there? I'd like to send them a short note." },
  { k: "qualify", label: "Qualify", text: "Quick questions: what roles are you hiring for now, how long have they been open, and how are you finding people today?" },
  { k: "value", label: "Why us", text: "What's different about us: [What makes us different]. [Time to fill], and [Guarantee]. [Proof]." },
  { k: "paid", label: "How we're paid", text: "So you know up front: [Fee]. You only pay when someone starts." },
  { k: "ask", label: "Ask for the meeting", text: "The next step is [First meeting] so we can take the job details. Would [day] at [time] or [day] at [time] work better?" },
  { k: "voicemail", label: "Voicemail", text: "Hi [Prospect name], [Your name] with [Firm name]. We place [Roles we fill]. If you have a role that's been hard to fill, pick a time here: [Booking link]." },
  { k: "text", label: "Follow-up text (only with consent)", text: "Hi [Prospect name], it's [Your name] from [Firm name]. Thanks for your time. Here's the link to go over the role: [Booking link]. Reply STOP to opt out." },
];

const MESSAGES = (ins: boolean): MessageTemplate[] => [
  { k: "confirm", label: "Meeting confirmation", channel: "email", when: "Right after booking", subject: "Our call on [day] at [time]",
    text: "Hi [Prospect name],\n\nThanks for your time today. You're set for [First meeting] on [day] at [time] with [Firm name].\n\nIf anything changes, you can pick a new time here: [Booking link].\n\n[Your name]\n[Firm name]" },
  { k: "confirm-text", label: "Meeting confirmation (text)", channel: "text", when: "Right after booking, only if they agreed to texts",
    text: "Hi [Prospect name], it's [Your name] from [Firm name]. You're set for [day] at [time]. Need to move it? [Booking link]. Reply STOP to opt out." },
  { k: "no-answer", label: "After no answer", channel: "email", when: "After the 2nd missed call", subject: ins ? "Quick coverage question" : "Quick question from [Firm name]",
    text: "Hi [Prospect name],\n\nI tried you by phone. We help [Who we help] with [Problem we solve]. If a short conversation would help, pick any time here: [Booking link].\n\n[Your name]\n[Firm name]" },
  { k: "voicemail-2", label: "Second voicemail", channel: "voicemail", when: "On the 3rd call",
    text: "Hi [Prospect name], [Your name] with [Firm name] again. I'll leave it with you: if [Problem we solve] is on your mind, you can grab a time at [Booking link]. Thanks." },
  { k: "no-show", label: "After a no-show", channel: "email", when: "Same day as a missed meeting", subject: "Sorry we missed you",
    text: "Hi [Prospect name],\n\nLooks like today didn't work out, no problem. Here's the link to pick another time that suits you: [Booking link].\n\n[Your name]\n[Firm name]" },
  { k: "callback", label: "Callback reminder", channel: "text", when: "Before a scheduled callback, only if they agreed to texts",
    text: "Hi [Prospect name], [Your name] from [Firm name]. I'll call you [day] at [time] as we planned. Reply STOP to opt out." },
  { k: "linkedin", label: "LinkedIn connection note", channel: "linkedin", when: "Before or after a first call",
    text: "Hi [Prospect name], I work with [Who we help] at [Firm name]. Would be good to connect." },
];

const OBJECTIONS_BASE: Record<"ria" | "advisor" | "hybrid" | "insurance" | "recruiter", ObjectionPlay[]> = {
  recruiter: [
    { objection: "We're not hiring right now", response: "Understood. Most of our clients come to us before a role opens, so they have people ready.", followup: "When do you usually plan next quarter's hiring?" },
    { objection: "Your fee is too high", response: "Fair. Compare it with the cost of the seat sitting empty and the time your managers spend screening. [Guarantee].", followup: "What does an open seat cost you each month?" },
    { objection: "We use other agencies already", response: "Most companies do. We'd only ask for the role that's been hardest to fill.", followup: "Which role has been open the longest?" },
    { objection: "We hire through job boards and LinkedIn", response: "That works for many roles. We focus on people who aren't applying: they're employed and not looking.", followup: "How many applicants for your last role were actually qualified?" },
    { objection: "Send me some information", response: "Happy to. So it's useful and not generic, can I ask two questions about the role?", followup: "What's the role, and what's the salary range?" },
    { objection: "HR handles that", response: "Makes sense. Hiring managers usually know first when a seat is hard to fill.", followup: "Would it be easier if I sent you and HR a short note together?" },
  ],
  ria: [
    { objection: "I already have an advisor", response: "That's good, it means you take this seriously. Many people we meet just want a second opinion. We help [Who we help], and what's different about us is [What makes us different].", followup: "What do you like most about how things work with them today?" },
    { objection: "The fee seems high / I can do it myself", response: "Fair question. In dollars it's about [Fee example]. Clients use us for [Problem we solve], where mistakes cost far more than the fee.", followup: "What would it need to do for you to be worth it?" },
    { objection: "I need to think about it", response: "Of course. It's a big decision.", followup: "So I can help, is it the fit, the cost, or the timing you're weighing?" },
    { objection: "Now isn't a good time with the markets", response: "That's actually when people find a second look most useful. The first conversation is just [First meeting].", followup: "What's your main worry right now?" },
    { objection: "I need to talk to my spouse first", response: "That makes sense. Decisions like this go better together.", followup: "Should we set a short call with both of you?" },
    { objection: "Moving accounts sounds like a hassle", response: "We handle the paperwork with you, and we check taxes before moving anything.", followup: "Which part worries you most: the time, or the tax side?" },
  ],
  advisor: [
    { objection: "Costs and commissions", response: "Good question. [How we're paid]. Before you decide, you'll see the cost and how I'm paid on paper.", followup: "What would you want to compare it against?" },
    { objection: "Just looking / gathering information", response: "That's the right way to start. [First meeting] is meant for exactly that.", followup: "What's the one thing you most want to understand better?" },
    { objection: "Not sure the product fits me", response: "That's what the fact-find is for. We only recommend something after we understand your situation.", followup: "What's your main goal for this money?" },
    { objection: "Never met you before (trust)", response: "Totally fair. [Proof]. You can look up my record on FINRA BrokerCheck before we meet.", followup: "Would a short video call help you get a feel for us?" },
    { objection: "I need to talk to my spouse", response: "Makes sense.", followup: "Would a time when you're both free work better?" },
    { objection: "I already have an advisor", response: "Great. A second set of eyes can still be useful, especially on [Problem we solve].", followup: "When did you last review everything together?" },
  ],
  hybrid: [
    { objection: "How exactly are you paid?", response: "[How we're paid]. If insurance makes sense, the carrier pays a commission, and you'll see both before deciding.", followup: "Do you prefer an ongoing fee or paying per product?" },
    { objection: "Conflicts of interest", response: "Fair to ask. We disclose every conflict in writing (Form CRS), and we'll show you the fee option next to any product option.", followup: "What would make you comfortable?" },
    { objection: "Fees and commissions", response: "In dollars, a typical client pays about [Fee example]. We'll put that next to what the plan is meant to do.", followup: "What are you paying today, roughly?" },
    { objection: "I already have an advisor", response: "That's great. Many clients come to us for a second opinion on [Problem we solve].", followup: "Is there anything you wish they did differently?" },
    { objection: "I'll think about it", response: "Of course.", followup: "Is it the fit, the cost, or the timing you're weighing?" },
    { objection: "I need to talk to my spouse", response: "That makes sense.", followup: "Should we set a short call with both of you?" },
  ],
  insurance: [
    { objection: "It's too expensive", response: "Let's find a number that fits. We compare [Carriers], so there's usually an option at a comfortable price.", followup: "What monthly amount would feel comfortable?" },
    { objection: "I have coverage through work", response: "Good that you have something. Work coverage is often one or two times salary and usually ends if you leave the job.", followup: "Do you know how much it would pay?" },
    { objection: "I'm young and healthy", response: "That's when coverage costs the least and is easiest to qualify for.", followup: "Who would be affected if your income stopped?" },
    { objection: "I need to think about it", response: "Of course.", followup: "Is it the amount, the cost, or the company you'd like to think over?" },
    { objection: "I need to talk to my spouse", response: "Makes sense. It's a family decision.", followup: "Would a quick call with both of you help?" },
    { objection: "I'm not interested", response: "No problem. Many people say that until they see how little coverage they have through work.", followup: "Would a free two-minute check of your current coverage be worth it?" },
  ],
};
const OBJECTIONS: Record<FirmTypeKey, ObjectionPlay[]> = { ...OBJECTIONS_BASE, agency: OBJECTIONS_BASE.ria };

export function starterPlaybook(t: FirmTypeKey | "" | null | undefined, profile: Record<string, string> = {}): Playbook {
  const type: FirmTypeKey = t && t in OBJECTIONS ? (t as FirmTypeKey) : "ria";
  return {
    profile: Object.fromEntries(profileFields(type).map((f) => [f.k, profile[f.k] || ""])),
    objections: OBJECTIONS[type].map((o) => ({ ...o })),
    steps: (type === "insurance" ? INSURANCE_STEPS : type === "recruiter" ? RECRUITER_STEPS : ADVISORY_STEPS(type === "hybrid")).map((s) => ({ ...s })),
    messages: MESSAGES(type === "insurance").map((m) => ({ ...m })),
  };
}

/** Accepts whatever is stored and fills any gaps from the starter. */
export function normalizePlaybook(raw: unknown, t: FirmTypeKey | "" | null | undefined): Playbook {
  const start = starterPlaybook(t);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return start;
  const r = raw as Partial<Playbook>;
  return {
    profile: { ...start.profile, ...(r.profile || {}) },
    objections: Array.isArray(r.objections) && r.objections.length ? r.objections.map((o) => ({ objection: o.objection || "", response: o.response || "", followup: o.followup || "" })) : start.objections,
    steps: Array.isArray(r.steps) && r.steps.length ? r.steps.map((s) => ({ k: s.k || "", label: s.label || "", text: s.text || "" })) : start.steps,
    messages: Array.isArray(r.messages) && r.messages.length
      ? r.messages.map((m) => ({ k: m.k || "", label: m.label || "", channel: (["text", "email", "voicemail", "linkedin"].includes(m.channel) ? m.channel : "email") as MessageChannel, when: m.when || "", subject: m.subject || "", text: m.text || "" }))
      : start.messages,
    updated_at: r.updated_at,
  };
}

const BLANK = /\[([^\]]+)\]/g;
/** Call-time blanks are filled during the call, not from the profile. */
export const CALL_TIME = ["Prospect name", "Your name", "day", "time"];
export const blanksIn = (text: string) => [...new Set([...text.matchAll(BLANK)].map((m) => m[1]))];

/** Fills [Blanks] from the profile and call-time values; leaves unknown blanks as they are. */
export function fill(text: string, values: Record<string, string>) {
  return text.replace(BLANK, (m, k: string) => (values[k] && values[k].trim() ? values[k].trim() : m));
}
/** Profile blanks still empty anywhere in the playbook. */
export function missingBlanks(pb: Playbook): string[] {
  const texts = [...pb.objections.flatMap((o) => [o.response, o.followup]), ...pb.steps.map((s) => s.text), ...(pb.messages || []).flatMap((m) => [m.text, m.subject || ""])];
  const used = new Set(texts.flatMap(blanksIn));
  return [...used].filter((k) => !CALL_TIME.includes(k) && !(pb.profile[k] || "").trim());
}
/** Share of profile fields filled in (0–100). */
export function profileDone(pb: Playbook, t: FirmTypeKey | "" | null | undefined) {
  const f = profileFields(t);
  return Math.round((f.filter((x) => (pb.profile[x.k] || "").trim()).length / f.length) * 100);
}
export const findPlay = (pb: Playbook | null, objection: string) => pb?.objections.find((o) => o.objection.trim().toLowerCase() === objection.trim().toLowerCase()) || null;
