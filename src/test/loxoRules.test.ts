import { describe, expect, it } from "vitest";
import { companyRow, loxoBase, nameKey, pageItems, personRow } from "../../supabase/functions/_shared/loxoRules";

describe("Loxo names (Dec 29 2026)", () => {
  it("builds the API base safely", () => {
    expect(loxoBase(null, "squarely")).toBe("https://app.loxo.co/api/squarely");
    expect(loxoBase("https://app.loxo.co/", "squarely-llc")).toBe("https://app.loxo.co/api/squarely-llc");
    expect(() => loxoBase("app.loxo.co", "a/../b")).toThrow();
    expect(() => loxoBase("localhost", "x1")).toThrow();
  });
  it("reads people and companies however Loxo nests them", () => {
    expect(pageItems({ people: [1, 2] }, "people")).toEqual([1, 2]);
    expect(pageItems({ results: [3] }, "companies")).toEqual([3]);
    expect(personRow({ id: 7, name: "Rachel Kim", emails: [{ value: "R@X.COM" }], phones: [{ value: "+1 (201) 555-0154" }] }))
      .toEqual({ kind: "person", external_id: "7", name: "Rachel Kim", name_key: "rachelkim", email: "r@x.com", phone10: "2015550154" });
    expect(companyRow({ id: 9, name: "Crestview Wealth, LLC" })?.name_key).toBe(nameKey("crestview wealth"));
    expect(personRow({ name: "no id" })).toBeNull();
  });
});
