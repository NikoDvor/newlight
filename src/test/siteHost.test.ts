import { describe, expect, it } from "vitest";
import { bareDomain, isAppHost } from "@/lib/siteHost";
describe("client site hosts", () => {
  it("knows NewLight's own hosts", () => {
    for (const h of ["newlight-app.com", "www.newlight-app.com", "localhost:8080", "newlight.lovable.app", "id-preview--x.lovable.app"]) expect(isAppHost(h)).toBe(true);
    expect(isAppHost("www.summitwealth.com")).toBe(false);
  });
  it("treats www and bare domains alike", () => {
    expect(bareDomain("WWW.SummitWealth.com")).toBe("summitwealth.com");
    expect(bareDomain("https://www.summitwealth.com/")).toBe("summitwealth.com");
  });
});
