import { describe, expect, it } from "vitest";
import { wbFetchAll, wbRows, wbStatus } from "../../supabase/functions/_shared/wealthboxRules";

describe("Wealthbox sync", () => {
  it("maps contact types to book status", () => {
    expect(wbStatus("Client")).toBe("client");
    expect(wbStatus("Past Client")).toBe("former");
    expect(wbStatus("Prospect")).toBe("prospect");
  });
  it("folds household members into one household and skips vendors", () => {
    const rows = wbRows([
      { id: 1, type: "Person", first_name: "Ann", last_name: "Lee", contact_type: "Prospect", household: { id: 9, name: "Lee Household" }, email_addresses: [{ address: "ANN@x.com", principal: true }] },
      { id: 2, type: "Person", first_name: "Bo", last_name: "Lee", contact_type: "Client", household: { id: 9, name: "Lee Household" }, phone_numbers: [{ address: "555-1000" }], street_addresses: [{ city: "Ojai", state: "CA" }] },
      { id: 3, type: "Person", first_name: "Cy", last_name: "Vendor", contact_type: "Vendor" },
      { id: 4, type: "Person", first_name: "Di", last_name: "Solo", contact_type: "Past Client" },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "Lee Household", email: "ann@x.com", phone: "555-1000", city: "Ojai", status: "client", external_id: "hh:9" });
    expect(rows[1]).toMatchObject({ name: "Di Solo", status: "former", external_id: "c:4" });
  });
  it("pages through contacts and explains a refused token", async () => {
    const pages = [Array.from({ length: 100 }, (_, i) => ({ id: i })), [{ id: 100 }]];
    let n = 0;
    const f = (async () => ({ ok: true, status: 200, json: async () => ({ contacts: pages[n++] }) })) as any;
    expect(await wbFetchAll("t", f)).toHaveLength(101);
    await expect(wbFetchAll("t", (async () => ({ ok: false, status: 401 })) as any)).rejects.toThrow(/refused/);
  });
});
