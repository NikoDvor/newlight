import { describe, it, expect } from "vitest";
import { canContact, stateWindow, parseClock, MAX_ATTEMPTS_24H, isMobile } from "@/lib/voiceRules";
import { scoreLead, laneOf, todaysTen, assetsOf, whyToday } from "@/lib/leadScore";
import { columnsFor, modeOf, buildBriefing } from "@/lib/firmLeadColumns";
import { outcomesFor, PERSON_OUTCOMES, OUTCOMES, NO_CONNECT } from "@/lib/bdrOutcomes";
import { DEAD_LABELS } from "@/components/leadorg/touches";

// 2026-12-23 is a Wednesday. 17:00 UTC = 12:00 noon Eastern, 9:00 Pacific.
const NOON_ET = new Date("2026-12-23T17:00:00Z");
const LATE_ET = new Date("2026-12-24T02:30:00Z"); // 9:30pm Eastern
const SUNDAY_10AM_CT = new Date("2026-12-27T16:00:00Z"); // Sunday 10am Central

describe("voiceRules — who can be called now", () => {
  it("allows a normal call inside 8am–8pm their time", () => {
    const c = canContact({ channel: "call", state: "NY", now: NOON_ET, mode: "enforce" });
    expect(c.level).toBe("ok");
    expect(c.localLabel).toMatch(/12:00/);
  });
  it("outside hours: warns on NewLight's own Dialer; firm Dialers never block (Dec 31 2026)", () => {
    expect(canContact({ channel: "call", state: "FL", now: LATE_ET, mode: "warn" }).level).toBe("warn");
    expect(canContact({ channel: "call", state: "FL", now: LATE_ET, mode: "enforce" }).level).toBe("ok");
  });
  it("Texas Sunday starts at noon", () => {
    expect(stateWindow("TX", 0).start).toBe(12 * 60);
    expect(canContact({ channel: "call", state: "TX", now: SUNDAY_10AM_CT, mode: "warn" }).level).toBe("warn");
    expect(canContact({ channel: "call", state: "TX", now: SUNDAY_10AM_CT, mode: "enforce" }).level).toBe("ok");
  });
  it("3 attempts in 24h is the cap", () => {
    expect(canContact({ channel: "call", state: "NY", now: NOON_ET, attempts24h: MAX_ATTEMPTS_24H, mode: "warn" }).level).toBe("warn");
  });
  it("hard stops always block, even in warn mode", () => {
    for (const k of ["dnc", "optedOut", "medicareCold", "unlicensed"] as const)
      expect(canContact({ channel: "call", state: "NY", now: NOON_ET, mode: "warn", [k]: true }).level).toBe("block");
  });
  it("texting needs consent", () => {
    expect(canContact({ channel: "text", state: "NY", now: NOON_ET, mode: "enforce" }).reasons).toContain("No texting consent yet");
    expect(canContact({ channel: "text", state: "NY", now: NOON_ET, mode: "enforce", textConsent: true }).level).toBe("ok");
  });
  it("the firm's own window narrows the default", () => {
    expect(canContact({ channel: "call", state: "NY", now: NOON_ET, firmStart: "13:00", firmEnd: "17:00", mode: "warn" }).level).toBe("warn");
    expect(parseClock("9:30 PM")).toBe(21 * 60 + 30);
    expect(isMobile("Mobile")).toBe(true);
  });
});

describe("leadScore — gates, weights, reasons", () => {
  it("gates win over everything", () => {
    const r = scoreLead({ intake: { assets: "$1M–2M" } }, "ria", { dnc: true });
    expect(r.score).toBeNull();
    expect(r.blocked).toBe("Do not call");
  });
  it("an inbound $1M+ RIA lead with a rollover scores high, with reasons", () => {
    const r = scoreLead({ lead_source: "website form", created_at: NOON_ET.toISOString(), intake: { assets: "$1M–2M", trigger: "401(k) rollover", timeline: "Now", age_band: "60-64" } }, "ria", { now: NOON_ET });
    expect(r.score!).toBeGreaterThanOrEqual(60);
    expect(r.reasons[0]).toMatch(/\$1M\+ assets|Came in/);
  });
  it("insurance leads weight freshness and product", () => {
    const fresh = scoreLead({ lead_source: "EverQuote", created_at: new Date(NOON_ET.getTime() - 10 * 60_000).toISOString(), intake: { product_line: "Final expense", age_band: "65-74" } }, "insurance", { now: NOON_ET });
    const old = scoreLead({ lead_source: "aged list", created_at: "2026-10-01T00:00:00Z", intake: { product_line: "Final expense" } }, "insurance", { now: NOON_ET });
    expect(fresh.score!).toBeGreaterThan(old.score!);
  });
  it("plan sponsors score in business mode", () => {
    const r = scoreLead({ intake: { kind: "business", participants: 42, current_advisor: "None listed", decision_maker: "Dr. Lee", trigger: "Provider changed" } }, "ria", { now: NOON_ET });
    expect(r.reasons).toContain("No advisor on plan");
  });
  it("too many attempts lowers the score", () => {
    const base = { lead_source: "website form", intake: { assets: 600_000 } };
    expect(scoreLead(base, "ria", { attempts: 8 }).score!).toBeLessThan(scoreLead(base, "ria", { attempts: 1 }).score!);
    expect(assetsOf("$500k–1M")).toBe(500_000);
  });
});

