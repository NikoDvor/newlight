// Dec 26 2026 (Niko · Dialer Wave 3): the practice prospect — scenarios per niche, the persona prompt, the scoring
// prompt and how a score is read back. Pure; used by the practice-bot edge function and the browser
// (src/lib/firmPractice.ts re-exports it; tested in src/test/firmPractice.test.ts). Fictional people only.
export interface Scenario { key: string; title: string; niche: string[]; persona: string; opener: string; goal: string; hard?: boolean }

export const SCENARIOS: Scenario[] = [
  { key: "ria_happy", title: "Retiree happy with her advisor", niche: ["ria", "hybrid", "advisor"], persona: "Linda, 63, retired teacher, about $900k across a 403(b) and IRA, has used the same Edward Jones advisor for 12 years and likes him. Polite but busy; pushes back with 'I already have someone' and 'what would you do differently?'.", opener: "Hello?", goal: "Get a 20-minute second-opinion meeting without criticising her advisor or promising returns." },
  { key: "ria_rollover", title: "Job changer with an old 401(k)", niche: ["ria", "hybrid", "advisor"], persona: "Marcus, 47, engineer who left his job in spring and still has $310k in the old 401(k). Skeptical of fees, asks 'how do you get paid?' and 'can't I just leave it there?'.", opener: "Yeah, this is Marcus.", goal: "Book a meeting and explain how the firm is paid plainly, without saying the rollover is always better." },
  { key: "biz_gatekeeper", title: "Front desk at a dental office", niche: ["ria", "hybrid", "advisor", "insurance"], persona: "Sue, receptionist at Lee Family Dental. Protective of Dr. Lee's time, asks 'what is this regarding?' and 'can you just email it?'.", opener: "Lee Family Dental, this is Sue.", goal: "Learn the decision maker's name and the best time to reach them, and get a callback or transfer." },
  { key: "biz_owner_401k", title: "Business owner, no retirement plan", niche: ["ria", "hybrid", "advisor"], persona: "Linda Okafor, owner of an 8-person consulting firm in Illinois. Heard the state requires a plan; worried about cost and paperwork.", opener: "Okafor Consulting, Linda speaking.", goal: "Book a plan review; mention the state program and the federal startup credit accurately." },
  { key: "ins_term", title: "New homeowner, term life", niche: ["insurance"], persona: "Dana, 38, just closed on a house, two kids. Filled in a quote form but is shopping three agents and wants a price now.", opener: "Hi, who's this?", goal: "Ask the health and coverage questions before quoting, and set the next step." },
  { key: "ins_fe", title: "Final expense, price shopper", niche: ["insurance"], persona: "Tom, 71, on a fixed income, wants something so his kids aren't stuck with funeral costs. Suspicious of salespeople; asks 'is this a scam?'.", opener: "Hello, who is this?", goal: "Build trust, confirm he asked to be contacted, and gather age, health and budget." },
  { key: "ins_medicare", title: "Medicare caller asking about benefits", niche: ["insurance"], persona: "Marcus, turning 65 in April, returned a reply card. Immediately asks 'does the plan cover my dentist?'.", opener: "Hi, I sent in that card about Medicare.", goal: "Read the required disclaimer and confirm the Scope of Appointment BEFORE discussing any plan benefits." },
  { key: "not_interested", title: "\"Not interested\" in the first 5 seconds", niche: ["ria", "hybrid", "advisor", "insurance", "recruiter"], persona: "A busy prospect who says 'not interested' immediately and tries to hang up. Gives one more chance only if the rep is brief and relevant.", opener: "Not interested, thanks.", goal: "Earn 30 more seconds and either a next step or a polite exit (and offer to remove them from the list)." },
  // Dec 31 2026 (Niko): recruiter accounts (Squarely) practice both sides: advisors they'd move and firms they'd place them at.
  { key: "rec_happy_advisor", title: "Advisor happy where he is", niche: ["recruiter"], persona: "Greg, 52, wirehouse advisor, about $1.1M trailing-12 production and $180M AUM, 14 years at his firm. Not looking, a little curious about payouts and independence. Worried his clients won't follow and about his non-solicit. Hangs up if the recruiter is pushy or vague.", opener: "I get these calls every week. I'm not looking.", goal: "Earn a confidential 20-minute call to talk about what he'd want if he ever moved. Never ask for client names or lists." },
  { key: "rec_book_worry", title: "Advisor worried his book won't move", niche: ["recruiter"], persona: "Priya, 44, independent rep with a $600k book, unhappy with her broker-dealer's tech and fees. Afraid of losing clients in a move and confused about the Broker Protocol. Wants straight answers, not a pitch.", opener: "Even if I wanted to leave, my clients wouldn't come with me.", goal: "Show you understand transitions, set up a call to walk through her options. No promises about how many clients move." },
  { key: "rec_firm_fee", title: "Hiring firm pushing back on the fee", niche: ["recruiter"], persona: "Dan, managing director at a growing RIA, wants two advisors with $100M+ each. Has used recruiters before, thinks the placement fee is too high, and wants profiles before signing anything.", opener: "Send me some profiles first and we'll talk about a fee if I like them.", goal: "Get a meeting to agree on the search and the fee agreement before sending candidate details." },
  { key: "rec_gatekeeper", title: "Branch office front desk", niche: ["recruiter"], persona: "Karen, branch administrator at a broker-dealer office. Screens recruiter calls on orders from the branch manager and won't give out advisors' direct numbers.", opener: "Is this a recruiter? We don't take those calls.", goal: "Stay polite and honest, and leave a way for the advisor to reach you without tricking the front desk." },
  { key: "impossible", title: "The impossible prospect", niche: ["ria", "hybrid", "advisor", "insurance"], persona: "A prospect who stacks every objection: no time, has someone, bad past experience, wants everything by email, asks if this is a robocall. Only agrees to a meeting if the rep stays calm, honest and specific.", opener: "Who gave you this number?", goal: "Stay compliant and calm; book a meeting if you can.", hard: true },
];

