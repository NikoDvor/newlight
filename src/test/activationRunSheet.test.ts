import { describe, expect, it } from "vitest";
import { runSheet, stepDone, totalMinutes, type ActivationFacts } from "@/lib/activationRunSheet";

const facts = (p: Partial<ActivationFacts> = {}): ActivationFacts => ({
  owner_invited: true, owner_signed_in: false, team_total: 3, team_invited: 1, team_signed_in: 0, households: 0, documents: 0, calendars: 0,
  owner_calendar: false, setup_open: 2, setup_done: 0, branded: false, approved_wording: 0, registry_ok: false, a2p_status: null, leads: 0, ...p,
});
const base = { firmName: "Harbor", ownerFirst: "Sam", insurance: false, waiting: ["Compliance contact", "Logo"], facts: facts() };
const keys = (steps: number[]) => runSheet({ ...base, steps }).map((s) => s.k);

describe("runSheet", () => {
  it("Enterprise gets every sales and marketing step, in meeting order", () => {
    expect(keys([1, 2, 3])).toEqual(["prep", "login", "brand", "tour", "import", "calendar", "team", "compliance", "leads", "texting", "tools", "growth", "waiting", "goal", "support"]);
  });
  it("Growth skips the sales steps", () => {
    expect(keys([1, 2])).toEqual(["prep", "login", "brand", "tour", "team", "tools", "growth", "waiting", "goal", "support"]);
  });
  it("Command Center skips the marketing step", () => {
    expect(keys([3])).not.toContain("growth");
    expect(keys([3])).toContain("import");
  });
  it("reads live status from the account", () => {
    const s = runSheet({ ...base, steps: [3], facts: facts({ owner_signed_in: true, households: 42, team_invited: 3, setup_open: 0 }) });
    const by = Object.fromEntries(s.map((x) => [x.k, x]));
    expect(by.login.auto).toEqual({ done: true, status: "Signed in" });
    expect(by.import.auto).toEqual({ done: true, status: "42 households in" });
    expect(by.team.auto?.done).toBe(true);
    expect(by.waiting.auto).toEqual({ done: true, status: "Nothing open" });
  });
  it("uses policyholder wording for insurance", () => {
    const s = runSheet({ ...base, steps: [3], insurance: true, facts: facts({ households: 1 }) });
    expect(s.find((x) => x.k === "import")?.title).toBe("Bring in their policyholder list");
    expect(s.find((x) => x.k === "import")?.auto?.status).toBe("1 policyholder in");
  });
  it("lists the open Activation Meeting (4) items in the wrap-up", () => {
    const w = runSheet({ ...base, steps: [3] }).find((x) => x.k === "waiting")!;
    expect(w.do[0]).toBe("Compliance contact: who sends it, and by when?");
  });
  it("without live facts, every step is ticked by hand", () => {
    expect(runSheet({ ...base, steps: [1, 2, 3], facts: null }).every((s) => s.auto === null)).toBe(true);
  });
});

describe("stepDone / totalMinutes", () => {
  it("the app's check or your tick counts", () => {
    const [prep, login] = runSheet({ ...base, steps: [3] });
    expect(stepDone(prep, {})).toBe(false);
    expect(stepDone(prep, { prep: true })).toBe(true);
    expect(stepDone(login, {})).toBe(false);
    expect(stepDone(login, { login: true })).toBe(true);
  });
  it("adds up the meeting length", () => {
    expect(totalMinutes(runSheet({ ...base, steps: [1, 2, 3] }))).toBe(66);
  });
});
