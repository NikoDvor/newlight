import { describe, expect, it } from "vitest";
import { countByStatus, deletable, demoStatus, organizeDemos, QUIET_DAYS, type DemoRow } from "@/lib/prospectDemos";

const NOW = new Date("2026-12-17T18:00:00Z").getTime();
const day = 86400000;
const iso = (offsetDays: number) => new Date(NOW + offsetDays * day).toISOString();
const row = (id: string, p: Partial<DemoRow> = {}): DemoRow => ({
  client_id: id, business_name: id.toUpperCase(), firm_type: "ria", created_at: iso(-2), lead_id: `l-${id}`, rep_id: "r1", rep_name: "Dana Reyes",
  lead_state: "active", released: false, next_meeting: null, last_meeting: iso(-1), paid: false, ...p,
});

describe("demoStatus", () => {
  it("paid comes first, even if the lead looks lost", () => {
    expect(demoStatus(row("a", { paid: true, lead_state: "dead", released: true }), NOW)).toBe("ready");
  });
  it("released, dead or unlinked leads are clutter", () => {
    expect(demoStatus(row("a", { released: true }), NOW)).toBe("cleanup");
    expect(demoStatus(row("a", { lead_state: "dead" }), NOW)).toBe("cleanup");
    expect(demoStatus(row("a", { lead_id: null }), NOW)).toBe("cleanup");
  });
  it("an upcoming meeting keeps it", () => {
    expect(demoStatus(row("a", { next_meeting: iso(2), last_meeting: iso(-60) }), NOW)).toBe("upcoming");
  });
  it("met recently is following up; nothing for a while is quiet", () => {
    expect(demoStatus(row("a", { last_meeting: iso(-(QUIET_DAYS - 1)) }), NOW)).toBe("met");
    expect(demoStatus(row("a", { last_meeting: iso(-(QUIET_DAYS + 1)) }), NOW)).toBe("quiet");
    expect(demoStatus(row("a", { last_meeting: null, created_at: iso(-(QUIET_DAYS + 5)) }), NOW)).toBe("quiet");
  });
});

describe("deletable", () => {
  it("never a paid prospect's demo", () => {
    expect(deletable(row("a", { paid: true }), NOW)).toBe(false);
    expect(deletable(row("a", { released: true }), NOW)).toBe(true);
  });
});

describe("organizeDemos", () => {
  const rows = [
    row("alpha", { created_at: iso(-5), next_meeting: iso(3) }),
    row("bravo", { created_at: iso(-1), rep_id: "r2", rep_name: "Sam Lee", next_meeting: iso(1) }),
    row("charlie", { created_at: iso(-9), released: true }),
  ];
  it("searches by firm or salesman name", () => {
    expect(organizeDemos(rows, { q: "sam" }, NOW).map((d) => d.client_id)).toEqual(["bravo"]);
    expect(organizeDemos(rows, { q: "CHAR" }, NOW).map((d) => d.client_id)).toEqual(["charlie"]);
  });
  it("filters by status and salesman", () => {
    expect(organizeDemos(rows, { filter: "cleanup" }, NOW).map((d) => d.client_id)).toEqual(["charlie"]);
    expect(organizeDemos(rows, { rep: "r1" }, NOW).map((d) => d.client_id)).toEqual(["alpha", "charlie"]);
  });
  it("sorts newest, oldest, by next meeting (none last) and by name", () => {
    expect(organizeDemos(rows, {}, NOW).map((d) => d.client_id)).toEqual(["bravo", "alpha", "charlie"]);
    expect(organizeDemos(rows, { sort: "oldest" }, NOW).map((d) => d.client_id)).toEqual(["charlie", "alpha", "bravo"]);
    expect(organizeDemos(rows, { sort: "meeting" }, NOW).map((d) => d.client_id)).toEqual(["bravo", "alpha", "charlie"]);
    expect(organizeDemos(rows, { sort: "name" }, NOW).map((d) => d.client_id)).toEqual(["alpha", "bravo", "charlie"]);
  });
  it("counts each status", () => {
    expect(countByStatus(rows, NOW)).toEqual({ all: 3, ready: 0, upcoming: 2, met: 0, quiet: 0, cleanup: 1 });
  });
});
