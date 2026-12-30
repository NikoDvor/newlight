import { describe, expect, it } from "vitest";
import { firmAlerts, isPullDay, setupItems, setupProgress, type FirmFacts } from "@/lib/firmSetupBoard";

const now = new Date("2026-12-26T12:00:00Z");
const base: FirmFacts = {
  firmType: "ria", sells: true, now, logo: false, teamTotal: 3, teamInvited: 1, teamSignedIn: 1, teamNeverSignedIn: [],
  sellers: 2, sellerCalendars: 1, sellerRooms: 0, approvedWording: 0, dncCheckedOn: null, leads: 0, texting: null,
  inAppCalling: false, voiceNumbers: 0, intakeSources: 0, intakeReceiving: 0, currentCrm: "Wealthbox", crmConnected: false, crmError: null,
  listings: 0, disclosures: false, trainingItems: 0, autopilotOn: false, sponsorFeedLoaded: false, emailDomain: "", sendingStatus: null,
  dnsBy: "", dnsItEmail: "", appDomain: "", lookNotesOpen: false, manualDone: {},
  approvalsWaitingOld: 0, approvalsChanges: 0, intakeReview: 0, monitorOverdue: 0, supportOpen: 0, lastSignIn: "2026-12-25T00:00:00Z", dials7: 0, leads7: 0,
};

describe("done-for-you setup board", () => {
  it("lists what NewLight still has to do, owned by NewLight", () => {
    const items = setupItems(base);
    expect(items.every((i) => i.owner === "newlight")).toBe(true);
    expect(items.find((i) => i.k === "dnc")?.done).toBe(false);
    expect(items.find((i) => i.k === "crm")?.note).toMatch(/token/i);
    expect(setupProgress(items).done).toBe(0);
  });
  it("adds domain items with who adds the records, and manual ticks", () => {
    const items = setupItems({ ...base, emailDomain: "mail.cedar.com", dnsBy: "their_it", dnsItEmail: "it@cedar.com", appDomain: "app.cedar.com", manualDone: { app_domain: "2026-12-26" } });
    expect(items.find((i) => i.k === "email_domain")?.note).toContain("it@cedar.com");
    expect(items.find((i) => i.k === "app_domain")?.done).toBe(true);
  });
  it("skips sales items for growth-only firms and CRM when they have none", () => {
    const items = setupItems({ ...base, sells: false, currentCrm: "none" });
    expect(items.map((i) => i.k)).not.toContain("calendars");
    expect(items.map((i) => i.k)).not.toContain("crm");
  });
  it("raises alerts for problems inside the firm", () => {
    const a = firmAlerts({ ...base, crmError: "401 unauthorized", approvalsWaitingOld: 2, teamNeverSignedIn: ["Ann", "Bo"], leads: 5 });
    expect(a.map((x) => x.k)).toEqual(expect.arrayContaining(["crm", "approvals", "logins", "nodials"]));
    expect(a.find((x) => x.k === "crm")?.level).toBe("red");
    expect(firmAlerts({ ...base, lastSignIn: "2026-12-01T00:00:00Z" }).map((x) => x.k)).toContain("quiet");
  });
  it("recruiter AdvizorPro alerts: nothing pulled, strong signals, candidate moved", () => {
    const r = { ...base, firmType: "recruiter", pullOn: true, pullDayToday: true, now: new Date("2026-12-26T13:00:00"), signals24h: 0, strong24h: 0, moved24h: 0 };
    expect(firmAlerts(r).find((x) => x.k === "pull")?.level).toBe("red");
    expect(firmAlerts({ ...r, now: new Date("2026-12-26T09:00:00") }).some((x) => x.k === "pull")).toBe(false);
    expect(firmAlerts({ ...r, pullDayToday: false }).some((x) => x.k === "pull")).toBe(false);
    const k = firmAlerts({ ...r, signals24h: 4, strong24h: 2, moved24h: 1 }).map((x) => x.k);
    expect(k).toEqual(expect.arrayContaining(["strong", "moved"]));
    expect(k).not.toContain("pull");
    expect(firmAlerts({ ...r, firmType: "ria" }).some((x) => x.k === "pull")).toBe(false);
  });
  it("pull days default to weekdays", () => {
    expect(isPullDay(null, new Date("2026-12-26T20:00:00Z"))).toBe(false); // Saturday
    expect(isPullDay(["sat"], new Date("2026-12-26T20:00:00Z"))).toBe(true);
    expect(isPullDay([], new Date("2026-12-28T20:00:00Z"))).toBe(true);
    // Dec 30 2026: the app stores numbers (0 = Sun); these crashed the Growth Advisor before.
    expect(isPullDay([1, 2, 3, 4, 5], new Date("2026-12-28T20:00:00Z"))).toBe(true); // Monday
    expect(isPullDay([1, 2, 3, 4, 5], new Date("2026-12-26T20:00:00Z"))).toBe(false); // Saturday
    expect(isPullDay([6], new Date("2026-12-26T20:00:00Z"))).toBe(true);
  });
});
