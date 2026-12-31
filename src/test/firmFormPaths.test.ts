import { describe, expect, it } from "vitest";
import { AUDIENCE_KEY, CANDIDATE_FORMS, carryAnswers, fieldsFor, formTemplate, labelAnswers, missingRequired } from "@/lib/firmForms";

describe("two-path booking form and carried answers (Dec 30 2026)", () => {
  const bk = formTemplate("recruiter", "booking").fields;
  it("asks the path first, then only that path's questions", () => {
    expect(missingRequired(bk, {})).toEqual(["Are you hiring, or an advisor?"]);
    const firmQs = fieldsFor(bk, "firm").map((x) => x.label);
    expect(firmQs).toContain("Firm name");
    expect(firmQs).not.toContain("Role you want");
    expect(fieldsFor(bk, "candidate").map((x) => x.label)).toContain("Role you want");
    expect(missingRequired(bk, { [AUDIENCE_KEY]: "candidate" })).not.toContain("Firm name");
  });
  it("saves only the chosen path's answers plus which path", () => {
    const firmName = bk.find((x) => x.label === "Firm name")!;
    const want = bk.find((x) => x.label === "Role you want")!;
    const out = labelAnswers(bk, { [AUDIENCE_KEY]: "candidate", [firmName.id]: "Acme", [want.id]: "Breakaway team" });
    expect(out[AUDIENCE_KEY]).toEqual({ q: "I am…", a: "An advisor exploring a move", k: "candidate" });
    expect(out[firmName.id]).toBeUndefined();
    expect(out[want.id].a).toBe("Breakaway team");
  });
  it("carries matching answers into the next form, only valid choices", () => {
    const intake = formTemplate("recruiter", "discovery").fields;
    const got = carryAnswers(intake, [{ answers: { a: { q: "Role you're hiring for", a: "Breakaway team" }, b: { q: "Office location or remote", a: "Chicago" }, c: { q: "Book size you're hiring for", a: "Not a range" } } }]);
    const role = intake.find((x) => x.label === "Role")!, loc = intake.find((x) => x.label === "Office location(s)")!, book = intake.find((x) => x.label === "Minimum book the advisor should bring")!;
    expect(got[role.id]).toBe("Breakaway team");
    expect(got[loc.id]).toBe("Chicago");
    expect(got[book.id]).toBeUndefined();
    const adv = CANDIDATE_FORMS.candidate_intake.fields;
    const got2 = carryAnswers(adv, [{ answers: { x: { q: "Your current firm", a: "Big Wire" }, y: { q: "Assets you manage", a: "$100M–$250M" } } }]);
    expect(got2[adv.find((x) => x.label === "Current firm")!.id]).toBe("Big Wire");
    expect(got2[adv.find((x) => x.label === "Assets you manage")!.id]).toBe("$100M–$250M");
  });
  it("advisor forms never ask age, gender or birth date", () => {
    for (const f of Object.values(CANDIDATE_FORMS)) expect(f.fields.some((x) => /birth|\bage\b|gender/i.test(x.label))).toBe(false);
  });
});

describe("archived and auto-only questions (Dec 30 2026)", () => {
  it("hides archived questions from both paths and keeps the auto-only one out of requirements", () => {
    const t = formTemplate("recruiter", "booking").fields;
    const firm = fieldsFor(t, "firm").map((x) => x.label);
    expect(firm).not.toContain("Book size you're hiring for");
    expect(firm).not.toContain("What happened (details)");
    expect(firm).toContain("Additional notes");
    expect(fieldsFor(t, "candidate").map((x) => x.label)).toContain("How did you hear about us?");
    expect(firm).not.toContain("How did you hear about us?");
    expect(t.find((x) => x.label === "When did the last person leave?")?.autoOnly).toBe(true);
  });
});
