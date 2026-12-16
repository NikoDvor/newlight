import { describe, it, expect } from "vitest";
import { firmWords } from "@/lib/firmWords";

describe("firm words", () => {
  it("turns NewLight's form names into plain steps", () => {
    expect(firmWords("Form 1 booked")).toBe("First meeting booked");
    expect(firmWords("Form 2 done, closing")).toBe("Second meeting done, closing");
    expect(firmWords("Expired (no Form 2)")).toBe("Expired (no second meeting)");
    expect(firmWords("No Form 2 in 24h")).toBe("No second meeting in 24h");
    expect(firmWords("Hot — waiting on Pay & Sign")).toBe("Hot — waiting on signed agreement");
    expect(firmWords("Discovery (Form 1) · Summit")).toBe("Discovery · Summit");
    expect(firmWords("Leads with no Form 1 yet")).toBe("Leads with no first meeting yet");
    expect(firmWords("Form 2 about to expire")).toBe("Second meeting about to expire");
    expect(firmWords("they get the Zoom link and reminders.")).toBe("they get reminders.");
    expect(firmWords("Nothing to change")).toBe("Nothing to change");
  });
});
