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
    expect(demoSeats("ria").map((s) => s.label)).toEqual(["Advisor", "Compliance"]);
    expect(demoSeats("advisor").map((s) => s.label)).toEqual(["Broker", "Compliance"]);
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
  it("pins Dashboard and Dialer, then a Lead Organization dropdown and dropdowns of two or more pages", () => {
    const g = firmNav("ria", [1, 2, 3], "Sales rep (licensed)");
    expect(g[0].ungrouped).toBe(true);
    expect(g[0].modules.map((m) => m.key)).toEqual(["my-today", "my-dialer"]);
    expect(g.slice(1).map((x) => x.label)).toEqual(["Lead Organization", "Meetings & Clients", "Closing & Results", "Training & Rules"]);
    // Dec 31 2026 (Niko): their own pipeline, follow-ups and meetings, then their lead lists.
    expect(g[1].modules.map((m) => m.title)).toEqual(["Pipeline & Overview", "Follow-ups", "My Meetings", "My Leads", "Get Leads"]);
    expect(g[1].modules.map((m) => m.path)).toContain("my/lead-organization?tab=followups");
    for (const x of g.slice(1)) expect(x.modules.length).toBeGreaterThanOrEqual(2);
    expect(g[4].modules.map((m) => m.key)).toContain("library");
    const b = firmNav("advisor", [1, 2, 3], "Broker (registered rep / producer)");
    expect(b.find((x) => x.label === "Meetings & Clients")!.modules.map((m) => m.key)).toContain("households");
    for (const t of ["insurance", "hybrid", "recruiter"] as const) for (const x of firmNav(t, [1, 2, 3], "Sales rep (licensed)").filter((x) => !x.ungrouped)) expect(x.modules.length).toBeGreaterThanOrEqual(2);
  });
  it("leaves other positions' sections alone", () => {
    expect(firmNav("ria", [1, 2, 3], "Marketing").map((x) => x.label)).not.toContain("Training & Rules");
  });
});

import { positionName } from "@/lib/firmModules";
describe("niche names and the compliance layout (Dec 26 2026)", () => {
  it("names the three built-in positions by niche", () => {
    expect(positionName("Broker (registered rep / producer)", "advisor")).toBe("Broker");
    expect(positionName("Sales rep (licensed)", "ria")).toBe("Advisor");
    expect(positionName("Writing agent (producer)", "insurance")).toBe("Agent");
    expect(positionName("Business development (sales rep)", "recruiter")).toBe("Recruiter");
    expect(positionName("Agency owner / principal", "insurance")).toBe("Owner");
    expect(positionName("Compliance / supervising principal", "advisor")).toBe("Compliance principal");
    expect(positionName("Paraplanner", "ria")).toBe("Paraplanner");
  });
  it("gives compliance one flat list that opens on the Approval Queue", () => {
    for (const t of ["ria", "advisor", "hybrid", "insurance", "recruiter"] as const) {
      const pos = firmNav(t, [1, 2, 3], null).length && (t === "advisor" ? "Compliance / supervising principal" : t === "insurance" ? "Compliance" : t === "recruiter" ? "Compliance / HR" : "Chief compliance officer (CCO)");
      const g = firmNav(t, [1, 2, 3], pos as string);
      expect(g).toHaveLength(1);
      expect(g[0].ungrouped).toBe(true);
      expect(g[0].modules[0].key).toBe("approvals");
      expect(positionHome(pos as string)).toBe("/firm/compliance/approvals");
    }
  });
});

import { viewAsParts, SELLS_SUFFIX } from "@/lib/firmViewAs";
import { demoSeats as seatsFor } from "@/lib/demoAccounts";
describe("recruiter demo opens as the live owner (Dec 30 2026)", () => {
  it("previews can carry 'works own leads'", () => {
    expect(viewAsParts("Agency owner / principal" + SELLS_SUFFIX)).toEqual({ position: "Agency owner / principal", sells: true });
    expect(viewAsParts("Compliance")).toEqual({ position: "Compliance", sells: false });
    expect(viewAsParts(null)).toEqual({ position: null, sells: false });
  });
  it("the recruiter demo's first seat is the owner who works his own leads", () => {
    const s = seatsFor("recruiter");
    expect(s[0].label).toBe("Owner");
    expect(viewAsParts(s[0].position).sells).toBe(true);
    expect(seatsFor("ria")[0].label).not.toBe("Owner");
  });
});
