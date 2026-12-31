// Firm form templates (Dec 14 2026): booking (public), discovery questionnaire, new-client onboarding.
// Researched defaults per firm type; each firm edits its own copy. Never ask for SSNs or full account numbers.
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export type FieldType = "heading" | "text" | "textarea" | "email" | "phone" | "number" | "currency" | "date" | "select" | "multiselect" | "yesno" | "scale" | "consent";
/** audience (Dec 30 2026, Niko · recruiter booking): "firm" or "candidate" questions show only after the person picks
 *  that path at the top of the form ("I'm hiring" / "I'm an advisor"); no audience = asked of everyone. */
export type Audience = "firm" | "candidate";
/** archived (Dec 30 2026): kept on the form, restorable in the editor, never shown or saved.
 *  autoOnly: never asked on public pages; shown when filling for a lead only if the lead's data filled it in. */
export interface FormField { id: string; label: string; type: FieldType; required?: boolean; options?: string[]; help?: string; audience?: Audience; archived?: boolean; autoOnly?: boolean }
export type FormKind = "booking" | "discovery" | "onboarding";
export interface FormTemplate { kind: FormKind; title: string; intro: string; fields: FormField[] }

export const FORM_KINDS: { k: FormKind; l: string; hint: string }[] = [
  { k: "booking", l: "Booking request", hint: "Public. A prospect asks for a first meeting; it lands in your pipeline." },
  { k: "discovery", l: "Discovery questionnaire", hint: "Sent before or used during the discovery meeting." },
  { k: "onboarding", l: "New-client onboarding", hint: "After they sign: household details, beneficiaries, trusted contact, documents." },
];
/** Dec 30 2026 (Niko): the form cards in the firm's own words, in the order they're used, with where each one shows. */
/** moves = what saving the form does to the lead (src/lib/recruiterLists.ts formMove, firm_close_guard); keep in step. */
export function formKindsFor(firmType: string | null | undefined): { k: FormKind | CandidateFormKind; l: string; hint: string; when: string; side?: "firm" | "candidate"; moves: string }[] {
  if (firmType === "recruiter") return [
    { k: "booking", side: undefined, l: "1 · Booking questions", hint: "One booking link: they pick \"I'm hiring\" or \"I'm an advisor\" and get that path's questions.", when: "On your booking page, or fill it on the call when you book them from the Dialer.", moves: "Booking a time moves the lead Cold → Warm (Intro booked)." },
    { k: "discovery", side: "firm", l: "2 · Job intake", hint: "You fill it with the hiring firm on the job intake call: the seat, why it's open, pay, book and process.", when: "Fill it on the lead (Fill a form). Answers from their booking and the outreach data fill in.", moves: "Saving moves the hiring firm Warm → Hot (Job intake done)." },
    { k: "onboarding", side: "firm", l: "3 · New client setup", hint: "After they agree to work with you: billing, contacts, search type, fee and guarantee.", when: "Fill it on the lead, then attach the signed fee agreement and the first payment in Step & records.", moves: "No step change by itself. The firm turns Won once the signed fee agreement and first payment are attached." },
    { k: "candidate_intake", side: "candidate", l: "2 · Advisor intake", hint: "You fill it with the advisor on your first real call: book, licenses, what they want next.", when: "Fill it on the candidate (Fill a form). Answers from their booking and the outreach data fill in.", moves: "Saving moves the advisor to Hot (Advisor intake done)." },
    { k: "candidate_onboarding", side: "candidate", l: "3 · OK to share profile", hint: "The advisor's OK, firm by name, before you send their profile anywhere.", when: "Fill it with the advisor on a call.", moves: "Saving marks OK to share signed (stays Hot). Only then can you submit them to a firm." },
  ];
  return FORM_KINDS.map((k, i) => ({ ...k, l: `${i + 1} · ${k.l}`, when: k.k === "booking" ? "Shows on your booking page and its own request link. Answers land in your Dialer and pipeline." : "Fill it from the prospect (Fill a form).", moves: k.k === "booking" ? "Booking a time moves the lead to Warm." : "" }));
}
export const FIELD_TYPES: { k: FieldType; l: string }[] = [
  { k: "heading", l: "Section heading" }, { k: "text", l: "Short answer" }, { k: "textarea", l: "Long answer" }, { k: "email", l: "Email" },
  { k: "phone", l: "Phone" }, { k: "number", l: "Number" }, { k: "currency", l: "Dollar amount" }, { k: "date", l: "Date" },
  { k: "select", l: "Pick one" }, { k: "multiselect", l: "Pick any" }, { k: "yesno", l: "Yes / No" }, { k: "scale", l: "1–5 scale" }, { k: "consent", l: "Consent checkbox" },
];

