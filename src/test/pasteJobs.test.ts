import { describe, it, expect } from "vitest";
import { parsePaste, pasteWhyNow } from "@/lib/pasteJobs";
import { filterByPlatforms, compareSignalLeads, platformsOf, isMultiPlatform } from "@/lib/signalSources";

const INDEED = `Lead Financial Advisor
Harbor Point Wealth 4.3
Irvine, CA
$150,000 - $220,000 a year
Full-time
Posted 3 days ago

Associate Planner, CFP®
Cedar Lane Wealth
Remote in Raleigh, NC
Easy Apply
Just posted`;

const PEOPLE = `Jane Doe (she/her) · 2nd
Senior Financial Advisor at Big Wire Wealth
Ventura, CA

John Roe
Lead Advisor @ Summit Ridge Partners
Denver, CO`;

describe("pasted lists (Dec 23 2026)", () => {
  it("reads a pasted job list into firms with title, place, pay and posted", () => {
    const rows = parsePaste(INDEED, "jobs");
    expect(rows.length).toBe(2);
    expect(rows[0]).toMatchObject({ name: "Harbor Point Wealth", title: "Lead Financial Advisor", city: "Irvine", state: "CA", posted: "Posted 3 days ago" });
    expect(rows[0].pay).toMatch(/150,000/);
    expect(rows[1]).toMatchObject({ name: "Cedar Lane Wealth", city: "Raleigh", state: "NC", remote: true });
  });
  it("reads a pasted LinkedIn people search into candidates", () => {
    const rows = parsePaste(PEOPLE, "people");
    expect(rows.map((r) => [r.name, r.title, r.contact_name, r.state])).toEqual([
      ["Jane Doe", "Senior Financial Advisor", "Big Wire Wealth", "CA"], ["John Roe", "Lead Advisor", "Summit Ridge Partners", "CO"]]);
  });
  it("writes a why-now line with its source and no opening line", () => {
    const [r] = parsePaste(INDEED, "jobs");
    expect(pasteWhyNow(r, "indeed")).toBe("Posted 'Lead Financial Advisor' (Irvine, CA), Posted 3 days ago, $150,000 - $220,000 a year. Source: Indeed.");
  });
});

describe("platform lists (Dec 23 2026)", () => {
  const a = { signal_tier: "A", signal_origins: ["cfp_board"], last_signal_at: "2026-12-22" };
  const b = { signal_tier: "A", signal_origins: ["advizorpro"], last_signal_at: "2026-12-01" };
  const c = { signal_tier: "A", signal_origins: ["advizorpro", "indeed"], last_signal_at: "2026-11-01" };
  const d = { signal_tier: "B", signal_origins: ["advizorpro"], last_signal_at: "2026-12-23" };
  const old = { signal_tier: "C", signal_origins: null, lead_source: "signal" };
  it("older signal leads count as AdvizorPro; duplicates across platforms are flagged", () => {
    expect(platformsOf(old)).toEqual(["advizorpro"]);
    expect(isMultiPlatform(c)).toBe(true);
  });
  it("combine any lists; a lead on two platforms shows once", () => {
    expect(filterByPlatforms([a, b, c, d], ["cfp_board", "indeed"])).toEqual([a, c]);
    expect(filterByPlatforms([a, b, c, d], [])).toHaveLength(4);
  });
  it("orders by tier, then AdvizorPro-confirmed, then more platforms, then newest", () => {
    expect([a, b, c, d].sort(compareSignalLeads)).toEqual([c, b, a, d]);
  });
});
