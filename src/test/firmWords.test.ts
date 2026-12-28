import { describe, it, expect } from "vitest";
import { firmWords } from "@/lib/firmWords";

describe("firm words", () => {
  it("turns NewLight's form names into plain steps", () => {
    expect(firmWords("Discovery Meeting (1) booked")).toBe("First meeting booked");
    expect(firmWords("Onboarding Prep (2) done, closing")).toBe("Second meeting done, closing");
    expect(firmWords("Expired (no Onboarding Prep (2))")).toBe("Expired (no second meeting)");
    expect(firmWords("No Onboarding Prep (2) in 24h")).toBe("No second meeting in 24h");
    expect(firmWords("Hot — waiting on Pay & Sign")).toBe("Hot — waiting on signed agreement");
    expect(firmWords("Discovery Meeting (1) · Summit")).toBe("First meeting · Summit");
    expect(firmWords("Pay & Sign (3) sent")).toBe("Agreement sent");
    expect(firmWords("Clients · Activation Meeting (4)")).toBe("Clients");
    expect(firmWords("Leads with no Discovery Meeting (1) yet")).toBe("Leads with no first meeting yet");
    expect(firmWords("Onboarding Prep (2) about to expire")).toBe("Second meeting about to expire");
    expect(firmWords("they get the Zoom link and reminders.")).toBe("they get reminders.");
    expect(firmWords("Nothing to change")).toBe("Nothing to change");
    expect(firmWords("Form 1s this week")).toBe("First meetings this week");
    expect(firmWords("Onboarding Preps (2) this week")).toBe("Second meetings this week");
    expect(firmWords("Pay & Signs waiting")).toBe("Agreements waiting");
  });
});

import { salesWords } from "@/lib/firmWords";
describe("firm-type sales words", () => {
  it("uses each firm type's own steps and drops NewLight step numbers", () => {
    expect(salesWords("Cold steps 1–3", "ria")).toBe("Cold");
    expect(salesWords("Second meeting done — closing stage", "ria")).toBe("Plan meeting done — plan meeting stage");
    expect(salesWords("Paid & signed", "insurance")).toBe("Policy issued");
    expect(salesWords("waiting to signed agreement", "insurance")).toBe("waiting to be issued");
    expect(salesWords("waiting to signed agreement", "ria")).toBe("waiting to be signed");
    expect(salesWords("Agreements waiting", "advisor")).toBe("Waiting to be opened");
    expect(salesWords("PAID + SIGNED → ACTIVATED", "ria")).toBe("AGREEMENT SIGNED → ONBOARDED");
    expect(salesWords("Discovery show rate", "insurance")).toBe("Needs analysis show rate");
    expect(salesWords("First meetings this week", "recruiter")).toBe("Intro calls this week");
  });
  it("leaves NewLight's own account and plain text alone", () => {
    expect(salesWords("Second meeting", "agency")).toBe("Second meeting");
    expect(salesWords("Nothing here", "ria")).toBe("Nothing here");
  });
});
describe("Discovery stays for RIAs and hybrids", () => {
  it("keeps their own step name", () => {
    expect(salesWords("Discovery show rate", "ria")).toBe("Discovery show rate");
    expect(salesWords("Discovery", "hybrid")).toBe("Discovery");
  });
});
