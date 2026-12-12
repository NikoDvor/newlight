import { describe, expect, it } from "vitest";
import { wireChoiceAction, wireFallbackText, wireFields, wireReady } from "../../supabase/functions/_shared/wireRules";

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
