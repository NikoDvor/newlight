// Firm Activation Meeting (4) (activation meeting, Dec 14 2026): state, package-trimmed stages, prefill from Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3),
// and the "waiting on client" list. Pure; tested in src/test/firmActivation.test.ts.
import { DEFAULT_TEMPLATES, TEMPLATE_KINDS, type TemplateKind } from "@/lib/firmWorkspace";
import { formTemplate, type FormField, type FormKind } from "@/lib/firmForms";
import { PACKAGES, type FirmTypeKey, type PackageKey } from "@/lib/subAccountPlan";
import { emptyRecruiterSetup, recruiterWaiting, type RecruiterSetup } from "@/lib/recruiterSettings";
import { starterPlaybook, type Playbook } from "@/lib/firmPlaybook";
import { tzForState } from "@/lib/outreach";

export type AccessStatus = "" | "requested" | "granted" | "na";
export interface AccessRow { status: AccessStatus; by: string; date: string; note: string }
export interface TeamRow { name: string; email: string; role: string; license: string; states: string; pay_type: string; pay_amount: string; notes: string;
  /** Dec 26 2026 (done-for-you): their own Zoom / Teams room, set here by NewLight so the rep never has to. */
  room?: string;
  /** Dec 28 2026: their calendar's private iCal link — busy times block their booking links once they log in. */
  calendar?: string;
  /** Dec 31 2026 (Mike activation): their mobile, for reminders and two-step sign-in. */
  phone?: string }

export const STEP1_ACCESS = ["Google Search Console", "Google Analytics (GA4)", "Google Business Profile", "LinkedIn company page", "Facebook / Instagram", "Domain registrar", "Website hosting / builder"];
export const STEP2_ACCESS = ["Google Ads", "Meta Business (ads)", "LinkedIn Campaign Manager", "Call tracking"];
// Real job titles per firm type (research Dec 14 2026: Kitces team studies; insurance FMO/IMO hierarchy).
export const BROKER_ROLE = "Broker (registered rep / producer)";
// Dec 26 2026 (Niko): for now every firm has three built-in positions: the sub-account owner, compliance and the
// salesperson. Stored names keep the words the database's own-leads rule matches (private.firm_is_salesperson: "sales rep",
// "writing agent", "producer"); on screen each shows the niche's own name (positionName in src/lib/firmModules.ts):
// RIA Advisor, broker-dealer Broker, hybrid Advisor, insurance Agent, recruiter Recruiter. Older positions people
// already hold keep working through builtinAccess.
export const ROLES_BY_TYPE: Record<FirmTypeKey, string[]> = {
  ria: ["Owner / principal", "Chief compliance officer (CCO)", "Sales rep (licensed)"],
  advisor: ["Owner / principal", "Compliance / supervising principal", BROKER_ROLE],
  hybrid: ["Owner / principal", "Chief compliance officer (CCO)", BROKER_ROLE],
  insurance: ["Agency owner / principal", "Compliance", "Writing agent (producer)"],
  recruiter: ["Agency owner / principal", "Compliance / HR", "Business development (sales rep)"],
  agency: ["Owner / principal", "Compliance", "Sales rep (salesman)"],
};
/** The firm type's salesperson position (stored name). */
export const salesPosition = (t: FirmTypeKey | "") => ROLES_BY_TYPE[t || "ria"][2];
/** The firm type's compliance position (stored name). */
export const compliancePosition = (t: FirmTypeKey | "") => ROLES_BY_TYPE[t || "ria"][1];
export const rolesFor = (t: FirmTypeKey | "") => ROLES_BY_TYPE[t || "ria"];
export const ROLES = rolesFor("ria");

