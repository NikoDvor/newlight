import { describe, expect, it } from "vitest";
import { complianceSummary } from "@/lib/firmComplianceBoard";

const now = new Date("2026-12-26T12:00:00Z");
const base = { firmType: "ria", approvals: [], dncCheckedOn: "2026-12-20", texting: null, disclosures: true, crd: "123", hasCalling: true };
describe("firm compliance board", () => {
  it("all clear", () => expect(complianceSummary(base, now).issues).toEqual([]));
  it("blocked, old waiting, changes", () => {
    const s = complianceSummary({ ...base, approvals: [
      { status: "in_review", compliance_verdict: "blocked", submitted_at: "2026-12-20T00:00:00Z" },
      { status: "in_review", compliance_verdict: "ok", submitted_at: "2026-12-25T00:00:00Z" },
      { status: "changes_requested", compliance_verdict: "warn", submitted_at: null },
      { status: "approved", compliance_verdict: "blocked", submitted_at: null, archived: true },
    ] }, now);
    expect([s.waiting, s.blocked, s.changes, s.oldestDays]).toEqual([2, 1, 1, 6]);
    expect(s.issues.map((i) => i.level)).toEqual(["red", "amber", "amber"]);
  });
  it("Do Not Call 31-day rule only for firms that call", () => {
    expect(complianceSummary({ ...base, dncCheckedOn: "2026-11-01" }, now).issues[0].text).toContain("55 days");
    expect(complianceSummary({ ...base, dncCheckedOn: null }, now).issues[0].level).toBe("red");
    expect(complianceSummary({ ...base, dncCheckedOn: "2026-11-28" }, now).issues[0].level).toBe("amber");
    expect(complianceSummary({ ...base, dncCheckedOn: null, hasCalling: false }, now).issues).toEqual([]);
  });
  it("disclosures and CRD", () => {
    expect(complianceSummary({ ...base, disclosures: false, crd: "" }, now).issues.length).toBe(2);
    expect(complianceSummary({ ...base, firmType: "recruiter", disclosures: false, crd: "" }, now).issues).toEqual([]);
  });
});
