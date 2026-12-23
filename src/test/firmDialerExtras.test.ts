import { describe, it, expect } from "vitest";
import { speedBoard, fmtMinutes, matchClients, emailDomain, companyKey, leadJourney, pickVisitor, bookingUrl, followUpDrafts, fillTemplate, mailtoHref, consentCsv, stateCounts, STATE_TILES } from "@/lib/firmDialerExtras";

const T = (m: number) => new Date(Date.UTC(2026, 11, 22, 15, m)).toISOString();

describe("speed board", () => {
  const leads = [
    { id: "a", user_id: "u1", created_at: T(0), contact_basis: "inquiry" },
    { id: "b", user_id: "u1", created_at: T(0), lead_source: "Google Ads" },
    { id: "c", user_id: "u2", created_at: T(0), lead_source: "pool" },
    { id: "d", user_id: "u2", created_at: T(0), contact_basis: "inquiry" },
  ];
  const outcomes = [
    { lead_id: "a", bdr_user_id: "u1", outcome: "Didn't Answer", logged_at: T(2) },
    { lead_id: "a", bdr_user_id: "u1", outcome: "Booked a Meeting", logged_at: T(30) },
    { lead_id: "b", bdr_user_id: "u1", outcome: "Not Interested", logged_at: T(10) },
    { lead_id: "c", bdr_user_id: "u2", outcome: "Left a Voicemail", logged_at: T(50) },
  ];
  const rows = speedBoard(leads, outcomes, [{ user_id: "u1", created_at: T(30) }, { user_id: "u1", created_at: T(31), reschedule_count: 1 }], new Date(T(-60)), new Date(T(120)));
  it("measures first-call minutes on inbound leads only", () => {
    const u1 = rows.find((r) => r.userId === "u1")!;
    expect(u1.medianFirstMin).toBe(6);
    expect(u1.within5).toBe(0.5);
    expect(u1.contactRate).toBeCloseTo(2 / 3);
    expect(u1.meetings).toBe(1);
    const u2 = rows.find((r) => r.userId === "u2")!;
    expect(u2.inbound).toBe(1);
    expect(u2.medianFirstMin).toBeNull();
    expect(u2.untouched).toBe(1);
  });
  it("sorts fastest first and formats minutes", () => {
    expect(rows[0].userId).toBe("u1");
    expect(fmtMinutes(0.4)).toBe("<1 min");
    expect(fmtMinutes(90)).toBe("1.5 h");
    expect(fmtMinutes(null)).toBe("—");
  });
});

describe("your client works there", () => {
  const hh = [
    { id: "h1", name: "Acme Manufacturing", kind: "business", status: "client" },
    { id: "h2", name: "The Lees", primary_email: "jlee@acmemfg.com", status: "client" },
    { id: "h3", name: "The Ortizes", notes: "Works at Acme Manufacturing as CFO" },
    { id: "h4", name: "Gmail folks", primary_email: "x@gmail.com" },
  ];
  it("matches by work email domain, same business and notes", () => {
    const m = matchClients({ business_name: "Acme Manufacturing, Inc.", owner_name: "Pat Kim", email: "pat@acmemfg.com" }, hh, []);
    expect(m.map((x) => x.householdId).sort()).toEqual(["h1", "h2", "h3"]);
    expect(m.find((x) => x.householdId === "h3")!.strength).toBe("medium");
  });
  it("ignores free mail and person-only leads", () => {
    expect(emailDomain("a@gmail.com")).toBeNull();
    expect(matchClients({ business_name: "Pat Kim", owner_name: "Pat Kim", email: "pat@gmail.com" }, hh, [])).toEqual([]);
  });
  it("matches household members' email", () => {
    const m = matchClients({ business_name: "Zeta Labs", owner_name: "A", email: "a@zeta.io" }, [{ id: "h9", name: "The Parks" }], [{ household_id: "h9", full_name: "Min Park", email: "min@zeta.io" }]);
    expect(m[0].why).toMatch(/Min Park/);
  });
  it("normalizes company names", () => { expect(companyKey("The Acme & Sons, LLC")).toBe("acme and sons"); });
});

