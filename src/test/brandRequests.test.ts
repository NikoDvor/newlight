import { describe, expect, it } from "vitest";
import { brandRequestMessage, parseBrandRequest, form4BrandNotes } from "@/lib/brandRequests";

describe("brand requests", () => {
  it("tags and reads back a Settings request", () => {
    const m = brandRequestMessage("landing", "  Put our tagline on the sign-in page ");
    expect(m).toBe("[Brand request · Sign-in & landing page] Put our tagline on the sign-in page");
    expect(parseBrandRequest(m)).toEqual({ label: "Sign-in & landing page", text: "Put our tagline on the sign-in page" });
    expect(parseBrandRequest("My dialer is broken")).toBeNull();
  });
  it("lists Form 4's brand notes by type, skipping empty ones", () => {
    expect(form4BrandNotes({ look_notes: "Navy sidebar", landing_notes: "", other_brand_notes: " Use Montserrat " }))
      .toEqual([{ label: "App look", text: "Navy sidebar" }, { label: "Something else", text: "Use Montserrat" }]);
    expect(form4BrandNotes(null)).toEqual([]);
  });
});
