// Sub-account plan (rough draft, Dec 12 2026). Activation Meeting (4) picks a firm type and a package.
// The account starts from Enterprise (everything); each package removes what it doesn't include.
// Display only for now: nothing here changes what a sub-account shows yet.

export type FirmTypeKey = "ria" | "advisor" | "hybrid" | "insurance" | "recruiter" | "agency";
export type PackageKey = "growth" | "command_center" | "enterprise";

export const FIRM_TYPES: { k: FirmTypeKey; l: string; blurb: string; template: string[] }[] = [
  { k: "ria", l: "RIA", blurb: "Fee-based advisory firm (SEC or state registered).",
    template: ["Intake: investable assets, goals, current advisor", "Stages: intro → discovery → plan presentation → signed IMA", "SEC Marketing Rule notes on testimonials and ads", "Objections: fees, \"already have an advisor\", timing"] },
  { k: "advisor", l: "Advisor", blurb: "Broker-dealer affiliated financial advisor.",
    template: ["Intake: accounts, products held, life events", "Stages: intro → fact-find → recommendation → account opened", "FINRA 2210 approval on every outbound message", "Objections: \"just looking\", product fit, cost"] },
  { k: "hybrid", l: "Hybrid", blurb: "Dually registered: advisory fees and commissions.",
    template: ["Intake: fee vs commission preference, assets, insurance needs", "Stages: intro → discovery → plan + product → onboarding", "Both BD and RIA compliance review", "Objections: how you're paid, conflicts, fees"] },
  { k: "insurance", l: "Financial Insurance", blurb: "Life, annuity and protection agencies.",
    template: ["Intake: coverage held, household, health basics, budget", "Stages: lead → needs analysis → quote → application → policy issued", "State insurance and TCPA rules on calls and texts", "Objections: price, \"I have coverage through work\", health"] },
  { k: "recruiter", l: "Recruiter", blurb: "Recruiting and staffing agencies: candidates and hiring firms.",
    template: ["Intake: roles hired for, open job orders, fee and guarantee", "Stages: lead → intro call → job intake → fee agreement signed → first placement", "Job-ad pay and fair-hiring rules, TCPA on calls and texts; FINRA rules when placing advisors", "Objections: \"not hiring\", fee, \"we use other agencies\""] },
];

export const PACKAGES: { k: PackageKey; l: string; steps: number[]; blurb: string }[] = [
  { k: "growth", l: "Growth", steps: [1, 2], blurb: "Steps 1 + 2 · Get Found, Fill the Calendar" },
  { k: "command_center", l: "Command Center", steps: [3], blurb: "Step 3 · Win the Client" },
  { k: "enterprise", l: "Enterprise", steps: [1, 2, 3], blurb: "Steps 1 + 2 + 3 · everything" },
];

// Every area of the sub-account and which steps include it (0 = every package).
export const ACCOUNT_AREAS: { label: string; step: number }[] = [
  { label: "Dashboard, Signed Documents, Account", step: 0 },
  { label: "Website, SEO, AI Visibility, Social, Ads, Tracking", step: 1 },
  { label: "Reviews", step: 1 },
  { label: "Market Research, Competitor Tracking, AI Insights", step: 2 },
  { label: "AI Growth Advisor, Revenue Expansion", step: 2 },
  { label: "Pipeline: Deals, Tasks, Approvals", step: 3 },
  { label: "CRM: Contacts, Companies, AI Calendar, Call Tracking", step: 3 },
  { label: "Client Acquisition: Lead Sourcing, Dialer, Referral, Lifecycle", step: 3 },
  { label: "Communications: Inbox, Follow-Ups, Templates, Forms", step: 3 },
  { label: "Team & Training, Recordings, Meeting Intelligence, Automations", step: 3 },
];

export const areaIncluded = (step: number, steps: number[]) => step === 0 || steps.includes(step);