describe("lead journey", () => {
  it("uses ad and campaign facts on the lead", () => {
    const j = leadJourney({ vendor: "Google Ads", received_at: T(0), intake: { campaign_id: "123", pipe: "webhook", their_words: "Need help" } });
    expect(j[0].label).toBe("Clicked a Google ad");
    expect(j.at(-1)!.detail).toContain("Need help");
  });
  it("adds the matched visitor's pages", () => {
    const ev = [
      { event_type: "pageview", path: "/", utm_source: "facebook", utm_campaign: "retire", visitor_id: "v1", created_at: T(0) },
      { event_type: "pageview", path: "/retirement", visitor_id: "v1", created_at: T(1) },
      { event_type: "form_submit", form_name: "Free review", visitor_id: "v1", created_at: T(2) },
    ];
    expect(pickVisitor(ev, T(3))).toBe("v1");
    expect(pickVisitor([...ev, { event_type: "form_submit", visitor_id: "v2", created_at: T(3) }], T(3))).toBeNull();
    const j = leadJourney({ created_at: T(3) }, ev);
    expect(j.map((s) => s.label)).toEqual(["Came from a campaign", "Viewed 2 pages", 'Filled in "Free review"']);
  });
});

describe("booking and follow-ups", () => {
  it("builds the firm booking link", () => {
    expect(bookingUrl("https://newlight-app.com/", { booking_slug: "jane-ruiz" })).toBe("https://newlight-app.com/meet/jane-ruiz");
    expect(bookingUrl("https://x.com", null)).toBeNull();
  });
  it("drafts by outcome with no risky claims", () => {
    const d = followUpDrafts("ria", "Left a Voicemail", { name: "Sam Lee", rep: "Jo", firm: "Cedar", link: "https://l" });
    expect(d[0].key).toBe("missed");
    expect(d[0].body).toContain("Hi Sam,");
    expect(d[0].body).toContain("https://l");
    for (const x of d) expect(x.body).not.toMatch(/guarantee|best|top|returns/i);
  });
  it("fills approved templates and builds mailto", () => {
    expect(fillTemplate("Hi {first_name}, book: {booking_link} {other}", { name: "Ann Park", link: "L" })).toBe("Hi Ann, book: L {other}");
    expect(mailtoHref("a@b.com", "Hi there", "x&y")).toBe("mailto:a%40b.com?subject=Hi%20there&body=x%26y");
  });
});

describe("exports and map", () => {
  it("writes consent evidence CSV", () => {
    const csv = consentCsv([{ received_at: T(0), pipe: "webhook", vendor: "V", status: "added", is_test: false, normalized: { name: "A, B", intake: { consent_cert: "https://cert" } } }]);
    expect(csv.split("\n")[1]).toContain('"A, B"');
    expect(csv).toContain("https://cert");
  });
  it("counts states and has every state tile once", () => {
    expect(stateCounts([{ state: "tx" }, { state: "TX" }, { state: "" }])).toEqual({ TX: 2 });
    const names = STATE_TILES.map((t) => t[0]);
    expect(new Set(names).size).toBe(51);
    expect(new Set(STATE_TILES.map((t) => `${t[1]},${t[2]}`)).size).toBe(51);
  });
});

import { nextInSession, outcomeLoggedSince } from "@/lib/firmDialerExtras";
describe("power session", () => {
  it("skips leads that can't be called and ends", () => {
    const ok = (id: string) => id !== "b";
    expect(nextInSession(["a", "b", "c"], 0, ok)).toBe(2);
    expect(nextInSession(["a", "b", "c"], 2, ok)).toBe(-1);
    expect(nextInSession(["a", "b"], -1, ok)).toBe(0);
    expect(outcomeLoggedSince(3, 2)).toBe(true);
    expect(outcomeLoggedSince(2, 2)).toBe(false);
  });
});
