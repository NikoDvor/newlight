import { describe, expect, it } from "vitest";
import fs from "fs";
import { previewPage } from "../../scripts/bookingPreviews";
import { firmBookingLink } from "@/lib/bookingLinks";
import list from "@/data/bookingPreviews.json";

describe("booking link previews (Dec 30 2026)", () => {
  it("the preview page carries the firm's name and logo and forwards to /meet", () => {
    const out = previewPage({ slug: "a-b", title: "Firm · Owner's calendar", description: "Book a time", image: "logo.png", icon: "icon.png" });
    expect(out).not.toMatch(/NewLight/);
    expect(out).toContain('<meta property="og:image" content="logo.png">');
    expect(out).toContain('location.replace("/meet/a-b"');
  });
  it("every entry has its committed page, and the shared link uses it", () => {
    for (const p of list as { slug: string; title: string }[]) {
      expect(p.slug).toMatch(/^[a-z0-9-]+$/);
      expect(fs.existsSync(`public/b/${p.slug}.html`)).toBe(true);
      expect(firmBookingLink("https://x", p.slug, "meeting")).toBe(`https://x/b/${p.slug}.html?kind=meeting`);
    }
    expect(firmBookingLink("https://x", "nobody")).toBe("https://x/meet/nobody");
  });
});
