import { describe, it, expect } from "vitest";
import { categorize, mergeNotes, filterNotes } from "@/lib/leadNotes";

describe("notes timeline (Dec 23 2026)", () => {
  it("categorizes from the words", () => {
    expect(categorize("Discussed payout grid and transition package")).toBe("comp_discussion");
    expect(categorize("Interviewed with Harbor Point, went well")).toBe("interview_feedback");
    expect(categorize("Hiring manager said they liked him")).toBe("client_feedback");
    expect(categorize("Follow up next week about the role")).toBe("follow_up");
    expect(categorize("Talked for 10 minutes")).toBe("call_recap");
    expect(categorize("Has a dog")).toBe("general");
  });
  it("merges every source, pinned first then newest, AI notes not editable", () => {
    const list = mergeNotes({
      notes: [{ id: "n1", source: "manual", category: "general", body: "Likes golf", occurred_at: "2026-12-10T10:00:00Z", author_name: "Mike", pinned: true, corrects: null },
              { id: "n2", source: "ai_call", category: "", body: "Spoke about comp grid", occurred_at: "2026-12-20T10:00:00Z", author_name: null, pinned: false, corrects: null }],
      recordings: [{ id: "r1", title: "Intro call", started_at: "2026-12-15T10:00:00Z", created_at: "2026-12-15T10:00:00Z", notes: "Next step: job intake", transcript: null }],
      calls: [{ id: "c1", outcome: "Hiring Now", notes: "Needs a lead advisor", called_at: "2026-12-18T10:00:00Z" }, { id: "c2", outcome: "Didn't Answer", notes: "", called_at: "2026-12-19T10:00:00Z" }],
      activities: [{ id: "a1", activity_type: "note", activity_note: "Old note", created_at: "2026-12-01T10:00:00Z" }],
    });
    expect(list.map((n) => n.key)).toEqual(["n:n1", "n:n2", "c:c1", "r:r1", "a:a1"]);
    expect(list[1].category).toBe("comp_discussion");
    expect(list.find((n) => n.key === "r:r1")!.source).toBe("ai_meeting");
    expect(filterNotes(list, "ai").map((n) => n.key)).toEqual(["n:n2", "r:r1"]);
    expect(filterNotes(list, "manual").length).toBe(3);
  });
});
