// A lead's four forms (Dec 17 2026): Discovery Meeting (1) · Onboarding Prep (2) · Pay & Sign (3) · Activation Meeting (4).
// Where each one stands, what the forms wizard lets you fill next, and whether a section is filled in properly.
//   done     its record exists (a discovery meeting, Onboarding Prep sent, paid & signed, the account activated)
//            or it was marked done in the wizard without one (nl_lead_form_marks)
//   skipped  skipped on purpose with a written reason
//   open     can be filled now
//   locked   the form before it isn't done or skipped yet (unless both are filled in the same wizard session)
// Pure; tested in src/test/formProgress.test.ts.

export type FormNo = 1 | 2 | 3 | 4;
export const FORMS: { n: FormNo; name: string; short: string; stage: string }[] = [
  { n: 1, name: "Discovery Meeting (1)", short: "Discovery Meeting", stage: "Warm" },
  { n: 2, name: "Onboarding Prep (2)", short: "Onboarding Prep", stage: "Hot" },
  { n: 3, name: "Pay & Sign (3)", short: "Pay & Sign", stage: "Won" },
  { n: 4, name: "Activation Meeting (4)", short: "Activation Meeting", stage: "Live" },
];
export const formName = (n: number) => FORMS.find((f) => f.n === n)?.name || `Form ${n}`;

export type FormState = "done" | "skipped" | "open" | "locked";
export interface FormMark { form: number; status: "done" | "skipped"; reason: string | null; created_at: string }
export interface ProgressInput {
  discoveryAt?: string | null;        // a Discovery Meeting on the calendar (any time), not cancelled
  skippedDiscovery?: boolean | null;  // Onboarding Prep filled without a discovery meeting (the old "skip")
  prepAt?: string | null;             // crm_deals.close_prep_completed_at
  paidSignedAt?: string | null;       // crm_deals.paid_signed_at (or pay_sign_status paid_signed)
  activatedAt?: string | null;        // crm_deals.fully_activated_at
  noCharge?: boolean;                 // Dec 29 2026: signed with payment off (Won · no charge)
  marks?: FormMark[];
}
export interface FormStep { n: FormNo; name: string; state: FormState; at: string | null; reason: string | null; how: string }

export function formProgress(p: ProgressInput): FormStep[] {
  const mark = (n: number) => (p.marks || []).find((m) => m.form === n) || null;
  const real: Record<FormNo, { at: string | null; how: string } | null> = {
    1: p.discoveryAt ? { at: p.discoveryAt, how: "Meeting booked" } : null,
    2: p.prepAt ? { at: p.prepAt, how: "Sent" } : null,
    3: p.paidSignedAt ? { at: p.paidSignedAt, how: p.noCharge ? "Signed · no charge" : "Paid and signed" } : null,
    4: p.activatedAt ? { at: p.activatedAt, how: "Live" } : null,
  };
  const out: FormStep[] = [];
  for (const f of FORMS) {
    const r = real[f.n], m = mark(f.n);
    let state: FormState, at: string | null = null, reason: string | null = null, how = "";
    if (r) { state = "done"; at = r.at; how = r.how; }
    else if (m?.status === "done") { state = "done"; at = m.created_at; how = m.reason || "Filled in"; }
    else if (m?.status === "skipped") { state = "skipped"; at = m.created_at; reason = m.reason; how = "Skipped"; }
    else if (f.n === 1 && (p.skippedDiscovery || p.prepAt)) { state = "skipped"; how = "Skipped"; reason = "Went straight to Onboarding Prep"; }
    else {
      const prev = out[f.n - 2];
      state = !prev || prev.state === "done" || prev.state === "skipped" ? "open" : "locked";
      how = state === "open" ? "Ready to fill" : `After ${FORMS[f.n - 2].short}`;
    }
    out.push({ n: f.n, name: f.name, state, at, reason, how });
  }
  return out;
}

export const isPast = (s: FormStep) => s.state === "done" || s.state === "skipped";
/** The next form to work on, or null when all four are done or skipped. */
export const nextForm = (steps: FormStep[]) => steps.find((s) => !isPast(s))?.n ?? null;

/**
 * Forms that are done but may be changed and re-sent (Dec 29 2026, Niko): Onboarding Prep (2) after it was sent, as long
 * as Pay & Sign (3) isn't paid, signed or skipped yet. Re-sending it updates the deal and makes a new agreement and Pay &
 * Sign link (close-prep-submit expires the old one and refuses once the client signed or paid).
 */
export function editableForms(steps: FormStep[], payStatus?: string | null): FormNo[] {
  const s2 = steps[1], s3 = steps[2];
  if (!s2 || s2.state !== "done" || s2.how !== "Sent") return [];
  if (s3 && isPast(s3)) return [];
  if (["signed", "paid", "paid_signed", "no_charge"].includes(String(payStatus || ""))) return [];
  return [2];
}

/**
 * Which forms can be ticked to fill in this wizard session. A form is fillable when it isn't done or skipped and the
 * form before it is done, skipped, or ticked in this same session (filling them together), or when it's in `editable`.
 */
export function canSelect(n: FormNo, steps: FormStep[], selected: FormNo[], editable: FormNo[] = []): boolean {
  const s = steps[n - 1];
  if (editable.includes(n)) return true;
  if (!s || isPast(s)) return false;
  if (n === 1) return true;
  return isPast(steps[n - 2]) || selected.includes((n - 1) as FormNo);
}

/** Toggles a form; un-ticking one also un-ticks the later ones that needed it. */
export function toggleForm(n: FormNo, steps: FormStep[], selected: FormNo[], editable: FormNo[] = []): FormNo[] {
  if (!selected.includes(n)) return canSelect(n, steps, selected, editable) ? ([...selected, n].sort() as FormNo[]) : selected;
  const kept: FormNo[] = [];
  for (const x of [...selected].sort() as FormNo[]) if (x !== n && canSelect(x, steps, kept, editable)) kept.push(x);
  return kept;
}

// ── Sections: fill all of one, or none of it ──────────────────────────────────────────────────────────────
export interface FieldDef { k: string; l: string; required?: boolean; email?: boolean; phone?: boolean }
export type SectionState = "empty" | "partial" | "complete";
const filled = (v: unknown) => v != null && String(v).trim() !== "";
export function fieldOk(f: FieldDef, v: unknown): boolean {
  if (!filled(v)) return !f.required;
  if (f.email) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());
  if (f.phone) return String(v).replace(/\D/g, "").length >= 10;
  return true;
}
/** A section is complete when every required field is filled (and valid); partial when started but not finished. */
export function sectionState(fields: FieldDef[], values: Record<string, unknown>): SectionState {
  const any = fields.some((f) => filled(values[f.k]));
  if (!any) return "empty";
  return fields.every((f) => fieldOk(f, values[f.k])) ? "complete" : "partial";
}
export const missingFields = (fields: FieldDef[], values: Record<string, unknown>) => fields.filter((f) => !fieldOk(f, values[f.k])).map((f) => f.l);
