// Dec 31 2026 (Niko): hand-written step-by-step walks for NewLight's own belt and the recruiter belt (firm types have
// theirs in src/lib/firmPipeline.ts). Keyed by stop id; LiveBelt passes the right map to walkFor.
import type { Walk } from "@/lib/beltWalks";

export const NEWLIGHT_WALKS: Record<string, Walk> = {
  "ob-invite": { steps: [
    { who: "app", text: "You get an email invite to the NewLight app." },
    { who: "you", text: "Open it, set your password and turn on two-step sign-in." },
    { who: "you", text: "Add your photo, mobile number and Zoom link on My Profile." },
  ], done: "You can sign in and see your salesman portal." },
  "ob-paper": { steps: [
    { who: "you", text: "Open My Paperwork & Pay and read your contractor agreement.", go: "paperwork" },
    { who: "you", text: "Sign the agreement and the acknowledgments." },
    { who: "you", text: "Fill your W-9 from the TaxBandits email, and add your payout bank details." },
  ], done: "Agreement signed, W-9 in, bank details saved.", watch: "Commission can't be sent until your W-9 is in." },
  "ob-train": { steps: [
    { who: "you", text: "Work through the ten Training Center modules in order.", go: "training" },
    { who: "you", text: "Practice the script and objections out loud, not just reading them." },
  ], done: "All ten modules opened and read." },
  "ob-cert": { steps: [
    { who: "you", text: "Take the Module 10 test. You need 80%, and you can retake it.", go: "training" },
    { who: "admin", text: "Your team leader books a short Zoom with you to sign you off." },
  ], done: "Test passed and the Zoom is done." },
  "ob-bdr-ready": { steps: [
    { who: "admin", text: "Admin gives you a state." },
    { who: "app", text: "The app picks your cities in order and sends you leads at 6pm Pacific, Sunday to Thursday." },
    { who: "you", text: "Open the Dialer the next morning. Your city lists are waiting.", go: "dialer" },
  ], done: "Leads are in your Dialer." },
  "ob-sdr-ready": { steps: [
    { who: "you", text: "Copy your booking links from Your Forms.", go: "forms" },
    { who: "you", text: "Run the Discovery script with the Calculator until you don't need to read it.", go: "training" },
  ], done: "Your links work and you can run Discovery without reading." },
  leads: { steps: [
    { who: "app", text: "Every work night at 6pm Pacific, up to 150 financial firms from your cities land in your Dialer, in lists named by city." },
    { who: "you", text: "Open the Dialer and pick a city list.", go: "dialer" },
    { who: "you", text: "Out of leads early? Pull more from Lead Sourcing.", go: "sourcing" },
  ], done: "You have a list to call today." },
  dial: { steps: [
    { who: "you", text: "Filter by firm type, state or city, then call down the list.", go: "dialer" },
    { who: "you", text: "Get past the front desk and ask for the owner. Use the script for each call type.", go: "training" },
    { who: "you", text: "After every call, pick what happened: no answer, gatekeeper, not interested, callback or booked." },
    { who: "app", text: "Your connect rate and dials per meeting update." },
  ], done: "Every call has an outcome.", watch: "Log the objection you heard. It shows what to practice." },
  callback: { steps: [
    { who: "you", text: "\"Call me later\": schedule a callback for the day and time they gave." },
    { who: "app", text: "You get a text, email and app alert when it's due, with their number." },
    { who: "you", text: "\"No\": pick the reason. The lead rests and comes back later to a different salesman." },
  ], done: "Every lead you couldn't book has a callback or a reason." },
  form1: { steps: [
    { who: "you", text: "While they're still on the phone, send your Discovery Meeting (1) link.", go: "forms" },
    { who: "lead", text: "They pick a time and answer the booking questions." },
    { who: "app", text: "The meeting goes on the calendar with a Zoom link, and the lead turns Warm.", go: "calendar" },
  ], done: "Discovery is booked.", watch: "Book a time before you hang up. A \"send me info\" rarely shows up." },
  remind: { steps: [
    { who: "app", text: "Both sides get reminders 24 hours, 3 hours and 15 minutes before the meeting." },
    { who: "app", text: "Texts go only to people who agreed to get them." },
    { who: "you", text: "Read their booking answers and the firm's website before the call.", go: "calendar" },
  ], done: "They know when and where to meet." },
  disc: { steps: [
    { who: "you", text: "Run the Discovery script with the Calculator: their numbers, goals and what one new client is worth to them." },
    { who: "you", text: "Before you end, book the closing meeting with every decision maker." },
    { who: "you", text: "Log how it went in two taps: moved forward, another meeting, rescheduled or lost." },
    { who: "app", text: "The recording and notes go to the Meeting Vault.", go: "vault" },
  ], done: "Outcome logged and the next meeting is booked." },
  extra1: { steps: [
    { who: "you", text: "They want one more talk, often to bring a partner. Pick a time or send your meeting link." },
    { who: "app", text: "It's counted as its own extra meeting, not a reschedule." },
  ], done: "The extra meeting is on the calendar." },
  missed: { steps: [
    { who: "app", text: "A meeting that didn't happen starts a 72-hour clock." },
    { who: "you", text: "Call or text the same day and send your rebook link.", go: "dialer" },
    { who: "app", text: "No new time within 72 hours and the lead goes back to Cold." },
  ], done: "They're rebooked, or marked lost with a reason." },
  form2: { steps: [
    { who: "you", text: "Fill Onboarding Prep (2): pick the package and price from the Calculator.", go: "forms" },
    { who: "you", text: "Book the closing meeting with every decision maker before Discovery ends." },
    { who: "app", text: "The lead turns Hot." },
  ], done: "Package and price set, closing meeting booked." },
  closing: { steps: [
    { who: "you", text: "Walk them through the plan and the price." },
    { who: "you", text: "Answer the last questions, then ask for the yes." },
    { who: "you", text: "Won: send Pay & Sign while you're still on with them.", go: "forms" },
  ], done: "They said yes and Pay & Sign is sent." },
  extra2: { steps: [
    { who: "you", text: "They're close but want one more look. Book it before you hang up." },
    { who: "you", text: "Write down what's holding them back so you can answer it next time." },
  ], done: "The next meeting is booked." },
  form3: { steps: [
    { who: "lead", text: "They review the agreement, pay and sign online." },
    { who: "you", text: "Not done after a day? Call and walk them through it.", go: "leads" },
    { who: "lead", text: "They book their onboarding meeting themselves." },
  ], done: "Paid and signed.", watch: "Never fill in or sign anything for them." },
  won: { steps: [
    { who: "app", text: "The lead turns Won and the client's onboarding starts." },
    { who: "app", text: "Your commission is recorded once their payment clears, and paid within 3 business days." },
    { who: "you", text: "Ask who else they know who'd want the same results." },
  ], done: "Client won and your commission is on the way." },
};

