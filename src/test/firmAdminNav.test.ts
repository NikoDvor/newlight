import { describe, it, expect } from "vitest";
import { firmNavGroups, firmSteps, firmText, moduleAllowed } from "@/lib/firmAdminNav";
import { firmNav, firmPositions, moduleForPath, pathAllowed, positionAccess } from "@/lib/firmModules";

const urls = (steps: number[], type: any = "ria", position?: string) => firmNavGroups(type, steps, position).flatMap((g) => g.items.map((i) => i.url));
const labels = (steps: number[], type: any = "ria") => firmNavGroups(type, steps).map((g) => g.label);

describe("firmSteps", () => {
  it("uses Activation Meeting (4) steps, else the package", () => {
    expect(firmSteps([3, 1], "growth")).toEqual([1, 3]);
    expect(firmSteps(null, "growth")).toEqual([1, 2]);
    expect(firmSteps([], "command_center")).toEqual([3]);
    expect(firmSteps(null, null)).toEqual([1, 2, 3]);
  });
});

describe("firm sidebar by package", () => {
  it("every package gets the dashboard, compliance, positions and firm settings", () => {
    for (const s of [[1, 2], [3], [1, 2, 3]]) {
      const l = labels(s);
      expect(l).toContain("Compliance");
      expect(l).toContain("Team");
      expect(l).toContain("System");
      expect(urls(s)).toContain("/firm");
    }
  });

  it("Growth: Outreach (Step One + Step Two), no sales system", () => {
    const l = labels([1, 2]);
    expect(l).toContain("Outreach");
    const out = firmNavGroups("ria", [1, 2]).find((g) => g.label === "Outreach")!;
    expect(out.sections!.map((x) => x.label)).toEqual(["Get found", "Fill the calendar"]);
    expect(l).not.toContain("Sales");
    expect(urls([1, 2])).not.toContain("/firm/sales-pipeline");
    expect(urls([1, 2])).not.toContain("/firm/salesmen");
  });

  it("Command Center: Sales + Households + team modules, no marketing", () => {
    const l = labels([3]);
    expect(l).toEqual(expect.arrayContaining(["Sales", "Households", "Team"]));
    expect(l).not.toContain("Outreach");
    expect(urls([3])).toContain("/firm/salesmen-performance");
    expect(urls([3])).not.toContain("/firm/clients/referrals");
    expect(urls([3])).not.toContain("/firm/compliance/reviews");
  });

  it("groups in working order (Dec 31 2026 reorg): work, clients, team, marketing, then rules and settings", () => {
    expect(labels([1, 2, 3])).toEqual(["Dashboard", "Sales", "Households", "Team", "Outreach", "Compliance", "System"]);
    const items = firmNavGroups("recruiter", [1, 2, 3], null, null, true).flatMap((g) => g.items.map((i) => i.title));
    expect(items.filter((t) => /Lead Organization/.test(t))).toEqual(["My Lead Organization", "Team Lead Organization"]);
  });

  it("Enterprise gets referrals", () => {
    expect(urls([1, 2, 3])).toContain("/firm/clients/referrals");
  });

  it("never shows NewLight-only modules", () => {
    const all = urls([1, 2, 3]);
    for (const u of ["/firm/billing", "/firm/clients", "/firm/firm-activation", "/firm/packages-pricing", "/firm/contractors", "/firm/commissions", "/firm/legal-vault", "/firm/team"]) expect(all).not.toContain(u);
  });

  it("insurance speaks its words", () => {
    const groups = firmNavGroups("insurance", [1, 2, 3]);
    expect(groups.map((g) => g.label)).toContain("Policyholders");
    const items = groups.flatMap((g) => g.items);
    expect(items.find((i) => i.url === "/firm/clients/households")?.title).toBe("Policyholders");
    expect(items.find((i) => i.url === "/firm/clients/holdings")?.title).toBe("Policies & Renewals");
    expect(items.every((i) => !/NewLight/.test(i.title + i.description))).toBe(true);
  });

  it("broker-dealer firms get the second approval step", () => {
    const d = (t: any) => firmNav(t, [3]).flatMap((g) => g.modules).find((m) => m.key === "approvals")?.description || "";
    expect(d("advisor")).toMatch(/broker-dealer/);
    expect(d("ria")).not.toMatch(/broker-dealer/);
  });
});

