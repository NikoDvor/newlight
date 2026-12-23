// Dec 23 2026 (Niko): turns any incoming lead (Google Ads lead form, Calendly, Typeform, Jotform, Zapier, vendor posts,
// website forms) into one shape for firm_intake_add. Pure — tested in src/test/intakeRules.test.ts.
// Research: claude/research-1-lead-platforms-integrations-2026-12-23.md (per-firm webhook pipe).

export interface IntakeLead {
  name?: string; first_name?: string; last_name?: string; company?: string;
  phone?: string; email?: string; city?: string; state?: string; zip?: string;
  message?: string; vendor?: string; vendor_lead_id?: string; list?: string;
  contact_basis?: string; intake: Record<string, unknown>;
}

const KEY_MAP: Record<string, keyof IntakeLead | `intake.${string}`> = {
  name: "name", full_name: "name", fullname: "name", your_name: "name", contact_name: "name",
  first_name: "first_name", firstname: "first_name", fname: "first_name", given_name: "first_name",
  last_name: "last_name", lastname: "last_name", lname: "last_name", family_name: "last_name",
  company: "company", company_name: "company", business: "company", business_name: "company", organization: "company",
  phone: "phone", phone_number: "phone", mobile: "phone", cell: "phone", telephone: "phone", tel: "phone",
  email: "email", email_address: "email", e_mail: "email",
  city: "city", state: "state", region: "state", province: "state", zip: "zip", zip_code: "zip", postal_code: "zip", postcode: "zip",
  message: "message", comments: "message", notes: "message", question: "message", how_can_we_help: "message",
  lead_id: "vendor_lead_id", leadid: "vendor_lead_id", id: "vendor_lead_id", external_id: "vendor_lead_id", match_id: "vendor_lead_id",
  vendor: "vendor", source: "vendor", list: "list",
  assets: "intake.assets", investable_assets: "intake.assets", portfolio_size: "intake.assets",
  age: "intake.age_band", age_range: "intake.age_band", age_band: "intake.age_band",
  timeline: "intake.timeline", timeframe: "intake.timeline",
  product: "intake.product_line", product_line: "intake.product_line", insurance_type: "intake.product_line", coverage_type: "intake.product_line",
  coverage: "intake.coverage", coverage_amount: "intake.coverage", budget: "intake.budget",
  has_advisor: "intake.has_advisor", current_advisor: "intake.has_advisor",
  trigger: "intake.trigger", reason: "intake.trigger",
  consent: "intake.consent_text", tcpa_consent: "intake.consent_text", sms_consent: "intake.sms_consent",
  trustedform_cert_url: "intake.consent_cert", xxtrustedformcerturl: "intake.consent_cert", jornaya_leadid: "intake.consent_cert", leadid_token: "intake.consent_cert",
};
const GOOGLE_COLS: Record<string, string> = {
  FULL_NAME: "name", FIRST_NAME: "first_name", LAST_NAME: "last_name", EMAIL: "email", PHONE_NUMBER: "phone",
  CITY: "city", REGION: "state", POSTAL_CODE: "zip", COMPANY_NAME: "company", WORK_EMAIL: "email", WORK_PHONE: "phone",
};

const norm = (k: string) => k.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const str = (v: unknown) => (v == null ? "" : typeof v === "string" ? v.trim() : typeof v === "number" || typeof v === "boolean" ? String(v) : "");

/** Flattens nested JSON one level (e.g. { lead: {…} }, Typeform answers, Calendly payload.invitee). */
function flatten(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (o: Record<string, unknown>, depth: number) => {
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === "object" && !Array.isArray(v) && depth < 3) walk(v as Record<string, unknown>, depth + 1);
      else if (!(k in out)) out[k] = v;
    }
  };
  walk(body, 0);
  return out;
}

export interface Normalized { lead: IntakeLead; isTest: boolean; googleKey?: string; reject?: string }

/** Any body → IntakeLead. Unknown fields are kept in intake.extra (never dropped), so nothing a vendor sends is lost. */
export function normalizeIntake(body: unknown, opts: { vendor?: string } = {}): Normalized {
  if (!body || typeof body !== "object") return { lead: { intake: {} }, isTest: false, reject: "Send JSON or form fields" };
  const b = body as Record<string, any>;
  const lead: IntakeLead = { intake: {} };
  const extra: Record<string, string> = {};
  // Google Ads lead form webhook: { lead_id, user_column_data: [{ column_id, string_value }], google_key, is_test }
  if (Array.isArray(b.user_column_data)) {
    for (const c of b.user_column_data) { const f = GOOGLE_COLS[String(c?.column_id || "")]; const v = str(c?.string_value); if (f && v) (lead as any)[f] = v; else if (v) extra[norm(String(c?.column_name || c?.column_id || "field"))] = v; }
    lead.vendor_lead_id = str(b.lead_id) || undefined; lead.vendor = "Google Ads";
    lead.intake = { campaign_id: b.campaign_id, form_id: b.form_id, gclid: b.gcl_id };
  }
  // Typeform: form_response.answers [{ field: { ref }, text|email|phone_number|choice }]
  const answers = b.form_response?.answers;
  if (Array.isArray(answers)) for (const a of answers) {
    const k = norm(String(a?.field?.ref || a?.field?.title || a?.field?.id || ""));
    const v = str(a?.email || a?.phone_number || a?.text || a?.number || a?.choice?.label || a?.date || a?.boolean);
    if (k && v) b[k] = v;
  }
  const flat = flatten(b);
  for (const [k0, v0] of Object.entries(flat)) {
    if (k0 === "user_column_data" || k0 === "answers") continue;
    const v = str(v0); if (!v) continue;
    const target = KEY_MAP[norm(k0)];
    if (!target) { if (!/^(google_key|is_test|api_version|form_id|campaign_id|gcl_id|adgroup_id|creative_id|token|secret)$/i.test(k0)) extra[norm(k0)] = v.slice(0, 500); continue; }
    if (target.startsWith("intake.")) { const ik = target.slice(7); if (!(ik in lead.intake)) lead.intake[ik] = v.slice(0, 500); }
    else if (!(lead as any)[target]) (lead as any)[target] = v.slice(0, 500);
  }
  if (!lead.name && (lead.first_name || lead.last_name)) lead.name = [lead.first_name, lead.last_name].filter(Boolean).join(" ");
  if (lead.state) lead.state = lead.state.length === 2 ? lead.state.toUpperCase() : lead.state;
  if (lead.email) lead.email = lead.email.toLowerCase();
  if (!lead.vendor && opts.vendor) lead.vendor = opts.vendor;
  if (Object.keys(extra).length) lead.intake.extra = extra;
  if (lead.message) lead.intake.their_words = lead.message;
  for (const k of Object.keys(lead.intake)) if (lead.intake[k] == null || lead.intake[k] === "") delete lead.intake[k];
  const isTest = b.is_test === true || b.is_test === "true" || b.test === true || /^test$/i.test(str(b.mode));
  const digits = (lead.phone || "").replace(/\D/g, "");
  if (!lead.email && digits.length < 10 && !isTest) return { lead, isTest, googleKey: str(b.google_key) || undefined, reject: "Needs a phone or an email" };
  return { lead, isTest, googleKey: str(b.google_key) || undefined };
}

/** Form-encoded bodies (website forms, Jotform) → plain object. */
export function formToObject(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(text)) if (!(k in out)) out[k] = v;
  return out;
}