let n = 0;
const f = (label: string, type: FieldType, extra: Partial<FormField> = {}): FormField => ({ id: `f${++n}`, label, type, ...extra });
const h = (label: string) => f(label, "heading");

const ASSETS = ["Under $250K", "$250K–$500K", "$500K–$1M", "$1M–$2.5M", "$2.5M–$5M", "Over $5M"];
const INCOME = ["Under $100K", "$100K–$200K", "$200K–$400K", "Over $400K"];
const FORMAT = ["Phone", "Video call", "In person"];
const HEARD = ["Referral from a friend or client", "Google search", "Social media", "Event or seminar", "AI assistant (ChatGPT etc.)", "Other"];
const CONTACT_CONSENT = f("I agree to be contacted by phone, text or email about my request. Message and data rates may apply. Reply STOP to opt out.", "consent", { required: true });

const ADVISORY_BOOKING = (topics: string[], extra: FormField[] = []): FormField[] => [
  f("What would you like help with?", "multiselect", { required: true, options: topics }),
  f("Roughly how much are you looking to invest or have managed?", "select", { options: ASSETS }),
  f("Do you work with a financial advisor today?", "yesno"),
  ...extra,
  f("How would you like to meet?", "select", { options: FORMAT }),
  f("Best days and times for you", "text", { help: "e.g. weekday mornings" }),
  f("How did you hear about us?", "select", { options: HEARD }),
  CONTACT_CONSENT,
];

const ADVISORY_DISCOVERY = (extra: FormField[] = []): FormField[] => [
  h("You and your household"),
  f("Marital status", "select", { options: ["Single", "Married", "Partnered", "Divorced", "Widowed"] }),
  f("Your age", "number"), f("Spouse or partner's age", "number"),
  f("Children or other dependents", "textarea", { help: "Names and ages, if you'd like" }),
  h("Goals"),
  f("What's most important to you right now?", "multiselect", { required: true, options: ["Retiring on time", "Income in retirement", "Lowering taxes", "Growing investments", "Paying for education", "Leaving a legacy", "Selling a business", "Protecting my family"] }),
  f("What prompted you to look for help now?", "textarea"),
  f("Three years from now, what would make you feel this worked?", "textarea"),
  f("Target retirement age", "number"),
  h("Your finances"),
  f("Household income", "select", { options: INCOME }),
  f("Investable assets", "select", { options: ASSETS }),
  f("Accounts you have", "multiselect", { options: ["401(k) / 403(b)", "IRA / Roth IRA", "Brokerage", "Pension", "Annuity", "Cash / CDs", "Real estate", "Business ownership", "Stock options / RSUs"] }),
  f("Current insurance", "multiselect", { options: ["Life", "Disability", "Long-term care", "Umbrella", "None"] }),
  f("Estate documents in place", "multiselect", { options: ["Will", "Trust", "Power of attorney", "Healthcare directive", "None yet"] }),
  f("How comfortable are you with investment ups and downs?", "scale", { help: "1 = very uncomfortable, 5 = very comfortable" }),
  ...extra,
  f("Anything else we should know before we meet?", "textarea"),
];

const ADVISORY_ONBOARDING = (extra: FormField[] = []): FormField[] => [
  h("Personal details"),
  f("Full legal name", "text", { required: true }), f("Date of birth", "date", { required: true }),
  f("Home address", "textarea", { required: true }), f("Employer and job title", "text"),
  f("Spouse or partner's full legal name", "text"), f("Spouse or partner's date of birth", "date"),
  h("Beneficiaries"),
  f("Primary beneficiaries (name, relationship, %)", "textarea", { required: true }),
  f("Contingent beneficiaries (name, relationship, %)", "textarea"),
  h("Trusted contact"),
  f("Trusted contact name", "text", { help: "Someone 18+ we may contact if we can't reach you or are concerned about your wellbeing. They can't act on your accounts." }),
  f("Trusted contact phone or email", "text"), f("Relationship to you", "text"),
  h("Accounts to move"),
  f("Accounts you'd like to transfer (firm, account type, last 4 digits only)", "textarea", { help: "Never write full account numbers here." }),
  ...extra,
  h("Documents"),
  f("Documents you can share", "multiselect", { options: ["Recent statements", "Last year's tax return", "Will / trust", "Insurance policies", "Pay stub", "Social Security statement"] }),
  f("How do you prefer we reach you?", "select", { options: ["Email", "Phone", "Text", "Video call"] }),
  f("Your Social Security number and ID are collected securely on the account application, not on this form.", "heading"),
];

