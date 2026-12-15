import { describe, it, expect } from "vitest";
import { adminGroups } from "@/components/AdminSidebar";
import { firmNavGroups, firmSteps, firmText, moduleAllowed } from "@/lib/firmAdminNav";

const urls = (steps: number[]) => firmNavGroups(adminGroups, steps, "ria", "Cedar Point").flatMap((g) => g.items.map((i) => i.url));

describe("firmSteps", () => {
  it("uses Form 4 steps, else the package", () => {
    expect(firmSteps([3, 1], "growth")).toEqual([1, 3]);
    expect(firmSteps(null, "growth")).toEqual([1, 2]);
    expect(firmSteps([], "command_center")).toEqual([3]);
    expect(firmSteps(null, null)).toEqual([1, 2, 3]);
  });
});

describe("firm sidebar", () => {
  it("never shows NewLight-only modules", () => {
    const all = urls([1, 2, 3]);
    for (const u of ["/firm/billing", "/firm/clients", "/firm/firm-activation", "/firm/packages-pricing", "/firm/contractors", "/firm/commissions", "/firm/legal-vault"]) expect(all).not.toContain(u);
    expect(all.every((u) => u.startsWith("/firm"))).toBe(true);
    expect(all).not.toContain("/firm/firm");
  });

  it("Growth gets marketing, not the sales system", () => {
    const g = urls([1, 2]);
    expect(g).toContain("/firm");
    expect(g).toContain("/firm/growth");
    expect(g).toContain("/firm/outreach/seo");
    expect(g).not.toContain("/firm/sales-pipeline");
    expect(g).not.toContain("/firm/salesmen");
  });

  it("Command Center gets the sales system, not marketing", () => {
    const c = urls([3]);
    expect(c).toContain("/firm/sales-pipeline");
    expect(c).toContain("/firm/won-clients");
    expect(c).toContain("/firm/salesmen-performance");
    expect(c).not.toContain("/firm/growth");
    expect(c.some((u) => u.includes("/outreach/"))).toBe(false);
  });

  it("speaks the firm's words", () => {
    const groups = firmNavGroups(adminGroups, [1, 2, 3], "insurance", "Shield Agency");
    expect(groups.map((g) => g.label)).toContain("Policyholders");
    const items = groups.flatMap((g) => g.items);
    expect(items.find((i) => i.url === "/firm/sales-pipeline")?.title).toBe("Prospects");
    expect(items.find((i) => i.url === "/firm/won-clients")?.title).toBe("Policyholders");
    expect(items.every((i) => !/NewLight/.test(i.title + i.description))).toBe(true);
  });
});

describe("moduleAllowed", () => {
  it("follows detail pages to their module", () => {
    expect(moduleAllowed("/firm/deals/123", [3])).toBe(true);
    expect(moduleAllowed("/firm/deals/123", [1, 2])).toBe(false);
    expect(moduleAllowed("/firm/pipeline/service", [1])).toBe(true);
    expect(moduleAllowed("/firm/outreach/ads", [1])).toBe(false);
    expect(moduleAllowed("/firm/outreach/ads", [2])).toBe(true);
    expect(moduleAllowed("/firm/billing", [1, 2, 3])).toBe(false);
    expect(moduleAllowed("/firm/unknown", [1, 2, 3])).toBe(false);
  });
});

describe("firmText", () => {
  it("swaps NewLight and client words", () => {
    expect(firmText("Every client's file", "ria", "Cedar")).toBe("Every household's file");
    expect(firmText("Every client's website", "ria", "Cedar", true)).toBe("Your firm's website");
    expect(firmText("Rankings for every client.", "ria", "Cedar", true)).toBe("Rankings for your firm.");
    expect(firmText("NewLight's logo", "ria", "Cedar")).toBe("Cedar's logo");
    expect(firmText("Won Clients", "insurance", "X")).toBe("Policyholders");
    expect(firmText("Deals by salesman", "ria", "X")).toBe("Prospects by salesman");
  });
});
