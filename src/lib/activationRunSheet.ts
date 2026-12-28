// The activation-meeting run sheet (Dec 17 2026): what NewLight does live with the firm on the Activation Meeting (4) call, in order,
// after pressing Activate. Each step says what to say, what to do, how long it takes, and, where the app can tell,
// whether it's already done (from firm_activation_status). Package-aware: sales steps only when the firm has Step 3,
// marketing steps only when it has Steps 1–2. Pure; tested in src/test/activationRunSheet.test.ts.

export interface ActivationFacts {
  owner_invited: boolean; owner_signed_in: boolean; team_total: number; team_invited: number; team_signed_in: number;
  households: number; documents: number; calendars: number; owner_calendar: boolean; setup_open: number; setup_done: number;
  branded: boolean; approved_wording: number; registry_ok: boolean; a2p_status: string | null; leads: number;
}

export type Phase = "before" | "call" | "wrap";
export const PHASES: { k: Phase; l: string; note: string }[] = [
  { k: "before", l: "Before they join", note: "2 minutes" },
  { k: "call", l: "On the call, screen shared", note: "The owner drives; you guide" },
  { k: "wrap", l: "Wrap up", note: "Last 5 minutes" },
];

export interface RunStep {
  k: string; phase: Phase; title: string; minutes: number;
  say?: string; do: string[];
  /** null = you tick it yourself; otherwise the app's own check */
  auto: null | { done: boolean; status: string };
  link?: { to: string; label: string };
  /** NewLight's job after the call, not the firm's */
  newlight?: boolean;
}

