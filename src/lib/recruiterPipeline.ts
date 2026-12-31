// Recruiter live pipeline (Dec 30 2026, Niko): the AI Insights belt for recruiter accounts, in their own steps and
// words — hiring firms and advisors move Cold → Warm → Hot → Won (src/lib/recruiterLists.ts). Same stop ids as
// NewLight's belt where the meaning is the same (dial, callback, form1, remind, disc, extra1, missed) so those numbers
// and lists stay shared; leads, form2, setup, form3 and won have recruiter numbers (src/lib/recruiterBelt.ts).
// Each stop: short title (fits the belt), a full description and boxes shown when the step is opened.
import type { GStop } from "@/lib/salesPipeline";

type Who = GStop["hang"][number][0];
const box = (h: string, items: [Who, string][]) => ({ h, items });
const S = (id: string, z: string, small: string, t: string, d: string, boxes: GStop["boxes"]): GStop =>
  ({ id, z, small, t, d, kid: d, feat: [], hang: [], boxes, who: ["bdr"] });

export const RECRUITER_PIPELINE: GStop[] = [
  S("leads", "leads", "7:45 AM", "New leads in your Dialer",
    "Your Claude pulls hiring firms and advisors from AdvizorPro overnight. At 7:45 AM on dialing days the strongest move from the waiting list into your Dialer, up to your daily number.",
    [box("Automatic", [["robot", "Two pulls a night (12:30 AM and 5:30 AM Pacific), tier A first"], ["robot", "7:45 AM: salary-role firms, M&A firms and candidates move into the Dialer by your lead mix"], ["robot", "Repeats are merged by firm or CRD, never added twice"]]),
      box("You do", [["rep", "Open the Dialer at 8 AM; your list is ready"], ["rep", "Short day? Use Pull more now on Get Leads"]])]),
  S("dial", "calls", "All day", "Dialer calls",
    "Every call you make from the Dialer, with an outcome logged for each one. Calling hours, your do-not-call list and state rules are checked before each call.",
    [box("You do", [["rep", "Call the owner or decision maker shown on the lead"], ["rep", "Log what happened after each call"]]),
      box("Saved", [["data", "Every dial, its outcome and your notes"]])]),
  S("callback", "calls", "Today", "Callbacks due",
    "People who asked you to call back. Each one is due at the time you set, and it turns red once that time has passed.",
    [box("You do", [["rep", "Call them back at the time you promised"], ["rep", "Set a new callback if they ask again"]]),
      box("Automatic", [["robot", "The app reminds you when a callback is due"]])]),
  S("form1", "booked", "Warm", "Intro call booked",
    "An intro call booked from the Dialer, a text or your booking page. Booking it moves the lead from Cold to Warm (Intro booked). The booking questions (form 1) are saved with the lead.",
    [box("You do", [["rep", "Book while they're on the phone, or send your booking link"], ["rep", "Fill the booking questions on the call: Forms → 1 · Booking"]]),
      box("Automatic", [["robot", "Confirmation and invite with your meeting link go out"], ["robot", "Lead turns Warm"]])]),
  S("remind", "meet", "Before the call", "Reminders sent",
    "Meetings today and tomorrow. Each person gets a reminder the day before and 2 hours before. Red means a reminder that should have gone out hasn't.",
    [box("Automatic", [["robot", "24-hour and 2-hour reminders by email and text, with your meeting link"]]),
      box("You do", [["rep", "Nothing, unless one shows red"]])]),
  S("disc", "meet", "Meeting 1", "Intro call held",
    "Today's intro calls. After each one, log how it went so the lead moves on: held, no-show or rescheduled.",
    [box("You do", [["rep", "Hold the intro call"], ["rep", "Log the outcome right after"], ["rep", "Hiring firm ready? Book the Job intake. Advisor ready? Fill the Advisor intake"]])]),
  S("extra1", "meet", "If needed", "Extra meeting",
    "Another meeting with the same person before the intake, for example when a partner needs to join. It doesn't change the stage.",
    [box("You do", [["rep", "Book it from the lead's Forms → Meeting link"], ["rep", "Log the outcome after"]])]),
  S("missed", "meet", "If they miss it", "No-shows to rebook",
    "People who missed a meeting in the last 72 hours and haven't been rebooked. Red means less than 24 hours are left to rebook them.",
    [box("You do", [["rep", "Call or text to rebook"], ["rep", "Mark lost if they're no longer interested"]])]),
  S("form2", "close", "Hot", "Intake done",
    "Job intakes (hiring firms) and Advisor intakes (advisors) filled today. Saving the intake moves the lead to Hot. Answers from the booking and the outreach data are filled in for you.",
    [box("You do", [["rep", "Fill it on the call: Forms → 2 · Job intake or 2 · Advisor intake"]]),
      box("Automatic", [["robot", "Lead turns Hot (Job intake done / Advisor intake done)"]])]),
  S("setup", "close", "Paperwork", "Setup or OK to share",
    "New client setups (hiring firms) and OK to share forms (advisors) filled today. A hiring firm's setup has billing, contacts, fee and guarantee. An advisor's OK to share names each firm you may send their profile to.",
    [box("You do", [["rep", "Hiring firm: Forms → 3 · New client setup"], ["rep", "Advisor: Forms → 3 · OK to share profile, before you submit them anywhere"]])]),
  S("form3", "close", "Before Won", "Waiting on agreement + payment",
    "Hiring firms at Hot that still need the signed fee agreement or the first payment. Both must be attached in Step & records before the firm can be marked Won. Red means waiting more than 7 days.",
    [box("You do", [["rep", "Send your fee agreement and wire instructions"], ["rep", "Attach the signed copy and the wire confirmation in Step & records"]]),
      box("Rule", [["data", "Won needs both: signed fee agreement + first payment"]])]),
  S("won", "won", "Signed + paid", "Won today",
    "Hiring firms won today (signed fee agreement and first payment both attached) and advisors placed today.",
    [box("Next", [["rep", "Hiring firm: start the search and add the placement when it happens"], ["rep", "Advisor: add the placement, fee and guarantee end in Placements"]])]),
];

