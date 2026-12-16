import { describe, expect, it } from "vitest";
import { errorText, isNoise } from "@/lib/errorReport";

describe("errorReport", () => {
  it("skips browser noise", () => {
    expect(isNoise("ResizeObserver loop limit exceeded")).toBe(true);
    expect(isNoise("TypeError: Failed to fetch")).toBe(true);
    expect(isNoise("Script error.")).toBe(true);
    expect(isNoise("x", "at chrome-extension://abc/x.js")).toBe(true);
    expect(isNoise("")).toBe(true);
  });
  it("keeps real bugs", () => {
    expect(isNoise("TypeError: Cannot read properties of undefined (reading 'map')")).toBe(false);
  });
  it("formats errors", () => {
    expect(errorText(new TypeError("bad")).message).toBe("TypeError: bad");
    expect(errorText("plain").message).toBe("plain");
    expect(errorText({ a: 1 }).message).toBe('{"a":1}');
  });
});
