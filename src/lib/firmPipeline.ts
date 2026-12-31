// Firm live pipeline (Dec 31 2026, readiness dry run): RIA, Advisor, Hybrid and Insurance accounts used NewLight's own
// belt words — "Onboarding Prep: package and price", "Won client and your pay", the Calculator, NewLight's packages and the
// 35% commission. Same stop ids and zones as NewLight's PIPELINE (src/lib/salesPipeline.ts) so the belt's numbers and
// lists keep working; only the words change, per firm type. Recruiters have their own (src/lib/recruiterPipeline.ts).
import { PIPELINE, type GStop } from "@/lib/salesPipeline";
import type { Walk } from "@/lib/beltWalks";

type Who = GStop["hang"][number][0];
const box = (h: string, items: [Who, string][]) => ({ h, items });

interface Words { client: string; disc: string; plan: string; planMeet: string; onboard: string; won: string; extraRule: string }
const WORDS: Record<string, Words> = {
  ria: { client: "household", disc: "discovery questionnaire", plan: "Plan prepared", planMeet: "Plan meeting", onboard: "advisory agreement and new-client form", won: "New household", extraRule: "Deliver Form CRS before or at the first meeting and ADV Part 2 by the time they sign." },
  advisor: { client: "client", disc: "fact-finder", plan: "Recommendation prepared", planMeet: "Recommendation meeting", onboard: "account paperwork", won: "New account", extraRule: "Deliver Form CRS at first contact and document why the recommendation is in their best interest (Reg BI)." },
  hybrid: { client: "household", disc: "discovery questionnaire", plan: "Plan prepared", planMeet: "Plan meeting", onboard: "agreement and new-client form", won: "New household", extraRule: "Say which capacity you're acting in (advisory or brokerage) and deliver Form CRS." },
  insurance: { client: "policyholder", disc: "needs analysis", plan: "Quote prepared", planMeet: "Quote review", onboard: "application and policy setup", won: "Policy placed", extraRule: "Name the insurer whenever you discuss a product. Medicare: scope of appointment first, no cold contact." },
};

