import { describe, it, expect } from "vitest";
import { nicheOf, fit, allowed, rowFacts, openerFrom, raisedHandAt, isHandRaised, promiseStatus, bookScan, weekWins } from "@/lib/firmNiche";

const NOW = new Date("2026-12-26T18:00:00Z");

describe("nicheOf", () => {
  it("keeps planning firm types and sharpens insurance by product line", () => {
    expect(nicheOf("ria")).toBe("ria");
    expect(nicheOf("hybrid")).toBe("hybrid");
    expect(nicheOf("agency")).toBe("ria");
    expect(nicheOf("insurance", { intake: { product_line: "Medicare Advantage" } })).toBe("medicare");
    expect(nicheOf("insurance", { intake: { product_line: "Final expense" } })).toBe("final_expense");
    expect(nicheOf("insurance", { intake: { product_line: "RILA" } })).toBe("annuity_variable");
    expect(nicheOf("insurance", { intake: { product_line: "MYGA annuity" } })).toBe("annuity_fixed");
    expect(nicheOf("insurance", { intake: { product_line: "Auto + home" } })).toBe("pc");
    expect(nicheOf("insurance", { intake: { product_line: "Term life" } })).toBe("life");
    expect(nicheOf("insurance", {})).toBe("insurance");
  });
});

describe("feature fit by niche", () => {
  it("follows the research matrix", () => {
    expect(fit("aiVoice", "ria")).toBe("off");
    expect(fit("clientMatch", "medicare")).toBe("off");
    expect(fit("clientMatch", "final_expense")).toBe("off");
    expect(fit("estimatedWealth", "ria")).toBe("on");
    expect(fit("texting", "advisor")).toBe("approval");
    expect(allowed("texting", "advisor")).toBe(false);
    expect(allowed("texting", "advisor", true)).toBe(true);
    expect(fit("moneyMentioned", "medicare")).toBe("off");
    expect(allowed("opener", "recruiter")).toBe(false);
    expect(fit("multiLine", "advisor")).toBe("off");
  });
});

describe("rowFacts", () => {
  it("uses the insurance line's own columns", () => {
    const f = rowFacts({ intake: { product_line: "Auto", x_date: "2027-02-01", carrier: "Geico" } }, "insurance");
    expect(f.map((x) => x.label)).toEqual(["Lines", "Renews (X-date)", "Current carrier"]);
  });
  it("uses the firm type's columns for planning firms and skips empty values", () => {
    const f = rowFacts({ intake: { assets: "$1M–2M", timeline: "Now" } }, "ria");
    expect(f).toEqual([{ label: "Investable assets", value: "$1M–2M" }, { label: "Timeline", value: "Now" }]);
  });
});

describe("openerFrom", () => {
  it("quotes the lead's own words", () => {
    const o = openerFrom({ owner_name: "Dana Whitfield", intake: { their_words: "Retiring in March, need help with my 401k" } }, "ria");
    expect(o).toContain("Hi Dana");
    expect(o).toContain("Retiring in March");
  });
  it("stays in scope with the disclaimer for Medicare, and is off for recruiters", () => {
    expect(openerFrom({ owner_name: "Tom", intake: { product_line: "Medicare", soa_products: "Medicare Advantage" } }, "insurance")).toMatch(/required notice/);
    expect(openerFrom({ owner_name: "Tom", intake: { their_words: "hi" } }, "recruiter")).toBeNull();
    expect(openerFrom({ owner_name: "Tom" }, "ria")).toBeNull();
  });
});

describe("hand-raisers", () => {
  it("picks the latest signal and expires after 24h or once touched", () => {
    const at = raisedHandAt({ intake: { booked_at: "2026-12-26T17:00:00Z" } }, [{ created_at: "2026-12-26T17:30:00Z" }]);
    expect(at).toBe("2026-12-26T17:30:00Z");
    expect(isHandRaised(at, null, NOW)).toBe(true);
    expect(isHandRaised(at, "2026-12-26T17:45:00Z", NOW)).toBe(false);
    expect(isHandRaised("2026-12-24T17:00:00Z", null, NOW)).toBe(false);
  });
});

