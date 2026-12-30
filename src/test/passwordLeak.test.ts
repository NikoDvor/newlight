import { describe, expect, it } from "vitest";
import { isLeakedPassword, rangeHasSuffix, sha1Hex } from "@/lib/passwordLeak";

describe("leaked-password check (Dec 29 2026)", () => {
  it("hashes with SHA-1, upper case", async () => {
    expect(await sha1Hex("password")).toBe("5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8");
  });
  it("ignores padding rows (count 0)", () => {
    expect(rangeHasSuffix("ABC:3\r\nDEF:0", "abc")).toBe(true);
    expect(rangeHasSuffix("ABC:3\r\nDEF:0", "DEF")).toBe(false);
  });
  it("sends only the first 5 hash characters and reads the answer", async () => {
    let url = "";
    const fake = (async (u: string) => { url = u; return new Response("1E4C9B93F3F0682250B6CF8331B7EE68FD8:9000\r\n"); }) as unknown as typeof fetch;
    expect(await isLeakedPassword("password", fake)).toBe(true);
    expect(url).toBe("https://api.pwnedpasswords.com/range/5BAA6");
  });
  it("network trouble means unknown, not a block", async () => {
    const down = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await isLeakedPassword("Zq!8-unique-test-value", down)).toBeNull();
  });
});
