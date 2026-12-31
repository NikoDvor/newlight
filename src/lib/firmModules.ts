// Firm account modules (Dec 15 2026): the sidebar a firm sees, grouped into dropdowns, trimmed by package
// (steps from Activation Meeting (4)) and by position (what each job needs). Admin pages are reused where they exist ("live");
// new firm-only modules show their plan until built ("soon"). Pure; tested in src/test/firmModules.test.ts.
import {
  Phone, ListChecks, CalendarDays, Target, Sun, Download, Database,
  Archive, BarChart3, Building2, Calendar, ClipboardCheck, ClipboardList, FileCheck2,
  Film, Gift, Globe, GraduationCap, HeartPulse, LayoutDashboard, Library, LineChart, MapPin, Megaphone,
  MessageSquare, Palette, PhoneOff, Rocket, Search, Settings, Share2, ShieldCheck, Sparkles, Star, TrendingUp,
  Upload, Users, Wallet, GitBranch, LayoutTemplate, Briefcase, Linkedin,
} from "lucide-react";
import { firmWords } from "@/lib/firmWorkspace";
import { ROLES_BY_TYPE } from "@/lib/firmActivation";
import { REP_WORDS } from "@/lib/firmWorkspace";
import type { FirmTypeKey } from "@/lib/subAccountPlan";

/** "all" = every package; numbers = any of these steps; "enterprise" = steps 1, 2 and 3 together. */
export type StepRule = "all" | number[] | "enterprise";
export type ModuleKey =
  | "insights" | "statistics"
  | "approvals" | "library" | "disclosures" | "contact-rules" | "reviews-policy" | "exam-export"
  | "growth" | "website" | "seo" | "ai-visibility" | "gbp" | "linkedin" | "social"
  | "ads" | "funnels" | "landing-pages" | "market-research" | "results"
  | "prospects" | "lead-org" | "text-linkedin" | "meeting-vault" | "forms"
  | "households" | "accounts" | "health" | "referrals" | "crm-import" | "vault"
  | "positions" | "salesmen" | "performance" | "calendars" | "recordings" | "training"
  | "branding" | "settings"
  | "my-today" | "my-leads" | "my-lead-org" | "my-dialer" | "my-calendar" | "my-stats" | "my-get-leads"
  | "lead-sourcing";

export interface FirmModule {
  key: ModuleKey;
  path: string;            // under /firm ("" = dashboard)
  title: string;
  description: string;
  icon: any;
  steps: StepRule;
  live: boolean;           // true = an admin page runs it today
  plan?: string[];         // what a "soon" module will do
  salesOnly?: boolean;
  section?: "Get found" | "Fill the calendar"; // Outreach is split like the admin's     // a salesperson's own work: never shown to managers' "everything" access
}
export interface FirmGroup { label: string; ungrouped?: boolean; steps: StepRule; modules: FirmModule[] }

export const stepsAllow = (rule: StepRule, steps: number[]) =>
  rule === "all" ? true : rule === "enterprise" ? [1, 2, 3].every((s) => steps.includes(s)) : rule.some((s) => steps.includes(s));

/** The full sidebar for a firm type, before package or position trimming. */
/** NewLight's own account (agency): exactly the admin's sidebar, so the advisor-only additions drop out. */
const AGENCY_DROP = new Set<ModuleKey>(["lead-sourcing", "forms", "accounts", "health", "referrals", "crm-import", "training"]);
const AGENCY_TITLES: Partial<Record<ModuleKey, [string, string]>> = {
  prospects: ["Deals", "Every deal from first call to client won, by salesman."],
  households: ["Clients", "Every client: contacts, services, meetings, documents and history."],
  vault: ["Documents", "Signed agreements and client files."],
};
/** Recruiting agencies (Dec 22 2026): same modules, recruiting words. Candidates and hiring firms share the people
 *  pages; placements use the holdings pages; compliance is hiring-ad, contact and (for advisor placements) FINRA rules. */
