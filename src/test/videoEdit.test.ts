import { describe, expect, it } from "vitest";
import { autoCaptions, clipLen, fadeAt, fromSrt, locate, newProject, placement, recorderType, toSrt, totalLen, wrap, type Clip } from "@/lib/videoEdit";

const clip = (p: Partial<Clip>): Clip => ({ id: "x", assetId: "a", name: "c", duration: 20, in: 0, out: 10, speed: 1, volume: 1, fit: "fill", zoom: 1, panX: 0, panY: 0, transition: "cut", ...p });

describe("video edit model", () => {
  const p = { ...newProject(), clips: [clip({ id: "a", in: 2, out: 6 }), clip({ id: "b", in: 0, out: 10, speed: 2 })] };
  it("lengths account for trim and speed", () => {
    expect(clipLen(p.clips[0])).toBe(4);
    expect(clipLen(p.clips[1])).toBe(5);
    expect(totalLen(p)).toBe(9);
  });
  it("locates the clip and source time at a timeline time", () => {
    expect(locate(p, 1)).toMatchObject({ index: 0, source: 3 });
    expect(locate(p, 5)).toMatchObject({ index: 1, start: 4, source: 2 });
    expect(locate({ ...p, clips: [] }, 1)).toBeNull();
  });
  it("fill crops, fit letterboxes, pan moves within the spare", () => {
    const fill = placement(1920, 1080, 1080, 1920, { fit: "fill", zoom: 1, panX: 0, panY: 0 });
    expect(Math.round(fill.dh)).toBe(1920);
    expect(fill.dw).toBeGreaterThan(1080);
    const left = placement(1920, 1080, 1080, 1920, { fit: "fill", zoom: 1, panX: -1, panY: 0 });
    expect(Math.round(left.dx)).toBe(0);
    const fit = placement(1920, 1080, 1080, 1920, { fit: "fit", zoom: 1, panX: 0, panY: 0 });
    expect(Math.round(fit.dw)).toBe(1080);
  });
  it("fades", () => {
    expect(fadeAt(0, 10, 1, 1)).toBe(0);
    expect(fadeAt(5, 10, 1, 1)).toBe(1);
    expect(fadeAt(9.5, 10, 1, 1)).toBeCloseTo(0.5);
  });
  it("auto captions split the transcript across the time", () => {
    const c = autoCaptions("one two three four five six seven eight nine ten eleven twelve", 0, 12, 6);
    expect(c).toHaveLength(2);
    expect(c[0]).toMatchObject({ text: "one two three four five six", start: 0, end: 6 });
  });
  it("SRT round trip", () => {
    const caps = autoCaptions("hello there friend", 0, 3, 3);
    const srt = toSrt(caps);
    expect(srt).toContain("00:00:00,000 --> 00:00:03,000");
    expect(fromSrt(srt)[0]).toMatchObject({ text: "hello there friend", start: 0, end: 3 });
  });
  it("wraps text by width", () => {
    expect(wrap("aa bb cc", 5, (s) => s.length)).toEqual(["aa bb", "cc"]);
  });
  it("prefers MP4 recording, then WebM", () => {
    expect(recorderType((t) => t === "video/webm").ext).toBe("webm");
    expect(recorderType((t) => t.startsWith("video/mp4")).ext).toBe("mp4");
  });
});
