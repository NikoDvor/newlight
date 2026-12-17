import { describe, expect, it } from "vitest";
import { STUDIO, funnelRates, kindOf, monthGrid, readValue, showValue, studioFor, vaultPath } from "@/lib/studio";
import { MODULE_SLUGS } from "@/lib/serviceOps";
import { accessFor } from "@/components/studio/ModuleStudio";

describe("growth studio config", () => {
  it("every one of the eight modules has tools, with a vault and unique tab ids", () => {
    for (const s of MODULE_SLUGS) {
      const tabs = studioFor(s);
      expect(tabs.length).toBeGreaterThanOrEqual(4);
      expect(tabs.some((t) => t.type === "vault")).toBe(true);
      expect(new Set(tabs.map((t) => t.id)).size).toBe(tabs.length);
    }
    expect(Object.keys(STUDIO).sort()).toEqual([...MODULE_SLUGS].sort());
  });
  it("social has the planner, video studio, video vault and connections; funnels has the map", () => {
    const types = studioFor("social-media").map((t) => t.type);
    expect(types).toEqual(expect.arrayContaining(["planner", "video", "vault", "connections", "records"]));
    expect(studioFor("funnels").some((t) => t.type === "funnel")).toBe(true);
  });
  it("record kinds are valid for the database (a–z and _)", () => {
    for (const s of MODULE_SLUGS) for (const t of studioFor(s)) if ("rk" in t) expect(t.rk.kind).toMatch(/^[a-z_]{2,40}$/);
  });
});

describe("studio helpers", () => {
  it("reads and shows typed values", () => {
    expect(readValue({ k: "a", l: "A", type: "money" }, "$1,200")).toBe(1200);
    expect(readValue({ k: "a", l: "A", type: "url" }, "site.com")).toBe("https://site.com");
    expect(readValue({ k: "a", l: "A", type: "number" }, "")).toBeNull();
    expect(showValue({ k: "a", l: "A", type: "multi" }, ["instagram", "linkedin"])).toBe("Instagram, LinkedIn");
    expect(showValue({ k: "a", l: "A", type: "pct" }, 4.5)).toBe("4.5%");
    expect(showValue({ k: "a", l: "A", type: "bool" }, false)).toBe("No");
  });
  it("month grid covers the month in full weeks", () => {
    const g = monthGrid(2026, 11); // December 2026
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g.flat()).toContain("2026-12-01");
    expect(g.flat()).toContain("2026-12-31");
    expect(g[0][0] <= "2026-12-01").toBe(true);
  });
  it("vault paths start with the client and module and are safe", () => {
    expect(vaultPath("c1", "seo", "Rank reports", "Q4 report (final)!.pdf", 1)).toBe("c1/seo/Rank-reports/1-Q4-report-final.pdf");
  });
  it("kinds from MIME types", () => {
    expect(kindOf("video/mp4")).toBe("video");
    expect(kindOf("application/pdf")).toBe("doc");
    expect(kindOf("image/png")).toBe("image");
  });
  it("funnel conversion between steps", () => {
    expect(funnelRates([1000, 100, 25, 20])).toEqual({ step: [null, 10, 25, 80], overall: 2 });
    expect(funnelRates([0, 0]).overall).toBeNull();
  });
  it("access levels", () => {
    expect(accessFor("staff")).toMatchObject({ isStaff: true, canEdit: true, canReview: false });
    expect(accessFor("view")).toMatchObject({ canEdit: false, canReview: false });
    expect(accessFor("approve")).toMatchObject({ canEdit: false, canReview: true });
    expect(accessFor("collaborate")).toMatchObject({ canEdit: true, canReview: true });
  });
});