/** Dec 31 2026 (Niko: "much more detailed, make everything make sense"): one plain line under each step on the belt. */
export const RECRUITER_STOP_LINES: Record<string, string> = {
  leads: "Fresh hiring firms and advisors, ready to call at 8 AM.",
  dial: "Calls you made today, each with what happened.",
  callback: "People you promised to call back today.",
  form1: "Intro calls booked today. The lead turns Warm.",
  remind: "Reminders going out before today's and tomorrow's calls.",
  disc: "Intro calls happening today. Log how each one went.",
  extra1: "A second talk before the intake, e.g. a partner joins.",
  missed: "Missed calls in the last 3 days to rebook.",
  form2: "Job or Advisor intakes filled. The lead turns Hot.",
  setup: "Client setups and OK-to-share forms filled today.",
  form3: "Hiring firms waiting on the signed agreement or payment.",
  won: "Firms signed + paid and advisors placed today.",
};

/** What each color means for a recruiter, how a lead gets there, and the form that moves it. */
export const RECRUITER_GROUP_HELP: Record<string, { what: string; enters: string }> = {
  cold: { what: "New hiring firms and advisors you're calling. No meeting yet.", enters: "Lands here from your morning leads, a pasted list or Add lead." },
  warm: { what: "An intro call is booked or held.", enters: "Moves here when an intro call is booked (Dialer, text or your booking page = form 1)." },
  hot: { what: "They're working with you: the intake is done.", enters: "Moves here when you save the Job intake (firms) or Advisor intake (advisors) = form 2." },
  won: { what: "Hiring firm signed + paid, or advisor placed.", enters: "Hiring firm: signed fee agreement + first payment in Step & records. Advisor: marked Placed." },
};
