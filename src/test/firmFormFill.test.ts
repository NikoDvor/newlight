import { describe, expect, it } from "vitest";
import { missingRequired, soaProblems } from "@/lib/firmFormFill";

describe("salesperson-filled forms", () => {
  it("lists required questions left blank", () => {
    const f = [{ id: "a", label: "A", type: "text" as const, required: true }, { id: "b", label: "B", type: "consent" as const, required: true }, { id: "h", label: "H", type: "heading" as const, required: true }];
    expect(missingRequired(f, { a: "x" }).map((x) => x.id)).toEqual(["b"]);
    expect(missingRequired(f, { a: "x", b: true })).toEqual([]);
  });
  it("a Scope of Appointment needs the beneficiary's own recorded or signed agreement, before the meeting", () => {
    expect(soaProblems({ method: "phone_notes", agreedAt: "2026-12-23T10:00:00Z" })[0]).toMatch(/recorded call/);
    expect(soaProblems({ method: "recorded_call", agreedAt: "2026-12-23T10:00:00Z" })).toEqual(["Add the recording (link or call ID) where they agreed"]);
    expect(soaProblems({ method: "recorded_call", recordingRef: "call 123", agreedAt: "2026-12-24T10:00:00Z", meetingAt: "2026-12-23T10:00:00Z" })).toEqual(["They must agree before the sales meeting starts"]);
    expect(soaProblems({ method: "in_person", agreedAt: "2026-12-23T10:00:00Z", meetingAt: "2026-12-23T11:00:00Z" })).toEqual([]);
  });
});
