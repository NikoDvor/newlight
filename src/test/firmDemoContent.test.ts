import { describe, expect, it } from "vitest";
import SNAP from "../../supabase/functions/_shared/firmDemoContent";
import { firmDemoContent } from "@/lib/firmDemoContent";

describe("firm demo content snapshot", () => {
  it("matches what Activation Meeting (4) starts a firm with (run npx vite-node scripts/gen-firm-demo-content.ts if this fails)", () => {
    expect(SNAP).toEqual(JSON.parse(JSON.stringify(firmDemoContent())));
  });
});
