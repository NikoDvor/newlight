import { describe, expect, it } from "vitest";
import { contentText, fixReasons, needsManualCheck, stageOf } from "@/lib/contentVault";
import { contentHash } from "@/lib/compliance/scan";

const text = "3 questions to ask before you retire";
const ok = (verdict: string) => ({ compliance: { verdict, hash: contentHash(text), checked_at: "2026-12-17" } });

describe("content vault stages", () => {
  it("pending until checked; pending again after an edit", () => {
    expect(stageOf({ status: "draft", meta: {}, text })).toBe("pending");
    expect(stageOf({ status: "draft", meta: ok("clear"), text: text + " edited" })).toBe("pending");
  });
  it("pass → checked; firm approval → firm_approved; final → approved", () => {
    expect(stageOf({ status: "in_review", meta: ok("clear"), text })).toBe("checked");
    expect(stageOf({ status: "approved", meta: { ...ok("review"), reviewed_at: "x" }, text })).toBe("firm_approved");
    expect(stageOf({ status: "approved", meta: { ...ok("clear"), reviewed_at: "x", final_approved_at: "y" }, text })).toBe("approved");
  });
  it("approved status without a firm review stays waiting on the firm", () => {
    expect(stageOf({ status: "approved", meta: ok("clear"), text })).toBe("checked");
  });
  it("failed check or firm changes → fix, with reasons", () => {
    const m = { compliance: { verdict: "blocked", hash: contentHash(text), checked_at: "x", hits: [{ sev: "block", label: "Guaranteed returns", text: "guaranteed", fix: "Remove it" }] } };
    expect(stageOf({ status: "draft", meta: m, text })).toBe("fix");
    expect(fixReasons({ status: "draft", meta: m })[0]).toMatch(/Not allowed: Guaranteed returns/);
    expect(stageOf({ status: "changes", meta: { review_note: "shorter" }, text })).toBe("fix");
  });
  it("manual checks ignore the text hash", () => {
    expect(stageOf({ status: "draft", meta: { compliance: { verdict: "manual_pass", manual: true, hash: "", checked_at: "x" } }, text: "video.mp4" })).toBe("checked");
  });
  it("reads text fields and flags media for manual check", () => {
    expect(contentText({ title: "Post", data: { caption: "Hello world", link: "https://x.com", compliance: { verdict: "clear" } } })).toBe("Post\nHello world");
    expect(needsManualCheck({ media: true, text: "intro.mp4", url: null })).toBe(true);
    expect(needsManualCheck({ media: false, text: "x", url: null })).toBe(false);
  });
});

describe("final approval and deliverables", () => {
  it("edited after final approval → pending again", () => {
    const meta = { ...ok("clear"), reviewed_at: "x", final_approved_at: "2026-12-10", final_hash: contentHash(text) };
    expect(stageOf({ status: "approved", meta, text })).toBe("approved");
    expect(stageOf({ status: "approved", meta, text: text + "!" })).toBe("pending");
  });
  it("counts final approvals in the month", async () => {
    const { deliverableProgress } = await import("@/lib/contentVault");
    const r = deliverableProgress([{ module: "social-media", kind: "post", per_month: 2 }], [
      { module: "social-media", kind: "post", meta: { final_approved_at: "2026-12-03T10:00:00Z" } },
      { module: "social-media", kind: "post", meta: { final_approved_at: "2026-11-30T10:00:00Z" } },
      { module: "seo", kind: "post", meta: { final_approved_at: "2026-12-03T10:00:00Z" } },
    ], "2026-12");
    expect(r[0].done).toBe(1); expect(r[0].behind).toBe(true);
  });
});