export const RECRUITER_WALKS: Record<string, Walk> = {
  leads: { steps: [
    { who: "app", text: "Overnight, hiring firms and advisors are pulled from AdvizorPro, strongest first. Repeats are merged by firm or CRD." },
    { who: "app", text: "At 7:45 AM on dialing days, your daily number moves into the Dialer by your lead mix." },
    { who: "you", text: "Open the Dialer at 8 AM.", go: "dialer" },
    { who: "you", text: "Short day? Pull more on Get Leads.", go: "getleads" },
  ], done: "Your list is ready to call." },
  dial: { steps: [
    { who: "you", text: "Call the owner, branch manager or advisor shown on the lead.", go: "dialer" },
    { who: "you", text: "Use the script for firms or for advisors. It's under Script in the Dialer." },
    { who: "you", text: "Log what happened after each call." },
  ], done: "Every call has an outcome.", watch: "Never ask an advisor for client names or lists." },
  callback: { steps: [
    { who: "you", text: "Call them back at the time you promised.", go: "dialer" },
    { who: "you", text: "They ask again? Set a new callback." },
    { who: "app", text: "A callback turns red once its time has passed." },
  ], done: "No red callbacks." },
  form1: { steps: [
    { who: "you", text: "Book the intro call while they're on the phone, or text your booking link.", go: "dialer" },
    { who: "you", text: "Fill the booking questions on the call: Forms → 1 · Booking.", go: "forms" },
    { who: "app", text: "They get a confirmation and invite with your meeting link. The lead turns Warm." },
  ], done: "The intro call is on your calendar." },
  remind: { steps: [
    { who: "app", text: "Each person gets a reminder the day before and 2 hours before, with your meeting link." },
    { who: "you", text: "Nothing to do unless one shows red. Then call them to confirm.", go: "calendar" },
  ], done: "Everyone booked has been reminded." },
  disc: { steps: [
    { who: "you", text: "Hold the intro call." },
    { who: "you", text: "Log the outcome right after: held, no-show or rescheduled." },
    { who: "you", text: "Hiring firm ready? Book the Job intake. Advisor ready? Fill the Advisor intake.", go: "forms" },
  ], done: "Outcome logged and the intake is booked or done." },
  extra1: { steps: [
    { who: "you", text: "Book the extra meeting from the lead's Forms → Meeting link.", go: "forms" },
    { who: "you", text: "Log the outcome after." },
  ], done: "The extra meeting is booked." },
  missed: { steps: [
    { who: "you", text: "Call or text to rebook within 72 hours.", go: "dialer" },
    { who: "you", text: "Not interested anymore? Mark them lost with the reason." },
  ], done: "Rebooked or marked lost.", watch: "Red means less than 24 hours left to rebook." },
  form2: { steps: [
    { who: "you", text: "Fill it on the call: Forms → 2 · Job intake (firm) or 2 · Advisor intake (advisor).", go: "forms" },
    { who: "app", text: "Answers from the booking and the AdvizorPro data are filled in for you." },
    { who: "app", text: "Saving it moves the lead to Hot." },
  ], done: "Intake saved." },
  setup: { steps: [
    { who: "you", text: "Hiring firm: fill Forms → 3 · New client setup with billing, contacts, fee and guarantee.", go: "forms" },
    { who: "you", text: "Advisor: fill Forms → 3 · OK to share profile, naming each firm you may send it to." },
  ], done: "Setup saved, or the advisor's OK to share is on file.", watch: "Never send an advisor's profile to a firm they didn't approve." },
  form3: { steps: [
    { who: "you", text: "Send your fee agreement and wire instructions." },
    { who: "you", text: "Attach the signed agreement and the wire confirmation in Step & records.", go: "prospects" },
    { who: "app", text: "Waiting more than 7 days turns it red." },
  ], done: "Both are attached.", watch: "Won needs both: signed fee agreement and first payment." },
  won: { steps: [
    { who: "app", text: "Hiring firm won: the signed agreement and first payment are both in." },
    { who: "you", text: "Start the search, and add the placement when it happens." },
    { who: "you", text: "Advisor placed: add the placement, fee and guarantee end in Placements." },
  ], done: "Win and placement recorded." },
};
