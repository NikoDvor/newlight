import { describe, expect, it } from "vitest";
import { cleanDomain, cleanLocal, firmFromAddress } from "../../supabase/functions/_shared/sendingDomain";

describe("firm sending domain", () => {
  it("accepts the firm's own domain only", () => {
    expect(cleanDomain("https://www.CedarWealth.com/about")).toBe("cedarwealth.com");
    expect(cleanDomain("mail.cedar-wealth.co.uk")).toBe("mail.cedar-wealth.co.uk");
    expect(cleanDomain("gmail.com")).toBeNull();
    expect(cleanDomain("newlightgen.com")).toBeNull();
    expect(cleanDomain("not a domain")).toBeNull();
  });
  it("uses the firm's address only once verified", () => {
    expect(firmFromAddress({ sending_domain: "cedarwealth.com", sending_domain_status: "pending" })).toBeNull();
    expect(firmFromAddress({ sending_domain: "cedarwealth.com", sending_domain_status: "verified", sending_local: "Advisors" })).toBe("advisors@cedarwealth.com");
    expect(cleanLocal("bad local!")).toBe("team");
  });
});