export const FORM_TEMPLATES_BASE: Record<"ria" | "advisor" | "hybrid" | "insurance", Record<FormKind, FormTemplate>> = {
  ria: {
    booking: { kind: "booking", title: "Schedule a complimentary consultation", intro: "Tell us a little about you and we'll reach out to set up a short intro call. There's no cost or obligation.",
      fields: ADVISORY_BOOKING(["Retirement planning", "Investment management", "Tax planning", "Estate planning", "A second opinion on my plan", "Selling a business"]) },
    discovery: { kind: "discovery", title: "Before we meet: discovery questionnaire", intro: "This helps us use our time together on what matters to you. Skip anything you'd rather talk through live.", fields: ADVISORY_DISCOVERY() },
    onboarding: { kind: "onboarding", title: "Welcome! New-client information", intro: "Thank you for choosing us. This gets your accounts and plan set up.", fields: ADVISORY_ONBOARDING() },
  },
  advisor: {
    booking: { kind: "booking", title: "Request a meeting with an advisor", intro: "Share a few details and an advisor will contact you to find a time.",
      fields: ADVISORY_BOOKING(["Retirement planning", "Rolling over a 401(k)", "Investments", "College savings", "Insurance", "Recent life change"]) },
    discovery: { kind: "discovery", title: "Fact-finder", intro: "A few questions so your advisor can come prepared.",
      fields: ADVISORY_DISCOVERY([f("Recent life events", "multiselect", { options: ["New job", "Retirement", "Inheritance", "Marriage", "Divorce", "New child", "Home purchase", "Business sale"] })]) },
    onboarding: { kind: "onboarding", title: "New account information", intro: "Thanks for opening an account with us. This speeds up your paperwork.", fields: ADVISORY_ONBOARDING() },
  },
  hybrid: {
    booking: { kind: "booking", title: "Book a planning conversation", intro: "Tell us what you'd like help with. We'll explain how we work, including how we're paid, on our first call.",
      fields: ADVISORY_BOOKING(["Retirement planning", "Investment management", "Life or disability insurance", "Annuities / guaranteed income", "Tax planning", "Estate planning"],
        [f("How would you prefer to pay for advice?", "select", { options: ["Ongoing advisory fee", "Per product / commission", "Not sure: explain both"] })]) },
    discovery: { kind: "discovery", title: "Discovery questionnaire", intro: "This helps us recommend the right mix of planning and products.",
      fields: ADVISORY_DISCOVERY([f("Income you'd need replaced if something happened to you (per year)", "currency"), f("Interest in guaranteed retirement income", "yesno")]) },
    onboarding: { kind: "onboarding", title: "New-client onboarding", intro: "Welcome aboard. This sets up your advisory accounts and any policies.",
      fields: ADVISORY_ONBOARDING([f("Policies being applied for (type, carrier)", "textarea")]) },
  },
  insurance: {
    booking: { kind: "booking", title: "Get a free coverage review", intro: "Answer a few questions and a licensed agent will reach out to review your options. No obligation.",
      fields: [
        f("What coverage are you interested in?", "multiselect", { required: true, options: ["Term life", "Whole / permanent life", "Final expense", "Disability income", "Long-term care", "Annuity / retirement income", "Medicare plans", "Not sure"] }),
        f("Who are you looking to protect?", "select", { options: ["Myself", "My spouse / partner", "My family", "My business"] }),
        f("Do you have coverage today?", "select", { options: ["Only through work", "My own policy", "Both", "None"] }),
        f("Your age", "number"), f("State you live in", "text", { required: true, help: "We can only advise where we're licensed." }),
        f("How would you like to meet?", "select", { options: FORMAT }), f("Best days and times for you", "text"),
        f("How did you hear about us?", "select", { options: HEARD }), CONTACT_CONSENT,
      ] },
    discovery: { kind: "discovery", title: "Needs analysis", intro: "These answers help us find the right coverage and amount. Skip anything you'd rather discuss.",
      fields: [
        h("Your family"),
        f("Marital status", "select", { options: ["Single", "Married", "Partnered", "Divorced", "Widowed"] }),
        f("Dependents and their ages", "textarea"), f("Your date of birth", "date"),
        h("What we'd protect"),
        f("Annual income to replace", "currency"), f("Years your family would need that income", "number"),
        f("Mortgage balance", "currency"), f("Other debts (car, student, credit)", "currency"),
        f("Education you'd like funded", "currency"), f("Final expenses you'd want covered", "currency"),
        h("Coverage you have"),
        f("Coverage through work (amount)", "currency", { help: "Work coverage often ends if you leave the job." }),
        f("Personal policies (type, amount, carrier)", "textarea"),
        h("Health basics for quoting"),
        f("Nicotine or tobacco use in the last 12 months", "yesno"),
        f("Overall health", "select", { options: ["Excellent", "Good", "Fair", "Prefer to discuss"] }),
        h("Retirement income (if considering an annuity)"),
        f("Annual income", "select", { options: INCOME }), f("Liquid net worth", "select", { options: ASSETS }),
        f("Goal for this money", "select", { options: ["Guaranteed lifetime income", "Growth with protection", "Leave to heirs", "Not considering an annuity"] }),
        f("When might you need to access this money?", "select", { options: ["Within 2 years", "3–5 years", "6–10 years", "10+ years"] }),
        f("Comfort with market ups and downs", "scale"),
        f("Monthly budget for coverage", "currency"),
        f("Anything else we should know?", "textarea"),
      ] },
    onboarding: { kind: "onboarding", title: "Policy setup", intro: "Congratulations on your new coverage. This completes your file.",
      fields: [
        h("Policy owner and insured"),
        f("Policy owner's full legal name", "text", { required: true }), f("Insured's full legal name (if different)", "text"),
        f("Date of birth (insured)", "date", { required: true }), f("Home address", "textarea", { required: true }),
        h("Beneficiaries"),
        f("Primary beneficiaries (name, relationship, %)", "textarea", { required: true }),
        f("Contingent beneficiaries (name, relationship, %)", "textarea"),
        h("Premium"),
        f("How often you'll pay", "select", { options: ["Monthly bank draft", "Quarterly", "Semi-annually", "Annually"] }),
        f("Preferred draft day of the month", "number"),
        h("Staying in touch"),
        f("Someone we can contact if we can't reach you", "text"), f("Their phone or email", "text"),
        f("How do you prefer we reach you?", "select", { options: ["Email", "Phone", "Text"] }),
        f("Bank and health details are collected securely on the carrier's application, not on this form.", "heading"),
      ] },
  },
};
// Recruiting agencies (Dec 22 2026): the booking form serves hiring managers and candidates; discovery is the job
// intake; onboarding sets up a new hiring-firm client (fee terms, billing, guarantee). No SSNs, no protected traits.
// Recruiter forms (Dec 23 2026, Niko): written for advisor recruiting (RIAs, wealth firms, broker-dealers hiring advisors,
// planners and breakaway teams). Never ask a candidate's birth date or age; client data stays aggregate (no client names).
const ADVISOR_ROLES = ["Lead advisor with a book", "Breakaway team", "Associate / service advisor", "CFP® planner", "Paraplanner", "Portfolio manager / CIO", "Operations or compliance", "Other"];
const BOOK = ["No book yet", "Under $50M", "$50M–$100M", "$100M–$250M", "$250M–$500M", "$500M–$1B", "Over $1B"];
const CUSTODIANS = ["Schwab", "Fidelity", "Pershing", "LPL", "Raymond James", "Altruist", "Other"];
const LICENSES = ["Series 65", "Series 66", "Series 7", "Series 63", "Life & health insurance", "CFP®", "CFA", "ChFC", "None yet"];
const RECRUITER_FORMS: Record<FormKind, FormTemplate> = {
  booking: { kind: "booking", title: "Talk with our team", intro: "Tell us whether your firm is hiring or you're an advisor thinking about your next move, and we'll set up a short, confidential call.",
    fields: [
      f("Firm name", "text", { required: true, audience: "firm" }),
      f("Role you're hiring for", "select", { required: true, options: ADVISOR_ROLES, audience: "firm" }),
      f("Number of openings", "number", { audience: "firm" }),
      f("Office location or remote", "text", { audience: "firm" }),
      // Dec 30 2026 (Mike meeting): what he needs on a hiring firm, filled from the lead when he books from the Dialer.
      f("Title of the role they're filling", "text", { audience: "firm", help: "The exact title on their side." }),
      f("Why is it open?", "select", { audience: "firm", options: ["Someone left", "New seat (growth)", "Replacing a poor fit", "Succession / retirement", "Other"] }),
      f("When did the last person leave?", "date", { audience: "firm", autoOnly: true, help: "Filled in from the lead's data when someone left." }),
      f("Additional notes", "textarea", { audience: "firm" }),
      // Archived for hiring firms (Niko, Dec 30): kept here so they can be restored in the editor.
      f("Book size you're hiring for", "select", { options: BOOK, audience: "firm", archived: true }),
      f("What happened (details)", "text", { audience: "firm", archived: true }),
      f("Your current firm", "text", { audience: "candidate", help: "Kept confidential. We never contact your firm." }),
      f("Role you want", "select", { required: true, options: ADVISOR_ROLES, audience: "candidate" }),
      f("Where you'd like to work (or remote)", "text", { audience: "candidate" }),
      f("Assets you manage", "select", { options: BOOK, audience: "candidate", help: "A range is fine. No client names." }),
      f("How soon?", "select", { audience: "candidate", options: ["As soon as possible", "Within 3 months", "3–6 months", "6–12 months", "Just exploring"] }),
      f("How would you like to meet?", "select", { audience: "candidate", options: FORMAT }),
      f("Best days and times for you", "text", { audience: "candidate", help: "e.g. weekday mornings" }),
      f("How did you hear about us?", "select", { audience: "candidate", options: ["Referral", "LinkedIn", "Google search", "Industry event", "AI assistant (ChatGPT etc.)", "Other"] }),
      f("Your details are kept confidential and never shared with a firm without your OK.", "heading", { audience: "candidate" }),
      CONTACT_CONSENT,
    ] },
  discovery: { kind: "discovery", title: "Job intake", intro: "A few details about the seat so we bring you advisors who fit — and who can bring their clients.",
    fields: [
      h("The firm"),
      f("Firm type", "select", { required: true, options: ["RIA", "Hybrid RIA", "Multi-family office", "Broker-dealer / IBD", "Wirehouse", "Bank or trust", "Other"] }),
      f("Firm AUM", "select", { options: ["Under $250M", "$250M–$1B", "$1B–$5B", "$5B–$25B", "Over $25B"] }),
      f("Custodian(s)", "multiselect", { options: CUSTODIANS }),
      f("Broker Protocol member?", "select", { options: ["Yes", "No", "Not sure"] }),
      h("The seat"),
      f("Role", "select", { required: true, options: ADVISOR_ROLES }), f("Number of openings", "number"),
      // Dec 31 2026 (Mike's notes): same questions as the booking form, so they carry over (or fill from the lead).
      f("Title of the role they're filling", "text", { help: "The exact title on their side." }),
      f("Why is it open?", "select", { options: ["Someone left", "New seat (growth)", "Replacing a poor fit", "Succession / retirement", "Other"] }),
      f("When did the last person leave?", "date", { help: "Leave blank for a new seat." }),
      f("Office location(s)", "text"), f("Work setting", "select", { options: ["In office", "Hybrid", "Remote"] }),
      f("Must-have licenses and designations", "multiselect", { options: LICENSES }),
      f("Must-have experience", "textarea", { required: true, help: "Skills and track record only. Don't include age, gender, race, religion, disability or other protected traits." }),
      f("Nice-to-haves", "textarea"),
      h("Book and clients"),
      f("Minimum book the advisor should bring", "select", { options: BOOK }),
      f("Typical client households and minimums", "text", { help: "e.g. 80–150 households, $1M minimum" }),
      f("Will you hand over existing clients to this person?", "yesno"),
      f("Non-solicit or non-compete limits you can live with", "textarea", { help: "e.g. Protocol moves only, no garden-leave hires" }),
      h("Pay and transition"),
      f("Base salary range (low)", "currency", { required: true }), f("Base salary range (high)", "currency", { required: true, help: "Many states require the range in job posts." }),
      f("Pay model", "multiselect", { options: ["Salary + bonus", "Revenue share / payout %", "Equity or partnership track", "Transition package / forgivable note", "Other"] }),
      f("Payout % or bonus details", "text"),
      f("Transition support you offer", "textarea", { help: "e.g. paperwork team, licensing costs, marketing budget" }),
      h("Hiring process"),
      f("Who makes the final decision?", "text"), f("Interview steps", "textarea"),
      f("Ideal start date", "date"), f("How long has the seat been open?", "select", { options: ["Not open yet", "Under 30 days", "1–3 months", "Over 3 months"] }),
      f("Are you working with other recruiters on this seat?", "yesno"),
      f("Anything else we should know?", "textarea"),
    ] },
  onboarding: { kind: "onboarding", title: "New client setup", intro: "A few details to set up your search and billing.",
    fields: [
      h("Firm"),
      f("Legal firm name", "text", { required: true }), f("Firm CRD (if registered)", "text"), f("Billing address", "textarea", { required: true }),
      f("Hiring contact (name and email)", "text", { required: true }), f("Billing contact (name and email)", "text", { required: true }),
      f("Compliance contact (name and email)", "text", { help: "Who approves recruiting messages and transition terms" }),
      h("Search terms"),
      f("Search type", "select", { required: true, options: ["Retained", "Contingent", "Retained + success fee"] }),
      f("Fee agreed", "text", { required: true, help: "e.g. retainer + 25% of first-year compensation" }),
      f("Replacement guarantee", "text", { help: "e.g. 90 days" }),
      f("Payment terms", "select", { options: ["Due on start date", "Net 15", "Net 30", "Net 45"] }),
      f("Purchase order or vendor number (if needed)", "text"),
      f("Advisor profiles are shared only with your hiring team, only with each advisor's consent, and never include their clients' names.", "heading"),
      f("How do you prefer we reach you?", "select", { options: ["Email", "Phone", "Text", "Video call"] }),
    ] },
};
/** Recruiters' advisor-side forms (Dec 30 2026, Niko). Never age, gender, birth date or client names. */
export type CandidateFormKind = "candidate_intake" | "candidate_onboarding";
export const CANDIDATE_FORMS: Record<CandidateFormKind, { kind: CandidateFormKind; title: string; intro: string; fields: FormField[] }> = {
  candidate_intake: { kind: "candidate_intake", title: "Advisor intake", intro: "A confidential look at where you are and what you want next, so we only bring you seats that fit.",
    fields: [
      h("Where you are now"),
      f("Current firm", "text", { help: "Kept confidential. We never contact your firm or share your name with it." }),
      f("Firm type", "select", { options: ["RIA", "Hybrid RIA", "Multi-family office", "Broker-dealer / IBD", "Wirehouse", "Bank or trust", "Other"] }),
      f("Your role", "select", { required: true, options: ADVISOR_ROLES }),
      f("Years in the industry", "number"),
      f("Licenses and designations", "multiselect", { options: LICENSES }),
      f("Custodian or platform you use now", "multiselect", { options: CUSTODIANS }),
      h("Your book"),
      f("Assets you manage", "select", { required: true, options: BOOK }),
      f("Households you serve", "number"),
      f("Revenue, last 12 months (range)", "select", { options: ["Under $250K", "$250K–$500K", "$500K–$1M", "$1M–$2M", "Over $2M"] }),
      f("How much of your book do you expect to follow you?", "select", { options: ["Under 50%", "50–75%", "75–90%", "Over 90%", "Not sure"], help: "An estimate only. Never list client names." }),
      f("Agreements you signed (Broker Protocol, non-solicit, non-compete)", "textarea", { help: "What they say in a sentence or two. No copies needed yet." }),
      f("Any disclosures on your U4 / BrokerCheck?", "yesno", { help: "Firms check anyway, so it helps to know first." }),
      h("What you want next"),
      f("Role you want", "select", { required: true, options: ADVISOR_ROLES }),
      f("Firm types you'd consider", "multiselect", { options: ["RIA", "Hybrid RIA", "Multi-family office", "Broker-dealer / IBD", "Wirehouse", "Bank or trust", "Starting my own firm"] }),
      f("Where you'd like to work (or remote)", "text"),
      f("Pay model you want", "multiselect", { options: ["Salary + bonus", "Revenue share / payout %", "Equity or partnership track", "Transition package / forgivable note", "Not sure yet"] }),
      f("Pay you'd need to move (range)", "text"),
      f("Transition support you'd need", "textarea", { help: "e.g. paperwork team, licensing costs, marketing" }),
      f("Why are you thinking about a move?", "textarea"),
      f("How soon?", "select", { options: ["As soon as possible", "Within 3 months", "3–6 months", "6–12 months", "Just exploring"] }),
      f("Firms we must never share your profile with", "textarea", { help: "Your current firm is always on this list." }),
      f("We share your profile with a firm only after you OK that firm by name.", "heading"),
    ] },
  candidate_onboarding: { kind: "candidate_onboarding", title: "OK to share your profile", intro: "Which firms we may introduce you to, and what we may share with them.",
    fields: [
      f("Firms you OK us to share your profile with", "textarea", { required: true, help: "One per line. We share with these firms only." }),
      f("What we may share", "multiselect", { required: true, options: ["Your name", "Current firm", "Assets you manage (range)", "Licenses and designations", "Resume", "Pay you'd need"] }),
      f("Anything we must not share", "textarea"),
      f("I agree you may share my profile with the firms above, and only those firms. I can take this back at any time.", "consent", { required: true }),
    ] },
};
export const FORM_TEMPLATES: Record<FirmTypeKey, Record<FormKind, FormTemplate>> = { ...FORM_TEMPLATES_BASE, recruiter: RECRUITER_FORMS, agency: FORM_TEMPLATES_BASE.ria };

