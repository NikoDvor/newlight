// Firm form templates (Dec 14 2026): booking (public), discovery questionnaire, new-client onboarding.
// Researched defaults per firm type; each firm edits its own copy. Never ask for SSNs or full account numbers.
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export type FieldType = "heading" | "text" | "textarea" | "email" | "phone" | "number" | "currency" | "date" | "select" | "multiselect" | "yesno" | "scale" | "consent";
export interface FormField { id: string; label: string; type: FieldType; required?: boolean; options?: string[]; help?: string }
export type FormKind = "booking" | "discovery" | "onboarding";
export interface FormTemplate { kind: FormKind; title: string; intro: string; fields: FormField[] }

export const FORM_KINDS: { k: FormKind; l: string; hint: string }[] = [
  { k: "booking", l: "Booking request", hint: "Public. A prospect asks for a first meeting; it lands in your pipeline." },
  { k: "discovery", l: "Discovery questionnaire", hint: "Sent before or used during the discovery meeting." },
  { k: "onboarding", l: "New-client onboarding", hint: "After they sign: household details, beneficiaries, trusted contact, documents." },
];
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
const RECRUITER_FORMS: Record<FormKind, FormTemplate> = {
  booking: { kind: "booking", title: "Talk with our team", intro: "Tell us whether you're hiring or looking for your next role, and we'll set up a short call.",
    fields: [
      f("I am…", "select", { required: true, options: ["Hiring for a role", "Looking for a new role"] }),
      f("Company name (if hiring)", "text"),
      f("Role or job title", "text", { required: true }),
      f("Location or remote", "text"),
      f("How soon?", "select", { options: ["As soon as possible", "Within 30 days", "1–3 months", "Just exploring"] }),
      f("How would you like to meet?", "select", { options: FORMAT }),
      f("Best days and times for you", "text", { help: "e.g. weekday mornings" }),
      f("How did you hear about us?", "select", { options: ["Referral", "Google search", "LinkedIn", "Job board", "AI assistant (ChatGPT etc.)", "Other"] }),
      CONTACT_CONSENT,
    ] },
  discovery: { kind: "discovery", title: "Job intake", intro: "A few details about the role so we can bring you the right people.",
    fields: [
      h("The role"),
      f("Job title", "text", { required: true }), f("Number of openings", "number"),
      f("Work setting", "select", { options: ["On-site", "Hybrid", "Remote"] }), f("Location", "text"),
      f("Employment type", "select", { options: ["Full-time", "Part-time", "Contract", "Contract to hire", "Temporary"] }),
      f("Must-have skills, licenses or experience", "textarea", { required: true, help: "Skills and qualifications only. Don't include age, gender, race, religion, disability or other protected traits." }),
      f("Nice-to-haves", "textarea"),
      h("Pay"),
      f("Base pay range (low)", "currency", { required: true }), f("Base pay range (high)", "currency", { required: true, help: "Many states require the range in job posts." }),
      f("Bonus, commission or other pay", "text"), f("Benefits highlights", "textarea"),
      h("Hiring process"),
      f("Who makes the final decision?", "text"), f("Interview steps", "textarea"),
      f("When should the person start?", "date"), f("How long has the role been open?", "select", { options: ["Not open yet", "Under 30 days", "1–3 months", "Over 3 months"] }),
      f("Are you working with other agencies on this role?", "yesno"),
      f("Anything else we should know?", "textarea"),
    ] },
  onboarding: { kind: "onboarding", title: "New client setup", intro: "A few details to set up your account and billing.",
    fields: [
      h("Company"),
      f("Legal company name", "text", { required: true }), f("Billing address", "textarea", { required: true }),
      f("Hiring contact (name and email)", "text", { required: true }), f("Billing contact (name and email)", "text", { required: true }),
      h("Terms"),
      f("Fee agreed", "text", { required: true, help: "e.g. 20% of first-year base salary" }),
      f("Replacement guarantee", "text", { help: "e.g. 90 days" }),
      f("Payment terms", "select", { options: ["Due on start date", "Net 15", "Net 30", "Net 45"] }),
      f("Purchase order or vendor number (if needed)", "text"),
      f("Candidates' details are shared only with your hiring team, and only with each candidate's consent.", "heading"),
      f("How do you prefer we reach you?", "select", { options: ["Email", "Phone", "Text", "Video call"] }),
    ] },
};
export const FORM_TEMPLATES: Record<FirmTypeKey, Record<FormKind, FormTemplate>> = { ...FORM_TEMPLATES_BASE, recruiter: RECRUITER_FORMS, agency: FORM_TEMPLATES_BASE.ria };

export const formTemplate = (firmType: string | null | undefined, kind: FormKind): FormTemplate => {
  const t = FORM_TEMPLATES[(firmType as FirmTypeKey) in FORM_TEMPLATES ? (firmType as FirmTypeKey) : "ria"][kind];
  return JSON.parse(JSON.stringify(t));
};

/** Public link slug: firm name + kind + short random. */
export const formSlug = (firmName: string, kind: FormKind) =>
  `${firmName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "firm"}-${kind}-${Math.random().toString(36).slice(2, 7)}`;

/** Required answers that are missing (headings never count). */
export function missingRequired(fields: FormField[], answers: Record<string, unknown>): string[] {
  return fields.filter((x) => x.required && x.type !== "heading").filter((x) => {
    const v = answers[x.id];
    return v == null || v === "" || v === false || (Array.isArray(v) && v.length === 0);
  }).map((x) => x.label);
}