const RECRUITER_TITLES: Partial<Record<ModuleKey, [string, string, string[]?]>> = {
  prospects: ["Prospects", "Every hiring firm from first call to signed fee agreement, by salesman."],
  "lead-sourcing": ["Lead Sourcing", "Load hiring companies from your list or a bought list, and hand leads to salespeople."],
  forms: ["Forms & Booking", "Booking, job intake and client onboarding forms, tied to your calendars.", ["Booking form for hiring managers and candidates", "Job intake form before the intake call", "Client onboarding: fee terms, billing contact, guarantee"]],
  households: ["Candidates & Hiring Firms", "Every candidate and hiring firm: people, placements, interviews, documents and contact history."],
  accounts: ["Placements", "Every placement: candidate, hiring firm, role, fee, start date and guarantee end.", ["Placements by hiring firm, fee and start date", "Guarantee-end alerts", "Imported from your ATS, not typed twice"]],
  health: ["Check-ins & Guarantees", "Start-day and 30/60/90-day check-ins, guarantees ending and quiet candidates.", ["30/60/90-day check-ins after each start", "Guarantee periods ending", "Each alert assigned to a person with a due date"]],
  referrals: ["Referrals", "Referral asks after a placement, from candidates and hiring managers.", ["Ask after each successful start", "Who referred whom, and what it led to", "Referral bonuses tracked"]],
  vault: ["Documents", "Resumes, fee agreements, offer letters and consent forms, kept with a retention date."],
  "crm-import": ["Bring your ATS", "Import from Bullhorn, Loxo, Recruit CRM, JobAdder or any CSV; sync later.", ["CSV import with column matching", "Bullhorn and other ATS exports", "Your ATS stays the record; no double entry"]],
  salesmen: ["Salesmen", "One file per salesman: territory, numbers, recordings and training."],
  approvals: ["Approval Queue", "Every ad, job post, page and message waits here for review before it goes out.", ["Submit: NewLight, marketing and salesmen send drafts in; nothing publishes or sends without approval", "Review: approve, request changes or reject, with notes", "Job posts checked for pay ranges and fair-hiring wording", "Every decision kept: draft, approver, date"]],
  disclosures: ["Disclosures", "Agency license numbers, EEO statements and pay-range notes, added automatically.", ["Agency license or registration by state", "EEO statement and pay-range rules for job posts", "Added to every approved piece automatically"]],
  "contact-rules": ["Contact Rules", "Do-not-call, opt-outs, calling hours and texting registration in one place.", ["Do-not-call and opt-out lists, honored on every channel at once", "Calling hours by time zone", "Consent source on every candidate", "Texting registration (A2P 10DLC) status"]],
  "exam-export": ["Audit Export", "Communications log and audit trail, ready for an audit or a client's request.", ["Every approved item with its approval record", "Texts, emails and call logs by date range", "One download for an audit"]],
  linkedin: ["LinkedIn", "Company page and recruiters' profiles, kept active.", ["Company page and each recruiter's profile", "Job and content calendar (approved first)", "Followers, views and conversations started"]],
};
export function firmGroups(firmType: FirmTypeKey): FirmGroup[] {
  const groups = firmGroupsFor(firmType);
  if (firmType === "recruiter") {
    return groups.map((g) => ({
      ...g, label: g.label === "Candidates" ? "Recruiting" : g.label,
      modules: g.modules.map((x) => { const t = RECRUITER_TITLES[x.key]; return t ? { ...x, title: t[0], description: t[1], ...(t[2] ? { plan: t[2] } : {}) } : x; }),
    }));
  }
  if (firmType !== "agency") return groups;
  return groups.filter((g) => g.label !== "Compliance").map((g) => ({
    ...g,
    modules: g.modules.filter((x) => !AGENCY_DROP.has(x.key)).map((x) => AGENCY_TITLES[x.key] ? { ...x, title: AGENCY_TITLES[x.key]![0], description: AGENCY_TITLES[x.key]![1] } : x),
  }));
}
function firmGroupsFor(firmType: FirmTypeKey): FirmGroup[] {
  const w = firmWords(firmType);
  const ins = firmType === "insurance";
  const bd = firmType === "advisor" || firmType === "hybrid";
  const holdings = ins ? "Policies & Renewals" : firmType === "hybrid" ? "Accounts & Policies" : "Accounts";
  const m = (key: ModuleKey, path: string, title: string, description: string, icon: any, steps: StepRule, live: boolean, plan?: string[]): FirmModule =>
    ({ key, path, title, description, icon, steps, live, plan });
  // Same groups, order and look as NewLight's admin sidebar (src/components/AdminSidebar.tsx); firm wording,
  // firm-only modules added (My Work, Compliance), NewLight-only ones removed (Billing, Contractors, Commissions…).
  return [
    { label: "Dashboard", ungrouped: true, steps: "all", modules: [
      // Dec 18 2026 (Niko): AI Growth Advisor (was Growth Systems) sits at the top; Step 3-only accounts don't get it.
      m("growth", "growth", "AI Growth Advisor", "Your services, the work in progress, what's waiting on you and your results.", Rocket, [1, 2], true),
      m("insights", "", "AI Insights", "Your day: what's moving, what's late and who's on it.", LayoutDashboard, "all", true),
      m("statistics", "statistics", "Statistics", "Every number for any day, week, month, quarter or year, compared and trended.", BarChart3, "all", true),
    ] },
    // A salesperson's own work: NewLight's salesman pages, run on the firm's copies and their own leads.
    { label: "My Work", steps: [3], modules: [
      // Dec 31 2026 (Niko: sidebar reorg): the day's tools first — today, call, my leads, my calendar — then follow-ups, more leads, my numbers.
      { ...m("my-today", "my", "Dashboard", "Your day: callbacks due, meetings today and your numbers.", Sun, [3], true), salesOnly: true },
      { ...m("my-dialer", "my/dialer", "Dialer", "Your call list, with calling hours and do-not-call checked.", Phone, [3], true), salesOnly: true },
      { ...m("my-leads", "my/leads", "My Leads", "Every lead you own, by stage.", ListChecks, [3], true), salesOnly: true },
      { ...m("my-calendar", "my/calendar", "My Calendar", "Your meetings; log how each one went.", CalendarDays, [3], true), salesOnly: true },
      { ...m("my-lead-org", "my/lead-organization", "My Lead Organization", "Your own pipeline, meetings and follow-ups in one place.", Globe, [3], true), salesOnly: true },
      { ...m("my-get-leads", "my/get-leads", "Get Leads", "Claim leads from your firm's pool into your list.", Download, [3], true), salesOnly: true },
      { ...m("my-stats", "my/my-stats", "My Stats", "Your dials, conversations, meetings and closes for any period.", Target, [3], true), salesOnly: true },
    ] },
    { label: "Sales", steps: [3], modules: [
      // Dec 31 2026: pipeline, leads, forms, then meetings and recordings together, then results.
      m("prospects", "sales-pipeline", "Prospects", ins ? "Every prospect from needs analysis to policy issued, by salesman." : "Every prospect from first call to " + w.client.toLowerCase() + " won, by salesman.", Briefcase, [3], true),
      m("lead-org", "lead-organization", "Team Lead Organization", "Every lead, meeting and follow-up by salesman, who owns it, plus territories and imports.", Globe, [3], true),
      m("lead-sourcing", "sales/lead-sourcing", "Lead Sourcing", "Load the lead pool from public registries or your list, and hand leads to salespeople.", Database, [3], true),
      m("forms", "sales/forms", "Forms & Booking", "Booking, discovery and onboarding forms, tied to your calendars.", ClipboardList, [3], true, [
        "Booking form with qualifying questions",
        ins ? "Needs analysis before the quote call" : "Discovery questionnaire sent before discovery",
        "Onboarding form: trusted contact, beneficiaries",
      ]),
      m("meeting-vault", "meeting-vault", "Meeting Vault", "Every sales meeting ever, cancelled and no-shows too. Search, filter, export.", ShieldCheck, [3], true),
      m("recordings", "recordings", "Recordings", "Recorded meetings with consent, for coaching and records.", Film, [3], true),
      m("performance", "salesmen-performance", "Salesmen Performance", "Dials, meetings, closes and training for any period.", TrendingUp, [3], true),
    ] },
    { label: w.clients, steps: [3], modules: [
      m("households", "clients/households", w.clients, `Every ${w.client.toLowerCase()}'s file: people, ${holdings.toLowerCase()}, meetings, documents and contact history.`, Users, [3], true),
      m("accounts", "clients/holdings", holdings, ins ? "Every policy: carrier, premium, renewal and lapse dates, underwriting status." : `Every account${firmType === "hybrid" ? " and policy" : ""}, its value and who manages it.`, Wallet, [3], true, [
        ins ? "Policies by carrier, premium and renewal date" : "Accounts by custodian and value (" + w.value + ")",
        ins ? "Lapse and renewal alerts" : "Fee and billing basis",
        "Imported from your CRM, not typed twice",
      ]),
      m("health", "clients/health", "Health & Reviews", "Reviews due, quiet " + w.clients.toLowerCase() + ", birthdays and life events.", HeartPulse, [3], true, [
        "Annual review due and 90-day quiet alerts",
        ins ? "Renewals, lapses and beneficiary checks" : "RMD at 73, birthdays, beneficiary checks",
        "Each alert assigned to a person with a due date",
      ]),
      m("referrals", "clients/referrals", "Referrals", "Referral asks after a win, and the CPAs and attorneys who send you people.", Gift, "enterprise", true, [
        "Ask 90 days after a " + w.client.toLowerCase() + " is won",
        "Referral partners (CPAs, attorneys) and what they sent",
        ins ? "Referral pay as a fixed fee only (NAIC 880)" : "Promoter rules checked before any referral pay",
      ]),
      m("vault", "clients/documents", "Documents", `Signed agreements, statements and forms for each ${w.client.toLowerCase()}, kept with a retention date.`, FileCheck2, [3], true),
      m("crm-import", "clients/crm", "Bring your CRM", "Import from Redtail, Wealthbox, Salesforce or AgencyBloc; sync later.", Upload, [3], true, [
        "CSV import with column matching",
        "Redtail native sync; Wealthbox, Salesforce, AgencyBloc on a schedule",
        "Your CRM stays the record; no double entry",
      ]),
    ] },
    { label: "Team", steps: "all", modules: [
      m("positions", "positions", "Team & Access", "Positions, access and invites for everyone at your firm.", Building2, "all", true),
      m("salesmen", "salesmen", "Salesmen", "One file per salesman: licenses, states, numbers, recordings and training.", Users, [3], true),
      m("training", "training", "Training", "Your process, scripts and rules, plus calls with an AI practice prospect.", GraduationCap, [3], true, [
        "How the firm works and how prospects are handled",
        "Approved scripts and objection replies, practiced",
        "Compliance rules every salesman signs off on",
      ]),
      m("calendars", "staff-calendars", "Calendars", "Every meeting, and each person's calendar and booking link.", Calendar, [3], true),
    ] },
    { label: "Outreach", steps: [1, 2], modules: [
      { ...m("seo", "outreach/seo", "SEO", "Rankings, local listings and search traffic.", Search, [1], true), section: "Get found" },
      { ...m("ai-visibility", "outreach/ai-visibility", "AI Visibility", "How often ChatGPT, Gemini and Perplexity name your firm.", Sparkles, [1], true), section: "Get found" },
      { ...m("website", "outreach/website", "Website", "Pages, speed and conversion for your firm's site.", Globe, [1], true), section: "Get found" },
      { ...m("social", "outreach/social-media", "Social Media", "Stay in front of your community.", Share2, [1], true), section: "Get found" },
      { ...m("gbp", "get-found/google-business", "Google Business Profile", "Your listing, posts, photos and reviews on Google.", MapPin, [1], true, [
        "Listing details and hours per office",
        "Posts and photos (approved first)",
        "Review count and rating over time, replies drafted for approval",
      ]), section: "Get found" },
      { ...m("linkedin", "get-found/linkedin", "LinkedIn", "Company page and advisors' profiles, kept active.", Linkedin, [1], true, [
        "Company page and each advisor's profile",
        "Posting calendar (approved first)",
        "Followers, views and conversations started",
      ]), section: "Get found" },
      { ...m("ads", "outreach/ads", "Ads", "Ad spend turned into booked meetings.", Megaphone, [2], true), section: "Fill the calendar" },
      { ...m("funnels", "outreach/funnels", "Funnels", "Every click has a next step, and every step is measured.", GitBranch, [2], true), section: "Fill the calendar" },
      { ...m("landing-pages", "outreach/landing-pages", "Landing Pages", "One page, one offer, one button.", LayoutTemplate, [2], true), section: "Fill the calendar" },
      { ...m("market-research", "outreach/market-research", "Market Research", "Who to target, where, and what they search for.", LineChart, [2], true), section: "Fill the calendar" },
      { ...m("results", "get-found/results", "Results", "Cost per booked meeting, by channel and source.", TrendingUp, [1, 2], true, [
        "Cost per lead and per booked meeting, by channel",
        "Which source turns into " + w.clients.toLowerCase(),
        "Month over month, against the plan",
      ]), section: "Fill the calendar" },
    ] },
    { label: "Compliance", steps: "all", modules: [
      m("approvals", "compliance/approvals", "Approval Queue", `Every ad, page, post and message waits here for compliance${bd ? " and the broker-dealer" : ""} before it goes out.`, ClipboardCheck, "all", true, [
        "Submit: NewLight, marketing and salesmen send drafts in; nothing publishes or sends without approval",
        "Review: approve, request changes or reject, with notes",
        bd ? "Two steps: firm compliance, then the broker-dealer (FINRA 2210)" : "One step: the firm's compliance officer (SEC Marketing Rule)",
        "Every decision kept: draft, approver, date",
      ]),
      m("library", "compliance/library", "Pre-approved Library", "Approved replies, scripts, ads and pages your team can use right away.", Library, "all", true, [
        "Approved text and email templates, scripts and objection replies",
        "Approved ads, landing pages and posts, ready to reuse",
        "Expiry dates so old approvals get re-reviewed",
      ]),
      m("disclosures", "compliance/disclosures", "Disclosures", ins ? "License numbers, carrier and state disclosures, added automatically." : "Form ADV / CRS links and disclaimers, added automatically.", FileCheck2, "all", true, [
        ins ? "License numbers by state, carrier appointments" : "Form ADV Part 2 and Form CRS links, kept current",
        "Standard disclaimers by content type (ads, pages, emails, social)",
        "Added to every approved piece automatically",
      ]),
      m("contact-rules", "compliance/contact-rules", "Contact Rules", "Do-not-call, opt-outs, calling hours, licensed states and texting registration in one place.", PhoneOff, "all", true, [
        "Do-not-call and opt-out lists, honored on every channel at once",
        "Calling hours by time zone; licensed states per salesman",
        ins ? "No cold contact for Medicare" : "Consent source on every imported contact",
        "Texting registration (A2P 10DLC) status",
      ]),
      m("reviews-policy", "compliance/reviews", "Reviews & Testimonials", "Your review policy and the disclosures that go with displayed reviews.", Star, [1, 2], true, [
        "Which review sites compliance allows",
        "Required disclosures next to displayed reviews",
        "No scripted or paid reviews without a compliant setup",
      ]),
      m("exam-export", "compliance/exam-export", "Exam Export", "Communications log and audit trail, ready for an exam.", Archive, "all", true, [
        "Every approved item with its approval record",
        "Texts, emails and call logs by date range",
        "One download for an exam or audit",
      ]),
    ] },
    { label: "System", steps: "all", modules: [
      m("branding", "branding", "Branding", "Your firm's logo, colors and app name.", Palette, "all", true),
      m("settings", "settings", "Settings", "Account and firm settings.", Settings, "all", true),
    ] },
  ];
}