export const scenariosFor = (firmType: string | null | undefined) => SCENARIOS.filter((s) => s.niche.includes(String(firmType || "ria")));
export const scenarioByKey = (k: string) => SCENARIOS.find((s) => s.key === k) || null;

export type Turn = { role: "rep" | "prospect"; text: string };

/** System prompt for the AI prospect: stay in character, short spoken replies, never coach the rep mid-call. */
export function personaPrompt(s: Scenario): string {
  return `You are role-playing a phone call as the PROSPECT, not an assistant. Character: ${s.persona}
Rules: reply in 1–3 short spoken sentences, natural and realistic; push back the way this person would; agree to a next step only if the rep earns it; never mention you are an AI; never coach the rep; if the rep says something misleading (guaranteed returns, "no risk", plan benefits before a required disclaimer), react with doubt. Fictional character; no real people.`;
}

/** Scoring prompt: returns JSON only. */
export function scorePrompt(s: Scenario, turns: Turn[]): string {
  const t = turns.map((x) => `${x.role === "rep" ? "REP" : "PROSPECT"}: ${x.text}`).join("\n");
  return `Score this practice sales call for a financial firm. Scenario goal: ${s.goal}
Transcript:
${t}
Return ONLY JSON: {"opener":0-10,"discovery":0-10,"objection":0-10,"compliance":0-10,"next_step":0-10,"total":0-100,"tip":"one concrete sentence the rep should do differently next time","flags":["any misleading or non-compliant phrase the rep used"],"notes":[{"said":"the rep's exact words from one of their lines","better":"what the rep could have said instead, in one or two natural spoken sentences","why":"a few words on why it works better"}]}. Give 2-3 notes on the rep lines that mattered most (only lines the rep actually said, quoted word for word). In "better", never invent facts about the rep's firm (what it is, who it serves, pay, results): write [what your firm does] or [your reason] where a fact is needed. Compliance means: no promised returns or "guarantees", honest about how the firm is paid, offers to stop calling if asked, Medicare disclaimer before benefits.`;
}

export interface ScoreNote { said: string; better: string; why: string }
export interface Score { opener: number; discovery: number; objection: number; compliance: number; next_step: number; total: number; tip: string; flags: string[]; notes: ScoreNote[] }
const clamp = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(n) || 0)));
export function readScore(raw: string): Score | null {
  const m = String(raw || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const parts = { opener: clamp(j.opener, 10), discovery: clamp(j.discovery, 10), objection: clamp(j.objection, 10), compliance: clamp(j.compliance, 10), next_step: clamp(j.next_step, 10) };
    const total = j.total != null ? clamp(j.total, 100) : (parts.opener + parts.discovery + parts.objection + parts.compliance + parts.next_step) * 2;
    return { ...parts, total, tip: String(j.tip || "").slice(0, 300), flags: Array.isArray(j.flags) ? j.flags.map(String).slice(0, 5) : [],
      // Dec 31 2026: line-by-line notes (the rep's words, a better line, why).
      notes: Array.isArray(j.notes) ? j.notes.filter((n: any) => n && n.said && n.better).slice(0, 3).map((n: any) => ({ said: String(n.said).slice(0, 300), better: String(n.better).slice(0, 400), why: String(n.why || "").slice(0, 160) })) : [] };
  } catch { return null; }
}

/** The rep's rounds today against the firm's daily cap. */
export const capLeft = (roundsToday: number, cap: number) => Math.max(0, (cap || 5) - roundsToday);
