import { describe, it, expect } from "vitest";
import { deriveWalk, goPath, walkFor } from "@/lib/beltWalks";
import { firmPipeline, firmWalks } from "@/lib/firmPipeline";
import { PIPELINE } from "@/lib/salesPipeline";
import { RECRUITER_PIPELINE } from "@/lib/recruiterPipeline";

describe("belt walk-throughs", () => {
  it("every firm step of every type has its own numbered walk", () => {
    for (const t of ["ria", "advisor", "hybrid", "insurance"]) {
      const walks = firmWalks(t);
      for (const s of firmPipeline(t)) expect(walks[s.id]?.steps.length, `${t} ${s.id}`).toBeGreaterThanOrEqual(3);
    }
  });
  it("firm walks never use NewLight's own words", () => {
    const text = JSON.stringify(firmWalks("insurance"));
    expect(text).not.toMatch(/package|35%|Calculator|NewLight|salesman/i);
    expect(text).toMatch(/needs analysis/);
  });
  it("NewLight and recruiter steps get a walk from their boxes, you first", () => {
    for (const s of [...PIPELINE, ...RECRUITER_PIPELINE]) expect(walkFor(s).steps.length, s.id).toBeGreaterThan(0);
    const w = deriveWalk({ boxes: [{ h: "Automatic", items: [["robot", "A"]] }, { h: "You do", items: [["rep", "B"]] }, { h: "Saved", items: [["data", "C"]] }] });
    expect(w.steps.map((x) => [x.who, x.text])).toEqual([["you", "B"], ["app", "A"]]);
    expect(w.watch).toBe("Saved: C");
  });
  it("buttons go to the right place for each view", () => {
    expect(goPath("dialer", "firm")).toBe("/firm/my/dialer");
    expect(goPath("dialer", "rep")).toBe("/employee/dialer");
    expect(goPath("forms", "admin")).toBe("/admin/forms-wizard");
  });
});

import { NEWLIGHT_WALKS, RECRUITER_WALKS } from "@/lib/beltWalksData";
describe("hand-written walks", () => {
  it("cover every NewLight and recruiter step", () => {
    for (const s of PIPELINE) expect(NEWLIGHT_WALKS[s.id]?.steps.length, s.id).toBeGreaterThanOrEqual(2);
    for (const s of RECRUITER_PIPELINE) expect(RECRUITER_WALKS[s.id]?.steps.length, s.id).toBeGreaterThanOrEqual(2);
  });
});
