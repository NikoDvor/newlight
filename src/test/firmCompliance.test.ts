import { describe, it, expect } from "vitest";
import { approvalStage, approvePatch, canDecide, libraryItems, starterDisclosures, toCsv, twoStepDefault } from "@/lib/firmCompliance";

const base = { status: "in_review" as const, approved_at: null, bd_approved_at: null, expires_at: null };

describe("compliance approvals", () => {
  it("one step: approve once", () => {
    const p = approvePatch(base, false, "Dana", new Date("2026-12-16T10:00:00Z"));
    expect(p).toEqual({ status: "approved", reviewer: "Dana", approved_at: "2026-12-16T10:00:00.000Z" });
  });

  it("two steps: firm compliance, then the broker-dealer", () => {
    const first = approvePatch(base, true, "Dana");
    expect(first.status).toBeUndefined();
    expect(approvalStage({ ...base, approved_at: "x" }, true).label).toBe("Waiting on broker-dealer");
    const second = approvePatch({ approved_at: "x", bd_approved_at: null }, true, "BD Desk");
    expect(second).toMatchObject({ status: "approved", bd_reviewer: "BD Desk" });
  });

  it("broker-dealer firms default to two steps", () => {
    expect(twoStepDefault("advisor")).toBe(true);
    expect(twoStepDefault("hybrid")).toBe(true);
    expect(twoStepDefault("ria")).toBe(false);
    expect(twoStepDefault("insurance")).toBe(false);
  });

  it("only compliance, owners, operations or NewLight decide", () => {
    expect(canDecide({ isAdmin: false, position: "Chief compliance officer (CCO)" })).toBe(true);
    expect(canDecide({ isAdmin: false, position: "Broker-dealer supervising principal" })).toBe(true);
    expect(canDecide({ isAdmin: false, position: "Sales rep (licensed)" })).toBe(false);
    expect(canDecide({ isAdmin: false, position: "Marketing" })).toBe(false);
    expect(canDecide({ isAdmin: true, position: null })).toBe(true);
  });

  it("the library holds approved, unexpired items only", () => {
    const rows = [
      { status: "approved" as const, in_library: true, expires_at: null },
      { status: "approved" as const, in_library: true, expires_at: "2026-01-01" },
      { status: "approved" as const, in_library: false, expires_at: null },
      { status: "in_review" as const, in_library: true, expires_at: null },
    ];
    expect(libraryItems(rows, new Date("2026-12-16"))).toHaveLength(1);
    expect(approvalStage({ status: "approved", approved_at: "x", bd_approved_at: null, expires_at: "2026-01-01" }, false, new Date("2026-12-16")).label).toBe("Approval expired");
  });

  it("starter disclosures fit the firm type", () => {
    expect(starterDisclosures("insurance").some((d) => /Medicare/.test(d.text))).toBe(true);
    expect(starterDisclosures("advisor")[0].text).toMatch(/FINRA/);
    expect(starterDisclosures("ria")[0].text).not.toMatch(/FINRA/);
  });

  it("writes CSV safely", () => {
    expect(toCsv([{ a: 'He said "hi", ok', b: 2 }], ["a", "b"])).toBe('a,b\n"He said ""hi"", ok",2');
  });
});