describe("positions", () => {
  it("owner first, then the firm type's positions", () => {
    expect(firmPositions("ria")[0]).toBe("Owner / principal");
    expect(firmPositions("insurance")[0]).toBe("Agency owner / principal");
  });

  it("each position opens only what the job needs", () => {
    expect(positionAccess("Owner / principal").access).toBe("all");
    const booker = urls([1, 2, 3], "ria", "Booker / assistant (unlicensed)");
    expect(booker).toContain("/firm/my/dialer");
    expect(booker).toContain("/firm/my/lead-organization");
    expect(booker).not.toContain("/firm/lead-organization");
    expect(booker).not.toContain("/firm/statistics");
    expect(booker).not.toContain("/firm/compliance/approvals");
    const cco = urls([1, 2, 3], "ria", "Chief compliance officer (CCO)");
    expect(cco).toContain("/firm/compliance/approvals");
    expect(cco).toContain("/firm/compliance/exam-export");
    expect(cco).not.toContain("/firm/outreach/ads");
    const mkt = urls([1, 2, 3], "ria", "Marketing");
    expect(mkt).toContain("/firm/outreach/ads");
    expect(mkt).not.toContain("/firm/won-clients");
  });

  it("My Work is for salespeople only, never part of an owner's 'everything'", () => {
    expect(urls([3], "ria")).not.toContain("/firm/my");
    expect(urls([3], "ria", "Owner / principal")).not.toContain("/firm/my/dialer");
    expect(urls([3], "ria", "Sales rep (licensed)")).toContain("/firm/my");
    expect(pathAllowed("/firm/my/dialer", "ria", [3], "Sales rep (licensed)")).toBe(true);
    expect(pathAllowed("/firm/my/generic", "ria", [3], "Sales rep (licensed)")).toBe(true);
    expect(pathAllowed("/firm/my/dialer", "ria", [1, 2], "Sales rep (licensed)")).toBe(false);
  });

  it("the broker-dealer supervising principal is a compliance position, not an owner", () => {
    expect(positionAccess("Broker-dealer supervising principal").access).not.toBe("all");
  });

  it("position limits stack on the package", () => {
    expect(urls([1, 2], "ria", "Sales rep (licensed)")).not.toContain("/firm/sales-pipeline");
  });
});

describe("paths", () => {
  it("detail pages open with their module", () => {
    expect(moduleForPath("/firm/deals/123", "ria")?.key).toBe("prospects");
    expect(moduleForPath("/firm/pipeline/service", "ria")?.key).toBe("insights");
    expect(moduleForPath("/firm/won-clients/abc", "ria")?.key).toBe("households");
    expect(moduleForPath("/firm/nope", "ria")).toBeNull();
  });

  it("checks package and position", () => {
    expect(pathAllowed("/firm/deals/1", "ria", [3])).toBe(true);
    expect(pathAllowed("/firm/deals/1", "ria", [1, 2])).toBe(false);
    expect(pathAllowed("/firm/outreach/ads", "ria", [1])).toBe(false);
    expect(pathAllowed("/firm/outreach/ads", "ria", [2])).toBe(true);
    expect(pathAllowed("/firm/deals/1", "ria", [3], "Booker / assistant (unlicensed)")).toBe(false);
    expect(moduleAllowed("/admin/branding", [3], "ria")).toBe(true);
    expect(moduleAllowed("/admin/packages-pricing", [1, 2, 3], "ria")).toBe(false);
  });
});

describe("firmText", () => {
  it("swaps NewLight and client words", () => {
    expect(firmText("Every client's file", "ria", "Cedar")).toBe("Every household's file");
    expect(firmText("Every client's website", "ria", "Cedar", true)).toBe("Your firm's website");
    expect(firmText("NewLight's logo", "ria", "Cedar")).toBe("Cedar's logo");
    expect(firmText("Won Clients", "insurance", "X")).toBe("Policyholders");
    expect(firmText("Deals by salesman", "ria", "X")).toBe("Prospects by advisor");
  });
});