// The firm's software (they keep their CRM as the system of record; we sync at the handoff).
export const CRM_OPTIONS: Record<"advisory" | "insurance" | "recruiter", string[]> = {
  advisory: ["Redtail", "Wealthbox", "Advyzon", "Salesforce Financial Services Cloud", "Practifi", "Tamarac CRM", "HubSpot", "Spreadsheet", "None"],
  insurance: ["AgencyBloc", "Applied Epic", "AMS360", "EZLynx", "HawkSoft", "NextAgency", "Radius", "HubSpot", "Spreadsheet", "None"],
  // Recruiting ATS / CRM (Dec 22 2026)
  recruiter: ["Bullhorn", "Loxo", "Recruit CRM", "JobAdder", "Crelate", "Zoho Recruit", "Ceipal", "HubSpot", "Spreadsheet", "None"],
};
export const crmOptions = (t: FirmTypeKey | "") => CRM_OPTIONS[t === "insurance" ? "insurance" : t === "recruiter" ? "recruiter" : "advisory"];
/** How we connect to each CRM today. */
export function crmSync(crm: string): { level: "native" | "zapier" | "csv"; note: string } {
  if (crm === "Redtail") return { level: "native", note: "API key (firm-only access, free to request) + the user's Redtail sign-in. Two-way sync planned." };
  if (crm === "Wealthbox") return { level: "native", note: "OAuth sign-in. No instant webhooks, so we sync on a schedule." };
  if (["Salesforce Financial Services Cloud", "HubSpot"].includes(crm)) return { level: "zapier", note: "Zapier now; native sync later. Bigger firms usually have a Salesforce admin." };
  if (["AgencyBloc", "Applied Epic", "AMS360", "EZLynx"].includes(crm)) return { level: "zapier", note: "API is partner-gated. Start with CSV export + Zapier." };
  if (["Bullhorn", "Loxo", "Recruit CRM", "JobAdder", "Crelate", "Zoho Recruit", "Ceipal"].includes(crm)) return { level: "zapier", note: "ATS export (CSV) now; Zapier or the ATS's API later. Bullhorn's API needs a partner key from Bullhorn." };
  return { level: "csv", note: "CSV import (Bring your CRM)." };
}
export const PAY_TYPES = ["Commission % or split", "Flat per booked meeting", "Hourly", "Salary", "Not tracked in the app"];

export interface Firm4State {
  // 1 · Confirm
  business_name: string; legal_name: string; owner_name: string; owner_email: string; owner_phone: string; website: string;
  city: string; state: string; crd: string; firm_type: FirmTypeKey | ""; package: PackageKey | ""; is_demo: boolean;
  /** Dec 31 2026 (Mike activation): full mailing address (email footers, CAN-SPAM); the owner's own meeting room, calendar
   *  link and whether the owner also works leads (Dialer, My Leads). The owner isn't a team row, so these were never asked. */
  street?: string; owner_room?: string; owner_calendar?: string; owner_sells?: boolean;
  /** Dec 31 2026: first-year value of one new client → clients.avg_deal_value (their pipeline value). */
  client_value?: string;
  // 2 · Business & compliance
  registration: string; broker_dealer: string; license_states: string; aum_or_premium: string; clients_count: string;
  compliance_name: string; compliance_email: string; approval_process: string; approval_days: string; archiving_vendor: string;
  adv_link: string; crs_link: string; disclosures: string; brand_colors: string; logo_url: string;
  // Dec 26 2026 (white label): what the firm's team sees on its own sign-in page and installed app.
  app_name: string; login_text: string; app_domain: string;
  // Their wishes for the app's look (fonts, light/dark, layout…): NewLight staff apply them by hand later.
  look_notes: string; look_notes_done: boolean; landing_notes: string; other_brand_notes: string;
  // Dec 26 2026 (Niko): who adds the web address records (DNS) for their email and app address.
  dns_by: "" | "newlight" | "their_it"; dns_it_name: string; dns_it_email: string;
  // 3 · Get Found
  access1: Record<string, AccessRow>; target_cities: string; audiences: string; review_sites: string;
  // 4 · Ads
  access2: Record<string, AccessRow>; ad_budget: string; ad_payer: string; approved_offers: string; landing_domain: string; lead_routing: string;
  /** Dec 17 2026: what the firm can do in each growth module's studio: view, approve, or collaborate (upload, add, edit). */
  module_access?: Record<string, ModuleAccessLevel>;
  // 5 · Team & pay
  team: TeamRow[]; payout_approver: string;
  // 6 · Templates & forms
  templates: Record<TemplateKind, string[]>; playbook: Playbook; forms: Record<FormKind, { title: string; intro: string; fields: FormField[] }>;
  // 7 · Phone, texting & email
  business_phone: string; text_number: string; a2p_owner: string; text_use: string; quiet_hours: string; email_domain: string;
  current_crm: string; crm_import: string; consent_source: string; dnc_list: string;
  /** Dec 29 2026 (Niko): how the National Do Not Call registry is handled (DNC_CHOICES). Activate writes it to
   *  firm_compliance_settings: business_only → calls_businesses_only; registered → SAN + last check date. */
  dnc_choice?: DncChoice; dnc_san?: string; dnc_checked_on?: string;
  // Their software (Business & compliance stage)
  custodians: string; portfolio_tool: string; planning_tool: string; notetaker: string; esign_tool: string; calendar_tool: string;
  fmo_upline: string; carriers: string;
  /** Recruiter accounts only (Dec 23 2026): connections, daily load, dialing days, add-ons → firm_recruiter_settings. */
  recruiter?: RecruiterSetup;
  /** Dec 23 2026: the firm Dialer's settings and advanced options (src/lib/firmDialerSettings.ts). */
  dialer?: import("@/lib/firmDialerSettings").DialerSettings;
  /** Dec 23 2026 (Niko): two-step sign-in by email or text code. Off by default; owner only or every employee. */
  two_step_scope?: "none" | "owner" | "all";
  two_step_method?: "email" | "sms";
  notes: string;
}

