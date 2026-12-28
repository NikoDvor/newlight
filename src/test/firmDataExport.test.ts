import { describe, expect, it } from "vitest";
import { exportTables, readme, rowsCsv } from "@/lib/firmDataExport";

describe("firm data export", () => {
  it("takes firm tables and the shared records, never security tables", () => {
    const t = exportTables(["firm_positions"]);
    expect(t).toContain("firm_nl_bdr_leads");
    expect(t).toContain("firm_positions");
    expect(t).toContain("lead_notes");
    expect(t).not.toContain("firm_two_step_codes");
    expect(t).not.toContain("firm_crm_connections");
    expect(t).not.toContain("nl_bdr_leads");
  });
  it("CSV keeps every column, escapes, writes objects as JSON", () => {
    const c = rowsCsv([{ a: 1, b: "x,y" }, { a: 2, c: { k: 1 } }]);
    expect(c.split("\n")[0]).toBe("a,b,c");
    expect(c).toContain('"x,y"');
    expect(c).toContain('"{""k"":1}"');
  });
  it("readme lists counts and failures", () => {
    const r = readme("Acme", new Date("2026-12-28T00:00:00Z"), { b: 2, a: 1 }, ["firm_x"]);
    expect(r).toContain("a: 1");
    expect(r.indexOf("a: 1")).toBeLessThan(r.indexOf("b: 2"));
    expect(r).toContain("firm_x");
  });
});
