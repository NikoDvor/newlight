import { describe, expect, it } from "vitest";
import { wireChoiceAction, wireFallbackText, wireFields, wireIsOverdue, wireOverdueTitle, wireReady, wireReceipt } from "../../supabase/functions/_shared/wireRules";

describe("wire instructions rules", () => {
  it("shows bank details only when routing and account number are saved", () => {
    expect(wireReady(null)).toBe(false);
    expect(wireReady({ account_name: "X", bank_name: "Y" })).toBe(false);
    expect(wireReady({ routing_number: "1", account_number: " " })).toBe(false);
    expect(wireReady({ routing_number: "1", account_number: "2" })).toBe(true);
  });
  it("alerts admins when details are missing, emails the client when they are saved", () => {
    expect(wireChoiceAction(null)).toBe("alert_admin");
    expect(wireChoiceAction({ routing_number: "1", account_number: "2" })).toBe("email_client");
  });
  it("leaves out SWIFT when it is not set", () => {
    const labels = wireFields({ account_name: "A", bank_name: "B", routing_number: "1", account_number: "2", swift_code: null }).map(([k]) => k);
    expect(labels).toEqual(["Beneficiary / account name", "Bank name", "Routing number (ABA)", "Account number"]);
  });
  it("fallback promises an email within 1 business day with the contact details", () => {
    expect(wireFallbackText).toContain("within 1 business day from team@newlightgen.com");
    expect(wireFallbackText).toContain("(805) 836-3557");
  });
});

describe("marking a wire received", () => {
  const now = "2026-12-12T18:00:00.000Z";
  it("defaults to today and the charge amount", () => {
    const r = wireReceipt({}, 7500, "2026-12-12", now);
    expect(r).toEqual({ ok: true, receipt: { received_on: "2026-12-12", amount_received: 7500, confirmation: null, note: null, mismatch: false, paid_at: now } });
  });
  it("uses the date received as the payment date", () => {
    const r = wireReceipt({ received_on: "2026-12-09", confirmation: " FED123 " }, 7500, "2026-12-12", now);
    expect(r.ok && r.receipt.paid_at.slice(0, 10)).toBe("2026-12-09");
    expect(r.ok && r.receipt.confirmation).toBe("FED123");
  });
  it("requires a note when the amount received is not the charge amount", () => {
    expect(wireReceipt({ amount_received: 7400 }, 7500, "2026-12-12", now).ok).toBe(false);
    const r = wireReceipt({ amount_received: 7400, note: "Bank fee" }, 7500, "2026-12-12", now);
    expect(r.ok && r.receipt.mismatch).toBe(true);
  });
  it("refuses a future date and a zero amount", () => {
    expect(wireReceipt({ received_on: "2026-12-13" }, 7500, "2026-12-12", now).ok).toBe(false);
    expect(wireReceipt({ amount_received: 0, note: "x" }, 7500, "2026-12-12", now).ok).toBe(false);
  });
});

describe("overdue wires", () => {
  it("alerts 3 days after the due date, not before", () => {
    expect(wireIsOverdue("2026-12-10", "2026-12-12")).toBe(false);
    expect(wireIsOverdue("2026-12-09", "2026-12-12")).toBe(true);
  });
  it("words the alert", () => {
    expect(wireOverdueTitle("Acme", "$7,500.00", "NL-ABCDEF12")).toBe("Wire from Acme for $7,500.00 (ref NL-ABCDEF12) is 3 days overdue");
  });
});