export type DncChoice = "" | "registered" | "will_register" | "business_only" | "not_now";
/** The four Do Not Call choices, what each does in the app, and what it means for the firm. Not legal advice. */
export const DNC_CHOICES: { k: Exclude<DncChoice, "">; l: string; does: string; means: string }[] = [
  { k: "registered", l: "Already registered: enter the account number (SAN)",
    does: "Numbers on the registry are blocked in the Dialer once the area-code lists are uploaded in Contact Rules. Everyone else can be called.",
    means: "Safest choice. The lists must be downloaded and uploaded again every 31 days, or calls to personal numbers are blocked until they are." },
  { k: "will_register", l: "Will sign up now (free for up to 5 area codes)",
    does: "Until the lists are uploaded, the Dialer blocks calls to personal numbers (business numbers can still be called). It goes on their setup checklist.",
    means: "Sign up at telemarketers.donotcall.gov (about 15 minutes, free for the first 5 area codes; more area codes cost a yearly fee). Then the same as \"Already registered\", including the 31-day refresh." },
  { k: "business_only", l: "We only call businesses (no registry)",
    does: "The Dialer stops checking the registry and lets every number be called, personal cell phones included. Their own do-not-contact list and opt-outs still apply.",
    means: "They are confirming every call is to a business or is not a sales call. If any call counts as telemarketing to someone on the registry, the risk is theirs: fines can reach tens of thousands of dollars per call, and people can sue for $500–$1,500 per call. Worth checking with their own attorney." },
  { k: "not_now", l: "Decide later (do nothing for now)",
    does: "The Dialer keeps blocking calls to personal numbers, including personal cell phones. Business numbers can still be called. It stays on their setup checklist.",
    means: "No legal risk from the registry, but they can't call personal numbers from the app, and calls made outside the app aren't recorded or protected by its checks." },
];

export type ModuleAccessLevel = "view" | "approve" | "collaborate";
const access = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, { status: "" as AccessStatus, by: "", date: "", note: "" }]));
export const templatesFor = (t: FirmTypeKey) => Object.fromEntries(TEMPLATE_KINDS.map((x) => [x.k, [...DEFAULT_TEMPLATES[t][x.k]]])) as Record<TemplateKind, string[]>;
export const formsFor = (t: FirmTypeKey) => Object.fromEntries((["booking", "discovery", "onboarding"] as FormKind[]).map((k) => {
  const f = formTemplate(t, k); return [k, { title: f.title, intro: f.intro, fields: f.fields }];
})) as Firm4State["forms"];

