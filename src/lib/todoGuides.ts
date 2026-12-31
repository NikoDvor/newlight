// Click-by-click help on a firm person's to-dos (Dec 31 2026, Niko). A to-do whose notes are "guide:<key>" shows a
// "Show me how" list and a button straight to the place it's done. Pure; tested in src/test/todoGuides.test.ts.
export interface TodoGuide { to: string; button: string; steps: string[]; clears?: string }

export const TODO_GUIDES: Record<string, TodoGuide> = {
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
    to: "/firm/my/dialer?script=edit", button: "Open the script editor",
    steps: [
      "In the left menu, open My Work → Dialer.",
      "At the top right of the Dialer, click the \"Script\" button.",
      "At the top of the panel that opens, click \"Edit script\" (the button above opens it for you).",
      "Write your opening for hiring firms and for advisors, your questions, your answers to objections and your voicemail. One line per line.",
      "Click Save. Everyone on your team sees it on the Script button while they call.",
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
