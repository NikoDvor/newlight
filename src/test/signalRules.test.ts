import { describe, it, expect } from "vitest";
import { normalizeSignalLead, normalizeClosure, stackSignals, normalizeSignal, tierForType, whyNowLine } from "@/lib/signalLeads";
import { missedMorning } from "@/components/firm/SignalLeadsPanel";

describe("signal leads (Dec 23 2026)", () => {
  it("tiers by signal type", () => {
    expect(tierForType("advisor_left")).toBe("A");
    expect(tierForType("fast_growth")).toBe("B");
    expect(tierForType("tenure_milestone")).toBe("C");
    expect(tierForType("search_match")).toBe("match");
  });
  it("why-now line carries the event, date and source; no opening lines", () => {
    expect(whyNowLine({ label: "Lost Jane Doe ($420M book) to Pacific Crest", date: "2026-12-18", source: "AdvizorPro advisor moves" }))
      .toBe("Lost Jane Doe ($420M book) to Pacific Crest on Dec 18. Source: AdvizorPro advisor moves.");
  });
  it("one lead per firm: signals stack strongest first and set the tier", () => {
    const l = normalizeSignalLead({ list: "firm", name: "Harbor Point Wealth", crd: "CRD 12345", phone: "+1 (805) 555-0101", state: "ca",
      signals: [{ type: "fast_growth", label: "AUM up 30%", date: "2026-12-01", source: "AdvizorPro" }, { type: "job_post", label: "Posted 'Lead Advisor, Irvine'", date: "2026-12-20", source: "careers page" }, { type: "job_post", label: "dup", date: "2026-12-20" }] })!;
    expect(l.tier).toBe("A");
    expect(l.signals.map((s) => s.type)).toEqual(["job_post", "fast_growth"]);
    expect(l.why_now.split("\n")[0]).toMatch(/^Posted 'Lead Advisor, Irvine' on Dec 20\. Source: careers page\.$/);
    expect(l.crd).toBe("12345"); expect(l.phone10).toBe("8055550101"); expect(l.state).toBe("CA"); expect(l.last_signal_at).toBe("2026-12-20");
  });
  it("never keeps age, gender or birth dates", () => {
    const l = normalizeSignalLead({ list: "candidate", name: "Alex", firm: "Big Wire", columns: { estimated_age: 52, gender: "M", birth_date: "1970-01-01", years_at_firm: 9 } })!;
    expect(Object.keys(l.columns)).toEqual(["years_at_firm", "current_firm"]);
    expect(l.list).toBe("candidate");
    expect(l.tier).toBe("best_fit");
  });
  it("rejects nameless leads and unknown closures", () => {
    expect(normalizeSignalLead({ list: "firm" })).toBeNull();
    expect(normalizeClosure({ kind: "nope", crd: "1" })).toBeNull();
    expect(normalizeClosure({ kind: "position_filled" })).toBeNull();
    expect(normalizeClosure({ kind: "position_filled", crd: "77", detail: "Sam joined", date: "2026-12-22" })).toMatchObject({ kind: "position_filled", crd: "77" });
  });
  it("stacking drops repeats", () => {
    const a = normalizeSignal({ type: "breakaway", label: "Team left", date: "2026-12-20" })!;
    expect(stackSignals([a, a]).length).toBe(1);
  });
  it("flags a missed morning only on dialing days after 8 AM", () => {
    const wed10am = new Date("2026-12-23T18:00:00Z"); // 10 AM in LA, Wednesday
    expect(missedMorning(null, wed10am)).toBe(true);
    expect(missedMorning("2026-12-23T14:05:00Z", wed10am)).toBe(false);
    expect(missedMorning(null, new Date("2026-12-23T15:00:00Z"))).toBe(false); // 7 AM
    expect(missedMorning(null, new Date("2026-12-27T20:00:00Z"))).toBe(false); // Sunday
  });
});