export function emptyFirm4(): Firm4State {
  return {
    business_name: "", legal_name: "", owner_name: "", owner_email: "", owner_phone: "", website: "", city: "", state: "", crd: "",
    firm_type: "", package: "", is_demo: false,
    registration: "", broker_dealer: "", license_states: "", aum_or_premium: "", clients_count: "", compliance_name: "", compliance_email: "",
    approval_process: "", approval_days: "", archiving_vendor: "", adv_link: "", crs_link: "", disclosures: "", brand_colors: "", logo_url: "", app_name: "", login_text: "", app_domain: "", look_notes: "", look_notes_done: false, landing_notes: "", other_brand_notes: "", dns_by: "", dns_it_name: "", dns_it_email: "",
    access1: access(STEP1_ACCESS), target_cities: "", audiences: "", review_sites: "",
    access2: access(STEP2_ACCESS), ad_budget: "", ad_payer: "", approved_offers: "", landing_domain: "", lead_routing: "",
    team: [], payout_approver: "",
    templates: templatesFor("ria"), playbook: starterPlaybook("ria"), forms: formsFor("ria"),
    business_phone: "", text_number: "", a2p_owner: "", text_use: "", quiet_hours: "9 PM – 8 AM their time", email_domain: "",
    current_crm: "", crm_import: "", consent_source: "", dnc_list: "", dnc_choice: "", dnc_san: "", dnc_checked_on: "",
    custodians: "", portfolio_tool: "", planning_tool: "", notetaker: "", esign_tool: "", calendar_tool: "", fmo_upline: "", carriers: "", notes: "",
  };
}

export const STAGES = [
  { id: "confirm", l: "Confirm", step: 0 },
  { id: "business", l: "Business & compliance", step: 0 },
  { id: "found", l: "Get Found access", step: 1 },
  { id: "ads", l: "Ads access", step: 2 },
  { id: "team", l: "Team & pay", step: 3 },
  { id: "templates", l: "Templates & forms", step: 3 },
  { id: "phone", l: "Phone, texting & email", step: 3 },
  { id: "review", l: "Review & activate", step: 0 },
] as const;
export type StageId = (typeof STAGES)[number]["id"];

export const stepsForPackage = (p: string) => PACKAGES.find((x) => x.k === p)?.steps || [1, 2, 3];
/** Stages shown for a package: every-package stages plus the steps it includes. */
export const stagesFor = (p: string) => { const s = stepsForPackage(p); return STAGES.filter((x) => x.step === 0 || s.includes(x.step)); };

/** Everything still owed by the firm; becomes their setup checklist. */
export function waitingItems(s: Firm4State): string[] {
  const steps = stepsForPackage(s.package);
  const out: string[] = [];
  const acc = (rows: Record<string, AccessRow>) => Object.entries(rows).filter(([, r]) => r.status !== "granted" && r.status !== "na").map(([k]) => `Give NewLight access: ${k}`);
  if (steps.includes(1)) out.push(...acc(s.access1));
  if (steps.includes(2)) { out.push(...acc(s.access2)); if (!s.ad_budget) out.push("Confirm the monthly ad budget"); if (!s.approved_offers) out.push("Get offers and claims approved by compliance"); }
  if (!s.compliance_email) out.push("Name a compliance contact");
  if (!s.archiving_vendor) out.push(s.firm_type === "recruiter" ? "Confirm where emails, texts and candidate records are kept" : "Confirm how emails, texts and social posts are archived (5-year rule)");
  if (s.firm_type === "hybrid" && !s.broker_dealer) out.push("Name the broker-dealer that approves marketing");
  if (s.firm_type === "insurance" && !s.fmo_upline) out.push("Name the FMO / IMO upline");
  if (s.firm_type === "recruiter" && !s.registration) out.push("Confirm agency licenses or registrations by state (where required)");
  if (s.firm_type === "recruiter") out.push(...recruiterWaiting(s.recruiter || emptyRecruiterSetup()));
  if (steps.includes(3)) {
    if (!s.team.length) out.push("Add your team");
    if (!s.a2p_owner) out.push("Register business texting (carrier A2P 10DLC)");
    if (!s.email_domain) out.push("Set up your email sending domain");
    const dnc = s.dnc_choice || "";
    if (!dnc) out.push("Choose how the National Do Not Call registry is handled");
    else if (dnc === "will_register") out.push("Sign up for the National Do Not Call registry (telemarketers.donotcall.gov), then upload the area-code lists in Contact Rules");
    else if (dnc === "registered" && !s.dnc_checked_on) out.push("Upload the Do Not Call registry area-code lists in Contact Rules");
    else if (dnc === "not_now") out.push("Decide on the Do Not Call registry: calls to personal numbers stay blocked until then");
    if (s.current_crm && s.current_crm !== "None" && !s.crm_import) out.push(s.firm_type === "recruiter" ? `Export your candidates and clients from ${s.current_crm}` : `Export your clients from ${s.current_crm}`);
  }
  return out;
}

