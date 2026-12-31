import { describe, expect, it } from "vitest";
import { withPreview } from "../../scripts/bookingPreviewPlugin";
import list from "@/data/bookingPreviews.json";

describe("booking link previews (Dec 30 2026)", () => {
  const shell = `<head><title>NewLight Command Center</title><meta name="description" content="x"><meta property="og:title" content="NewLight"><meta name="twitter:title" content="NewLight"><meta property="og:description" content="x"><meta name="twitter:description" content="x"><meta property="og:image" content="nl.webp"><meta name="twitter:image" content="nl.webp"><meta name="twitter:card" content="summary_large_image"><link rel="apple-touch-icon" href="/apple-touch-icon.png" /></head>`;
  it("puts the firm's name, logo and icon in place of NewLight's", () => {
    const out = withPreview(shell, { slug: "a", title: "Firm · Owner's calendar", description: "Book a time", image: "logo.png", icon: "icon.png" });
    expect(out).not.toMatch(/NewLight|nl\.webp/);
    expect(out).toContain('<meta property="og:image" content="logo.png">');
    expect(out).toContain('<link rel="icon" href="icon.png" />');
    expect(out).toContain("Firm · Owner&#39;s calendar".replace("&#39;", "'"));
  });
  it("every entry has a safe slug and a title", () => {
    for (const p of list as { slug: string; title: string }[]) { expect(p.slug).toMatch(/^[a-z0-9-]+$/); expect(p.title.length).toBeGreaterThan(3); }
  });
});
