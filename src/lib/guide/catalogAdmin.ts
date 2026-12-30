// Guide entries for NewLight's admin portal (/admin). Shared pages: catalogShared.ts.
import type { GuideEntry } from "./types";

export const ADMIN: GuideEntry[] = [
  {
    paths: ["/admin"], title: "AI Insights",
    summary: "Your home. The live pipeline belt, your to-do list, what NewLight brought every client, today's meetings and how each salesman is doing. Every number is live.",
    steps: [
      { find: "Today's pipeline · live", title: "The pipeline belt", body: "Cold → Warm → Hot → Won, live for today. Tap a color to open the leads at that stage." },
      { find: "Pipeline Revenue Opportunity", title: "Money in the pipeline", body: "Warm and Hot leads times the average deal: what the pipeline is worth right now." },
      { find: "#dash-todos", title: "Your to-do list", body: "Your tasks for any period. Purple items come from NewLight's AI, yellow are manual, blue repeat and red are urgent. Add one at the top." },
      { find: "#dash-contribution", title: "What we brought our clients", body: "Visitors, leads, meetings, clients and confirmed revenue that came from NewLight's work, for every client, and whether their tracking is set up." },
      { find: "#dash-meetings", title: "Meetings & tasks", body: "Every sales meeting and task for the day you pick, and what happened at each one." },
      { find: "#dash-noshows", title: "No-shows", body: "Meetings people missed, waiting to be rebooked." },
      { find: "#dash-salesmen", title: "Salesmen", body: "Each salesman today: calls against quota, days worked, follow-ups and overdue outcomes." },
    ],
    qa: [
      { q: "Where is my to-do list?", a: "AI Insights → My to-do list (sales). The service list is on AI Growth Advisor.", k: ["todo", "to do", "tasks", "task list"], step: 3 },
      { q: "How much is the pipeline worth?", a: "AI Insights → Pipeline Revenue Opportunity.", k: ["pipeline value", "revenue", "opportunity"], step: 2 },
      { q: "Is the app healthy?", a: "Problems from the 7 AM check show in the red bar at the top; details are in System → Support & App Health.", k: ["health", "errors", "down", "broken", "uptime"] },
    ],
    keywords: ["dashboard", "home", "today", "insights"],
  },
  {
    paths: ["/admin/growth-advisor"], title: "AI Growth Advisor",
    summary: "The service side. What needs you today, your meetings and service to-do list, every client's work, activations waiting for Activation Meeting (4), client check-ins, reports and approvals.",
    steps: [
      { find: "Needs attention · my day", title: "Needs attention", body: "Late work, today's deadlines, items with clients and check-ins, counted at the top. Start here every morning." },
      { find: "Priority actions", title: "Priority actions", body: "What the app thinks matters most right now, across every client." },
      { find: "Issues & approvals", title: "Issues & approvals", body: "Content waiting for approval and anything a client flagged." },
      { find: "My to-do list", title: "Service to-do list", body: "Your service tasks. If the 7 AM app check didn't run, a red item appears here with the line to paste to Claude." },
      { find: "Client work", title: "Client work", body: "Every client's tasks due, check-ins and who's waiting on whom." },
      { find: "Activation Meeting (4)", title: "Activations", body: "Clients who paid and signed, ready for Activation Meeting (4). Activate a firm opens the form." },
      { find: "Services", title: "Services, Results, Reports, Approvals", body: "The tabs along the top: every client's services, their results, the weekly reports to send, and compliance approvals." },
    ],
    qa: [
      { q: "How do I activate a new client?", a: "AI Growth Advisor → Activate a firm · Activation Meeting (4).", k: ["activate", "activation", "form 4", "onboard client", "new client"], step: 6 },
      { q: "Where are client reports?", a: "AI Growth Advisor → Reports: drafted weekly, edit, upload and send.", k: ["report", "weekly report", "client report"] },
      { q: "Where are branding requests from firms?", a: "AI Growth Advisor → Today, or System → Branding: the Branding requests list.", k: ["branding request", "look notes", "logo request"] },
    ],
    keywords: ["service", "clients", "activation", "reports", "check-ins", "growth"],
  },
  {
    paths: ["/admin/sales-pipeline"], title: "Deals",
    summary: "Every lead from Cold to Won as a board, by salesman, with flagged deals first.",
    steps: [
      { find: "[data-tour=board]", title: "The board", body: "One column per stage. Each card is a company with its salesman. Tap one to open its profile." },
      { find: "Show Expired", title: "Expired deals", body: "Show deals that expired, to pick them back up." },
      { find: "Every deal, incl. ones with no lead", title: "Every deal", body: "Including proposals and agreements that don't have a lead attached." },
    ],
    qa: [{ q: "Where are all the deals?", a: "Sales → Deals: the board from Cold to Won.", k: ["deals", "board", "kanban", "pipeline"] }],
    keywords: ["deals", "pipeline", "board", "stages"],
  },
  {
    paths: ["/admin/forms-wizard", "/employee/forms-wizard"], title: "Forms",
    summary: "The four forms that move a lead forward: Discovery Meeting (1) books the first meeting, Onboarding Prep (2) prepares the offer, Pay & Sign (3) collects payment and signatures, Activation Meeting (4) sets the client up. Only forms move a lead up a stage.",
    steps: [{ find: "New prospect", title: "Start one", body: "Pick a lead or start with a new prospect, then fill one form or several in a row. Each lead's progress and skips are kept." }],
    qa: [
      { q: "How do I send Pay & Sign?", a: "Forms → pick the lead → Pay & Sign (3).", k: ["pay and sign", "payment link", "contract", "sign"] },
      { q: "How do I book a discovery meeting?", a: "Forms → Discovery Meeting (1), or the + Meeting button on the lead.", k: ["discovery", "book meeting", "form 1"] },
    ],
    keywords: ["forms", "discovery", "onboarding prep", "pay & sign", "activation"],
  },
  {
    paths: ["/admin/won-clients"], title: "Clients",
    summary: "Every client's file: their business, people, deal, payments with due-date timers, signed documents, meetings, contact history and app access.",
    steps: [
      { find: "Clients", title: "Clients, Accounts, Health", body: "Clients lists every file; Health shows each client's services, flags, deliverables, firm access, tools and billing." },
      { find: "Current", title: "Current or former", body: "Filter to current clients, former ones, or all." },
    ],
    qa: [{ q: "Where is a client's file?", a: "Clients → Clients: open the client.", k: ["client file", "client info", "customer"] }],
    keywords: ["clients", "customers", "files", "health"],
  },
  {
    paths: ["/admin/billing"], title: "Billing",
    summary: "Money in: billing accounts, subscriptions, invoices, payments and contracts.",
    steps: [{ find: "Accounts", title: "The tabs", body: "Accounts, Subscriptions, Invoices, Payments and Contracts. Each one lists every client's." }],
    qa: [{ q: "Where are invoices and payments?", a: "Clients → Billing → Invoices or Payments.", k: ["invoice", "payment", "subscription", "billing", "charge"] }],
    keywords: ["billing", "invoices", "payments", "subscriptions"],
  },
  {
    paths: ["/admin/clients"], title: "Client Accounts",
    summary: "Every client account with its health color, numbers and history, the workspaces, and the sample firms used in demos.",
    steps: [
      { find: "Client overview", title: "Overview and workspaces", body: "Client overview shows each account's numbers; Workspaces opens any firm's own app." },
      { find: "+ Activate a firm", title: "Activate a firm", body: "Start Activation Meeting (4) for a client who has paid and signed." },
      { find: "Red", title: "Health colors", body: "Red, yellow and green: which accounts need attention." },
      { find: "Prospect demos", title: "Prospect demos", body: "Sample firms set up for sales demos (not real clients)." },
    ],
    qa: [{ q: "How do I open a firm's account?", a: "Client Accounts → Workspaces, or the Admin Portal switcher at the top right.", k: ["open firm", "switch account", "workspace", "sub account"] }],
    keywords: ["accounts", "workspaces", "firms", "sub-accounts"],
  },
  {
    paths: ["/admin/salesmen"], title: "Salesmen",
    summary: "One file per salesman: role, paperwork and W-9, Zoom, wins, commission owed, recordings, numbers and training.",
    steps: [
      { find: "Salesman", title: "The list", body: "Each salesman with paperwork status, Zoom, wins and commission owed. Open one for the full file." },
      { find: "Add salesman", title: "Add a salesman", body: "Invite a new salesman; they get their own sales portal and nothing else." },
    ],
    qa: [{ q: "How do I add a salesman?", a: "Team → Salesmen → Add salesman.", k: ["add salesman", "hire", "new rep"], step: 2 }],
    keywords: ["salesmen", "reps", "team", "w-9", "commission"],
  },
  {
    paths: ["/admin/team"], title: "Team & Access",
    summary: "Who can sign in: every firm's team and NewLight's own people, with their roles, access and invites.",
    steps: [
      { find: "Firm teams", title: "Firm teams", body: "Every firm's people and positions. Open one to see their stats, change their access or log in as them." },
      { find: "NewLight & platform users", title: "NewLight's own people", body: "Admins, operators and salesmen, with roles and invites." },
    ],
    qa: [
      { q: "How do I log in as a user?", a: "Team & Access → the person → View stats, controls & Login As → Login as this user.", k: ["login as", "impersonate", "see as user"] },
      { q: "How do I reset someone's password?", a: "Team & Access → the person → set a password or send a reset email.", k: ["reset password", "forgot password", "locked out"] },
    ],
    keywords: ["team", "access", "users", "roles", "invites"],
  },
  {
    paths: ["/admin/app-health"], title: "Support & App Health",
    summary: "Messages from firms (reply and close them) and anything that broke in the app, by page and firm, plus the uptime check and the firm data isolation test.",
    steps: [
      { find: "Support", title: "Support and Errors", body: "Support has firms' messages and branding requests; Errors lists crashes by page and firm, including problems the 7 AM check posted." },
      { find: "Firm data isolation", title: "Data isolation test", body: "Proves no firm can read another firm's data. Run now to check." },
      { find: "Uptime address", title: "Uptime address", body: "The address Better Stack checks every 3 minutes." },
    ],
    qa: [
      { q: "Where are support messages?", a: "System → Support & App Health → Support.", k: ["support", "help request", "message", "ticket"] },
      { q: "Where do I see app errors?", a: "System → Support & App Health → Errors.", k: ["errors", "crash", "bug", "broken"] },
    ],
    keywords: ["support", "errors", "health", "uptime", "bugs"],
  },
  {
    paths: ["/admin/packages-pricing"], title: "Packages & Pricing",
    summary: "Package prices, deals priced off the defaults, every charge and wire, the price simulator and the rules.",
    steps: [
      { find: "Custom prices", title: "The tabs", body: "Custom prices (approve or reject), Charges, Simulator, Defaults, Wire details, Rules and Commission setup." },
      { find: "Custom-priced deals", title: "Custom-priced deals", body: "Deals a salesman priced differently from the defaults. Reject any you don't accept." },
    ],
    qa: [{ q: "How do I change package prices?", a: "System → Packages & Pricing → Defaults.", k: ["price", "pricing", "package price", "cost"] }],
    keywords: ["packages", "pricing", "prices", "simulator", "wire"],
  },
  {
    paths: ["/admin/contractors"], title: "Contractor Paperwork",
    summary: "Commission-only reps: who still needs to sign their agreement, who's waiting on a W-9, who's ready to be paid.",
    steps: [
      { find: "Needs to sign", title: "Where each rep is", body: "Needs to sign → Signed, waiting on W-9 → Ready to be paid." },
      { find: "Secure link for payout bank details", title: "Payout details", body: "Reps enter their own bank details through a secure link; they're never typed here." },
    ],
    qa: [{ q: "Who still needs a W-9?", a: "System → Contractor Paperwork → Signed · waiting on W-9.", k: ["w-9", "w9", "agreement", "contractor", "1099"] }],
    keywords: ["contractors", "paperwork", "w-9", "agreements"],
  },
  {
    paths: ["/admin/commissions"], title: "Commissions & Payouts",
    summary: "Who's owed what and by when, the wires you've sent, matching them to your bank statement, and year-end 1099 totals.",
    steps: [
      { find: "Owed now", title: "What's owed", body: "Owed now and paid this year." },
      { find: "Owed by client", title: "The tabs", body: "Owed by client, Owed, Payments & bank match, and Year-end 1099s." },
      { find: "Record payment", title: "Record a payment", body: "After you send a wire, record it here so it matches the statement." },
    ],
    qa: [{ q: "How much commission do we owe?", a: "System → Commissions & Payouts → Owed now.", k: ["commission", "payout", "owed", "1099"] }],
    keywords: ["commissions", "payouts", "1099"],
  },
  {
    paths: ["/admin/legal-vault"], title: "Legal Vault",
    summary: "Every document a client signed: service agreements and anything else, who signed, when, and which terms version.",
    steps: [{ find: "Signed", title: "Signed or waiting", body: "Filter to signed documents or ones still waiting on a signature." }],
    qa: [{ q: "Where are signed contracts?", a: "System → Legal Vault.", k: ["contract", "agreement", "signed", "legal"] }],
    keywords: ["legal", "contracts", "agreements", "signatures"],
  },
  {
    paths: ["/admin/company-records"], title: "Company Records",
    summary: "NewLight's own documents: rep files, company documents, W-9 checks and payouts, with legal hold and a log of every change.",
    steps: [{ find: "All records", title: "The tabs", body: "All records, Rep files, Company documents and the Activity log. Legal hold stops anything from being deleted." }],
    qa: [{ q: "Where are NewLight's own documents?", a: "System → Company Records.", k: ["company documents", "records", "legal hold"] }],
    keywords: ["records", "documents", "legal hold"],
  },
  {
    paths: ["/admin/settings"], title: "Settings",
    summary: "NewLight's system settings: in-app calling, branding, the intro video and the app tour.",
    steps: [{ find: "In-app calling", title: "In-app calling", body: "Status of calling inside the app for NewLight's own Dialer." }],
    qa: [{ q: "How do I restart the app tour?", a: "Settings → Take the app tour.", k: ["tour", "walkthrough", "tutorial", "guide", "help"] }],
    keywords: ["settings", "tour", "calling"],
  },
];