// ── Positions: what each job can open. Matched on the position name, so Activation Meeting (4)'s titles work as-is. ──
export const ALL_ACCESS = "all" as const;
export type Access = ModuleKey[] | typeof ALL_ACCESS;
const COMPLIANCE: ModuleKey[] = ["approvals", "library", "disclosures", "contact-rules", "reviews-policy", "exam-export"];
const MY_WORK: ModuleKey[] = ["my-today", "my-leads", "my-get-leads", "my-dialer", "my-calendar", "my-lead-org", "my-stats"];
const MARKETING: ModuleKey[] = ["growth", "website", "seo", "ai-visibility", "gbp", "linkedin", "social", "ads", "funnels", "landing-pages", "market-research", "results"];
const CLIENT_SIDE: ModuleKey[] = ["households", "accounts", "health", "referrals", "crm-import", "vault"];
const RULES: { test: RegExp; access: Access; why: string }[] = [
  { test: /owner|lead \/ senior/i, access: ALL_ACCESS, why: "Runs the firm: sees everything." },
  { test: /compliance|cco|supervising/i, access: ["insights", "statistics", ...COMPLIANCE, "meeting-vault", "recordings", "text-linkedin", "households", "positions"], why: "Approves what goes out and checks the records." },
  { test: /broker \(registered rep/i, access: [...MY_WORK, "households", "accounts", "health", "meeting-vault", "recordings", "calendars", "library", "training", "forms", "contact-rules"], why: "Works their own leads and their own book of clients; uses approved scripts." },
  { test: /sales rep|writing agent|producer/i, access: [...MY_WORK, "library", "training", "forms", "households", "contact-rules"], why: "Works their own leads and meetings; uses approved scripts." },
  { test: /booker|assistant/i, access: [...MY_WORK, "library", "training", "forms", "contact-rules"], why: "Books meetings from their own lead list; no advice." },
  { test: /recruiter|sourcer|recruiting coordinator|account manager/i, access: ["insights", "calendars", "forms", "training", "library", "meeting-vault", "contact-rules", ...CLIENT_SIDE], why: "Works candidates and open roles: files, placements, check-ins." },
  { test: /associate advisor|paraplanner/i, access: ["insights", "prospects", "meeting-vault", "calendars", "recordings", "training", ...CLIENT_SIDE], why: "Prepares plans and meetings for clients." },
  { test: /marketing/i, access: ["insights", "statistics", ...MARKETING, "approvals", "library", "disclosures", "reviews-policy", "branding"], why: "Runs content and campaigns; submits for approval." },
  { test: /client service|customer service|service team|csr|csa|operations|admin|contracting|commissions/i, access: ["insights", "calendars", "forms", "training", "library", ...CLIENT_SIDE, "positions", "settings", "lead-sourcing"], why: "Keeps client files, paperwork and service moving." },
];
/** The built-in access for a position name. Unknown titles get the dashboard only. */
export function builtinAccess(position: string): { access: Access; why: string } {
  const r = RULES.find((x) => x.test.test(position));
  return r ? { access: r.access, why: r.why } : { access: ["insights"], why: "Not mapped yet: dashboard only." };
}

// ── Custom access (Dec 26 2026, Niko: firms edit access and team layouts · migration 0103) ──
// A firm's own positions (firm_positions) override the built-in ones by name; one person can get extra pages or have
// pages taken away (firm_team_members.extra_modules / removed_modules). FirmAdminLayout loads them into this store
// before the sidebar renders. Pure helpers tested in src/test/firmAccess.test.ts.
export interface CustomPosition { id?: string; name: string; based_on?: string | null; modules?: string[] | null; home?: string | null;
  nav_order?: string[] | null; own_leads_only?: boolean; manages_team?: boolean; sells?: boolean; archived?: boolean; sort?: number }
export interface PersonAccess { position: string; extra: string[]; removed: string[] }
let customStore: { positions: CustomPosition[]; hidden: string[]; hiddenRows: CustomPosition[]; person: PersonAccess | null } = { positions: [], hidden: [], hiddenRows: [], person: null };
export function setCustomAccess(positions: CustomPosition[], person: PersonAccess | null) {
  const hiddenRows = positions.filter((p) => p.archived);
  customStore = { positions: positions.filter((p) => !p.archived), hidden: hiddenRows.map((p) => p.name.trim().toLowerCase()), hiddenRows, person };
}
export const customPositions = () => customStore.positions;
export const customPerson = () => customStore.person;
export const hiddenPositions = () => customStore.hiddenRows;
const norm = (s: string) => s.trim().toLowerCase();
export function customFor(position: string | null | undefined): CustomPosition | null {
  if (!position) return null;
  return customStore.positions.find((p) => norm(p.name) === norm(position)) || null;
}

/** What a position can open, and why: the firm's own version first, then the built-in one. */
export function positionAccess(position: string): { access: Access; why: string } {
  const c = customFor(position);
  if (!c) return builtinAccess(position);
  const base = builtinAccess(c.based_on || c.name);
  if (!c.modules) return { access: base.access, why: base.why };
  return { access: c.modules as ModuleKey[], why: `${c.modules.length} pages, set by your firm.` };
}

/** Apply one person's extras and removals on top of a position's access (all-access positions can only lose pages). */
export function withPerson(access: Access, all: ModuleKey[], person: Pick<PersonAccess, "extra" | "removed"> | null): Access {
  if (!person || (!person.extra.length && !person.removed.length)) return access;
  const base = access === ALL_ACCESS ? all : access;
  const out = new Set<ModuleKey>([...base, ...(person.extra as ModuleKey[])]);
  person.removed.forEach((k) => out.delete(k as ModuleKey));
  return [...out];
}
/** The firm type's positions, owner first. */
export function firmPositions(firmType: FirmTypeKey): string[] {
  const list = ROLES_BY_TYPE[firmType] || [];
  const builtin = list.some((r) => /owner/i.test(r)) ? list : ["Owner / principal", ...list];
  // Dec 26 2026: the firm's own positions after the built-in ones; a built-in it hid drops out (the owner never does).
  const shown = builtin.filter((r) => /owner/i.test(r) || !customStore.hidden.includes(r.trim().toLowerCase()));
  const extra = [...customStore.positions].sort((a, b) => (a.sort || 0) - (b.sort || 0)).map((p) => p.name)
    .filter((n) => !shown.some((r) => r.trim().toLowerCase() === n.trim().toLowerCase()));
  return [...shown, ...extra];
}
/** The built-in positions for a firm type (owner first), ignoring the firm's own. */
export function builtinPositions(firmType: FirmTypeKey): string[] {
  const list = ROLES_BY_TYPE[firmType] || [];
  return list.some((r) => /owner/i.test(r)) ? list : ["Owner / principal", ...list];
}

/** The sidebar a firm sees: its package, then (optionally) one position's access. Empty groups drop out. */
export function firmNav(firmType: FirmTypeKey, steps: number[], position?: string | null, sells = false): FirmGroup[] {
  const pos = position ? positionAccess(position).access : ALL_ACCESS;
  const person = position && customStore.person && norm(customStore.person.position) === norm(position) ? customStore.person : null;
  const access = person ? withPerson(pos, firmGroups(firmType).flatMap((g) => g.modules.map((m) => m.key)), person) : pos;
  sells = sells || !!customFor(position)?.sells;
  // Dec 22 2026: "Works their own leads" adds the salesperson tools (My Work) to any position.
  // Dec 30 2026 (Niko): an owner/manager who also works leads has no My Work → Dashboard: AI Insights is their home and
  // carries the parts that aren't already there (FirmOwnerWork). Salespeople keep their Dashboard.
  const ownerSells = sells && !(position && isSalesperson(position));
  const can = (x: FirmModule) => !(ownerSells && x.key === "my-today") && ((sells && x.salesOnly) || (access === ALL_ACCESS ? !x.salesOnly : access.includes(x.key)));
  const groups = firmGroups(firmType)
    .filter((g) => stepsAllow(g.steps, steps))
    .map((g) => ({ ...g, modules: g.modules.filter((x) => stepsAllow(x.steps, steps) && can(x)) }))
    .filter((g) => g.modules.length);
  const shaped = position && isSalesperson(position) ? salesSidebar(groups) : position && isCompliancePosition(position) && !customFor(position)?.modules ? complianceSidebar(groups) : groups;
  return pinFirst(shaped, customFor(position)?.nav_order || []);
}

/** Team layouts: a position's pinned pages go first, in its order, under "Pinned". */
export function pinFirst(groups: FirmGroup[], order: string[]): FirmGroup[] {
  if (!order.length) return groups;
  const all = groups.flatMap((g) => g.modules);
  const pinned = order.map((k) => all.find((m) => m.key === k)).filter(Boolean) as FirmModule[];
  if (!pinned.length) return groups;
  const keys = new Set(pinned.map((m) => m.key));
  const rest = groups.map((g) => ({ ...g, modules: g.modules.filter((m) => !keys.has(m.key)) })).filter((g) => g.modules.length);
  return [{ label: "Pinned", steps: "all" as StepRule, modules: pinned }, ...rest];
}

// Dec 26 2026 (Niko): a salesperson's sidebar — Dashboard and Dialer always visible on top (Dec 31: Lead Organization became a dropdown), then
// dropdowns of related pages. A dropdown never holds a single page: a lone page joins the dropdown before it.
const CLIENT_KEYS = new Set<string>(["households", "accounts", "health", "referrals", "meeting-vault", "recordings", "calendars", "prospects"]);
const SALES_TOP_KEYS: ModuleKey[] = ["my-today", "my-dialer"];
export function salesSidebar(groups: FirmGroup[]): FirmGroup[] {
  const all = groups.flatMap((g) => g.modules);
  const top = SALES_TOP_KEYS.map((k) => all.find((m) => m.key === k)).filter(Boolean) as FirmModule[];
  // Dec 31 2026 (Niko): a salesperson's Lead Organization is a dropdown like the manager's module: their pipeline,
  // follow-ups and meetings (tabs of the same page, their own leads only), then their lead lists.
  const lo = all.find((m) => m.key === "my-lead-org");
  const loItems: FirmModule[] = lo ? [
    { ...lo, title: "Pipeline & Overview", description: "Your leads by stage, today's game plan and accounts at risk." },
    { ...lo, path: "my/lead-organization?tab=followups", title: "Follow-ups", description: "Callbacks, outcomes to log, no-shows to rebook and replies waiting." },
    { ...lo, path: "my/lead-organization?tab=meetings", title: "My Meetings", description: "Every meeting you have booked, in order, with a countdown." },
  ] : [];
  const rest = all.filter((m) => !SALES_TOP_KEYS.includes(m.key) && m.key !== "my-lead-org");
  const has = (keys: string[]) => (m: FirmModule) => keys.includes(m.key);
  const LEADS = ["my-leads", "my-get-leads"], MEET = ["my-calendar", ...CLIENT_KEYS], CLOSE = ["forms", "my-stats"];
  const drops: FirmGroup[] = [
    { label: "Lead Organization", steps: "all" as StepRule, modules: [...loItems, ...rest.filter(has(LEADS))] },
    { label: "Meetings & Clients", steps: "all" as StepRule, modules: rest.filter(has(MEET)) },
    { label: "Closing & Results", steps: "all" as StepRule, modules: rest.filter(has(CLOSE)) },
    { label: "Training & Rules", steps: "all" as StepRule, modules: rest.filter((m) => ![...LEADS, ...MEET, ...CLOSE].includes(m.key)) },
  ].filter((g) => g.modules.length);
  const merged: FirmGroup[] = [];
  for (const g of drops) {
    if (g.modules.length === 1 && merged.length) merged[merged.length - 1].modules.push(...g.modules);
    else merged.push({ ...g, modules: [...g.modules] });
  }
  if (merged.length > 1 && merged[0].modules.length === 1) { merged[1].modules.unshift(...merged[0].modules); merged.shift(); }
  return [...(top.length ? [{ label: "Dashboard", ungrouped: true, steps: "all" as StepRule, modules: top }] : []), ...merged];
}

// Dec 26 2026 (Niko): what a built-in position is called on screen. The firm's own positions keep their own names.
const COMPLIANCE_NAME: Record<FirmTypeKey, string> = { ria: "Compliance (CCO)", advisor: "Compliance principal", hybrid: "Compliance (CCO)", insurance: "Compliance", recruiter: "Compliance / HR", agency: "Compliance" };
export const isOwnerPosition = (p: string | null | undefined) => !!p && /owner/i.test(p);
export const isCompliancePosition = (p: string | null | undefined) => !!p && /compliance|cco|supervising/i.test(p) && !customFor(p)?.sells;
export function positionName(position: string | null | undefined, firmType: FirmTypeKey | string | null | undefined): string {
  if (!position) return "";
  if (customFor(position)) return position;
  const t = ((firmType as FirmTypeKey) in COMPLIANCE_NAME ? firmType : "ria") as FirmTypeKey;
  if (isOwnerPosition(position)) return "Owner";
  if (isCompliancePosition(position)) return COMPLIANCE_NAME[t];
  if (/sales rep|writing agent|producer|broker \(registered|business development/i.test(position)) return REP_WORDS[t].one;
  return position;
}

// Dec 26 2026 (Niko): compliance people get one flat list, no dropdowns, in the order they work: approve, check the
// records, keep the rules. Home is the Approval Queue.
const COMPLIANCE_ORDER: ModuleKey[] = ["approvals", "exam-export", "contact-rules", "library", "disclosures", "reviews-policy", "text-linkedin", "meeting-vault", "recordings", "households", "statistics", "positions"];
export function complianceSidebar(groups: FirmGroup[]): FirmGroup[] {
  const all = groups.flatMap((g) => g.modules);
  const ordered = [...COMPLIANCE_ORDER.map((k) => all.find((m) => m.key === k)).filter(Boolean) as FirmModule[], ...all.filter((m) => !COMPLIANCE_ORDER.includes(m.key) && m.key !== "insights")];
  return ordered.length ? [{ label: "Compliance", ungrouped: true, steps: "all" as StepRule, modules: ordered }] : [];
}

/** Positions that work their own leads (My Work) instead of managing the firm's. */
export const isSalesperson = (position: string | null | undefined) => !!position && (/(sales rep|writing agent|producer|booker|assistant)/i.test(position) || !!customFor(position)?.own_leads_only);

/** Detail pages that open with a module. */
const DETAIL: Record<string, ModuleKey> = { pipeline: "insights", deals: "prospects", meetings: "meeting-vault", "lead-organization": "lead-org", "staff-calendars": "calendars", salesmen: "salesmen", statistics: "statistics", "won-clients": "households", growth: "growth" };
/** Firm pages with a sub-page (e.g. one household's file) open with their module. */
const DETAIL_PREFIX: [string, ModuleKey][] = [["clients/households/", "households"]];
/** The module a /firm path belongs to, if any. */
export function moduleForPath(path: string, firmType: FirmTypeKey): FirmModule | null {
  const rest = path.replace(/^\/(firm|admin)\/?/, "").split(/[?#]/)[0].replace(/\/$/, "");
  const all = firmGroups(firmType).flatMap((g) => g.modules);
  const exact = all.find((x) => x.path === rest);
  if (exact) return exact;
  for (const [pre, key] of DETAIL_PREFIX) if (rest.startsWith(pre)) return all.find((x) => x.key === key) || null;
  if (rest === "my/generic" || rest.startsWith("my/close-prep") || rest.startsWith("my/profile")) return all.find((x) => x.key === "my-today") || null;
  const first = rest.split("/")[0];
  const k = DETAIL[first];
  return k ? all.find((x) => x.key === k) || null : null;
}
/** Can this path open for this firm (package + position)? */
export function pathAllowed(path: string, firmType: FirmTypeKey, steps: number[], position?: string | null, sells = false): boolean {
  const mod = moduleForPath(path, firmType);
  if (!mod) return false;
  return firmNav(firmType, steps, position, sells).some((g) => g.modules.some((x) => x.key === mod.key));
}


/** Where a position lands when it opens the firm account (Dec 23 2026): salespeople and brokers on My Work, everyone else on the dashboard. */
export function positionHome(position: string | null | undefined): string {
  if (!position) return "/firm";
  const home = customFor(position)?.home;
  if (home) return home.startsWith("/firm") ? home : `/firm/${home.replace(/^\//, "")}`;
  const a = positionAccess(position).access;
  if (isCompliancePosition(position) && a !== ALL_ACCESS && a.includes("approvals")) return "/firm/compliance/approvals";
  return a !== ALL_ACCESS && a.includes("my-today") ? "/firm/my" : "/firm";
}
