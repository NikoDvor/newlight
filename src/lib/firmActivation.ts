// Firm Form 4 (activation meeting, Dec 14 2026): state, package-trimmed stages, prefill from Forms 1–3,
// and the "waiting on client" list. Pure; tested in src/test/firmActivation.test.ts.
import { DEFAULT_TEMPLATES, TEMPLATE_KINDS, type TemplateKind } from "@/lib/firmWorkspace";
import { formTemplate, type FormField, type FormKind } from "@/lib/firmForms";
import { PACKAGES, type FirmTypeKey, type PackageKey } from "@/lib/subAccountPlan";

export type AccessStatus = "" | "requested" | "granted" | "na";
export interface AccessRow { status: AccessStatus; by: string; date: string; note: string }
export interface TeamRow { name: string; email: string; role: string; license: string; states: string; pay_type: string; pay_amount: string; notes: string }

export const STEP1_ACCESS = ["Google Search Console", "Google Analytics (GA4)", "Google Business Profile", "LinkedIn company page", "Facebook / Instagram", "Domain registrar", "Website hosting / builder"];
export const STEP2_ACCESS = ["Google Ads", "Meta Business (ads)", "LinkedIn Campaign Manager", "Call tracking"];
export const ROLES = ["Lead advisor / agent", "Associate advisor / agent", "Sales rep (licensed)", "Booker / assistant (unlicensed)", "Operations / admin", "Compliance"];
export const PAY_TYPES = ["Commission % or split", "Flat per booked meeting", "Hourly", "Salary", "Not tracked in the app"];

export interface Firm4State {
  // 1 · Confirm
  business_name: string; legal_name: string; owner_name: string; owner_email: string; owner_phone: string; website: string;
  city: string; state: string; crd: string; firm_type: FirmTypeKey | ""; package: PackageKey | ""; is_demo: boolean;
  // 2 · Business & compliance
  registration: string; broker_dealer: string; license_states: string; aum_or_premium: string; clients_count: string;
  compliance_name: string; compliance_email: string; approval_process: string; approval_days: string; archiving_vendor: string;
  adv_link: string; crs_link: string; disclosures: string; brand_colors: string; logo_url: string;
  // 3 · Get Found
  access1: Record<string, AccessRow>; target_cities: string; audiences: string; review_sites: string;
  // 4 · Ads
  access2: Record<string, AccessRow>; ad_budget: string; ad_payer: string; approved_offers: string; landing_domain: string; lead_routing: string;
  // 5 · Team & pay
  team: TeamRow[]; payout_approver: string;
  // 6 · Templates & forms
  templates: Record<TemplateKind, string[]>; forms: Record<FormKind, { title: string; intro: string; fields: FormField[] }>;
  // 7 · Phone, texting & email
  business_phone: string; text_number: string; a2p_owner: string; text_use: string; quiet_hours: string; email_domain: string;
  current_crm: string; crm_import: string; consent_source: string; dnc_list: string;
  notes: string;
}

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
    approval_process: "", approval_days: "", archiving_vendor: "", adv_link: "", crs_link: "", disclosures: "", brand_colors: "", logo_url: "",
    access1: access(STEP1_ACCESS), target_cities: "", audiences: "", review_sites: "",
    access2: access(STEP2_ACCESS), ad_budget: "", ad_payer: "", approved_offers: "", landing_domain: "", lead_routing: "",
    team: [], payout_approver: "",
    templates: templatesFor("ria"), forms: formsFor("ria"),
    business_phone: "", text_number: "", a2p_owner: "", text_use: "", quiet_hours: "9 PM – 8 AM their time", email_domain: "",
    current_crm: "", crm_import: "", consent_source: "", dnc_list: "", notes: "",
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
  if (steps.includes(3)) {
    if (!s.team.length) out.push("Add your team");
    if (!s.a2p_owner) out.push("Register business texting (carrier A2P 10DLC)");
    if (!s.email_domain) out.push("Set up your email sending domain");
    if (s.current_crm && s.current_crm !== "None" && !s.crm_import) out.push(`Export your clients from ${s.current_crm}`);
  }
  return out;
}

/** Unlicensed people shouldn't be paid commission on securities or insurance sales. */
export const payWarning = (r: TeamRow) => r.role.includes("unlicensed") && r.pay_type.startsWith("Commission")
  ? "Unlicensed staff generally can't be paid commission on securities or insurance sales. Use flat or hourly pay, or have compliance confirm." : "";

const NICHE: Record<string, FirmTypeKey> = { ria: "ria", "registered investment": "ria", hybrid: "hybrid", insurance: "insurance", advisor: "advisor", wealth: "ria", "financial advisor": "advisor", broker: "advisor" };
export function firmTypeFromNiche(niche?: string | null): FirmTypeKey | "" {
  const n = (niche || "").toLowerCase();
  const hit = Object.keys(NICHE).find((k) => n.includes(k));
  return hit ? NICHE[hit] : "";
}

/** Fills Form 4 from Forms 1–3 (lead + deal) and the client record, without overwriting anything already typed. */
export function prefillFirm4(s: Firm4State, src: { client?: any; lead?: any; deal?: any }): Firm4State {
  const { client: c = {}, lead: l = {}, deal: d = {} } = src;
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
