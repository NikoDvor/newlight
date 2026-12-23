import { describe, expect, it } from "vitest";
import { crc32, zipFiles } from "@/lib/zip";

describe("zip writer", () => {
  it("crc32 matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("writes local headers, central directory and end record", () => {
    const z = zipFiles([{ name: "a.csv", data: "x,y\n1,2\n" }, { name: "b.csv", data: "" }], new Date(2026, 11, 23, 10, 0, 0));
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    const endAt = z.length - 22;
    expect(v.getUint32(endAt, true)).toBe(0x06054b50);
    expect(v.getUint16(endAt + 10, true)).toBe(2);
    const cdAt = v.getUint32(endAt + 16, true);
    expect(v.getUint32(cdAt, true)).toBe(0x02014b50);
  });
});