/** Unlicensed people shouldn't be paid commission on securities or insurance sales. */
export const payWarning = (r: TeamRow) => r.role.includes("unlicensed") && r.pay_type.startsWith("Commission")
  ? "Unlicensed staff generally can't be paid commission on securities or insurance sales. Use flat or hourly pay, or have compliance confirm." : "";

const NICHE: Record<string, FirmTypeKey> = { recruit: "recruiter", staffing: "recruiter", "search firm": "recruiter", ria: "ria", "registered investment": "ria", hybrid: "hybrid", insurance: "insurance", advisor: "advisor", wealth: "ria", "financial advisor": "advisor", broker: "advisor" };
export function firmTypeFromNiche(niche?: string | null): FirmTypeKey | "" {
  const n = (niche || "").toLowerCase();
  const hit = Object.keys(NICHE).find((k) => n.includes(k));
  return hit ? NICHE[hit] : "";
}

/** Fills Activation Meeting (4) from Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3) (lead + deal) and the client record, without overwriting anything already typed. */
export function prefillFirm4(s: Firm4State, src: { client?: any; lead?: any; deal?: any }): Firm4State {
  // null (no row found) as well as undefined falls back to {}: a firm with no lead or deal (set up by hand) still fills in.
  const c = src.client || {}, l = src.lead || {}, d = src.deal || {};
  const pick = (cur: string, ...v: any[]) => cur || (v.find((x) => x != null && String(x).trim() !== "") ?? "").toString();
  const next = { ...s };
  next.business_name = pick(s.business_name, c.business_name, l.business_name);
  next.legal_name = pick(s.legal_name, c.legal_business_name);
  next.owner_name = pick(s.owner_name, c.owner_name, l.owner_name);
  next.owner_email = pick(s.owner_email, c.owner_email, l.email);
  next.owner_phone = pick(s.owner_phone, c.owner_phone, l.owner_direct_phone, l.phone);
  next.website = pick(s.website, c.website_url, l.website);
  next.city = pick(s.city, l.city);
  next.state = pick(s.state, l.state);
  next.crd = pick(s.crd, l.crd);
  next.firm_type = (s.firm_type || c.firm_type || firmTypeFromNiche(l.niche)) as Firm4State["firm_type"];
  const pkg = s.package || c.service_package || d.package || "";
  next.package = (PACKAGES.some((p) => p.k === pkg) ? pkg : "") as Firm4State["package"];
  next.is_demo = s.is_demo || !!c.is_demo;
  if (d.client_is_finra_member && !s.registration) next.registration = "Broker-dealer affiliated (FINRA member)";
  return next;
}

// Dec 28 2026 (scan): a firm's calendar took NewLight's default zone (Pacific) — a Boston firm's 9–5 opened 12–8 PM
// Eastern. Activation now picks the zone from the firm's state (code or full name); a zone someone set on purpose
// (anything but the Pacific default) is kept.
const STATE_NAMES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};
export function firmTimezone(state: string | null | undefined, current: string | null | undefined): string {
  if (current && current !== "America/Los_Angeles") return current;
  const raw = (state || "").trim();
  if (!raw) return current || "America/Los_Angeles";
  const code = raw.length === 2 ? raw.toUpperCase() : STATE_NAMES[raw.toLowerCase()] || "";
  return code ? tzForState(code) : current || "America/Los_Angeles";
}