export interface RunSheetInput {
  firmName: string; ownerFirst: string; steps: number[]; insurance: boolean; waiting: string[]; facts: ActivationFacts | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function runSheet(i: RunSheetInput): RunStep[] {
  const f = i.facts;
  const sells = i.steps.includes(3);
  const markets = i.steps.includes(1) || i.steps.includes(2);
  const who = i.ownerFirst || "the owner";
  const book = i.insurance ? "policyholder" : "client";
  const out: RunStep[] = [];
  const add = (s: RunStep | false) => { if (s) out.push(s); };

  add({ k: "prep", phase: "before", title: "Check the go-live results above, then share your screen", minutes: 2,
    do: [
      "Every line above should be green. A red line: press Activate again first (it only redoes what didn't finish).",
      `Open this run sheet on one side and ${i.firmName}'s account in a second tab (button below).`,
      "Have their \"waiting on you\" list handy: you'll go through it near the end.",
    ],
    auto: null, link: { to: "/firm", label: "Open their account" } });

  add({ k: "login", phase: "call", title: `${who} signs in for the first time`, minutes: 5,
    say: `"You just got an email from NewLight called 'You're invited'. Open it and choose a password. I'll wait."`,
    do: [
      "Have them share their screen once they're in, so you see what they see.",
      "No email after 2 minutes: check spam and Promotions, then resend from Positions & Access.",
      "They're asked to turn on two-step sign-in: have them do it now while you're on the call.",
    ],
    auto: f ? { done: f.owner_signed_in, status: f.owner_signed_in ? "Signed in" : f.owner_invited ? "Invited, not signed in yet" : "Not invited yet: press Activate again" } : null,
    link: { to: "/firm/positions", label: "Positions & Access" } });

  add({ k: "brand", phase: "call", title: "Make it theirs: logo and colors", minutes: 3,
    say: `"Your team and your ${book}s will see your brand, not ours."`,
    do: ["Branding → upload their logo (a PNG with a clear background works best).", "Pick their main color. Everything updates as they go."],
    auto: f ? { done: f.branded, status: f.branded ? "Branded" : "Not yet" } : null,
    link: { to: "/firm/branding", label: "Branding" } });

  add({ k: "tour", phase: "call", title: "Quick tour of what they bought", minutes: 10,
    do: [
      ...(sells ? [
        "Today: what each salesperson sees first thing: their calls, meetings and follow-ups.",
        "Pipeline: every prospect from first call to signed, and what each stage is worth.",
        `${i.insurance ? "Policyholders" : "Clients"}: one file per ${i.insurance ? "policyholder" : "household"}: people, ${i.insurance ? "policies" : "accounts"}, meetings, documents.`,
        "Meeting Vault: every meeting with its outcome and recording.",
        "Compliance: approved wording, contact rules and the exam export.",
      ] : []),
      ...(markets ? [
        "AI Growth Advisor: what NewLight runs to get them found (Google, website, ads) and the page they're booked on.",
        "Results: calls, bookings and reviews coming in from it, updated as it runs.",
      ] : []),
      "Keep it short: one sentence per page. They'll learn it by using it.",
    ],
    auto: null, link: { to: sells ? "/firm" : "/firm/growth", label: "Their dashboard" } });

  add(sells && { k: "import", phase: "call", title: `Bring in their ${book} list`, minutes: 10,
    say: `"Let's get your real ${book}s in so this is your system from day one."`,
    do: [
      `Ask where their ${book}s live today (Redtail, Wealthbox, Salesforce, a spreadsheet).`,
      `Have them export it as a spreadsheet (CSV): name, email, phone, ${i.insurance ? "policy, carrier, premium" : "household, account value"}, status.`,
      "Upload it together in Clients → Import and check the first few rows look right.",
      "Can't export on the call: agree they email the file to NewLight within 2 business days. Write that in the note below.",
    ],
    auto: f ? { done: f.households > 0, status: f.households > 0 ? `${plural(f.households, i.insurance ? "policyholder" : "household")} in` : "None yet" } : null,
    link: { to: "/firm/clients/crm", label: "Import" } });

  add(sells && { k: "calendar", phase: "call", title: "Their calendar and booking link", minutes: 5,
    do: [
      `${who} opens My calendar → Your own calendar: adds the meetings link to Google/Outlook and pastes their private calendar link so busy times block bookings.`,
      "Set their meeting hours and the meeting types they offer.",
      "Copy the booking link and put it on their website and email signature now, while you're there.",
    ],
    auto: f ? { done: f.owner_calendar, status: f.owner_calendar ? "Booking link ready" : f.calendars > 0 ? "Firm has a calendar; the owner's isn't set up" : "Not set up" } : null,
    link: { to: "/firm/my/calendar", label: "My calendar" } });

  add({ k: "team", phase: "call", title: "Invite the team", minutes: 5,
    say: `"Each person's position decides what they can open, so a salesperson never sees the firm's finances."`,
    do: [
      "Check everyone from Activation Meeting (4) is listed with the right position. Add anyone missing.",
      "Press Invite for each person. They get their own sign-in email and calendar.",
      "Agree who on their side is the main contact for NewLight.",
    ],
    auto: f ? (f.team_total <= 1 ? { done: false, status: "Only the owner so far" } : { done: f.team_invited >= f.team_total, status: `${f.team_invited} of ${f.team_total} invited · ${f.team_signed_in} signed in` }) : null,
    link: { to: "/firm/positions", label: "Positions & Access" } });

  add(sells && { k: "compliance", phase: "call", title: "Compliance before anyone calls or texts", minutes: 5,
    do: [
      "Their compliance lead approves the reminder and confirmation wording in the Library. Nothing sends until they do.",
      "Record their Do Not Call registry check (date) in Contact rules, or tick that they only call businesses.",
      "Upload their ADV Part 2 (or carrier appointments) and client agreement to Documents.",
    ],
    auto: f ? { done: f.approved_wording > 0 && f.registry_ok, status: [f.approved_wording > 0 ? `${plural(f.approved_wording, "message")} approved` : "No wording approved", f.registry_ok ? "registry check recorded" : "no registry check"].join(" · ") } : null,
    link: { to: "/firm/compliance/library", label: "Compliance library" } });

  add(sells && { k: "leads", phase: "call", title: "Their first leads", minutes: 3,
    do: ["Import a lead list, or show Lead Sourcing to pull new firms or households by area.", "Salespeople claim from the shared pool; nobody works the same lead twice."],
    auto: f ? { done: f.leads > 0, status: f.leads > 0 ? plural(f.leads, "lead") : "None yet" } : null,
    link: { to: "/firm/sales/lead-sourcing", label: "Lead Sourcing" } });

  add(sells && { k: "texting", phase: "call", title: "Texting registration (NewLight does this)", minutes: 2, newlight: true,
    say: `"Phone carriers have to approve your texting number. We file it for you; it usually takes one to three weeks. Email reminders work until then."`,
    do: ["Confirm the business details we file with (legal name, EIN, website) are right on Activation Meeting (4).", "NewLight submits after the call."],
    auto: f ? { done: f.a2p_status === "approved" || f.a2p_status === "submitted", status: f.a2p_status ? `Status: ${f.a2p_status}` : "Not submitted yet" } : null });

  // Dec 18 2026: what they already use (website, CRM, calendar…) — connect theirs or NewLight builds it. Filled in on the step itself.
  add({ k: "tools", phase: "call", title: "Their current tools: connect or we build", minutes: 4,
    say: `"What do you use today for your website, client records and calendar? We can work inside what you have, or set it up for you."`,
    do: ["For each tool pick: they have one (and which), NewLight builds it, or not needed.", "Logins go in their vault, never in notes."],
    auto: null });

  add(markets && { k: "growth", phase: "call", title: "What NewLight builds next for them", minutes: 5, newlight: true,
    do: [
      "Walk through the access they're giving us (Google Business Profile, website, ad accounts) from Activation Meeting (4) and who sends it.",
      "Tell them what they'll see first and when: their Google profile, then the site and booking page, then ads once approved.",
      "Ad wording goes through their compliance lead before anything runs.",
    ],
    auto: null, link: { to: "/firm/growth", label: "AI Growth Advisor" } });

  add({ k: "waiting", phase: "wrap", title: "Go through what we still need from them", minutes: 3,
    do: [
      ...(i.waiting.length ? i.waiting.slice(0, 8).map((w) => `${w}: who sends it, and by when?`) : ["Nothing was left open on Activation Meeting (4)."]),
      "These sit on their dashboard's checklist and in the welcome email.",
    ],
    auto: f ? { done: f.setup_open === 0, status: f.setup_open === 0 ? "Nothing open" : `${plural(f.setup_open, "item")} open${f.setup_done ? ` · ${f.setup_done} done` : ""}` } : null });

  add({ k: "goal", phase: "wrap", title: "First goal and the 30-day check-in", minutes: 3,
    say: `"What would make the first month a win for you?"`,
    do: [
      sells ? "Agree one number, like meetings booked or new clients signed in the first 30 days." : "Agree one number, like booked calls or new reviews in the first 30 days.",
      "Book the 30-day check-in on the NewLight calendar before you hang up.",
      "Write the goal and the date in the note below.",
    ],
    auto: null });

  add({ k: "support", phase: "wrap", title: "How to get help", minutes: 1,
    do: [
      "Show the Help button in the top bar: it reaches NewLight's team directly.",
      "Confirm they got the \"You're live\" email with their booking link and checklist.",
    ],
    auto: null });

  return out;
}

/** A step counts as done when the app says so, or when you ticked it (for steps the app can't check). */
export const stepDone = (s: RunStep, ticked: Record<string, boolean>) => (s.auto ? s.auto.done || !!ticked[s.k] : !!ticked[s.k]);
export const totalMinutes = (steps: RunStep[]) => steps.reduce((n, s) => n + s.minutes, 0);
