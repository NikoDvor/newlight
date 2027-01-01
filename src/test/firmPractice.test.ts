import { describe, it, expect } from "vitest";
import { scenariosFor, readScore, capLeft, personaPrompt, scenarioByKey } from "@/lib/firmPractice";
import { readIntel, intelNote, worthProcessing } from "../../supabase/functions/_shared/callIntelRules";
import { parseLeadEmail, leadTokenFromAddresses } from "../../supabase/functions/_shared/inboundRules";
import { parseFormD } from "../../supabase/functions/_shared/firmLeadSources";

describe("practice prospect", () => {
  it("gives each firm type its own scenarios", () => {
    expect(scenariosFor("insurance").some((s) => s.key === "ins_medicare")).toBe(true);
    expect(scenariosFor("ria").some((s) => s.key === "ins_medicare")).toBe(false);
    expect(scenariosFor("ria").length).toBeGreaterThan(3);
  });
  it("reads a score and clamps it", () => {
    const s = readScore('Sure: {"opener":12,"discovery":7,"objection":6,"compliance":10,"next_step":5,"tip":"Ask for the meeting sooner."}');
    expect(s?.opener).toBe(10);
    expect(s?.total).toBe(76);
    expect(readScore("no json")).toBeNull();
    const n = readScore('{"opener":5,"tip":"x","notes":[{"said":"Tuesday?","better":"Fair question. Most who move want more say in how they run their book.","why":"answers him first"},{"said":""}]}');
    expect(n?.notes).toHaveLength(1);
    expect(n?.notes[0].better).toContain("Fair question");
  });
  it("counts down the daily cap", () => { expect(capLeft(19, 20)).toBe(1); expect(capLeft(25, 20)).toBe(0); expect(capLeft(0, 0)).toBe(5); });
  it("keeps the prospect in character", () => { expect(personaPrompt(scenarioByKey("ins_fe")!)).toMatch(/PROSPECT/); });
});

describe("AI call notes", () => {
  it("reads the answer and writes a note", () => {
    const c = readIntel('{"transcript":"REP: hi","summary":"Talked about rollover","outcome":"callback","next_step":"Call Tue","gatekeeper":{"name":"Sue","decision_maker":"Dr. Lee"},"money":[{"what":"old 401(k)","amount":"$300k"}],"objections":[{"objection":"I have someone","answer":"Second opinion","handled":true}],"opted_out":false}')!;
    expect(c.money[0].what).toBe("old 401(k)");
    expect(intelNote(c)).toMatch(/Money mentioned: old 401\(k\) \(\$300k\)/);
    expect(intelNote(c)).toMatch(/ask for Dr. Lee/);
  });
  it("skips short calls", () => { expect(worthProcessing(29)).toBe(false); expect(worthProcessing(30)).toBe(true); });
});

describe("lead forwarding email", () => {
  it("finds the source token", () => {
    expect(leadTokenFromAddresses(["x@y.com", "Leads+nlin_" + "a".repeat(40) + "@in.example.com"])).toBe("nlin_" + "a".repeat(40));
    expect(leadTokenFromAddresses(["reply+123@in.example.com"])).toBeNull();
  });
  it("pulls the fields out", () => {
    const p = parseLeadEmail("New lead!\nFirst Name: Dana\nLast Name: Cole\nPhone: (201) 555-0142\nEmail: dana@example.com\nState: NJ\nComments: Wants term life", "New quote request");
    expect(p).toMatchObject({ name: "Dana Cole", phone: "(201) 555-0142", email: "dana@example.com", state: "NJ", message: "Wants term life" });
  });
});

describe("Form D", () => {
  it("reads the issuer", () => {
    const xml = "<primaryIssuer><entityName>Acme Robotics Inc</entityName><issuerAddress><street1>1 Main St</street1><city>Austin</city><stateOrCountry>TX</stateOrCountry><zipCode>78701</zipCode></issuerAddress><issuerPhoneNumber>512-555-0100</issuerPhoneNumber></primaryIssuer><relatedPersonInfo><firstName>Jo</firstName><lastName>Park</lastName><relationship>Executive Officer</relationship></relatedPersonInfo><totalAmountSold>2500000</totalAmountSold>";
    const l = parseFormD(xml, "0001-26-000001")!;
    expect(l).toMatchObject({ business_name: "Acme Robotics Inc", state: "TX", phone: "512-555-0100", contact_name: "Jo Park" });
    expect(l.data.trigger).toMatch(/2,500,000/);
  });
});

describe("Form D filters", () => {
  it("skips fund vehicles and N/A contacts", () => {
    expect(parseFormD("<primaryIssuer><entityName>X SPV LP</entityName></primaryIssuer><industryGroupType>Pooled Investment Fund</industryGroupType>", "a")).toBeNull();
    const l = parseFormD("<primaryIssuer><entityName>Y Inc</entityName></primaryIssuer><relatedPersonInfo><firstName>N/A</firstName><lastName>Jo</lastName></relatedPersonInfo><totalAmountSold>0</totalAmountSold>", "b")!;
    expect(l.contact_name).toBe("Jo");
    expect(l.data.trigger).toBe("Raised money (Form D)");
  });
});
