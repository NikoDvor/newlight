/**
 * Plain-language "?" help for every Activation Meeting (4) question (Dec 23 2026, Niko: "every question should have a
 * question button elaborating on what it is"). Keyed by the field's label; helpFor() also strips a trailing " *".
 * Each entry says what it is, why we ask and where the answer is used. Tested in src/test/form4Help.test.ts.
 */
export const FORM4_HELP: Record<string, string> = {
  // Confirm
  "Firm name": "The name the firm goes by. It appears in their workspace, booking page, reports and every message we send for them.",
  "Legal name": "The registered legal name (LLC, Inc.). Used on agreements and invoices. Leave blank if it's the same as the firm name.",
  "Owner / main contact": "The person who owns the account and gets the first login. Usually the founder or managing partner.",
  "Owner email (leave blank for demos: no invites go out)": "Where the owner's login invite goes when the account goes live. Left blank on a demo, nobody is emailed.",
  "Owner phone": "The owner's direct number, for setup questions and urgent alerts. Not used for marketing.",
  "Website": "Their main website. We use it to check tracking, the booking link and how they describe themselves.",
  "City": "Where the firm is based. Sets the default service area and time zone.",
  "State": "The firm's home state. Decides which state rules show up in Compliance.",
  "CRD / NPN": "The firm's regulatory number (SEC/FINRA CRD for advisory firms, NPN for insurance). Lets us pull public filings instead of asking for them.",
  // Business & compliance
  "How they're registered": "SEC or state registered, broker-dealer affiliated, insurance-licensed or a recruiting agency. It sets which compliance rules apply to everything we publish.",
  "States they're registered or licensed in": "Where they may do business. Ads and outreach stay inside these states.",
  "Compliance email": "Who reviews marketing before it goes out. Approval requests go here.",
  "How approvals work (who signs off, through what system)": "Their review process, so NewLight's drafts reach the right person and nothing publishes without sign-off.",
  "Typical approval time (days)": "How long reviews usually take, so content calendars leave enough time.",
  "Required disclosures (footer, ads)": "Wording that must appear on their site, ads or messages. Added to every approved piece automatically.",
  "Form ADV link": "Their public Form ADV. Linked from their site and used for facts we're allowed to state.",
  "Form CRS link": "Their client relationship summary, required on the website for many advisory firms.",
  "Review and directory sites compliance allows": "Which review sites they may use and show. Testimonials follow the SEC Marketing Rule.",
  "CRM": "The system they keep clients in today. Their CRM stays their record; we hand off meetings and notes into it.",
  "ATS": "The recruiting system (applicant tracking) they use today, such as Loxo. History comes in once and new activity syncs back.",
  "Custodian(s)": "Where client assets are held (Schwab, Fidelity…). Used in reports and fit rules, never shown publicly.",
  "Portfolio / reporting": "Their portfolio reporting tool. Helps us match how they report results.",
  "Financial planning": "The planning software they use, so content and workflows match it.",
  "AI notetaker": "The tool that records and summarizes meetings today. AI notes can land on each person's profile.",
  "E-sign / onboarding forms": "How they collect signatures and onboarding paperwork today.",
  "Calendar": "The calendar they use now. NewLight's calendar becomes their booking calendar; this is for syncing.",
  "Job boards": "Where they post jobs today. Job-post signals and job-post compliance checks use this.",
  "Sourcing tools": "Tools they use to find candidates or firms. We only use data their own licenses allow.",
  "Background-check vendor": "Who runs background checks, or whether the hiring firm does.",
  "FMO / IMO upline": "The insurance marketing organization that holds their carrier contracts and approves some marketing.",
  "Main carriers": "The insurance companies they write with most. Used in content and compliance rules.",
  "Quoting / enrollment tool": "Where they quote and enroll policies, so we don't duplicate it.",
  "Brand colors": "Their colors (hex codes). Used on their booking page, site and reports.",
  "Logo link": "A link to their logo file. Shown on the booking page, workspace and reports.",
  "LinkedIn profile": "The owner's LinkedIn profile link. Messages there stay hand-sent; we only draft and log them.",
  // Get Found / Ads
  "Target cities / service area": "Where they want to be found and win clients. Search and local listings focus here.",
  "Ideal clients (e.g. retirees, physicians, business owners)": "Who they want more of. Shapes every page, ad and post.",
  "Monthly ad budget": "What they'll spend on ads each month, paid straight to the ad platforms. NewLight's fee is separate.",
  "Who pays the ad accounts": "Whose card is on the Google and Meta ad accounts: the firm's (recommended) or NewLight's, billed back.",
  "Offers and claims compliance approved": "The exact offers and claims their compliance has cleared. Ads use only these.",
  "Landing page domain": "Where ad landing pages live (their domain or a subdomain).",
  "Who gets new leads": "Who is told first when a new lead comes in, and how fast they're expected to respond.",
  // Team & pay
  "Who approves payouts": "Who signs off on what their salespeople are paid before it's paid.",
  // Phone, texting & email
  "Main business phone": "The number clients know. Calls to tracking numbers forward here.",
  "Texting number": "A new local number, their own number moved over, or no texting yet.",
  "Who registers business texting with carriers (A2P 10DLC)": "Carriers require every business that texts to register. NewLight can do it for them, or they do it.",
  "What texts are for": "What the texts are about (meeting reminders, follow-ups). Carriers approve texting for a stated use.",
  "Quiet hours": "Times no texts or calls go out, in the recipient's time zone.",
  "Email sending domain": "The domain their emails send from, so messages arrive and aren't marked spam. We never change their email records without their IT.",
  "CRM they use today": "Copied from Business & compliance, for the import plan.",
  "Import plan": "How their existing contacts come in: an export they send, one we pull, or a fresh start.",
  "Where their contacts' consent came from": "How their existing contacts agreed to hear from them. Decides which contacts may be texted.",
  "Do-not-contact list": "People and numbers that must never be contacted. Honored on every channel at once.",
  // Recruiter card
  "Daily floor": "The fewest signal leads expected in the dialer by 8 AM on a dialing day (usually pulls per night × leads per pull, e.g. 4 × 50 = 200). If the morning list comes in under it, Jordan is notified and the account shows \"NewLight is currently handling this\".",
  "Email provider for job alerts": "Which email service gets their LinkedIn, Indeed and CFP Board job alerts. Their Claude connects to it (Gmail or Outlook connector) to read new alerts each night. Not sure? Leave it and ask in the meeting.",
  "Email that gets the job alerts": "The one inbox their saved-search alerts go to. Only new job-alert emails there are read, read-only, by their own Claude. Never enter an email password anywhere in the app.",
  "Pulls per night": "How many times the firm's own Claude pulls leads overnight. Each pull runs in its own Claude usage window (5 hours apart) so they don't use each other up; the last one finishes before the 7:45 AM release.",
  "Leads per pull (fully enriched)": "How many leads each pull finds and fully enriches: why-now with dates and sources, firm intel, recent news, careers pages, already-in-ATS check, top candidates to pitch. Full enrichment uses the most Claude usage per lead.",
  "Daily cap": "The most signal leads moved into the dialer on a dialing day. Extra leads from a good night wait for \"Pull more now\" (more is better when usage allows).",
  "Firms per day": "How many of the day's leads are hiring firms (business development).",
  "Candidates per day": "How many are advisors who may move. Shift the mix any week.",
};

