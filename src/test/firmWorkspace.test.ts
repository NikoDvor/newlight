import { describe, it, expect } from "vitest";
import { monitorAlerts, guessMapping, parseCsv, toImportRow, importStatus, defaultTemplate } from "@/lib/firmWorkspace";

const now = new Date("2026-12-14T12:00:00Z");

describe("firm monitoring", () => {
  it("flags overdue reviews, no contact, birthdays, RMD and renewals for clients only", () => {
    const hh = [
      { id: "a", name: "Smith", status: "client", last_review_at: "2025-10-01", last_contact_at: "2026-12-01" },
      { id: "b", name: "Lee", status: "client", last_review_at: "2026-11-01", last_contact_at: null },
      { id: "c", name: "Prospect Co", status: "prospect", last_review_at: "2020-01-01" },
    ];
    const members = [
      { household_id: "a", full_name: "Ann Smith", birth_date: "1953-12-20" },
      { household_id: "c", full_name: "Pat", birth_date: "1960-12-15" },
    ];
    const holdings = [{ household_id: "b", label: "Term life", kind: "policy", status: "in_force", renewal_at: "2027-01-10" }];
    const keys = monitorAlerts(hh, members, holdings, now).map((a) => a.kind + ":" + a.household_id);
    expect(keys).toContain("review_due:a");
    expect(keys).not.toContain("review_due:b");
    expect(keys).toContain("no_contact:b");
    expect(keys).not.toContain("no_contact:a");
    expect(keys).toContain("birthday:a");
    expect(keys).toContain("rmd_age:a");
    expect(keys).toContain("renewal:b");
    expect(keys.some((k) => k.endsWith(":c"))).toBe(false);
    expect(keys).toContain("beneficiary:b");
  });
  it("flags insurance lapses, conversion deadlines and yearly beneficiary checks", () => {
    const hh = [{ id: "b", name: "Lee", status: "client", last_review_at: "2026-11-01", last_contact_at: "2026-12-01" }];
    const k = (holdings: any[]) => monitorAlerts(hh, [], holdings, now).map((a) => a.kind);
    expect(k([{ household_id: "b", label: "Whole life", kind: "policy", status: "lapsed" }])).toEqual(["lapse"]);
    expect(k([{ household_id: "b", label: "Term", kind: "policy", status: "in_force", conversion_by: "2027-01-20", beneficiary_checked_at: "2026-06-01" }])).toEqual(["conversion"]);
    expect(k([{ household_id: "b", label: "Brokerage", kind: "account", status: "open" }])).toEqual([]);
  });
});

describe("CRM import", () => {
  it("parses quoted CSV and maps Redtail-style headers", () => {
    const rows = parseCsv('First Name,Last Name,Email,Contact Type,Total Assets,DOB\n"Jo","Doe, Jr",jo@x.com,Client,"$1,250,000",1960-05-02\n');
    const [headers, ...data] = rows;
    const map = guessMapping(headers);
    expect(map.first_name).toBe("First Name");
    expect(map.value_amount).toBe("Total Assets");
    const r = toImportRow(data[0], headers, map);
    expect(r.name).toBe("Jo Doe, Jr");
    expect(r.status).toBe("client");
    expect(r.value_amount).toBe(1250000);
    expect(r.birth_date).toBe("1960-05-02");
  });
  it("reads status words", () => {
    expect(importStatus("Former Client")).toBe("former");
    expect(importStatus("Lead")).toBe("prospect");
  });
  it("has firm-type default templates", () => {
    expect(defaultTemplate("insurance", "pipeline_stages")).toContain("Underwriting");
    expect(defaultTemplate(null, "pipeline_stages")[0]).toBe("Inquiry");
  });
});
