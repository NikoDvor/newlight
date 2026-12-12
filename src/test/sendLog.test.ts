import { describe, it, expect } from "vitest";
import { suppressReason, TEST_MARKER } from "../../supabase/functions/_shared/sendRules";
import { getRoleBadge } from "@/lib/employeeRouting";

describe("sales sends: test data is never texted and only emailed to NewLight", () => {
  it("never texts anything that carries the test marker", () => {
    expect(suppressReason("sms", "+18058363557", `New booking: ${TEST_MARKER} Firm`)).toMatch(/not sent/);
  });
  it("never texts a 555 number", () => {
    expect(suppressReason("sms", "+18055550112", "Your meeting is confirmed")).toMatch(/555/);
    expect(suppressReason("sms", "(805) 555-0112", "Your meeting is confirmed")).toMatch(/555/);
  });
  it("texts a real number with real content", () => {
    expect(suppressReason("sms", "+18058363557", "New booking: Acme Wealth")).toBeNull();
  });
  it("emails test data only to newlightgen.com addresses", () => {
    expect(suppressReason("email", "rep@gmail.com", `Meeting: ${TEST_MARKER} Firm`)).toMatch(/newlightgen/);
    expect(suppressReason("email", "team+e2e@newlightgen.com", `Meeting: ${TEST_MARKER} Firm`)).toBeNull();
  });
  it("emails real content to anyone", () => {
    expect(suppressReason("email", "rep@gmail.com", "Meeting: Acme Wealth")).toBeNull();
  });
});

describe("header badge", () => {
  it("says Salesman for a salesman, whatever the job title", () => {
    expect(getRoleBadge(null)).toBe("Salesman");
    expect(getRoleBadge("BDR")).toBe("Salesman");
    expect(getRoleBadge("Account Manager")).toBe("Account Manager");
  });
});