/** Help for a field label, ignoring a trailing " *" (required marker). */
export const helpFor = (label: string): string | undefined => FORM4_HELP[label] ?? FORM4_HELP[label.replace(/\s*\*$/, "")];

/**
 * Signing & billing (recruiter accounts): who runs fee agreements, retainer billing and placement invoices.
 * The firm picks one in Form 4; "firm" means the app only tracks what they bill elsewhere.
 */
export type BillingMode = "newlight" | "firm";
export const BILLING_MODES: { k: BillingMode; l: string; steps: string[] }[] = [
  { k: "newlight", l: "NewLight runs signing & billing", steps: [
    "Fee agreements (Focused, Aligned, contingent) are sent for e-signature from the app in the firm's name, and kept in their Legal Vault.",
    "Monthly retainers are invoiced and charged automatically on the agreed day, with reminders if a payment fails.",
    "AUM guarantee progress counts up from each qualified intro meeting toward the engagement's target.",
    "When a placement is marked, the success-fee invoice is created (agreed % of verified T-12, minus retainer already paid) and the 90-day guarantee clock starts with 30/60/90-day check-ins.",
    "Payments land in the firm's own Stripe account; NewLight never holds their money.",
  ] },
  { k: "firm", l: "The firm runs it, the app tracks it", steps: [
    "The firm keeps sending agreements and invoices from its own tools (for example Loxo or QuickBooks).",
    "The app records each engagement, fee, placement and guarantee date so reports, guarantee alerts and check-ins still work.",
    "Paid / unpaid is marked by hand (or synced later); nothing is charged from the app.",
    "They can switch to NewLight running it at any time.",
  ] },
];
