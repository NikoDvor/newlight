import { describe, it, expect } from "vitest";
import { nextStep, isResting, notYet, gatekeeperLine, textState, withStop, optOutDeadline, licensedFor, backups, annuityFlag, refundFlag, refundEmail, costBySource, numberHealth, medicareKit, medicareSeason, setterMissing, isSetter, autoIra } from "@/lib/firmCold";

const NOW = new Date("2026-12-28T17:00:00Z"); // Monday

describe("automatic attempts", () => {
  it("spaces person tries over ~2 weeks, then rests 90 days", () => {
    expect(nextStep("Didn't Answer", 1, false, NOW)).toMatchObject({ label: "Try 2 of 6", next_try_at: "2026-12-28T21:00:00.000Z" });
    expect(nextStep("Left a Voicemail", 6, false, NOW).rest_until).toBeTruthy();
  });
  it("uses business days for business leads", () => {
    const s = nextStep("Gatekeeper", 1, true, new Date("2026-12-31T17:00:00Z")); // Thursday → +2 business days = Monday
    expect(s.next_try_at?.slice(0, 10)).toBe("2027-01-04");
    expect(nextStep("Gatekeeper", 4, true, NOW).label).toMatch(/4 tries done/);
  });
  it("rests objections, stops bad numbers and opt-outs", () => {
    expect(nextStep("Not Now", 1, false, NOW).rest_until).toBe("2027-03-28T17:00:00.000Z");
    expect(nextStep("Asked Not to Be Called", 1, false, NOW)).toMatchObject({ done: true, label: "On Do Not Call" });
    expect(nextStep("Booked a Meeting", 1, false, NOW).label).toBe("");
  });
  it("reads resting and not-yet from the lead", () => {
    expect(isResting({ intake: { rest_until: "2027-01-10T00:00:00Z" } }, NOW)).toBe(true);
    expect(notYet({ intake: { next_try_at: "2026-12-28T10:00:00Z" } }, NOW)).toBe(false);
  });
});

describe("gatekeepers and texting", () => {
  it("summarises the front desk", () => {
    expect(gatekeeperLine({ name: "Sue", decision_maker: "Dr. Lee", best_time: "Tue after 2" })).toBe("Front desk: Sue · Ask for Dr. Lee · Best time: Tue after 2");
    expect(gatekeeperLine(null)).toBe("");
  });
  it("unlocks texting only after consent, and waits on the CCO for securities firms", () => {
    expect(textState({}, "ria").allowed).toBe(false);
    expect(textState({ intake: { text_consent: { at: "2026-12-28T16:00:00Z", how: "on a call" } } }, "ria").allowed).toBe(true);
    expect(textState({ intake: { text_consent: { at: "2026-12-28T16:00:00Z" } } }, "advisor").allowed).toBe(false);
    expect(textState({ intake: { text_consent: { at: "2026-12-28T16:00:00Z" } } }, "advisor", { firmApproved: true }).allowed).toBe(true);
    expect(textState({ contact_basis: "firm_customer" }, "insurance", { optedOut: true }).allowed).toBe(false);
    expect(withStop("See you Tuesday!")).toBe("See you Tuesday! Reply STOP to opt out.");
    expect(withStop("Reply STOP to stop")).toBe("Reply STOP to stop");
  });
  it("honors opt-outs within 10 business days", () => {
    expect(optOutDeadline("2026-12-28T17:00:00Z").toISOString().slice(0, 10)).toBe("2027-01-11");
  });
});

describe("licensing", () => {
  const team = [{ user_id: "a", full_name: "Ann", states: ["TX"] }, { user_id: "b", full_name: "Bo", states: [] }, { user_id: "c", full_name: "Cy", states: ["FL"] }];
  it("hands off only to someone licensed in the lead's state", () => {
    expect(licensedFor(team[0], "tx")).toBe(true);
    expect(licensedFor(team[2], "TX")).toBe(false);
    expect(backups(team, { state: "TX" }, "a").map((m) => m.full_name)).toEqual(["Bo"]);
  });
  it("flags variable annuities for agents without a securities registration", () => {
    expect(annuityFlag({ intake: { product_line: "Variable annuity" } }, "insurance", { full_name: "x", license: "Life & health" })).toMatch(/FINRA/);
    expect(annuityFlag({ intake: { product_line: "Variable annuity" } }, "insurance", { full_name: "x", license: "Series 6, life" })).toBeNull();
    expect(annuityFlag({ intake: { product_line: "MYGA" } }, "insurance", null)).toBeNull();
  });
});

describe("lead return assistant", () => {
  it("flags bad vendor leads inside the window", () => {
    const l = { vendor: "EverQuote", received_at: "2026-12-20T00:00:00Z", owner_name: "Pat", vendor_lead_id: "EQ1" };
    const f = refundFlag(l, "Wrong Number", NOW)!;
    expect(f).toMatchObject({ vendor: "EverQuote", deadline: "2027-01-04", daysLeft: 7 });
    expect(refundEmail(l, f, "Summit").subject).toBe("Lead return request: Pat (EQ1)");
    expect(refundFlag(l, "Booked a Meeting", NOW)).toBeNull();
    expect(refundFlag({ ...l, received_at: "2026-11-01T00:00:00Z" }, "Wrong Number", NOW)).toBeNull();
    expect(refundFlag({ lead_source: "Referral", received_at: "2026-12-27T00:00:00Z" }, "Wrong Number", NOW)).toBeNull();
  });
});

describe("cost per client by source", () => {
  it("divides spend by leads and wins", () => {
    const rows = costBySource([
      { vendor: "SmartAsset", pipeline_stage: "won" }, { vendor: "SmartAsset", pipeline_stage: "cold" },
      { lead_source: "Website", pipeline_stage: "hot" },
    ], { SmartAsset: 1000, Facebook: 300 });
    expect(rows[0]).toMatchObject({ source: "SmartAsset", leads: 2, won: 1, perLead: 500, perClient: 1000 });
    expect(rows.find((r) => r.source === "Facebook")).toMatchObject({ leads: 0, perClient: null });
  });
});

describe("number health", () => {
  it("flags numbers with low answer rates", () => {
    const calls = Array.from({ length: 30 }, (_, i) => ({ from_number: "+12015550100", status: i < 1 ? "completed" : "no-answer", duration_sec: i < 1 ? 40 : 0, created_at: "2026-12-27T10:00:00Z" }));
    expect(numberHealth(calls, NOW)[0]).toMatchObject({ dials: 30, answered: 1, health: "check for spam label" });
  });
});

describe("niche kits", () => {
  it("builds the Medicare kit", () => {
    const k = medicareKit({ intake: { product_line: "Medicare", ptc_source: "Reply card" }, received_at: "2026-12-20T00:00:00Z" }, "insurance", NOW);
    expect(k).toMatchObject({ applies: true, ptcOk: true, soaOk: false });
    expect(medicareKit({}, "ria").applies).toBe(false);
    expect(medicareSeason(NOW)[0].name).toMatch(/OEP/);
  });
  it("lists what a setter still needs", () => {
    expect(setterMissing({ intake: { assets: "$1M" } }, "ria")).toEqual(["What's prompting it", "Has an advisor?"]);
    expect(isSetter("Appointment setter")).toBe(true);
  });
  it("finds auto-IRA mandates for businesses without a plan", () => {
    expect(autoIra({ business_name: "Okafor Consulting", state: "IL" })?.program).toBe("Illinois Secure Choice");
    expect(autoIra({ owner_name: "Pat", state: "IL" })).toBeNull();
    expect(autoIra({ business_name: "Acme LLC", state: "TX" })).toBeNull();
  });
});
