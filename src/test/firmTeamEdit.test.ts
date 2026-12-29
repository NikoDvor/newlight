import { describe, expect, it } from "vitest";
import { editorGroups, historyCsv, historyItems, positionNameProblem, positionRow, teamCsv, toggle } from "@/lib/firmTeamEdit";

describe("Team & Access editor", () => {
  it("lists the package's pages without the personal sales tools", () => {
    const g = editorGroups("ria", [1, 2, 3]);
    expect(g.length).toBeGreaterThan(2);
    expect(g.flatMap((x) => x.modules).some((m) => m.salesOnly)).toBe(false);
  });
  it("builds an editable copy of a built-in position", () => {
    const r = positionRow("Sales rep (licensed)", [], ["insights", "library"]);
    expect(r.own_leads_only).toBe(true);
    expect(r.modules).toContain("library");
    expect(positionRow("Owner / principal", [], ["insights", "statistics"]).modules).toEqual(["insights", "statistics"]);
    expect(positionRow("Closer", [{ name: "Closer", modules: ["insights"], own_leads_only: true }], []).modules).toEqual(["insights"]);
  });
  it("checks position names", () => {
    expect(positionNameProblem("", [])).toMatch(/name/);
    expect(positionNameProblem("Paraplanner", ["Paraplanner"])).toMatch(/taken/);
    expect(positionNameProblem("paraplanner", ["Paraplanner"], "Paraplanner")).toBeNull();
    expect(positionNameProblem("Co-owner", [])).toMatch(/owner/);
    expect(toggle(["a"], "b", true)).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a", false)).toEqual(["b"]);
  });
  it("turns change and sign-in logs into one timeline", () => {
    const items = historyItems([
      { changed_at: "2026-12-26T10:00:00Z", table_name: "firm_team_members", action: "insert", changed_by: "u1", row_id: "m1", before: null, after: { full_name: "Ann", position: "Paraplanner" } },
      { changed_at: "2026-12-26T11:00:00Z", table_name: "firm_team_members", action: "update", changed_by: "u1", row_id: "m1", before: { full_name: "Ann", status: "invited", extra_modules: [] }, after: { full_name: "Ann", status: "paused", extra_modules: ["statistics"] } },
      { changed_at: "2026-12-26T12:00:00Z", table_name: "firm_positions", action: "update", changed_by: null, row_id: "p1", before: { name: "A" }, after: { name: "B" } },
    ], [{ signed_in_at: "2026-12-26T09:00:00Z", user_id: "u2", aal: "aal2" }], { u1: "Owner Olga", u2: "Ann" });
    expect(items[0].text).toBe("Position renamed A → B");
    expect(items.map((i) => i.text)).toEqual(expect.arrayContaining(["Added Ann as Paraplanner", "Ann: paused (no access)", "Ann: Extra pages none → statistics", "Ann signed in (two-step passed)"]));
    expect(historyItems([], [{ signed_in_at: "x", user_id: "u2" }], {}, { userId: "u3" })).toHaveLength(0);
    expect(historyCsv(items).split("\n")[0]).toBe("When,Who,What,Kind");
    expect(teamCsv([{ full_name: "A, B", email: "a@b.c", position: "Owner", status: "active" }])).toContain('"A, B"');
  });
});
