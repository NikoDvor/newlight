import { describe, it, expect } from "vitest";
import { LEGACY_PATHS, legacyTarget } from "@/lib/legacyRoutes";

describe("retired client-workspace paths", () => {
  it("send admins to the matching admin page", () => {
    expect(legacyTarget("/crm/contacts/123", "admin")).toBe("/admin/lead-organization");
    expect(legacyTarget("/billing", "admin")).toBe("/admin/billing");
    expect(legacyTarget("/dashboard", "admin")).toBe("/admin");
    expect(legacyTarget("/some-unknown", "admin")).toBe("/admin");
  });
  it("send salesmen home and firm users to /firm", () => {
    expect(legacyTarget("/crm", "employee", "/employee/generic")).toBe("/employee/generic");
    expect(legacyTarget("/seo", "firm")).toBe("/firm");
  });
  it("covers every old path", () => { expect(LEGACY_PATHS.length).toBe(102); });
});