describe("lanes and Today's 10", () => {
  const sc = (n: number) => ({ score: n, blocked: null, reasons: ["x"], parts: { fit: 0, intent: 0, timing: 0, reach: 0, penalty: 0 } });
  it("new inbound leads go to Call now; due callbacks next; blocked never", () => {
    expect(laneOf({ score: sc(10), createdAt: new Date(NOON_ET.getTime() - 60_000).toISOString(), callable: true, inbound: true, touched: false }, NOON_ET)).toBe("now");
    expect(laneOf({ score: sc(10), callbackAt: "2026-12-23T16:00:00Z", callable: true, inbound: false, touched: true }, NOON_ET)).toBe("callback");
    expect(laneOf({ score: { ...sc(0), score: null, blocked: "Do not call" }, callable: true, inbound: false, touched: false }, NOON_ET)).toBe("blocked");
    expect(laneOf({ score: sc(50), callable: false, inbound: false, touched: false }, NOON_ET)).toBe("later");
  });
  it("Today's 10 orders by lane, then score", () => {
    const rows = [
      { id: "a", lane: "ready" as const, score: sc(40) }, { id: "b", lane: "ready" as const, score: sc(90) },
      { id: "c", lane: "callback" as const, score: sc(5), callbackAt: "2026-12-23T10:00:00Z" }, { id: "d", lane: "blocked" as const, score: sc(99) },
      { id: "e", lane: "now" as const, score: sc(1), createdAt: NOON_ET.toISOString() },
    ];
    expect(todaysTen(rows).map((r) => r.id)).toEqual(["e", "c", "b", "a"]);
    expect(whyToday(rows[1])).toMatch(/Score 90/);
  });
});

describe("columns, briefing and person outcomes", () => {
  it("each financial firm type gets its own tailored columns", () => {
    expect(columnsFor("ria").map((c) => c.label)).toContain("Money in motion");
    expect(columnsFor("advisor").map((c) => c.label)).toContain("Approved channel");
    expect(columnsFor("hybrid").map((c) => c.label)).toContain("Advisory or brokerage?");
    expect(columnsFor("insurance").map((c) => c.label)).toContain("Product line");
    expect(columnsFor("ria", "business").map((c) => c.label)).toContain("Participants");
    expect(modeOf({ intake: { participants: 10 } })).toBe("business");
  });
  it("the briefing uses only facts on the lead", () => {
    const b = buildBriefing({ owner_name: "Jane Ruiz", lead_source: "website form", why_now: "Retiring in March", intake: { assets: "$1M–2M" } }, "ria", { localTime: "2:14 PM" });
    expect(b.header).toContain("Jane Ruiz");
    expect(b.facts.find((f) => f.label === "Investable assets")?.value).toBe("$1M–2M");
    expect(b.facts.some((f) => f.label === "Has an advisor?")).toBe(false);
    expect(b.avoid.join(" ")).toMatch(/returns/);
  });
  it("financial firms get the person outcome list; dead and no-connect labels stay consistent", () => {
    for (const t of ["ria", "advisor", "hybrid", "insurance"]) expect(outcomesFor(t)).toBe(PERSON_OUTCOMES);
    expect(outcomesFor(null)).toBe(OUTCOMES);
    for (const o of PERSON_OUTCOMES.filter((x) => x.category === "no_contact")) expect(NO_CONNECT.has(o.label)).toBe(true);
    expect(DEAD_LABELS).toEqual(expect.arrayContaining(["not interested", "already have someone"]));
  });
});
