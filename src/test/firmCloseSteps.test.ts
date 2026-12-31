import { describe, expect, it } from "vitest";
import { canMarkWon, closeMissing, closeSteps, firmCoreStage, stepForCore, tickStep } from "@/lib/firmCloseSteps";
import { defaultTemplate } from "@/lib/firmWorkspace";

describe("firm close steps", () => {
  it("each firm type has its own required records", () => {
    expect(closeSteps("ria").map((s) => s.k)).toEqual(["crs_delivered", "adv_delivered", "agreement_signed", "accounts_transferred"]);
    expect(closeSteps("advisor").map((s) => s.k)).toContain("regbi_record");
    expect(closeSteps("advisor").map((s) => s.k)).toContain("trusted_contact");
    expect(closeSteps("insurance").map((s) => s.k)).toEqual(["quote", "replacement_checked", "application", "underwriting", "issued", "delivered"]);
    // Dec 31 2026: replacement (NAIC #613) on life/annuity sales, never on Medicare plans; advisors need it for annuities.
    expect(closeSteps("insurance", "medicare").map((s) => s.k)).not.toContain("replacement_checked");
    expect(closeSteps("advisor", "annuity").map((s) => s.k)).toContain("replacement_checked");
    expect(closeSteps("advisor").map((s) => s.k)).not.toContain("replacement_checked");
    expect(closeSteps("recruiter").map((s) => s.k)).toEqual(["agreement_signed", "payment_received"]);
    expect(closeSteps("recruiter", "candidate")).toEqual([]);
  });
  it("Medicare adds the Scope of Appointment and TPMO disclaimer; annuities add the best-interest record", () => {
    expect(closeSteps("insurance", "medicare").slice(0, 2).map((s) => s.k)).toEqual(["soa_signed", "tpmo_disclaimer"]);
    expect(closeSteps("insurance", "annuity")[0].k).toBe("best_interest_record");
    expect(closeSteps("advisor", "annuity")[0].k).toBe("best_interest_record");
    expect(closeSteps("ria", "medicare").map((s) => s.k)).not.toContain("soa_signed");
  });
  it("can't be won until every record is ticked", () => {
    let rec = {};
    expect(canMarkWon("ria", rec)).toBe(false);
    for (const s of closeSteps("ria")) rec = tickStep(rec, s.k, true, "u1", "2026-12-23T10:00:00Z");
    expect(canMarkWon("ria", rec)).toBe(true);
    rec = tickStep(rec, "agreement_signed", false, "u1");
    expect(closeMissing("ria", rec).map((s) => s.k)).toEqual(["agreement_signed"]);
    expect(canMarkWon("recruiter", {})).toBe(false);
    expect(canMarkWon("recruiter", {}, "candidate")).toBe(true);
    expect(closeMissing("recruiter", tickStep({}, "agreement_signed", true, "u1")).map((s) => s.k)).toEqual(["payment_received"]);
  });
  it("the firm's own steps sit inside cold, warm, hot and won", () => {
    const st = defaultTemplate("ria", "pipeline_stages");
    expect(st.map((s) => firmCoreStage("ria", st, s))).toEqual(["cold", "warm", "hot", "hot", "hot", "won"]);
    expect(firmCoreStage("ria", st, "Something else")).toBe("cold");
    expect(stepForCore("ria", st, "warm")).toBe("Intro call");
    expect(stepForCore("ria", st, "won")).toBe("Accounts transferred");
    expect(firmCoreStage("recruiter", [], "Engaged")).toBe("won");
  });
});
