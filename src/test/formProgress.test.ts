import { describe, expect, it } from "vitest";
import { canSelect, editableForms, formProgress, missingFields, nextForm, sectionState, toggleForm, type FieldDef } from "@/lib/formProgress";

const at = "2026-12-17T10:00:00Z";
const states = (p: Parameters<typeof formProgress>[0]) => formProgress(p).map((s) => s.state);

describe("formProgress", () => {
  it("a new lead: Discovery Meeting open, the rest locked", () => {
    expect(states({})).toEqual(["open", "locked", "locked", "locked"]);
    expect(nextForm(formProgress({}))).toBe(1);
  });
  it("reads each form's own record", () => {
    expect(states({ discoveryAt: at })).toEqual(["done", "open", "locked", "locked"]);
    expect(states({ discoveryAt: at, prepAt: at, paidSignedAt: at })).toEqual(["done", "done", "done", "open"]);
    expect(nextForm(formProgress({ discoveryAt: at, prepAt: at, paidSignedAt: at, activatedAt: at }))).toBeNull();
  });
  it("Onboarding Prep without a discovery meeting counts Discovery as skipped", () => {
    const s = formProgress({ prepAt: at });
    expect(s.map((x) => x.state)).toEqual(["skipped", "done", "open", "locked"]);
    expect(s[0].reason).toBe("Went straight to Onboarding Prep");
  });
  it("marks: done without a meeting, or skipped with the reason", () => {
    const s = formProgress({ marks: [{ form: 1, status: "done", reason: null, created_at: at }, { form: 2, status: "skipped", reason: "Signed on the first call", created_at: at }] });
    expect(s.map((x) => x.state)).toEqual(["done", "skipped", "open", "locked"]);
    expect(s[1].reason).toBe("Signed on the first call");
  });
  it("a real record beats a skip mark", () => {
    expect(states({ prepAt: at, marks: [{ form: 2, status: "skipped", reason: "xxxxx", created_at: at }] })[1]).toBe("done");
  });
});

describe("selecting forms in one session", () => {
  const fresh = formProgress({});
  it("a later form can only be ticked with the one before it", () => {
    expect(canSelect(1, fresh, [])).toBe(true);
    expect(canSelect(2, fresh, [])).toBe(false);
    expect(canSelect(2, fresh, [1])).toBe(true);
    expect(canSelect(3, fresh, [1])).toBe(false);
    expect(canSelect(3, fresh, [1, 2])).toBe(true);
  });
  it("ticking and un-ticking keeps the chain whole", () => {
    let sel = toggleForm(1, fresh, []);
    sel = toggleForm(2, fresh, sel);
    sel = toggleForm(3, fresh, sel);
    expect(sel).toEqual([1, 2, 3]);
    expect(toggleForm(4, fresh, [1])).toEqual([1]);
    expect(toggleForm(1, fresh, sel)).toEqual([]);
    expect(toggleForm(3, fresh, sel)).toEqual([1, 2]);
  });
  it("done or skipped forms can't be ticked; the next one opens", () => {
    const s = formProgress({ discoveryAt: at });
    expect(canSelect(1, s, [])).toBe(false);
    expect(canSelect(2, s, [])).toBe(true);
    expect(toggleForm(2, s, [])).toEqual([2]);
  });
});

describe("sections", () => {
  const f: FieldDef[] = [{ k: "name", l: "Name", required: true }, { k: "email", l: "Email", required: true, email: true }, { k: "note", l: "Note" }];
  it("empty, partial or complete", () => {
    expect(sectionState(f, {})).toBe("empty");
    expect(sectionState(f, { note: "hi" })).toBe("partial");
    expect(sectionState(f, { name: "Sam", email: "bad" })).toBe("partial");
    expect(sectionState(f, { name: "Sam", email: "sam@x.com" })).toBe("complete");
    expect(missingFields(f, { name: "Sam", email: "bad" })).toEqual(["Email"]);
  });
});

describe("changing a sent Onboarding Prep (2)", () => {
  const sent = formProgress({ discoveryAt: "2026-12-29T10:00:00Z", prepAt: "2026-12-29T11:00:00Z" });
  it("is editable until Pay & Sign is paid, signed or skipped", () => {
    expect(editableForms(sent, "pending")).toEqual([2]);
    expect(canSelect(2, sent, [], editableForms(sent, "pending"))).toBe(true);
    expect(canSelect(2, sent, [])).toBe(false);
    expect(editableForms(sent, "signed")).toEqual([]);
    expect(editableForms(sent, "paid_signed")).toEqual([]);
    expect(editableForms(sent, "no_charge")).toEqual([]);
    const paid = formProgress({ discoveryAt: "2026-12-29T10:00:00Z", prepAt: "2026-12-29T11:00:00Z", paidSignedAt: "2026-12-29T12:00:00Z" });
    expect(editableForms(paid, null)).toEqual([]);
    const skipped3 = formProgress({ prepAt: "2026-12-29T11:00:00Z", marks: [{ form: 3, status: "skipped", reason: "No charge", created_at: "2026-12-29T12:00:00Z" }] });
    expect(editableForms(skipped3, null)).toEqual([]);
  });
  it("needs Onboarding Prep to have actually been sent", () => {
    const notSent = formProgress({ marks: [{ form: 2, status: "skipped", reason: "x", created_at: "2026-12-29T12:00:00Z" }] });
    expect(editableForms(notSent, null)).toEqual([]);
    expect(editableForms(formProgress({}), null)).toEqual([]);
  });
  it("toggles the editable form on and off", () => {
    const ed = editableForms(sent, "pending");
    expect(toggleForm(2, sent, [], ed)).toEqual([2]);
    expect(toggleForm(2, sent, [2], ed)).toEqual([]);
  });
});
