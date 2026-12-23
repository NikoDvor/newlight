import { describe, it, expect } from "vitest";
import { registryNumbers } from "@/pages/firm/FirmCompliance";
describe("Do Not Call registry upload (Dec 23 2026)", () => {
  it("reads one number per line, area-code splits and leading 1s", () => {
    expect(registryNumbers("805,5551234\n(805) 555-9876\n18055550000\nheader\n")).toEqual(["8055551234", "8055559876", "8055550000"]);
  });
});
