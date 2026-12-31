// Firm live pipeline (Dec 31 2026, readiness dry run): RIA, Advisor, Hybrid and Insurance accounts used NewLight's own
// belt words — "Onboarding Prep: package and price", "Won client and your pay", the Calculator, NewLight's packages and the
// 35% commission. Same stop ids and zones as NewLight's PIPELINE (src/lib/salesPipeline.ts) so the belt's numbers and
// lists keep working; only the words change, per firm type. Recruiters have their own (src/lib/recruiterPipeline.ts).
import { PIPELINE, type GStop } from "@/lib/salesPipeline";

type Who = GStop["hang"][number][0];
const box = (h: string, items: [Who, string][]) => ({ h, items });

interface Words { client: string; disc: string; plan: string; planMeet: string; onboard: string; won: string; extraRule: string }
const WORDS: Record<string, Words> = {
  ria: { client: "household", disc: "discovery questionnaire", plan: "Plan prepared", planMeet: "Plan meeting", onboard: "advisory agreement and new-client form", won: "New household", extraRule: "Deliver Form CRS before or at the first meeting and ADV Part 2 by the time they sign." },
  advisor: { client: "client", disc: "fact-finder", plan: "Recommendation prepared", planMeet: "Recommendation meeting", onboard: "account paperwork", won: "New account", extraRule: "Deliver Form CRS at first contact and document why the recommendation is in their best interest (Reg BI)." },
  hybrid: { client: "household", disc: "discovery questionnaire", plan: "Plan prepared", planMeet: "Plan meeting", onboard: "agreement and new-client form", won: "New household", extraRule: "Say which capacity you're acting in (advisory or brokerage) and deliver Form CRS." },
  insurance: { client: "policyholder", disc: "needs analysis", plan: "Quote prepared", planMeet: "Quote review", onboard: "application and policy setup", won: "Policy placed", extraRule: "Name the insurer whenever you discuss a product. Medicare: scope of appointment first, no cold contact." },
};

export function firmPipeline(firmType: string | null | undefined): GStop[] {
  const w = WORDS[firmType || ""] || WORDS.ria;
  const over: Record<string, Partial<GStop>> = {
    leads: { small: "New", t: "New leads in",
      d: "Leads from your lead sources, uploads and the lead pool land in the Dialer as they arrive, assigned the way your firm chose (one owner, round robin or a shared list).",
      boxes: [box("Automatic", [["robot", "Duplicates and do-not-call numbers are caught"], ["robot", "Each lead goes to its salesperson right away"]]), box("You do", [["rep", "Claim more on Get Leads when your list runs low"]])] },
    form1: { small: "Warm", t: "Intro call booked",
      d: "An intro call booked from the Dialer, a text or your booking page. Booking it moves the lead from Cold to Warm. The booking answers are saved with the lead.",
      boxes: [box("You do", [["rep", "Book while they're on the phone, or send your booking link"]]), box("Automatic", [["robot", "Confirmation and invite with your meeting link"], ["robot", "Lead turns Warm"]])] },
    disc: { small: "Meeting 1", t: "Intro / discovery",
      d: `Hold the first meeting and fill the ${w.disc}. Log how it went right after: moved forward, another meeting first, rescheduled or lost.`,
      boxes: [box("You do", [["rep", `Fill the ${w.disc} with them`], ["rep", "Log the outcome; lost needs a reason"]]), box("Rules", [["", w.extraRule]]), box("Saved", [["data", "Attendance, result, objection, meeting number"]])] },
    extra1: { t: "Another meeting first",
      d: "They want one more talk before the next step, often to bring a spouse or partner. It's counted as its own meeting, not a reschedule.",
      boxes: [box("You do", [["rep", "Book it or send your meeting link"], ["rep", "Pick why: decision maker, more info, timing"]])] },
    form2: { small: "Hot", t: w.plan,
      d: `The ${w.disc} is done and you've prepared what you'll present. Book the ${w.planMeet.toLowerCase()} with every decision maker. The lead turns Hot.`,
      boxes: [box("You do", [["rep", `Book the ${w.planMeet.toLowerCase()} before the first meeting ends`]]), box("Automatic", [["robot", "Lead turns Hot"], ["robot", "Invite and reminders for the next meeting"]])] },
    closing: { small: "Meeting 2", t: w.planMeet,
      d: `Present it, answer questions and ask for the decision. Yes: send the ${w.onboard} while you're still with them.`,
      boxes: [box("You do", [["rep", "Present and ask for the decision"], ["rep", "Log the outcome"]]), box("Rules", [["", "No promises of returns or results; costs and fees in plain dollars"]])] },
    extra2: { t: "Another meeting before signing",
      d: "They're close but want one more look. Book it; it's counted as its own meeting.",
      boxes: [box("Measured", [["data", "Meetings it takes to reach a signed agreement"]])] },
    form3: { small: "Hot", t: "Paperwork out",
      d: `The ${w.onboard} is out and waiting to be signed and finished.`,
      boxes: [box("Automatic", [["robot", "Waiting 24 hours or more turns it red"]]), box("You do", [["rep", "Help them finish, or log it lost with the reason"]])] },
    won: { small: "Won", t: w.won,
      d: `Signed and set up: the lead becomes a ${w.client} in Clients, and your close rates and reports update.`,
      boxes: [box("Automatic", [["robot", `New ${w.client} record with its accounts and documents`], ["robot", "Review schedule and referral ask set"], ["robot", "Close rates and AI Insights update"]])] },
  };
  return PIPELINE.map((s) => {
    const o = over[s.id];
    return o ? { ...s, ...o, kid: o.d ?? s.kid, feat: [], hang: [] } : { ...s, hang: s.hang, feat: s.feat };
  });
}

/** Belt count labels that name NewLight's own steps. */
export const firmCellText = (id: string, sub?: string, lateLabel?: string) => ({
  sub: id === "leads" ? "new today" : id === "form2" ? "prepared today" : id === "form3" ? "waiting to be signed" : sub,
  lateLabel: id === "leads" ? "salespeople got none" : id === "form2" ? "expired, no next step" : lateLabel,
});
