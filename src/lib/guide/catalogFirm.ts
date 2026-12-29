// Guide entries for a firm's own app (/firm): owner, salesperson and compliance. Written in NewLight's words;
// scopedText swaps in the firm's ("salesman" → Advisor / Broker / Agent…, "clients" → Households / Policyholders…).
import type { GuideEntry } from "./types";

export const FIRM: GuideEntry[] = [
  // ── Start here ────────────────────────────────────────────────────────────────
  {
    paths: ["/firm"], title: "AI Insights",
    summary: "Your firm's home: how the team is doing today, the live pipeline, what it's worth, what your marketing brought in, and today's meetings.",
    steps: [
      { find: "Team today", title: "Team today", body: "Each person's calls, conversations, meetings booked and held, and callbacks today. Needs a nudge flags anyone falling behind." },
      { find: "Your pipeline steps", title: "Your pipeline steps", body: "Your own sales steps, set during setup, with how many prospects sit at each." },
      { find: "Today's pipeline · live", title: "The pipeline belt", body: "Cold → Warm → Hot → Won, live. Tap a color to see who's there." },
      { find: "Pipeline Revenue Opportunity", title: "What the pipeline is worth", body: "Warm and Hot prospects times your average new client." },
      { find: "What your marketing team brought you", title: "What marketing brought you", body: "Visitors, leads, meetings and clients that came from your marketing, by channel." },
      { find: "Meetings & tasks", title: "Meetings & tasks", body: "Today's meetings and tasks, and what happened at each one." },
    ],
    qa: [
      { q: "How is my team doing today?", a: "AI Insights → Team today.", k: ["team", "today", "activity", "who's working"], step: 1 },
      { q: "What did our marketing bring in?", a: "AI Insights or AI Growth Advisor → What your marketing team brought you.", k: ["marketing results", "leads from marketing", "roi"], step: 5 },
    ],
    keywords: ["home", "dashboard", "today", "team"],
  },
  {
    paths: ["/firm/growth"], title: "AI Growth Advisor",
    summary: "Your marketing services in one place: what's running, the work in progress, what's waiting on you, this month's deliverables, results, reports and approvals.",
    steps: [
      { find: "What your marketing team brought you", title: "Results", body: "What your marketing produced this period, by channel." },
      { find: "Services running", title: "Services running", body: "Every service you have, and its status." },
      { find: "Waiting on you", title: "Waiting on you", body: "Things your marketing team needs from you (approvals, answers, files). Clear these and the work moves faster." },
      { find: "Deliverables", title: "Deliverables", body: "What's being delivered this month and what's in progress." },
      { find: "Next check-ins", title: "Check-ins", body: "Your next check-in meetings." },
      { find: "Content Vault", title: "Content Vault", body: "Every draft and where it is in approval: Fix, Pending check, Checked ✓, Firm approved, Approved ✓✓." },
      { find: "Reports", title: "Reports", body: "Your monthly and weekly reports, ready to read or download." },
    ],
    qa: [
      { q: "What's waiting on me?", a: "AI Growth Advisor → Waiting on you.", k: ["waiting", "my approval", "needs me"], step: 3 },
      { q: "Where are my reports?", a: "AI Growth Advisor → Reports.", k: ["report", "monthly report"], step: 7 },
    ],
    keywords: ["marketing", "services", "reports", "deliverables"],
  },
  {
    paths: ["/firm/sales-pipeline"], title: "Prospects",
    summary: "Every prospect by your own sales steps, from the first inquiry to signed and transferred.",
    steps: [
      { find: "Prospects by your steps", title: "Your steps", body: "One column per step. Each card is a prospect and who's working them." },
      { find: "Fill a form", title: "Fill a form", body: "Move a prospect forward by filling the step's form." },
      { find: "Show the deal list", title: "The deal list", body: "The same prospects as a list, with values, closers and payments." },
    ],
    qa: [{ q: "Where are all our prospects?", a: "Sales → Prospects.", k: ["prospects", "pipeline", "deals", "board"] }],
    keywords: ["prospects", "pipeline", "steps"],
  },
  {
    paths: ["/firm/sales/lead-sourcing"], title: "Lead Sourcing",
    summary: "Fill your lead pool (public registries, a list you upload, or your marketing feed) and hand leads out to your salesmen.",
    steps: [
      { find: "Your lead sources", title: "Lead sources", body: "Where leads come from. Add a source to get a link that drops leads straight into your pool." },
      { find: "Upload a lead list", title: "Upload a list", body: "A CSV from anywhere; columns are matched for you." },
      { find: "Pool autopilot", title: "Pool autopilot", body: "Keeps the pool topped up from public registries on a schedule." },
      { find: "In the pool", title: "The pool", body: "How many are available, already with a salesman, or on do-not-call." },
      { find: "Hand out leads", title: "Hand out leads", body: "Give leads to a salesman by city; they land in their Dialer." },
    ],
    qa: [
      { q: "How do I upload a lead list?", a: "Sales → Lead Sourcing → Upload a lead list (CSV).", k: ["upload leads", "import", "csv", "list"], step: 2 },
      { q: "How do I give leads to a salesman?", a: "Sales → Lead Sourcing → Hand out leads.", k: ["assign leads", "give leads", "distribute"], step: 5 },
    ],
    keywords: ["leads", "pool", "sourcing", "upload", "registries"],
  },
  {
    paths: ["/firm/sales/forms"], title: "Forms & Booking",
    summary: "Your booking, discovery and onboarding forms. The booking form is public: a prospect asks for a meeting and lands in your pipeline.",
    steps: [
      { find: "Booking request", title: "Booking form", body: "Your public form. Copy its link for your website, emails or signature; requests land in your pipeline." },
      { find: "Discovery questionnaire", title: "Discovery questionnaire", body: "Sent before or used during the discovery meeting." },
      { find: "New-client onboarding", title: "Onboarding form", body: "What you collect from a new client." },
      { find: "Add question", title: "Edit the questions", body: "Add, change or reset questions, then Save." },
      { find: "Responses", title: "Responses", body: "Every answer that's come in." },
    ],
    qa: [
      { q: "Where is our booking link?", a: "Sales → Forms & Booking → Booking request → Copy.", k: ["booking link", "schedule link", "book a meeting link", "calendar link"], step: 1 },
      { q: "How do I change form questions?", a: "Forms & Booking → open the form → Add question → Save.", k: ["form questions", "edit form"], step: 4 },
    ],
    keywords: ["forms", "booking", "questionnaire", "onboarding"],
  },
  // ── Clients ───────────────────────────────────────────────────────────────────
  {
    paths: ["/firm/clients/households"],
    summary: "Every client's file: people, accounts, meetings, documents and contact history.",
    steps: [
      { find: "Clients", title: "Clients, prospects, former", body: "Switch between current clients, prospects and former ones. Open any row for the full file." },
    ],
    qa: [{ q: "How do I add a client?", a: "Clients → Add (owners and managers), or Bring your CRM to import them all.", k: ["add client", "new client", "add household"] }],
    keywords: ["clients", "households", "files", "contacts"],
  },
  {
    paths: ["/firm/clients/holdings"],
    summary: "Every account and its value, by provider, and who manages it.",
    keywords: ["accounts", "aum", "policies", "holdings"],
  },
  {
    paths: ["/firm/clients/health"], title: "Health & Reviews",
    summary: "Who's due a review, who's gone quiet for 90+ days, milestones and renewals, each assigned to a person with a due date.",
    steps: [
      { find: "Reviews due", title: "Reviews due", body: "Annual reviews coming up. Log the review when it's done." },
      { find: "Quiet 90+ days", title: "Gone quiet", body: "Clients nobody has contacted in 90+ days." },
      { find: "Add a reminder", title: "Add a reminder", body: "Anything else to follow up on, with who and when." },
    ],
    qa: [{ q: "Who is due for a review?", a: "Clients → Health & Reviews → Reviews due.", k: ["review due", "annual review", "quiet clients", "rmd", "renewal"] }],
    keywords: ["reviews", "health", "renewals", "milestones"],
  },
  {
    paths: ["/firm/clients/referrals"], title: "Referrals",
    summary: "Referral asks after a win, and the partners (CPAs, attorneys) who send you people.",
    steps: [
      { find: "Before you thank anyone", title: "Read this first", body: "The rules on thanking anyone with a gift or payment." },
      { find: "Referral partners", title: "Referral partners", body: "Who sends you people and what it led to." },
    ],
    qa: [{ q: "Can I pay for referrals?", a: "Clients → Referrals → Before you thank anyone with a gift or payment.", k: ["referral", "pay referral", "gift", "cpa", "partner"] }],
    keywords: ["referrals", "partners", "cpa"],
  },
  {
    paths: ["/firm/clients/documents"], title: "Documents",
    summary: "Signed agreements, statements and forms for each client, kept with a retention date.",
    steps: [{ find: "Upload document", title: "Upload", body: "Add a document to a client's file." }],
    qa: [{ q: "Where do I store client documents?", a: "Clients → Documents → Upload document.", k: ["documents", "files", "upload", "statements", "vault"] }],
    keywords: ["documents", "vault", "files"],
  },
  {
    paths: ["/firm/clients/crm"], title: "Bring your CRM",
    summary: "Connect your CRM (Redtail, Wealthbox, Salesforce, AgencyBloc and others) or upload a spreadsheet. Your CRM stays the record; nothing is typed twice.",
    steps: [
      { find: "Connect Wealthbox", title: "Connect a CRM", body: "Pick yours and connect; contacts sync both ways where the CRM allows it." },
      { find: "Or import every night from a link", title: "Nightly import", body: "No direct connection? Give a link to an export and it imports every night." },
    ],
    qa: [{ q: "How do I connect our CRM?", a: "Clients → Bring your CRM.", k: ["crm", "redtail", "wealthbox", "salesforce", "agencybloc", "import contacts"] }],
    keywords: ["crm", "import", "sync"],
  },
  // ── Team ──────────────────────────────────────────────────────────────────────
  {
    paths: ["/firm/salesmen"],
    summary: "One file per salesman: licenses, states, numbers, recordings and training.",
    steps: [{ find: "Add or change people", title: "Add or change people", body: "Adds and changes happen in Team & Access." }],
    keywords: ["salesmen", "team", "licenses"],
  },
  {
    paths: ["/firm/positions"], title: "Team & Access",
    summary: "Everyone at your firm who can sign in, the position each one holds, and exactly what each position can open.",
    steps: [
      { find: "People", title: "People", body: "Everyone on the team, their position and whether they've signed in." },
      { find: "Add person", title: "Invite someone", body: "Add a person by email and pick their position. They get an email to set their password." },
      { find: "Invited", title: "Invited", body: "People invited but not signed in yet. Resend the email if they lost it." },
      { find: "Positions & pages", title: "Positions & pages", body: "What each position can open. Start from a default and switch pages on or off." },
      { find: "History", title: "History", body: "Every change to who can open what." },
    ],
    qa: [
      { q: "How do I invite a teammate?", a: "Team → Team & Access → Add person.", k: ["invite", "add user", "add teammate", "new employee", "hire"], step: 2 },
      { q: "How do I change what someone can see?", a: "Team & Access → Positions & pages.", k: ["access", "permissions", "restrict", "what they see"], step: 4 },
      { q: "Someone didn't get their invite", a: "Team & Access → Invited → Resend.", k: ["resend invite", "didn't get email", "invite email"], step: 3 },
    ],
    keywords: ["team", "access", "invite", "positions", "permissions"],
  },
  {
    paths: ["/firm/training"], title: "Training",
    summary: "Your firm's process, scripts and rules, learned before the first call, with sign-offs by position.",
    steps: [{ find: "h1", title: "Lessons and sign-offs", body: "Owners and managers add the lessons and the yearly rules each position signs off on; everyone else works through them here." }],
    qa: [{ q: "How do I add training for my team?", a: "Team → Training → Add training (owners and managers).", k: ["training", "onboard team", "sign off", "scripts"] }],
    keywords: ["training", "sign-offs", "scripts"],
  },
  // ── Compliance ────────────────────────────────────────────────────────────────
  {
    paths: ["/firm/compliance/approvals"], title: "Approval Queue",
    summary: "Every ad, page, post and message waits here before it goes out. Approve, ask for changes or reject, with notes; every decision is kept.",
    steps: [
      { find: "Submit for approval", title: "Submit something", body: "Anyone can send a draft in. Nothing publishes or sends without approval." },
      { find: "Waiting", title: "Waiting, approved, rejected", body: "Filter by where each item is. Waiting is your to-do list." },
    ],
    qa: [
      { q: "How do I approve a post or ad?", a: "Compliance → Approval Queue → Waiting.", k: ["approve", "approval", "review post", "review ad"], step: 2 },
      { q: "How do I submit something for approval?", a: "Compliance → Approval Queue → Submit for approval.", k: ["submit", "send for approval"], step: 1 },
    ],
    keywords: ["approvals", "compliance", "review", "marketing rule"],
  },
  {
    paths: ["/firm/compliance/library"], title: "Pre-approved Library",
    summary: "Approved replies, scripts, ads and pages your team can use right away, with expiry dates so old approvals get re-reviewed.",
    qa: [{ q: "Where are approved scripts and templates?", a: "Compliance → Pre-approved Library.", k: ["approved scripts", "templates", "pre-approved", "library"] }],
    keywords: ["library", "templates", "scripts", "approved"],
  },
  {
    paths: ["/firm/compliance/disclosures"], title: "Disclosures",
    summary: "Your required links and disclaimers, added automatically to every approved piece by content type.",
    steps: [
      { find: "Form ADV and Form CRS", title: "Your filings", body: "Links to your current filings, kept up to date." },
      { find: "Add disclosure", title: "By content type", body: "Pages, social posts, emails, texts, scripts and review displays each get their own disclaimer." },
    ],
    qa: [{ q: "Where do I set our disclaimers?", a: "Compliance → Disclosures.", k: ["disclaimer", "disclosure", "adv", "crs", "license number"] }],
    keywords: ["disclosures", "disclaimers", "adv", "crs"],
  },
  {
    paths: ["/firm/compliance/contact-rules"], title: "Contact Rules",
    summary: "The rules every call, text and email follows: calling hours, licensed states, do-not-call, meeting messages, your email address and in-app calling.",
    steps: [
      { find: "Calling hours and texting", title: "Calling hours", body: "When your team may call and text. The Dialer blocks anything outside them." },
      { find: "Licensed states by person", title: "Licensed states", body: "Which states each person may contact. Leads in other states stay blocked for them." },
      { find: "National Do Not Call registry", title: "Do Not Call registry", body: "Checking against the national list." },
      { find: "Meeting messages", title: "Meeting messages", body: "The confirmations and reminders prospects get before a meeting." },
      { find: "Your own email address", title: "Your own email address", body: "Send from your firm's domain instead of ours." },
      { find: "Do-not-contact list", title: "Do-not-contact list", body: "Anyone who asked not to be contacted, honored on every channel at once." },
    ],
    qa: [
      { q: "How do I set calling hours?", a: "Compliance → Contact Rules → Calling hours and texting.", k: ["calling hours", "call times", "when to call"], step: 1 },
      { q: "How do I add someone to do-not-call?", a: "Compliance → Contact Rules → Do-not-contact list.", k: ["do not call", "dnc", "opt out", "stop contacting"], step: 6 },
      { q: "How do I set a salesman's licensed states?", a: "Compliance → Contact Rules → Licensed states by person.", k: ["licensed states", "license", "states"], step: 2 },
    ],
    keywords: ["contact rules", "calling hours", "do not call", "licensed states", "texting"],
  },
  {
    paths: ["/firm/compliance/reviews"], title: "Reviews & Testimonials",
    summary: "Your review policy: which review sites are allowed and the disclosures that go next to any displayed review.",
    keywords: ["reviews", "testimonials", "policy"],
  },
  {
    paths: ["/firm/compliance/exam-export"], title: "Exam Export",
    summary: "Everything an examiner asks for, ready to download: approvals, emails and texts, calls, meetings, form answers, record changes, sign-ins and more.",
    steps: [
      { find: "Approvals log", title: "What's included", body: "Each section can be downloaded on its own as a spreadsheet." },
      { find: "Everything (.zip)", title: "Everything at once", body: "One download with every section, for an exam or audit." },
    ],
    qa: [{ q: "How do I export records for an exam?", a: "Compliance → Exam Export → Everything (.zip).", k: ["exam", "audit", "export", "records", "sec", "finra"], step: 2 }],
    keywords: ["exam", "audit", "export", "records"],
  },
  // ── System ────────────────────────────────────────────────────────────────────
  {
    paths: ["/firm/settings"], title: "Settings",
    summary: "Your account, billing and plan, team logins, two-step sign-in, recent sign-ins, a full download of your data, and the app tour.",
    steps: [
      { find: "Billing", title: "Billing", body: "Your next payment with a countdown, and the full billing plan." },
      { find: "Your plan", title: "Your plan", body: "Your package and what it includes." },
      { find: "Team logins", title: "Team logins", body: "Who has a login and when they last signed in. Resend an invite from here." },
      { find: "Two-step sign-in", title: "Two-step sign-in", body: "A code by email or text at sign-in, for owners and managers or for everyone." },
      { find: "Download all your data", title: "Download your data", body: "Everything in your account in one .zip." },
    ],
    qa: [
      { q: "When is my next payment?", a: "System → Settings → Billing.", k: ["payment", "billing", "invoice", "next charge", "plan"], step: 1 },
      { q: "How do I turn on two-step sign-in?", a: "System → Settings → Two-step sign-in.", k: ["two step", "2fa", "security code", "mfa"], step: 4 },
      { q: "How do I restart the app tour?", a: "System → Settings → Take the app tour.", k: ["tour", "walkthrough", "tutorial", "guide", "help"] },
      { q: "How do I change my password?", a: "Settings → My Account.", k: ["password", "email", "my account"] },
    ],
    keywords: ["settings", "billing", "plan", "security", "tour"],
  },
  {
    paths: ["/firm/get-found/google-business"], title: "Google Business Profile",
    summary: "Your Google listing per office: details and hours, posts and photos (approved first), and your reviews over time.",
    steps: [{ find: "Add a listing", title: "Add a listing", body: "Add each office's listing." }],
    keywords: ["google", "gbp", "listing", "reviews", "maps"],
  },
  {
    paths: ["/firm/get-found/linkedin"], title: "LinkedIn",
    summary: "Your company page and each person's profile, kept active with posts approved first.",
    steps: [{ find: "Add a page or profile", title: "Add a page or profile", body: "Add the company page and each salesman's profile." }],
    keywords: ["linkedin", "posts", "profiles"],
  },
  {
    paths: ["/firm/get-found/results"], title: "Results",
    summary: "Cost per lead and per booked meeting, by channel and source, month over month.",
    steps: [
      { find: "By source", title: "By source", body: "Leads, booked meetings, book rate, wins, spend and cost per meeting for each source." },
      { find: "Monthly report", title: "Monthly report", body: "Download the month's report." },
    ],
    qa: [{ q: "What does a booked meeting cost us?", a: "Outreach → Results → By source.", k: ["cost per meeting", "cost per lead", "roi", "spend"] }],
    keywords: ["results", "roi", "cost per lead", "spend"],
  },
  // ── A salesperson's own pages ─────────────────────────────────────────────────
  {
    paths: ["/firm/my"], title: "Dashboard",
    summary: "Your day: your pipeline today, your scorecard, your forms and booking link, what needs you, and callbacks.",
    steps: [
      { find: "My pipeline today · live", title: "Your pipeline today", body: "Dials, meetings booked, deals waiting to sign and wins, live." },
      { find: "My scorecard", title: "Your scorecard", body: "Your numbers against your goal." },
      { find: "Your Forms", title: "Your forms and booking link", body: "Your booking link books the first meeting; the meeting link books any extra one. Send them, or put them in your email signature." },
      { find: "Meetings today", title: "What needs you", body: "Meetings today, outcomes you owe, meetings this week, deals waiting to sign, wins this month." },
      { find: "Callbacks", title: "Callbacks", body: "People who asked you to call back, with the time they gave." },
    ],
    qa: [
      { q: "Where is my booking link?", a: "Dashboard → Your Forms → Your booking link.", k: ["booking link", "my link", "calendar link", "schedule"], step: 3 },
      { q: "Where are my callbacks?", a: "Dashboard → Callbacks.", k: ["callbacks", "call back"], step: 5 },
    ],
    keywords: ["home", "dashboard", "today", "scorecard"],
  },
  {
    paths: ["/firm/my/dialer"], title: "Dialer",
    summary: "Your call list, sorted for you, with calling hours, licensed states and do-not-call checked before every call.",
    steps: [
      { find: "Today's 10", title: "Today's 10", body: "The ten best people to call today, with why. Start calling Today's 10 walks you through them one by one." },
      { find: "Call now", title: "The lanes", body: "Call now, Callbacks, Ready by score, Not callable yet and Blocked. Blocked shows why (outside calling hours, not your state, do-not-call)." },
      { find: "Start dialing", title: "Start dialing", body: "Shows what has to happen before your first call (your calling number, spam-label registration, the Do Not Call check, leads) with a check next to each step that's done." },
      { find: "Script", title: "Your tools", body: "Script, Training, Insights, Practice (role-play with AI), Scan client book, Map and Team speed." },
      { find: "Start calling Today's 10", title: "Power through", body: "One lead at a time: call, log the outcome, and the next one comes up." },
    ],
    qa: [
      { q: "Who should I call first?", a: "Dialer → Today's 10.", k: ["call first", "who to call", "best leads"], step: 1 },
      { q: "Why can't I call this lead?", a: "Dialer → Blocked lane shows why: calling hours, licensed states or do-not-call.", k: ["blocked", "can't call", "not callable"], step: 2 },
      { q: "How do I practice a call?", a: "Dialer → Practice: role-play with AI and get a score.", k: ["practice", "role play", "rehearse"], step: 3 },
    ],
    keywords: ["dialer", "call", "today's 10", "outcomes", "script"],
  },
  {
    paths: ["/firm/my/leads"], title: "My Leads",
    summary: "Every lead you own, by stage, with their numbers and buttons to log a call or move them forward.",
    steps: [
      { find: "Add Lead", title: "Add or import", body: "Add one lead or import a list." },
      { find: "Cold Lead", title: "By stage", body: "Cold, Warm, Hot and Won, by your firm's steps." },
      { find: "My Objections", title: "My Objections", body: "What you've heard and how you answered." },
    ],
    qa: [{ q: "How do I add a lead?", a: "My Leads → Add Lead.", k: ["add lead", "new lead", "import"], step: 1 }],
    keywords: ["leads", "my leads", "stages"],
  },
  {
    paths: ["/firm/my/get-leads"], title: "Get Leads",
    summary: "Claim leads from your firm's pool into your own list; they show up in your Dialer.",
    steps: [{ find: "Claim leads", title: "Claim leads", body: "Pick how many and claim them, then open the Dialer." }],
    qa: [{ q: "How do I get more leads?", a: "Leads → Get Leads → Claim leads.", k: ["more leads", "claim", "get leads", "new leads"] }],
    keywords: ["claim", "leads", "pool"],
  },
  {
    paths: ["/firm/my/calendar"], title: "My Calendar",
    summary: "Your meetings; open one to log how it went right after it ends.",
    steps: [{ find: "Month", title: "Month or week", body: "Switch the view; open a meeting to log its outcome." }],
    qa: [{ q: "How do I log a meeting outcome?", a: "My Calendar → open the meeting → log the outcome.", k: ["meeting outcome", "no show", "log meeting"] }],
    keywords: ["calendar", "meetings"],
  },
  {
    paths: ["/firm/my/my-stats"], title: "My Stats",
    summary: "Your dials, conversations, meetings and closes for any period, next to the team average.",
    steps: [
      { find: "My meeting effort vs team average", title: "You vs the team", body: "Your meeting effort next to the team average." },
      { find: "Meeting Outcomes", title: "Meeting outcomes", body: "How your meetings ended, by meeting number." },
    ],
    qa: [{ q: "What are my numbers?", a: "Closing & Results → My Stats.", k: ["my stats", "my numbers", "close rate"] }],
    keywords: ["stats", "numbers"],
  },
];
