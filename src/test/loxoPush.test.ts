import { describe, expect, it } from "vitest";
import { companyForm, eventNote, matchCompany, matchPerson, personForm, pickActivityTypes, toForm } from "../../supabase/functions/_shared/loxoPush";

const names = [
  { kind: "person" as const, external_id: "11", name_key: "janedoe", email: "jane@acme.com", phone10: "8055550100" },
  { kind: "person" as const, external_id: "12", name_key: "bobsmith", email: null, phone10: "3105550199" },
  { kind: "company" as const, external_id: "21", name_key: "acmewealth", email: null, phone10: null },
];

describe("app → Loxo", () => {
  it("finds the existing person by email, then phone, then name", () => {
    expect(matchPerson(names, { id: "a", email: "JANE@acme.com" })).toBe("11");
    expect(matchPerson(names, { id: "a", phone: "(310) 555-0199" })).toBe("12");
    expect(matchPerson(names, { id: "a", owner_name: "Bob Smith" })).toBe("12");
    expect(matchPerson(names, { id: "a", owner_name: "Someone New" })).toBeNull();
    expect(matchCompany(names, { id: "a", business_name: "Acme Wealth, LLC" })).toBe("21");
    expect(matchCompany(names, { id: "a", business_name: "Acme Wealth", signal_lane: "candidate" })).toBeNull();
  });
  it("builds Loxo forms without inventing anything", () => {
    expect(toForm(personForm({ id: "a", owner_name: "Jane Doe", business_name: "Acme Wealth", email: "Jane@Acme.com", city: "Ojai", state: "CA" })!))
      .toBe("person%5Bname%5D=Jane+Doe&person%5Bemail%5D=jane%40acme.com&person%5Bcompany%5D=Acme+Wealth&person%5Blocation%5D=Ojai%2C+CA");
    expect(personForm({ id: "a", business_name: "Acme Wealth" })).toBeNull(); // a hiring firm with no contact name: company only
    expect(companyForm({ id: "a", business_name: "Acme Wealth" })).toEqual([["company[name]", "Acme Wealth"]]);
    expect(companyForm({ id: "a", business_name: "Pat Lee", signal_lane: "candidate" })).toBeNull();
  });
  it("picks activity types and writes notes", () => {
    expect(pickActivityTypes([{ id: 5, name: "Email" }, { id: 7, name: "Outbound Call" }, { id: 9, name: "Note" }])).toEqual({ call: "7", note: "9" });
    expect(pickActivityTypes([{ id: 7, name: "Phone Call" }])).toEqual({ call: "7", note: "7" });
    expect(eventNote("lead.lost", { id: "a", dead_stage: "warm", dead_reason: "Fee too high" })).toBe("NewLight app · Hiring firm: lost at warm — Fee too high.");
    expect(eventNote("call.logged", { id: "a", signal_lane: "candidate" }, { outcome: "Interested" })).toBe("NewLight app · Call: Interested.");
  });
});
