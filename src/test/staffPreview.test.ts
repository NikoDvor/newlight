import { describe, it, expect, beforeEach } from "vitest";
import { STAFF_VIEWS, getStaffPreview, setStaffPreview, effectiveStaff } from "@/lib/staffPreview";
import { getEmployeeRoute } from "@/lib/employeeRouting";

describe("staff views", () => {
  beforeEach(() => setStaffPreview(null));
  it("each view routes to its own home", () => {
    for (const v of STAFF_VIEWS) expect(getEmployeeRoute(v.role, v.jobTitle)).toBe(v.home);
  });
  it("only admins preview; others keep their own role", () => {
    setStaffPreview("support");
    const p = getStaffPreview();
    expect(effectiveStaff(true, "admin", null, p)).toMatchObject({ role: "support_staff", previewing: true });
    expect(effectiveStaff(false, "marketing_staff", "Salesman", p)).toMatchObject({ role: "marketing_staff", previewing: false });
  });
  it("clears", () => { setStaffPreview("salesman"); setStaffPreview(null); expect(getStaffPreview()).toBeNull(); });
});
