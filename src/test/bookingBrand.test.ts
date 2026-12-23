import { describe, it, expect } from "vitest";
import { bookingPageTitle, safeColor } from "@/lib/bookingBrand";
describe("white-label booking page (Dec 23 2026)", () => {
  it("is the company and owner's calendar", () => {
    expect(bookingPageTitle("Squarely Financial", "Michael Gardia")).toBe("Squarely Financial · Michael Gardia's calendar");
    expect(bookingPageTitle("Acme", "Chris Jones")).toBe("Acme · Chris Jones' calendar");
    expect(bookingPageTitle("Acme", null)).toBe("Acme · Book a time");
  });
  it("only lets plain colors through", () => {
    expect(safeColor("#0B3D91")).toBe("#0B3D91");
    expect(safeColor("hsl(211, 96%, 56%)")).toBe("hsl(211, 96%, 56%)");
    expect(safeColor("red;background:url(x)")).toBeNull();
  });
});