describe("promiseStatus", () => {
  it("counts down, then marks a missed promise", () => {
    expect(promiseStatus("2026-12-26T20:00:00Z", NOW)?.label).toBe("Promised · in 2 h");
    expect(promiseStatus("2026-12-26T17:50:00Z", NOW)?.missed).toBe(false);
    const m = promiseStatus("2026-12-26T16:00:00Z", NOW)!;
    expect(m.missed).toBe(true);
    expect(m.label).toMatch(/Missed promise/);
    expect(promiseStatus(null, NOW)).toBeNull();
  });
});

describe("bookScan", () => {
  const hh = [
    { id: "h1", name: "Reyes", status: "client", primary_phone: "2015550101", last_contact_at: "2026-11-01T00:00:00Z" },
    { id: "h2", name: "Lee", status: "client", last_contact_at: "2025-06-01T00:00:00Z", tags: ["held away 401k"] },
    { id: "h3", name: "Prospect", status: "prospect" },
  ];
  it("finds age milestones for planning firms, with Medicare as mail", () => {
    const items = bookScan(hh, [{ household_id: "h1", full_name: "Tom Reyes", birth_date: "1954-02-10" }, { household_id: "h2", full_name: "Ann Lee", birth_date: "1962-03-01" }], [], "ria", NOW);
    expect(items.some((i) => /turns 73/.test(i.reason) && i.action === "call")).toBe(true);
    expect(items.some((i) => /turns 65/.test(i.reason) && i.action === "mail")).toBe(true);
    expect(items.some((i) => i.key.startsWith("heldaway"))).toBe(true);
    expect(items.some((i) => i.key.startsWith("quiet") && i.household_id === "h2")).toBe(true);
    expect(items.some((i) => i.household_id === "h3")).toBe(false);
  });
  it("finds renewals and coverage gaps for insurance", () => {
    const items = bookScan(hh, [], [
      { household_id: "h1", label: "Auto policy", kind: "policy", status: "in_force", renewal_at: "2027-01-20" },
      { household_id: "h1", label: "Fixed annuity", kind: "policy", status: "in_force", renewal_at: "2027-02-15" },
    ], "insurance", NOW);
    const r = items.map((i) => i.reason);
    expect(r.some((x) => /Auto policy renews in 24 days/.test(x))).toBe(true);
    expect(r.some((x) => /surrender period ends/.test(x))).toBe(true);
    expect(r.some((x) => /no umbrella/.test(x))).toBe(true);
    expect(r.some((x) => /Auto only/.test(x))).toBe(true);
    expect(r.some((x) => /No beneficiary/.test(x))).toBe(true);
    expect(items[0].group).toBe("Money about to move");
  });
});

describe("weekWins", () => {
  it("counts the week, the streak and a personal best without rankings", () => {
    const o = [
      { outcome: "Booked meeting", logged_at: "2026-12-26T16:00:00Z" },
      { outcome: "No answer", logged_at: "2026-12-26T15:00:00Z" },
      { outcome: "Interested, send info", logged_at: "2026-12-25T15:00:00Z" },
      { outcome: "No-show rebooked", logged_at: "2026-12-24T15:00:00Z" },
      { outcome: "Booked meeting", logged_at: "2026-12-15T15:00:00Z" },
    ];
    const w = weekWins(o, NOW);
    expect(w.week).toEqual({ calls: 4, talked: 3, booked: 2, rescued: 1 });
    expect(w.lastWeek.booked).toBe(1);
    expect(w.today.calls).toBe(2);
    expect(w.today.personalBest).toBe(true);
    expect(w.streakDays).toBe(3);
  });
});
