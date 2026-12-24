import { describe, it, expect } from "vitest";
import { pickDemos, demoLabel } from "@/lib/demoAccounts";

describe("demo accounts in the switcher", () => {
  it("picks one per type, sales demo first, in a fixed order", () => {
    const rows = [
      { id: "r", firm_type: "recruiter", business_name: "Squarely Financial" },
      { id: "a2", firm_type: "advisor", business_name: "B", sales_demo: false },
      { id: "a1", firm_type: "advisor", business_name: "Z", sales_demo: true },
      { id: "x", firm_type: "ria", business_name: "Cedar", sales_demo: true },
    ];
    expect(pickDemos(rows).map((r) => r.id)).toEqual(["x", "a1", "r"]);
    expect(demoLabel("insurance")).toBe("Insurance");
  });
});

import { demoSeats } from "@/lib/demoAccounts";
import { positionHome, positionAccess, isSalesperson, firmPositions } from "@/lib/firmModules";
import { BROKER_ROLE } from "@/lib/firmActivation";
describe("demo seats and the broker position", () => {
  it("offers sales everywhere and broker on broker-dealer and hybrid demos", () => {
    expect(demoSeats("ria").map((s) => s.label)).toEqual(["Sales"]);
    expect(demoSeats("advisor").map((s) => s.label)).toEqual(["Sales", "Broker"]);
    expect(demoSeats("hybrid").map((s) => s.position)).toContain(BROKER_ROLE);
    expect(demoSeats("insurance")[0].position).toBe("Writing agent (producer)");
  });
  it("the broker works own leads plus their book, and is a salesperson for the own-leads rule", () => {
    const a = positionAccess(BROKER_ROLE).access as string[];
    expect(a).toContain("my-dialer");
    expect(a).toContain("households");
    expect(a).not.toContain("positions");
    expect(isSalesperson(BROKER_ROLE)).toBe(true);
    expect(firmPositions("advisor")).toContain(BROKER_ROLE);
    expect(firmPositions("ria")).not.toContain(BROKER_ROLE);
  });
  it("lands salespeople on My Work and others on the dashboard", () => {
    expect(positionHome("Sales rep (licensed)")).toBe("/firm/my");
    expect(positionHome(BROKER_ROLE)).toBe("/firm/my");
    expect(positionHome("Owner / principal")).toBe("/firm");
    expect(positionHome("Marketing")).toBe("/firm");
    expect(positionHome(null)).toBe("/firm");
  });
});

import { firmNav } from "@/lib/firmModules";
describe("salesperson sidebar", () => {
  it("has three sections: My Work, Clients, Tools & rules", () => {
    const g = firmNav("ria", [1, 2, 3], "Sales rep (licensed)");
    expect(g.map((x) => x.label)).toEqual(["My Work", "Clients", "Tools & rules"]);
    expect(g[0].modules.map((m) => m.key)).toContain("my-dialer");
    expect(g[2].modules.map((m) => m.key)).toContain("library");
    const b = firmNav("advisor", [1, 2, 3], "Broker (registered rep / producer)");
    expect(b[1].modules.map((m) => m.key)).toContain("households");
  });
  it("leaves other positions' sections alone", () => {
    expect(firmNav("ria", [1, 2, 3], "Marketing").map((x) => x.label)).not.toContain("Tools & rules");
  });
});
