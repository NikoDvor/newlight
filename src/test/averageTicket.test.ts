import { describe, expect, it } from "vitest";
import { PIPELINE_SEED_TICKET, averageTicket } from "@/lib/bdrPipelineRevenue";

describe("average ticket", () => {
  it("starts at $51,500 with no wins and no saved value", () => {
    expect(averageTicket([])).toBe(PIPELINE_SEED_TICKET);
    expect(averageTicket([], null)).toBe(PIPELINE_SEED_TICKET);
  });
  it("starts at the saved average deal value when one is set", () => {
    expect(averageTicket([], 25000)).toBe(25000);
  });
  it("still moves toward real wins from the saved start", () => {
    expect(averageTicket([55000], 25000)).toBe(30000); // (25000*5 + 55000) / 6
  });
  it("ignores a zero or negative saved value", () => {
    expect(averageTicket([], 0)).toBe(PIPELINE_SEED_TICKET);
  });
  it("a firm with no value of its own never borrows NewLight's seed", () => {
    expect(averageTicket([], -1)).toBe(0);
    expect(averageTicket([10000, 20000], -1)).toBe(15000);
  });
});
