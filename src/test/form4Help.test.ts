import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { helpFor, BILLING_MODES } from "@/lib/form4Help";
import { recruiterRow, emptyRecruiterSetup } from "@/lib/recruiterSettings";

describe("Form 4 help (Dec 23 2026)", () => {
  it("every Form 4 question has a ? explanation", () => {
    const src = readFileSync("src/pages/admin/FirmActivation.tsx", "utf8");
    const labels = [...new Set([...src.matchAll(/<Field label="([^"]+)"/g)].map((m) => m[1]))];
    expect(labels.length).toBeGreaterThan(40);
    expect(labels.filter((l) => !helpFor(l))).toEqual([]);
  });
  it("signing & billing explains both ways it can run", () => {
    expect(BILLING_MODES.map((m) => m.k)).toEqual(["newlight", "firm"]);
    for (const m of BILLING_MODES) expect(m.steps.length).toBeGreaterThan(2);
  });
  it("saves who runs billing only when the add-on is on", () => {
    const s = emptyRecruiterSetup();
    expect(recruiterRow("c", s, null).addons.billing_mode).toBeNull();
    s.addons.signing_billing = true; s.billing_mode = "firm";
    expect(recruiterRow("c", s, null).addons.billing_mode).toBe("firm");
  });
});
