// Guide entries for NewLight's salesman portal (/employee). Lead Organization and Forms are in the shared/admin files.
import type { GuideEntry } from "./types";

export const SALES: GuideEntry[] = [
  {
    paths: ["/employee", "/employee/generic"], title: "Dashboard",
    summary: "Home. Your pipeline today, your scorecard, what needs you (meetings, outcomes overdue, forms this week) and every lead by stage.",
    steps: [
      { find: "Connect your Zoom", title: "Connect Zoom first", body: "Connect your Zoom once: your meetings get links and record by themselves into My Recordings." },
      { find: "My pipeline today · live", title: "Your pipeline today", body: "Cold → Warm → Hot → Won, live: dials today, meetings booked, deals waiting to pay and sign, wins." },
      { find: "My scorecard", title: "Your scorecard", body: "Your numbers against your goal. Set your goal and deadline once." },
      { find: "Meetings today", title: "What needs you", body: "Meetings today, outcomes you still owe, Form 1s and Onboarding Preps this week, Pay & Signs waiting, wins this month. Tap any tile." },
      { find: "My Pipeline", title: "Your board", body: "Every lead you own by stage. Red flags show what needs you. Tap a lead for its profile." },
      { find: "Callbacks", title: "Callbacks", body: "People who asked you to call back, with the time they gave." },
    ],
    qa: [
      { q: "How do I connect Zoom?", a: "Dashboard → Connect Zoom, or My Profile → Zoom.", k: ["zoom", "connect zoom", "video"], step: 1 },
      { q: "Where are my callbacks?", a: "Dashboard → Callbacks, and Lead Organization.", k: ["callback", "call back"], step: 6 },
    ],
    keywords: ["home", "dashboard", "today", "scorecard", "quota"],
  },
  {
    paths: ["/employee/dialer"], title: "Dialer",
    summary: "Your call list. Each row is a firm; open it for every decision maker and their own numbers. Pick an outcome after every call so your numbers and follow-ups stay right.",
    steps: [{ find: "Dialer", title: "How to work it", body: "Call, pick the outcome (no answer, gatekeeper, booked…), add a note, then Mark Dialed. Calls here count toward your daily total. No leads yet? Pull some from Lead Sourcing." }],
    qa: [
      { q: "How do I log a call?", a: "Dialer → pick the outcome after the call → Mark Dialed.", k: ["log call", "outcome", "mark dialed", "call result"] },
      { q: "Why is my Dialer empty?", a: "Pull leads first: Leads & Outreach → Lead Sourcing.", k: ["empty dialer", "no leads"] },
    ],
    keywords: ["dialer", "call", "phone", "outcomes", "cold calling"],
  },
  {
    paths: ["/employee/leads"], title: "My Leads",
    summary: "Every lead you own, by stage, with buttons to book, log and move them forward.",
    steps: [
      { find: "Add Lead", title: "Add or import", body: "Add one lead, or Import a list (see How to import & research queue)." },
      { find: "Cold Lead", title: "By stage", body: "Cold (not booked yet), Warm (first meeting booked), Hot (Onboarding Prep done) and Won (paid & signed)." },
      { find: "My Objections", title: "My Objections", body: "Every objection you've heard and what you said, to get better at the next one." },
      { find: "Unattended", title: "Unattended", body: "Leads nobody has touched in a while. Get to them before they're released." },
    ],
    qa: [
      { q: "How do I add a lead?", a: "My Leads → Add Lead (or Import for a list).", k: ["add lead", "new lead", "import leads"], step: 1 },
      { q: "Where are leads nobody touched?", a: "My Leads → Unattended.", k: ["unattended", "untouched", "stale"], step: 4 },
    ],
    keywords: ["leads", "my leads", "import", "objections"],
  },
  {
    paths: ["/employee/lead-sourcing"], title: "Lead Sourcing",
    summary: "Pull new leads: pick a territory, a firm type and how many. They land in your Dialer and My Leads right away.",
    steps: [{ find: "Pull leads", title: "Pull leads", body: "Choose where and how many, then pull. Leads you don't work are released back to the pool after a while." }],
    qa: [{ q: "How do I get more leads?", a: "Leads & Outreach → Lead Sourcing → Pull leads.", k: ["more leads", "pull leads", "get leads", "new leads"] }],
    keywords: ["pull leads", "territory", "lead pool", "sourcing"],
  },
  {
    paths: ["/employee/outreach"], title: "Text & LinkedIn",
    summary: "Your text and LinkedIn follow-ups, step by step: who to text, what's scheduled, who's waiting on a reply, who replied.",
    steps: [
      { find: "How it works", title: "How it works", body: "The steps for each channel, in order. Read it once." },
      { find: "Text", title: "Text or LinkedIn", body: "Switch between the two channels." },
      { find: "To text", title: "The stages", body: "To text → Scheduled → Awaiting reply → Replied → Done." },
    ],
    qa: [{ q: "Where do I text leads?", a: "Leads & Outreach → Text & LinkedIn.", k: ["text", "sms", "linkedin", "message", "follow up"] }],
    keywords: ["text", "linkedin", "sms", "follow-up", "messages"],
  },
  {
    paths: ["/employee/posts"], title: "Post Library",
    summary: "Ready-made LinkedIn posts to share, with the rules for posting them.",
    steps: [
      { find: "The rules", title: "The rules", body: "Read once: what you can and can't change in a post." },
      { find: "Your next post", title: "Your next post", body: "The next one to share. Copy it, post it, mark it done." },
    ],
    qa: [{ q: "What should I post on LinkedIn?", a: "Leads & Outreach → Post Library → Your next post.", k: ["post", "linkedin post", "content"] }],
    keywords: ["posts", "linkedin", "content"],
  },
  {
    paths: ["/employee/calendar"], title: "My Calendar",
    summary: "Your meetings. Open one to add attendees, switch it to a meeting away from our Zoom, or log how it went.",
    steps: [{ find: "Month", title: "Month or week", body: "Switch the view. Log the outcome of every meeting right after it ends." }],
    qa: [{ q: "How do I log a meeting outcome?", a: "My Calendar → open the meeting → log the outcome.", k: ["meeting outcome", "log meeting", "no show", "showed"] }],
    keywords: ["calendar", "meetings", "outcome"],
  },
  {
    paths: ["/employee/demo"], title: "Demo",
    summary: "What you show prospects: a sample firm's own app, in the package you pick, plus the three steps NewLight runs for them.",
    steps: [
      { find: "Open the demo account", title: "Open the demo account", body: "Pick the firm type and package, then open it. It's sample data, safe to click around." },
      { find: "The conveyor belt", title: "The conveyor belt", body: "Step 1 Get Found, Step 2 Fill the Calendar, Step 3 Win the Client, on one line." },
    ],
    qa: [{ q: "How do I give a demo?", a: "Meetings → Demo → Open the demo account.", k: ["demo", "show prospect", "sample account", "presentation"] }],
    keywords: ["demo", "sample firm", "presentation", "packages"],
  },
  {
    paths: ["/employee/recordings"], title: "My Recordings",
    summary: "Every meeting on your Zoom, saved by itself: video, audio and transcript. Upload anything recorded elsewhere.",
    steps: [{ find: "Upload a recording", title: "Upload", body: "Add a recording from anywhere else." }],
    qa: [{ q: "Where are my recordings?", a: "Meetings → My Recordings.", k: ["recording", "video", "transcript"] }],
    keywords: ["recordings", "transcript", "zoom"],
  },
  {
    paths: ["/employee/calculator"], title: "Calculator",
    summary: "Pick who the call is with and work out the numbers together; Practice lets you role-play the script without saving anything.",
    steps: [
      { find: "Who's the call with?", title: "Who's the call with?", body: "Pick the firm type; the numbers and talking points follow." },
      { find: "Practice", title: "Practice", body: "Role-play the script. Nothing is saved." },
    ],
    qa: [{ q: "How do I practice my pitch?", a: "Closing & Results → Calculator → Practice.", k: ["practice", "role play", "script"] }],
    keywords: ["calculator", "roi", "practice"],
  },
  {
    paths: ["/employee/my-stats"], title: "My Stats",
    summary: "Your dials, meetings, close rates and how many meetings it takes you, next to the team average.",
    steps: [
      { find: "My meeting effort vs team average", title: "You vs the team", body: "Your meeting effort next to the team average." },
      { find: "Meeting Outcomes", title: "Meeting outcomes", body: "How your meetings ended, by meeting number." },
      { find: "Between the forms", title: "Between the forms", body: "How long and how many meetings from Discovery Meeting (1) to Pay & Sign (3)." },
    ],
    qa: [{ q: "What's my close rate?", a: "Closing & Results → My Stats.", k: ["my numbers", "my close rate", "my stats"] }],
    keywords: ["stats", "numbers", "close rate"],
  },
  {
    paths: ["/employee/todos"], title: "My To-do List",
    summary: "Your tasks for any day or period: add one, set a reminder, make it repeat or mark it urgent.",
    steps: [{ find: "Day", title: "Any period", body: "Day through All time. Add a task at the top; filter by urgent, NewLight's AI, manual or repeating." }],
    qa: [{ q: "Where is my to-do list?", a: "My Account → My To-do List.", k: ["todo", "to do", "tasks", "reminder"] }],
    keywords: ["to-do", "tasks", "reminders"],
  },
  {
    paths: ["/employee/training"], title: "Training Center",
    summary: "Get certified to sell: your path through the modules, quizzes and badges.",
    steps: [
      { find: "Start here", title: "Your path", body: "The modules in order. Start here, then work down." },
      { find: "First Step", title: "Badges", body: "Earned as you finish modules and quizzes." },
    ],
    qa: [{ q: "Where is training?", a: "My Account → Training Center.", k: ["training", "learn", "course", "certified", "modules"] }],
    keywords: ["training", "certification", "modules", "quiz"],
  },
  {
    paths: ["/employee/paperwork"], title: "My Paperwork & Pay",
    summary: "Your agreement, W-9 and commission payouts.",
    qa: [{ q: "Where do I sign my agreement or W-9?", a: "My Account → My Paperwork & Pay.", k: ["w-9", "w9", "agreement", "pay", "commission", "payout"] }],
    keywords: ["paperwork", "w-9", "pay", "commission"],
  },
  {
    paths: ["/employee/profile"], title: "My Profile",
    summary: "Your photo, Zoom, sign-in email, password and recovery methods, plus how to reach support.",
    steps: [
      { find: "Profile photo", title: "Photo", body: "Upload a profile photo." },
      { find: "Password", title: "Email, password and recovery", body: "Change your sign-in email or password, and keep a recovery method so you never get locked out." },
      { find: "Customer support", title: "Support", body: "Email or call support." },
    ],
    qa: [
      { q: "How do I change my password?", a: "My Account → My Profile → Change password.", k: ["password", "reset", "change password"], step: 2 },
      { q: "How do I contact support?", a: "My Profile → Customer support.", k: ["support", "help", "contact"], step: 3 },
    ],
    keywords: ["profile", "password", "email", "zoom", "support"],
  },
];
