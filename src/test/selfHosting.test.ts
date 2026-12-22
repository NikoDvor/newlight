import { describe, it, expect } from "vitest";
import { orderedMigrations } from "../../scripts/apply-migrations.mjs";

describe("apply-migrations order", () => {
  const list = orderedMigrations() as { name: string; at: number }[];
  it("covers both folders once each, oldest first", () => {
    expect(new Set(list.map((m) => m.name)).size).toBe(list.length);
    expect(list.some((m) => m.name.startsWith("supabase/"))).toBe(true);
    expect(list.some((m) => m.name.startsWith("drizzle/"))).toBe(true);
    for (let i = 1; i < list.length; i++) expect(list[i].at).toBeGreaterThanOrEqual(list[i - 1].at);
  });
  it("runs the recruiter migration after the drizzle base", () => {
    const idx = (n: string) => list.findIndex((m) => m.name === n);
    expect(idx("drizzle/0000_meeting_outcomes_foundation.sql")).toBeLessThan(idx("drizzle/0082_recruiter_firm_type.sql"));
  });
});
