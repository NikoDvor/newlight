import { describe, it, expect } from "vitest";
import { normalizeIntake, formToObject } from "../../supabase/functions/_shared/intakeRules";

describe("lead intake normalizer", () => {
  it("reads Google Ads lead form webhooks", () => {
    const n = normalizeIntake({ lead_id: "L1", google_key: "k", is_test: true, user_column_data: [
      { column_id: "FULL_NAME", string_value: "Jane Ruiz" }, { column_id: "PHONE_NUMBER", string_value: "+15125550100" }, { column_id: "EMAIL", string_value: "Jane@Example.com" },
      { column_name: "Investable assets", string_value: "$1M+" }] });
    expect(n.lead.name).toBe("Jane Ruiz");
    expect(n.lead.email).toBe("jane@example.com");
    expect(n.lead.vendor_lead_id).toBe("L1");
    expect(n.lead.vendor).toBe("Google Ads");
    expect(n.isTest).toBe(true);
    expect(n.googleKey).toBe("k");
    expect((n.lead.intake.extra as any).investable_assets).toBe("$1M+");
  });
  it("maps common field names and keeps unknown ones", () => {
    const n = normalizeIntake({ first_name: "Sam", last_name: "Lee", Phone: "(512) 555-0101", State: "tx", "Investable Assets": "$500k–1M", "Favorite color": "blue", message: "Retiring in March" }, { vendor: "Website" });
    expect(n.lead.name).toBe("Sam Lee");
    expect(n.lead.state).toBe("TX");
    expect(n.lead.intake.assets).toBe("$500k–1M");
    expect(n.lead.intake.their_words).toBe("Retiring in March");
    expect((n.lead.intake.extra as any).favorite_color).toBe("blue");
    expect(n.lead.vendor).toBe("Website");
  });
  it("reads nested vendor payloads (Calendly / Zapier style)", () => {
    const n = normalizeIntake({ payload: { invitee: { name: "Ann Park", email: "ann@x.com" } } });
    expect(n.lead.name).toBe("Ann Park");
    expect(n.lead.email).toBe("ann@x.com");
  });
  it("reads Typeform answers by field ref", () => {
    const n = normalizeIntake({ form_response: { answers: [{ field: { ref: "email" }, email: "t@x.com" }, { field: { ref: "phone" }, phone_number: "+15125550102" }] } });
    expect(n.lead.email).toBe("t@x.com");
    expect(n.lead.phone).toBe("+15125550102");
  });
  it("rejects leads with no phone or email, unless they're tests", () => {
    expect(normalizeIntake({ name: "No contact" }).reject).toBeTruthy();
    expect(normalizeIntake({ name: "x", is_test: true }).reject).toBeUndefined();
    expect(normalizeIntake("nope" as any).reject).toBeTruthy();
  });
  it("captures consent evidence", () => {
    const n = normalizeIntake({ email: "a@b.com", xxTrustedFormCertUrl: "https://cert.trustedform.com/abc", tcpa_consent: "I agree to be contacted by Acme" });
    expect(n.lead.intake.consent_cert).toMatch(/trustedform/);
    expect(n.lead.intake.consent_text).toMatch(/Acme/);
  });
  it("parses form-encoded bodies", () => {
    expect(formToObject("name=Jo+Smith&email=jo%40x.com")).toEqual({ name: "Jo Smith", email: "jo@x.com" });
  });
});
