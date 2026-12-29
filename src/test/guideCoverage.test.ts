import { describe, expect, it } from "vitest";
import { adminGroups } from "@/components/AdminSidebar";
import { SALES_TOP, SALES_GROUPS } from "@/lib/salesNav";
import { firmNavGroups } from "@/lib/firmAdminNav";
import { builtinPositions } from "@/lib/firmModules";
import { catalogFor, ALL_ENTRIES } from "@/lib/guide/catalog";
import { entryFor, cleanPath } from "@/lib/guide/match";

const urls = (groups: { items: { url: string }[] }[]) => groups.flatMap((g) => g.items.map((i) => cleanPath(i.url)));

describe("guide covers every page in every sidebar", () => {
  it("NewLight admin", () => {
    const missing = urls(adminGroups).filter((u) => !entryFor(u, catalogFor("admin")));
    expect(missing).toEqual([]);
  });
  it("NewLight salesman", () => {
    const all = [...SALES_TOP, ...SALES_GROUPS.flatMap((g) => g.items)].map((i) => cleanPath(i.url));
    expect(all.filter((u) => !entryFor(u, catalogFor("employee")))).toEqual([]);
  });
  it("every firm type, every built-in position, full package", () => {
    const missing = new Set<string>();
    for (const t of ["ria", "advisor", "hybrid", "insurance", "recruiter", "agency"] as const) {
      for (const pos of [null, ...builtinPositions(t)]) {
        urls(firmNavGroups(t, [1, 2, 3], pos)).forEach((u) => { if (!entryFor(u, catalogFor("firm"))) missing.add(`${t}:${u}`); });
      }
    }
    expect([...missing]).toEqual([]);
  });
  it("every answer points at a real step, and every step says where to look", () => {
    for (const e of ALL_ENTRIES) {
      (e.qa || []).forEach((q) => { if (q.step) expect(q.step, `${e.paths[0]}: ${q.q}`).toBeLessThanOrEqual((e.steps || []).length); });
      (e.steps || []).forEach((s) => expect(s.find, `${e.paths[0]}: ${s.title}`).toBeTruthy());
      expect(e.summary.length, e.paths[0]).toBeGreaterThan(20);
    }
  });
});