export const formTemplate = (firmType: string | null | undefined, kind: FormKind): FormTemplate => {
  const t = FORM_TEMPLATES[(firmType as FirmTypeKey) in FORM_TEMPLATES ? (firmType as FirmTypeKey) : "ria"][kind];
  return JSON.parse(JSON.stringify(t));
};

/** Public link slug: firm name + kind + short random. */
export const formSlug = (firmName: string, kind: string) =>
  `${firmName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "firm"}-${kind}-${Math.random().toString(36).slice(2, 7)}`;

/** Required answers that are missing (headings never count). */
export function missingRequired(fields: FormField[], answers: Record<string, unknown>): string[] {
  if (hasAudiences(fields) && !answers[AUDIENCE_KEY]) return ["Are you hiring, or an advisor?"];
  return fieldsFor(fields, answers[AUDIENCE_KEY]).filter((x) => x.required && x.type !== "heading").filter((x) => {
    const v = answers[x.id];
    return v == null || v === "" || v === false || (Array.isArray(v) && v.length === 0);
  }).map((x) => x.label);
}

// Medicare Scope of Appointment (Dec 23 2026, Phase 3): insurance firms selling Medicare send this before the sales
// meeting ({form_link} in the approved confirmation). CMS: the beneficiary chooses the product types to discuss;
// signed SOAs and sales-call recordings are kept 6 years (CY2027 rule, from Oct 1 2026). No 48-hour wait for 2027 plan years. Kept apart from FormKind so activation's
// three standard forms stay as they are.
export type AnyFormKind = FormKind | "soa" | CandidateFormKind;
export const SOA_KIND = { k: "soa" as const, l: "Medicare Scope of Appointment", hint: "Signed before a Medicare sales meeting: the plan types the person agrees to discuss." };
const soaField = (id: string, label: string, type: FieldType, extra: Partial<FormField> = {}): FormField => ({ id, label, type, ...extra });
export const SOA_TEMPLATE: { kind: "soa"; title: string; intro: string; fields: FormField[] } = {
  kind: "soa",
  title: "Scope of Sales Appointment Confirmation",
  intro: "Medicare requires us to record the types of products you want to discuss before our meeting. Choosing a product here doesn't commit you to enroll, and it won't affect your current coverage.",
  fields: [
    soaField("products", "Products you'd like to discuss", "multiselect", { required: true, options: ["Medicare Advantage plans (Part C) and cost plans", "Stand-alone Medicare prescription drug plans (Part D)", "Medicare Supplement (Medigap) products", "Dental, vision, hearing products", "Hospital indemnity products"] }),
    soaField("name", "Beneficiary name", "text", { required: true }),
    soaField("phone", "Phone", "phone", { required: true }),
    soaField("email", "Email", "email"),
    soaField("rep", "Name of the agent you're meeting", "text"),
    soaField("meeting_date", "Meeting date", "date", { required: true }),
    soaField("method", "How we'll meet", "select", { required: true, options: ["In person", "Phone", "Video call"] }),
    soaField("signed_by_representative", "Signing as an authorized representative?", "yesno"),
    soaField("consent", "I agree to discuss the products checked above. I understand this is not an enrollment.", "consent", { required: true }),
  ],
};

