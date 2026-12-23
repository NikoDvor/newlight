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
