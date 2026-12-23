import { describe, it, expect } from "vitest";
import { parseCsvLine, openQuote, indexColumns, toSponsor, keepSponsor, sponsorWhyNow, sponsorChange, defaultAutopilot } from "@/lib/dol5500";

const H = "ACK_ID,SF_PLAN_YEAR_BEGIN_DATE,SF_PLAN_NAME,SF_SPONSOR_NAME,SF_SPONS_EIN,SF_PLAN_NUM,SF_SPONS_US_ADDRESS1,SF_SPONS_US_CITY,SF_SPONS_US_STATE,SF_SPONS_US_ZIP,SF_SPONS_PHONE_NUM,SF_TOT_PARTCP_BOY_CNT,SF_NET_ASSETS_EOY_AMT,SF_BUSINESS_CODE,SF_ADMIN_NAME,SF_SPONS_SIGNED_NAME";
const R = '2025081211,2024-01-01,"ACME MFG 401(K) PLAN","ACME MANUFACTURING, LLC",123456789,001,"1 MAIN ST",AUSTIN,TX,78701-1234,5125550100,85,4200000.00,332000,"ACME MANUFACTURING, LLC","JANE DOE"';

describe("DOL 5500 loader rules", () => {
  it("parses quoted CSV and spots open quotes", () => {
    expect(parseCsvLine('a,"b, c","d ""e"""')).toEqual(["a", "b, c", 'd "e"']);
    expect(openQuote('a,"b')).toBe(true);
    expect(openQuote('a,"b"')).toBe(false);
  });
  it("maps a 5500-SF row to a sponsor", () => {
    const idx = indexColumns(parseCsvLine(H), "5500-SF");
    const s = toSponsor(parseCsvLine(R), idx, "5500-SF")!;
    expect(s.plan_key).toBe("123456789-001");
    expect(s.sponsor_name).toBe("Acme Manufacturing, LLC");
    expect(s.city).toBe("Austin");
    expect(s.zip).toBe("78701");
    expect(s.phone).toBe("5125550100");
    expect(s.participants).toBe(85);
    expect(s.plan_assets).toBe(4200000);
    expect(s.plan_year).toBe(2024);
    expect(s.contact_name).toBe("Jane Doe");
    expect(keepSponsor(s)).toBe(true);
  });
  it("refuses a changed layout and skips rows without a state or phone", () => {
    expect(() => indexColumns(["FOO"], "5500-SF")).toThrow(/missing/);
    const idx = indexColumns(parseCsvLine(H), "5500-SF");
    expect(toSponsor(parseCsvLine(R.replace(",TX,", ",,")), idx, "5500-SF")).toBeNull();
    expect(keepSponsor({ ...toSponsor(parseCsvLine(R), idx, "5500-SF")!, phone: null })).toBe(false);
  });
  it("writes why-now and re-alert lines", () => {
    expect(sponsorWhyNow({ participants: 85, plan_assets: 4_200_000, plan_year: 2024 })).toBe("85 participants, $4.2M in the plan (2024 filing)");
    expect(sponsorChange({ participants: 90, plan_assets: 1_000_000 }, { participants: 120, plan_assets: 1_400_000 })).toBe("New filing: crossed 100 participants (audit now required); plan assets up 40%; participants up to 120");
    expect(sponsorChange({ participants: 50, plan_assets: 1_000_000 }, { participants: 52, plan_assets: 1_050_000 })).toBeNull();
    expect(defaultAutopilot(["TX"]).on).toBe(false);
  });
});