/** The starting template for any form card (standard, candidate or SOA). */
export function anyFormTemplate(firmType: string | null | undefined, kind: AnyFormKind): { title: string; intro: string; fields: FormField[] } {
  if (kind === "soa") return JSON.parse(JSON.stringify(SOA_TEMPLATE));
  if (kind === "candidate_intake" || kind === "candidate_onboarding") return JSON.parse(JSON.stringify(CANDIDATE_FORMS[kind]));
  return formTemplate(firmType, kind);
}

// ── Two-path forms (Dec 30 2026, Niko) ─────────────────────────────────────────────────────────────────────
export const AUDIENCE_KEY = "_aud";
export const AUDIENCE_LABEL: Record<Audience, string> = { firm: "A firm hiring advisors", candidate: "An advisor exploring a move" };
export const hasAudiences = (fields: FormField[]) => fields.some((x) => !x.archived && (x.audience === "firm" || x.audience === "candidate"));
/** The questions this person sees: everyone's, plus their path's once they've picked one. */
export function fieldsFor(fields: FormField[], aud: unknown): FormField[] {
  const live = fields.filter((x) => !x.archived);
  if (!hasAudiences(live)) return live;
  return live.filter((x) => !x.audience || x.audience === aud);
}
/** Answers saved as { id: { q, a } }, only for questions on the person's path, plus which path they picked. */
export function labelAnswers(fields: FormField[], answers: Record<string, unknown>): Record<string, { q: string; a: unknown; k?: string }> {
  const out: Record<string, { q: string; a: unknown; k?: string }> = {};
  const aud = answers[AUDIENCE_KEY] as Audience | undefined;
  if (hasAudiences(fields) && (aud === "firm" || aud === "candidate")) out[AUDIENCE_KEY] = { q: "I am…", a: AUDIENCE_LABEL[aud], k: aud };
  for (const x of fieldsFor(fields, aud)) {
    const v = answers[x.id];
    if (x.type === "heading" || v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
    out[x.id] = { q: x.label, a: v };
  }
  return out;
}

const norm = (t: string) => t.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Questions that mean the same thing on the next form (booking → intake → setup). */
const SAME: string[][] = [
  ["firm name", "legal firm name"],
  ["role you re hiring for", "role", "role you re hiring for or the role you want"],
  ["office location or remote", "office location", "location or remote"],
  ["book size you re hiring for", "minimum book the advisor should bring"],
  ["your current firm", "current firm"],
  ["role you want", "your role"],
  ["assets you manage", "book size"],
  ["where you d like to work"],
  ["how soon"],
];
const groupOf = (label: string) => { const n = norm(label); return SAME.findIndex((g) => g.includes(n)); };
/** Answers from earlier forms that fit this form's questions (same question, or one that means the same).
 *  Choices are only carried when they're still a valid option. Later forms win over earlier ones. */
export function carryAnswers(fields: FormField[], earlier: { answers: Record<string, { q: string; a: unknown }> }[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const x of fields) {
    if (x.type === "heading" || x.type === "consent") continue;
    const n = norm(x.label), g = groupOf(x.label);
    for (const s of earlier) {
      const hit = Object.values(s.answers || {}).find((e) => e && typeof e === "object" && e.q && (norm(e.q) === n || (g >= 0 && groupOf(e.q) === g)));
      if (!hit || hit.a == null || hit.a === "") continue;
      let v: unknown = hit.a;
      if (x.type === "select") { if (typeof v !== "string" || !(x.options || []).includes(v)) continue; }
      else if (x.type === "multiselect") { const arr = (Array.isArray(v) ? v : [v]).filter((o) => (x.options || []).includes(String(o))); if (!arr.length) continue; v = arr; }
      else if (x.type === "number" || x.type === "currency") { const num = Number(String(v).replace(/[^0-9.]/g, "")); if (!Number.isFinite(num) || String(v).trim() === "") continue; v = num; }
      else if (typeof v !== "string" && typeof v !== "number") continue;
      out[x.id] = v; break;
    }
  }
  return out;
}
