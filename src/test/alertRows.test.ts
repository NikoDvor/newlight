import { describe, it, expect } from "vitest";
import { normalizeAlertRow } from "../../supabase/functions/_shared/alertRows";

describe("job-alert emails read by the firm's Claude (Dec 23 2026)", () => {
  const at = new Date("2026-12-23T15:00:00Z");
  it("keeps a usable job row with a dated, sourced why-now line", () => {
    const r = normalizeAlertRow({ platform: "LinkedIn", name: "Harbor Point Wealth", title: "Lead Financial Advisor", city: "Irvine", state: "ca", posted: "2 days ago", pay: "$150k", url: "https://www.linkedin.com/jobs/view/1" }, at)!;
    expect(r).toMatchObject({ platform: "linkedin", kind: "jobs", state: "CA" });
    expect(r.why_now).toBe("Posted 'Lead Financial Advisor' (Irvine, CA), 2 days ago, $150k. Source: LinkedIn job alert, Dec 23 (https://www.linkedin.com/jobs/view/1).");
  });
  it("accepts CFP Board and Indeed; refuses other platforms, rows without a name, and non-https links", () => {
    expect(normalizeAlertRow({ platform: "cfp board", name: "X" }, at)?.platform).toBe("cfp_board");
    expect(normalizeAlertRow({ platform: "indeed", name: "X", url: "javascript:alert(1)" }, at)?.url).toBeNull();
    expect(normalizeAlertRow({ platform: "ziprecruiter", name: "X" }, at)).toBeNull();
    expect(normalizeAlertRow({ platform: "indeed", name: " " }, at)).toBeNull();
  });
  it("never keeps age, gender or birth date", () => {
    const r = normalizeAlertRow({ platform: "linkedin", kind: "people", name: "Jane Doe", title: "Senior Advisor", firm: "Big Wire", age: 51, gender: "F", birth_date: "1975-01-01" }, at)!;
    expect(JSON.stringify(r)).not.toMatch(/age|gender|birth|1975|51/i);
    expect(r.why_now).toBe("Senior Advisor at Big Wire matched a LinkedIn saved search. Source: LinkedIn alert, Dec 23.");
  });
});
