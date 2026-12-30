import { describe, expect, it } from "vitest";
import { AI_NAME, aiWords } from "@/lib/aiName";
import { whiteLabel } from "@/lib/firmBrand";

describe("NewLight's AI on to-do lists (Dec 29 2026)", () => {
  it("replaces Claude in titles and notes", () => {
    expect(aiWords("Claude: retire the old client workspace")).toBe("NewLight's AI: retire the old client workspace");
    expect(aiWords("Claude then builds texting")).toBe("NewLight's AI then builds texting");
    expect(aiWords("Claude's suggestions")).toBe("NewLight's AI suggestions");
    expect(aiWords("added by claude")).toBe("added by NewLight's AI");
    expect(aiWords("Call Mike back")).toBe("Call Mike back");
    expect(aiWords(null)).toBeNull();
    expect(aiWords("")).toBe("");
  });
  it("doesn't touch words that only contain the letters", () => {
    expect(aiWords("Claudette's meeting")).toBe("Claudette's meeting");
  });
  it("reads naturally inside a firm account after white-labeling", () => {
    expect(whiteLabel(`From ${AI_NAME}`)).toBe("From your marketing team's AI");
  });
});
