import { describe, expect, it } from "vitest";
import { cleanCity, isInstitutionalOnly, parseAum, phone10, splitWebsite } from "../../supabase/functions/sec-adv-import/pool";

describe("SEC roster → lead pool rules", () => {
  it("skips firms whose only focus is Fund Management, Pension Consulting or Adviser Selection", () => {
    expect(isInstitutionalOnly(["Fund Management"])).toBe(true);
    expect(isInstitutionalOnly(["Pension Consulting", "Adviser Selection"])).toBe(true);
    expect(isInstitutionalOnly(["Portfolio Management", "Fund Management"])).toBe(false);
    expect(isInstitutionalOnly(["Financial Planning"])).toBe(false);
  });

  it("skips rows with no usable phone and normalises the rest to 10 digits", () => {
    expect(phone10("")).toBeNull();
    expect(phone10("866-2882")).toBeNull();
    expect(phone10("925-866-2882")).toBe("9258662882");
    expect(phone10("+1 (213) 688-8000")).toBe("2136888000");
  });

  it("writes the city the way the pool stores it", () => {
    expect(cleanCity("SAN RAMON")).toBe("San Ramon");
    expect(cleanCity(" corona  DEL mar, CA ")).toBe("Corona Del Mar");
    expect(cleanCity("RANCHO SANTA FE,")).toBe("Rancho Santa Fe");
    expect(cleanCity("  ")).toBeNull();
  });

  it("reads SEC's regulatory assets figure", () => {
    expect(parseAum("           630,665,806.00")).toBe(630665806);
    expect(parseAum("                      .00")).toBeNull();
  });

  it("does not store a social profile as the firm's website", () => {
    expect(splitWebsite("HTTPS://WWW.AMERICANINVESTORSCO.COM").website).toBe("https://www.americaninvestorsco.com");
    expect(splitWebsite("https://www.linkedin.com/company/western-financial-corp/")).toEqual({
      website: null, linkedin: "https://www.linkedin.com/company/western-financial-corp/",
    });
  });
});
