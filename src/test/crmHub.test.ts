import { describe, it, expect } from "vitest";
import { fromHousehold, fromLead, toHubspot, toPipedrive, toWealthbox, toWebhook, hubspotRow, pipedriveRow, planPush, fingerprint, safeHttpsUrl, cleanDomain, splitName } from "../../supabase/functions/_shared/crmHub";

const hh = { id: "h1", name: "Sam Lee", kind: "individual", status: "client", primary_email: "SAM@x.com", primary_phone: "5125550100", city: "Austin", state: "TX", notes: null };
const lead = { id: "l1", owner_name: "Ann Park", business_name: "Park Dental", email: "ann@park.com", phone: "5125550101", status: "won", pipeline_stage: "won", city: "Dallas", state: "TX" };

describe("CRM hub", () => {
  it("maps local records to one shape", () => {
    const c = fromHousehold(hh);
    expect(c).toMatchObject({ first_name: "Sam", last_name: "Lee", email: "sam@x.com", stage: "client", kind: "household" });
    const l = fromLead(lead);
    expect(l).toMatchObject({ name: "Ann Park", company: "Park Dental", stage: "won", kind: "lead" });
    expect(splitName("The Ortiz Family")).toEqual({ first: "Ortiz", last: "Family" });
  });
  it("speaks each CRM's fields", () => {
    const c = fromLead(lead);
    expect(toHubspot(c).properties).toMatchObject({ firstname: "Ann", lastname: "Park", company: "Park Dental", lifecyclestage: "customer" });
    expect(toPipedrive(c)).toEqual({ name: "Ann Park", email: [{ value: "ann@park.com", primary: true }], phone: [{ value: "5125550101", primary: true }] });
    expect(toWealthbox(fromHousehold(hh))).toMatchObject({ first_name: "Sam", last_name: "Lee", contact_type: "Client" });
    expect(toWebhook(c, "lead.won").record.local_id).toBe("l1");
    expect(toHubspot(fromHousehold({ ...hh, primary_email: null })).properties).not.toHaveProperty("email");
  });
  it("reads CRM records into book rows", () => {
    expect(hubspotRow({ id: "9", properties: { firstname: "Jo", lastname: "Kim", email: "JO@k.com", lifecyclestage: "customer" } })).toMatchObject({ name: "Jo Kim", email: "jo@k.com", status: "client", external_id: "hs:9" });
    expect(pipedriveRow({ id: 4, name: "Lu Chen", email: [{ value: "lu@c.com", primary: true }], phone: [] })).toMatchObject({ name: "Lu Chen", email: "lu@c.com", external_id: "pd:4" });
    expect(hubspotRow({ id: "1", properties: {} })).toBeNull();
  });
  it("creates, updates or skips by the identity map", () => {
    const c = fromHousehold(hh); const f = fingerprint(c);
    expect(planPush(null, f)).toBe("create");
    expect(planPush({ remote_id: "x", hash: f }, f)).toBe("skip");
    expect(planPush({ remote_id: "x", hash: "old" }, f)).toBe("update");
    expect(fingerprint({ ...c, updated_at: "later" })).toBe(f);
  });
  it("only allows public https webhooks", () => {
    expect(safeHttpsUrl("https://hooks.zapier.com/hooks/catch/1/abc")).toContain("zapier");
    expect(safeHttpsUrl("http://hooks.zapier.com")).toBeNull();
    expect(safeHttpsUrl("https://192.168.1.4/x")).toBeNull();
    expect(safeHttpsUrl("https://localhost/x")).toBeNull();
    expect(cleanDomain("https://acme.pipedrive.com/")).toBe("acme");
  });
});
