// Compliance Center rules (Dec 16 2026). Pure; tested in src/test/firmCompliance.test.ts.
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export type ApprovalStatus = "draft" | "in_review" | "changes_requested" | "approved" | "published" | "rejected";
export interface Approval {
  id: string; title: string; kind: string; channel: string; content: string | null; link: string | null; status: ApprovalStatus;
  submitted_by: string | null; submitted_at: string; reviewer: string | null; approved_at: string | null;
  bd_reviewer: string | null; bd_approved_at: string | null; decision_note: string | null; in_library: boolean;
  expires_at: string | null; created_by: string | null; notes?: string | null; archived?: boolean;
  /** Compliance check (Dec 17 2026): last result saved with the item; approval is refused when blocked or missing. */
  compliance_verdict?: string | null; compliance_scan?: any; compliance_hash?: string | null; compliance_checked_at?: string | null;
}

export const KINDS: { k: string; l: string }[] = [
  { k: "ad", l: "Ad" }, { k: "page", l: "Web or landing page" }, { k: "post", l: "Social post" },
  { k: "email", l: "Email template" }, { k: "text", l: "Text template" }, { k: "script", l: "Call script / objection reply" },
  { k: "review", l: "Review or testimonial display" }, { k: "content", l: "Other content" },
];
export const kindLabel = (k: string) => KINDS.find((x) => x.k === k)?.l || "Content";

/** Advisor and Hybrid firms answer to a broker-dealer as well (FINRA 2210), unless the firm turned it off. */
export const twoStepDefault = (firmType: FirmTypeKey) => firmType === "advisor" || firmType === "hybrid";

/** Positions that may decide on submissions (matches public.firm_approval_guard). */
export const canDecide = (opts: { isAdmin: boolean; position: string | null }) =>
  opts.isAdmin || /(owner|operations|lead \/ senior|compliance|cco|supervising)/i.test(opts.position || "");

/** Where an item stands, in plain words. */
export function approvalStage(a: Pick<Approval, "status" | "approved_at" | "bd_approved_at" | "expires_at">, twoStep: boolean, today = new Date()): { label: string; tone: "amber" | "emerald" | "rose" | "slate" | "sky" } {
  if (a.status === "approved" && a.expires_at && new Date(a.expires_at + "T23:59:59") < today) return { label: "Approval expired", tone: "rose" };
  if (a.status === "approved") return { label: "Approved", tone: "emerald" };
  if (a.status === "published") return { label: "Published", tone: "sky" };
  if (a.status === "rejected") return { label: "Rejected", tone: "rose" };
  if (a.status === "changes_requested") return { label: "Changes requested", tone: "amber" };
  if (a.status === "draft") return { label: "Draft", tone: "slate" };
  if (twoStep && a.approved_at && !a.bd_approved_at) return { label: "Waiting on broker-dealer", tone: "amber" };
  return { label: "In review", tone: "amber" };
}

/** The update for an "approve" click: one step, or the firm then broker-dealer steps. */
export function approvePatch(a: Pick<Approval, "approved_at" | "bd_approved_at">, twoStep: boolean, reviewer: string, now = new Date()): Record<string, unknown> {
  const at = now.toISOString();
  if (!twoStep) return { status: "approved", reviewer, approved_at: at };
  if (!a.approved_at) return { reviewer, approved_at: at }; // firm compliance done; broker-dealer next
  return { status: "approved", bd_reviewer: reviewer, bd_approved_at: at };
}

/** Library items still usable today (approved, in the library, not expired). */
export function libraryItems<T extends Pick<Approval, "status" | "in_library" | "expires_at">>(rows: T[], today = new Date()): T[] {
  return rows.filter((r) => r.status === "approved" && r.in_library && !(r.expires_at && new Date(r.expires_at + "T23:59:59") < today));
}

export interface Disclosure { label: string; text: string; applies: string[] }
/** Starter disclosures by firm type; the firm's compliance officer edits them. */
export function starterDisclosures(firmType: FirmTypeKey): Disclosure[] {
  if (firmType === "insurance") return [
    { label: "License", text: "Insurance products offered through [Agency name], licensed in [states]. License #[number].", applies: ["ad", "page", "email", "post"] },
    { label: "No guarantee", text: "Coverage and rates depend on underwriting. Guarantees are based on the claims-paying ability of the issuing company.", applies: ["ad", "page"] },
    { label: "Medicare", text: "We do not offer every plan available in your area. Contact Medicare.gov or 1-800-MEDICARE for all of your options.", applies: ["ad", "page", "post"] },
  ];
  if (firmType === "recruiter") return [
    { label: "EEO", text: "[Agency name] is an equal opportunity employer and recruiter. All qualified applicants are considered without regard to race, color, religion, sex, sexual orientation, gender identity, national origin, age, disability, veteran status or any other protected status.", applies: ["ad", "page", "post"] },
    { label: "Pay range", text: "Pay range for this role: $[low]–$[high] [per year/hour], based on experience and location.", applies: ["ad", "post"] },
    { label: "Agency license", text: "[Agency name] is licensed as an employment agency where required. License #[number] ([state]).", applies: ["page", "email"] },
    { label: "No fee to candidates", text: "Candidates never pay a fee to [Agency name]. Our fees are paid by hiring companies.", applies: ["ad", "page", "post", "email"] },
    { label: "Testimonials", text: "Quoted reviewers are real [candidates/clients] and [were/were not] compensated. Their experience may not represent others'.", applies: ["review"] },
  ];
  const bd = firmType !== "ria";
  return [
    { label: "Registration", text: bd ? "Securities offered through [Broker-dealer], member FINRA/SIPC. Advisory services through [RIA]." : "Advisory services offered through [Firm], a registered investment adviser.", applies: ["ad", "page", "email", "post"] },
    { label: "Form ADV / CRS", text: "Read our Form CRS and Form ADV Part 2A at [link] before you decide.", applies: ["page", "email"] },
    { label: "No guarantee", text: "Investing involves risk, including loss of principal. Past performance does not guarantee future results.", applies: ["ad", "page", "post"] },
    { label: "Testimonials", text: "Clients quoted are [clients/not clients] and [were/were not] compensated. Their experience may not represent others'.", applies: ["review"] },
  ];
}

/** CSV for the exam export. */
export function toCsv(rows: Record<string, unknown>[], cols: string[]): string {
  const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