/** Dec 31 2026 (Niko): the click-open walk-through for each firm step, in order, with the page each part is done on. */
export function firmWalks(firmType: string | null | undefined): Record<string, Walk> {
  const w = WORDS[firmType || ""] || WORDS.ria;
  const pm = w.planMeet.toLowerCase();
  return {
    leads: { steps: [
      { who: "app", text: "New leads arrive from your lead sources, uploads and the lead pool, and go to each salesperson the way your firm assigns them." },
      { who: "app", text: "Duplicates and do-not-call numbers are caught before anyone dials." },
      { who: "you", text: "Open the Dialer. Your new leads are at the top of your lists.", go: "dialer" },
      { who: "you", text: "Running low? Claim more from Get Leads.", go: "getleads" },
    ], done: "Every salesperson has leads to call today.", watch: "\"Salespeople got none\" in red means someone has an empty list. A manager should add a source or move leads." },
    dial: { steps: [
      { who: "you", text: "In the Dialer, filter by list, state or city, then call down the list.", go: "dialer" },
      { who: "you", text: "Use your call script. It's in Training.", go: "training" },
      { who: "you", text: "After every call pick what happened: no answer, left voicemail, not interested, callback or booked." },
      { who: "app", text: "Your connect rate and calls per booked meeting update in My Stats.", go: "stats" },
    ], done: "Every call has an outcome logged.", watch: "Check the do-not-call flag before dialing, and call only between 8am and 9pm in their time zone." },
    callback: { steps: [
      { who: "you", text: "They said \"call me later\": pick Callback and choose the day and time." },
      { who: "app", text: "You get a reminder when it's due, with their number." },
      { who: "you", text: "They said no: pick Not interested and the reason. If they asked not to be called, pick Do not call." },
      { who: "app", text: "\"No\" leads rest for a while, then come back later." },
    ], done: "Every lead you couldn't book has a callback or a reason.", watch: "A do-not-call request is permanent. Never call that number again." },
    form1: { steps: [
      { who: "you", text: "While they're still on the phone, book the intro call in the Dialer, or text them your booking link.", go: "dialer" },
      { who: "lead", text: "They pick a time on your booking page and answer a few questions." },
      { who: "app", text: "The meeting goes on your calendar with your meeting link. They get a confirmation and an invite.", go: "calendar" },
      { who: "app", text: "The lead moves from Cold to Warm." },
    ], done: "The intro call is on your calendar.", watch: "Book a time before you hang up. A \"maybe\" without a time rarely shows up." },
    remind: { steps: [
      { who: "app", text: "Reminders go out by email and text before the meeting, with the meeting link." },
      { who: "you", text: "The day before, check your calendar and read their booking answers.", go: "calendar" },
      { who: "lead", text: "If they can't make it, they reschedule from the link in the reminder." },
    ], done: "They know when and where to meet.", watch: "If a reminder bounces, call them to confirm." },
    disc: { steps: [
      { who: "you", text: "Before the meeting, read their lead page and booking answers.", go: "leads" },
      { who: "you", text: `Hold the meeting and fill the ${w.disc} with them in Forms.`, go: "forms" },
      { who: "you", text: `Before you end, book the ${pm} with everyone who decides.` },
      { who: "you", text: "Right after, log the outcome: moved forward, another meeting first, rescheduled or lost (lost needs a reason)." },
      { who: "app", text: "The recording and notes are saved in the Meeting Vault.", go: "vault" },
    ], done: `The ${w.disc} is filled and the next meeting is booked.`, watch: w.extraRule },
    extra1: { steps: [
      { who: "you", text: "They want one more talk first, often to bring a spouse or partner. Book it before you hang up." },
      { who: "you", text: "Pick why: decision maker missing, needs more info, or timing." },
      { who: "app", text: "It's counted as its own meeting, not a reschedule." },
    ], done: "The extra meeting is on the calendar.", watch: "Ask who else decides on the first call so this happens less." },
    missed: { steps: [
      { who: "app", text: "A meeting that's over with no outcome logged, or a no-show, lands here." },
      { who: "you", text: "No-show: call or text them the same day and rebook.", go: "dialer" },
      { who: "you", text: "Held but not logged: open the meeting and log what happened.", go: "calendar" },
    ], done: "Every past meeting has an outcome.", watch: "Rebook a no-show within a day, or the lead goes cold." },
    form2: { steps: [
      { who: "you", text: `Prepare what you'll present (${w.plan.toLowerCase()}) from their ${w.disc}.`, go: "forms" },
      { who: "you", text: `Book the ${pm} with every decision maker.` },
      { who: "app", text: "The lead turns Hot, and invites and reminders go out." },
    ], done: `The ${pm} is on the calendar.`, watch: "\"Expired, no next step\" in red means it was prepared but never booked. Call them." },
    closing: { steps: [
      { who: "you", text: "Present it in plain words. Show costs and fees in dollars." },
      { who: "you", text: "Answer questions, then ask for the decision." },
      { who: "you", text: `If yes: send the ${w.onboard} while you're still with them.`, go: "forms" },
      { who: "you", text: "Log the outcome: yes, another meeting, or lost with the reason." },
    ], done: `They said yes and the ${w.onboard} is sent.`, watch: "No promises of returns or results." },
    extra2: { steps: [
      { who: "you", text: "They're close but want one more look. Book it before you end." },
      { who: "you", text: "Write down what's holding them back, so you can answer it next time." },
      { who: "app", text: "It's counted as its own meeting." },
    ], done: "The next meeting is booked with their question written down." },
    form3: { steps: [
      { who: "app", text: `The ${w.onboard} is out and waiting to be signed.` },
      { who: "you", text: "Check in after a day if it isn't signed. Offer to walk them through it.", go: "prospects" },
      { who: "app", text: "Waiting 24 hours or more turns it red." },
      { who: "you", text: "If they back out, log it lost with the reason." },
    ], done: "Everything is signed and finished.", watch: "Never fill in or sign anything for them." },
    won: { steps: [
      { who: "app", text: `They become a ${w.client} in Clients, with their accounts and documents.`, go: "clients" },
      { who: "app", text: "A review schedule and a referral ask are set." },
      { who: "app", text: "Your close rate, My Stats and AI Insights update.", go: "stats" },
      { who: "you", text: "Welcome them and ask who else they know who'd want the same help." },
    ], done: `A new ${w.client} is in Clients.` },
  };
}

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
  const walks = firmWalks(firmType);
  return PIPELINE.map((s0) => {
    const s = walks[s0.id] ? { ...s0, walk: walks[s0.id] } : s0;
    const o = over[s.id];
    return o ? { ...s, ...o, kid: o.d ?? s.kid, feat: [], hang: [] } : { ...s, hang: s.hang, feat: s.feat };
  });
}

/** Belt count labels that name NewLight's own steps. */
export const firmCellText = (id: string, sub?: string, lateLabel?: string) => ({
  sub: id === "leads" ? "new today" : id === "form2" ? "prepared today" : id === "form3" ? "waiting to be signed" : sub,
  lateLabel: id === "leads" ? "salespeople got none" : id === "form2" ? "expired, no next step" : lateLabel,
});
