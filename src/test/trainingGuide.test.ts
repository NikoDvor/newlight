import { describe, expect, it } from "vitest";
import { deck, guideProgress, guideSteps, matchScenario, trainingOnly } from "@/lib/trainingGuide";

const items = [
  { id: "a", title: "Our sales process", kind: "process" },
  { id: "b", title: "Call script", kind: "script" },
  { id: "o1", title: "Your fee is too high", kind: "objection", content: "Here's how it works…", meta: { side: "firm" as const } },
  { id: "o2", title: "My clients won't follow me", kind: "objection", content: "", meta: { side: "advisor" as const } },
];

describe("training guide", () => {
  it("works out the steps from saved data", () => {
    let s = guideSteps({}, items, true);
    expect(s).toEqual({ review: false, scripts: false, positions: false, video: false, ready: false });
    s = guideSteps({ reviewed: ["a", "b"], steps: { positions: true }, video_url: "https://loom.com/x" }, [...items.slice(0, 3), { ...items[3], content: "I hear you…" }], true);
    expect(s).toEqual({ review: true, scripts: true, positions: true, video: true, ready: false });
    expect(guideProgress(s)).toEqual({ done: 4, total: 5, next: "ready" });
    expect(trainingOnly(items).map((i) => i.id)).toEqual(["a", "b"]);
  });
  it("needs an answered objection on both sides for recruiters", () => {
    expect(guideSteps({}, items, true).scripts).toBe(false);
    expect(guideSteps({}, items, false).scripts).toBe(true);
  });
  it("matches objections to practice prospects", () => {
    expect(matchScenario("Your fee is way too high", "firm")).toBe("rec_firm_fee");
    expect(matchScenario("Send me profiles first", "firm")).toBe("rec_firm_fee");
    expect(matchScenario("We don't take recruiter calls", "firm")).toBe("rec_gatekeeper");
    expect(matchScenario("My clients won't follow me", "advisor")).toBe("rec_book_worry");
    expect(matchScenario("I'm happy where I am", "advisor")).toBe("rec_happy_advisor");
    expect(matchScenario("Not interested", "advisor")).toBe("not_interested");
    expect(matchScenario("What's your background?", "firm")).toBeNull();
  });
  it("builds a flashcard deck of answered objections", () => {
    expect(deck(items, "all").map((i) => i.id)).toEqual(["o1"]);
    expect(deck(items, "advisor")).toEqual([]);
  });
});
