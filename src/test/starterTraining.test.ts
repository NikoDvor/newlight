import { describe, it, expect } from "vitest";
import { buildStarterTraining, missingStarter } from "@/lib/starterTraining";

const tpl = [
  { kind: "pipeline_stages", content: ["Inquiry", "Intro call", "Discovery"] },
  { kind: "meeting_types", content: ["Intro call (15–20 min)"] },
  { kind: "meeting_agendas", content: ["Intro call: confirm what prompted them."] },
  { kind: "playbook", content: { steps: [{ k: "opener", label: "Opener", text: "Hi [Prospect name]" }, { k: "x", label: "Empty", text: "" }] } },
  { kind: "objections", content: ["I already have an advisor"] },
  { kind: "scripts", content: ["Already have an advisor: \"That's great…\""] },
  { kind: "booking_questions", content: ["What's prompting you to look now?"] },
];

describe("starter training", () => {
  it("builds required items from the firm's own templates", () => {
    const items = buildStarterTraining("ria", tpl);
    expect(items.map((i) => i.title)).toEqual(["Our sales process", "Call script", "Handling objections", "Questions to ask on the first call", "Contact and compliance rules", "Know your scripts"]);
    expect(items.every((i) => i.required)).toBe(true);
    expect(items[0].content).toContain("Discovery");
    expect(items[1].content).toContain("Opener: Hi [Prospect name]");
    expect(items[2].content).toContain("I already have an advisor");
    expect(items[4].content).toContain("Form CRS");
  });
  it("skips empty sections and uses type rules", () => {
    const items = buildStarterTraining("advisor", []);
    expect(items.map((i) => i.title)).toEqual(["Contact and compliance rules", "Know your scripts"]);
    expect(items[0].content).toContain("Financial Professional");
  });
  it("doesn't add what's already there", () => {
    expect(missingStarter(buildStarterTraining("ria", tpl), ["call script", "Our sales process"]).map((i) => i.title)).not.toContain("Call script");
  });
});

import { bookingHeading, showCompany } from "@/pages/FirmBookingPublic";
describe("booking page defaults", () => {
  it("uses the form title over the generic calendar title", () => {
    expect(bookingHeading("Book a meeting", "Schedule a complimentary consultation")).toBe("Schedule a complimentary consultation");
    expect(bookingHeading("Book a confidential intro call", "Intro call")).toBe("Book a confidential intro call");
  });
  it("asks for a company only on business forms", () => {
    expect(showCompany([{ label: "What would you like help with?" }])).toBe(false);
    expect(showCompany([{ label: "Firm name" }])).toBe(true);
    expect(showCompany(null)).toBe(true);
  });
});
