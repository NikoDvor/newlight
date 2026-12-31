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
  "Mailing address (shown in their email footers)": "Their full street address. The law (CAN-SPAM) requires a postal address in every marketing email, so it goes in their email footers.",
  "What a new client is worth to them ($, first year)": "Their typical first-year revenue from one new client (fees, commission or placement fee). Their AI Insights uses it to value Warm and Hot leads.",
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
  "Success fee (% of T-12)": "The firm's success fee as a share of the placed advisor's trailing-12-month revenue. Used only for the Dialer's estimated fee.",
  "Yearly revenue as % of AUM": "Rough yearly revenue on a book, as a share of its assets (about 1% for most advisory books). Turns a book size into an estimated T-12.",
  "Fee on salaried hires (% of first-year pay)": "For salaried roles: the firm's fee as a share of first-year pay. Leave blank and the Dialer won't estimate fees on salaried roles.",
  "Minimum fee ($)": "Any estimated fee below this shows the minimum instead. Leave blank for none. He can change it in his app (Dialer → Your fees).",
  "Do-not-contact list": "People and numbers that must never be contacted. Honored on every channel at once.",
  "National Do Not Call registry": "The government's list of personal numbers that don't want sales calls. Pick how the firm handles it; the note under the choice says what it does in the app and what it means for them. Activate applies it to Contact Rules.",
  "Registry account number (SAN)": "The firm's subscription account number from telemarketers.donotcall.gov. Shown on that site after they sign in.",
  "Lists last checked on": "The date they last downloaded their area-code lists. Calls to personal numbers are blocked 31 days after this date until they download again.",
  // Recruiter card
  "Daily floor": "The fewest business leads expected in the dialer by 8 AM on a dialing day (usually pulls per night × leads per pull, e.g. 2 × 20 = 40). If the morning list comes in under it, Jordan is notified and the account shows \"NewLight is currently handling this\".",
  "Email provider for job alerts": "Which email service gets their LinkedIn, Indeed and CFP Board job alerts. Their Claude connects to it (Gmail or Outlook connector) to read new alerts each night. Not sure? Leave it and ask in the meeting.",
  "Email that gets the job alerts": "The one inbox their saved-search alerts go to. Only new job-alert emails there are read, read-only, by their own Claude. Never enter an email password anywhere in the app.",
  "Business leads a day": "Hiring firms called each dialing day (Mike: 40). Split into salary-role firms and M&A firms by the M&A share.",
  "M&A share (%)": "The part of the daily business leads that are M&A targets (firms with an owner holding 75% or more, plus other M&A signals). 40% of 40 = 16 M&A and 24 salary roles. Jordan moves it in the weekly check-in as M&A revenue grows.",
  "Lowest tier to dial": "Which signal strength reaches the dialer. A only = just the strongest alerts (an advisor left, a job posted, an acquisition, a breakaway, an M&A target). Others wait in Get Leads.",
  "Candidates per weekly run": "Advisor leads found each week for the open job searches, split by each search's weight. Urgent searches also run daily until their date.",
  "Weekly candidate run day": "The day the nightly pull looks for candidates for every open job search.",
  "How drip emails send": "Loxo = the firm's own Loxo email sequences (already paid for; needs the Loxo API key). Separate sending inboxes = new domains just for outreach, which protects their main email. Until one is chosen, the app only plans the day's emails.",
  "Emails a day (most)": "Total drip emails a day across all steps (Mike: 800). Follow-ups go first, then new leads. About 80 new leads a day fill 800 once the 4-week drip is running.",
  "Sender name on drip emails": "The name prospects see in their inbox.",
  "Mailing address in the email footer": "Required by CAN-SPAM in every commercial email, with an unsubscribe link.",
  "Facebook message draft": "Filled in for each candidate: {first_name}, {sender}, {role}, {area}, {current_firm}. He copies it and sends it himself on Facebook.",
  "Logo link (https)": "A web link to their logo image (starting with https). It's used on their sign-in page, app and booking page.",
  "App name on their phone (optional)": "The name under the icon when they add the app to their phone's home screen. Leave blank to use the firm name.",
  "Sign-in page message (optional)": "A short line on their own sign-in page, e.g. \"Welcome back to Squarely Financial.\"",
  "Their own app address (optional)": "A web address of their own for the app (e.g. app.theirfirm.com). Needs a DNS record added by whoever manages their domain.",
  "Sign-in & landing page — welcome headline, short line, background or photo": "What their branded sign-in page shows: a headline, a short line under it, and a background color or photo.",
  "App look — colors, sidebar, buttons, fonts": "Anything they want changed in how the app looks inside, in their own words. NewLight does it for them.",
  "Something else": "Any other branding request that doesn't fit above.",
  "Who adds the web address records (DNS)": "The person who can add records where their domain is managed (e.g. GoDaddy, Bluehost). Needed for their own app address and email sending.",
  "Their IT person": "Name of whoever manages their domain, email or computers, if not the owner.",
  "IT person's email": "So NewLight can send them the exact records to add.",
  "Who needs it": "Which people must enter a sign-in code: owners and managers always do; choose whether everyone else does too.",
  "How the code is sent": "Whether the sign-in code arrives by email or by text message.",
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
