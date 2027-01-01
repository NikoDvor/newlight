// Click-by-click help on a firm person's to-dos (Dec 31 2026, Niko). A to-do whose notes are "guide:<key>" shows a
// "Show me how" list and a button straight to the place it's done. Pure; tested in src/test/todoGuides.test.ts.
export interface TodoGuide {
  to?: string; button?: string; steps: string[]; clears?: string;
  /** Dec 31 2026: answered right in the to-do (a number box + Save) instead of on another page. */
  input?: { rpc: string; arg: string; label: string; placeholder: string; done: string; text?: boolean };
}

export const TODO_GUIDES: Record<string, TodoGuide> = {
  calltest: {
    to: "/firm/my/dialer", button: "Open the Dialer",
    steps: [
      "In the left menu, open My Work → Dialer.",
      "At the top, next to \"Call with\", tap \"Phone\" (it says \"My cell\" on your phone). It turns blue when it's picked.",
      "Tap any phone number on a lead. Your phone's own Phone app should open and call from your number, not RingCentral.",
      "If RingCentral opens instead, tap \"Phone\" again. Each phone or computer remembers its own choice.",
      "To call through RingCentral later, tap \"RingCentral\" on that device.",
    ],
    clears: "Tick this off once a test call opened your phone's own app.",
  },
  placements: {
    steps: [
      "Type how many advisors and planners you've placed in your career (your best honest count).",
      "Click Save. Your booking page shows it right away as \"<number>+ placements\".",
      "From then on, every placement you log in the app adds to it by itself.",
    ],
    clears: "This ticks itself off when you save.",
    input: { rpc: "firm_set_placements", arg: "p_count", label: "Placements so far", placeholder: "e.g. 250", done: "Saved. Your booking page now shows it." },
  },
  postideas: {
    to: "/firm/get-found/linkedin", button: "See your LinkedIn posts",
    steps: [
      "Type a few ideas for next week's LinkedIn posts in the box below: a placement you're proud of (no names unless they said OK), a trend you're seeing, a question advisors keep asking, a firm you'd like to meet.",
      "One line per idea is plenty. Rough notes are fine.",
      "Click Send. Your marketing team turns them into post drafts by Friday.",
      "On Sunday you'll get \"Review your LinkedIn posts\": tap Good, Not good, or edit it yourself. You post the ones you like.",
    ],
    clears: "This ticks itself off when you send.",
    input: { rpc: "firm_submit_post_ideas", arg: "p_ideas", label: "Ideas for next week", placeholder: "e.g. Why breakaway teams are picking RIAs in 2027\nA quick win: placed a planner in Chicago in 3 weeks", done: "Sent. Drafts will be ready for you on Sunday.", text: true },
  },
  profile: {
    to: "/firm/settings#my-profile", button: "Open Your profile",
    steps: [
      "In the left menu, open System → Settings (or click the gear at the bottom left).",
      "At the top of the page is the \"Your profile\" box.",
      "Mobile number: type your cell number and click Save. New bookings text you here.",
      "Zoom link: in the Zoom app click Meetings → Personal Room → Copy invitation link. Paste the link (it starts with https://zoom.us/j/) and click Save.",
      "That's it: the link goes on every meeting on your calendar, the confirmation email, the reminders and the calendar invite.",
    ],
    clears: "Tick this off once both are saved.",
  },
  script: {
    to: "/firm/training?script=edit#call-script", button: "Open your call script",
    steps: [
      "In the left menu, open Team → Training.",
      "Find the \"Call script\" box (the button above opens it for you). We started it with a draft for hiring firms and advisors.",
      "Read each part: My script, First call, They asked, Questions, Objections, Voicemail. Change any line to how you really say it. One line per step.",
      "Click \"Save script\". Your team sees it on the Dialer's Script button while they call.",
      "Below it, \"Call buttons\" lets you rename or add the buttons your team taps after a call.",
    ],
    clears: "Tick this off once it's saved.",
  },
  approvals: {
    to: "/firm/compliance/approvals", button: "Open the Approval Queue",
    steps: [
      "In the left menu, open Compliance → Approval Queue.",
      "You'll see 8 drafts: the confirmation, the day-before and 2-hour reminders, moved and cancelled, as emails and texts.",
      "Read each one. Click Approve if it's right, or Request changes and say what to change.",
      "Approved emails start going out to people who book with you. Texts wait until your texting registration is approved.",
    ],
    clears: "Tick this off when you've gone through all 8.",
  },
  training: {
    to: "/firm/training?setup=1", button: "Open the training setup",
    steps: [
      "In the left menu, open Team → Training. The \"Set up your team's training guide\" box opens at the top (the button above takes you straight there).",
      "Step 1: read each training item, click Edit to put it in your own words, then tick \"Looks right\".",
      "Step 2: write how you open a call with a hiring firm and with an advisor, then add the objections you hear from each side with your answer. Your team drills them as flashcards and practices them with the AI prospect.",
      "Step 3: pick which positions need each item (nothing picked = everyone).",
      "Step 4 (optional): paste a link to a short Zoom or Loom recording of how you run a call.",
      "Step 5: click \"Mark the guide ready\". This to-do clears by itself.",
      "Your progress is saved after every step, so you can stop and come back. Nobody is blocked from calling while you do this.",
    ],
  },
};

export const guideKey = (notes: string | null | undefined) => { const m = String(notes || "").match(/^guide:([a-z_]+)/); return m ? m[1] : null; };
export const guideFor = (notes: string | null | undefined): TodoGuide | null => { const k = guideKey(notes); return k ? TODO_GUIDES[k] || null : null; };
